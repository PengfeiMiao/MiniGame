using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class RecolorModels2 {
  static void ToHsv(double r, double g, double b, out double h, out double s, out double v) {
    double max = Math.Max(r, Math.Max(g, b)), min = Math.Min(r, Math.Min(g, b));
    v = max; double d = max - min; s = max <= 0 ? 0 : d / max;
    if (d <= 1e-9) { h = 0; return; }
    if (max == r) h = ((g - b) / d) % 6.0;
    else if (max == g) h = (b - r) / d + 2.0;
    else h = (r - g) / d + 4.0;
    h *= 60.0; if (h < 0) h += 360.0;
  }
  static void FromHsv(double h, double s, double v, out double r, out double g, out double b) {
    h = ((h % 360.0) + 360.0) % 360.0;
    double c = v * s;
    double hp = h / 60.0;
    double x = c * (1.0 - Math.Abs((hp % 2.0) - 1.0));
    double r1 = 0, g1 = 0, b1 = 0;
    if (hp < 1) { r1 = c; g1 = x; }
    else if (hp < 2) { r1 = x; g1 = c; }
    else if (hp < 3) { g1 = c; b1 = x; }
    else if (hp < 4) { g1 = x; b1 = c; }
    else if (hp < 5) { r1 = x; b1 = c; }
    else { r1 = c; b1 = x; }
    double m = v - c;
    r = r1 + m; g = g1 + m; b = b1 + m;
  }
  static bool InHue(double h, double a, double b) {
    if (a <= b) return h >= a && h <= b;
    return h >= a || h <= b;
  }
  public static void Run(string src, string dst, string mode) {
    using (var bmp = new Bitmap(src)) {
      var rect = new Rectangle(0, 0, bmp.Width, bmp.Height);
      var data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
      int bytes = Math.Abs(data.Stride) * bmp.Height;
      byte[] buf = new byte[bytes];
      Marshal.Copy(data.Scan0, buf, 0, bytes);
      for (int y = 0; y < bmp.Height; y++) {
        int row = y * data.Stride;
        for (int x = 0; x < bmp.Width; x++) {
          int i = row + x * 4;
          double b0 = buf[i] / 255.0, g0 = buf[i + 1] / 255.0, r0 = buf[i + 2] / 255.0;
          double h, s, v; ToHsv(r0, g0, b0, out h, out s, out v);
          double h2 = h, s2 = s, v2 = v;
          if (mode == "double") {
            if (s > 0.07 && InHue(h, 95, 200)) {
              h2 = 342; s2 = Math.Min(0.62, Math.Max(0.22, s * 0.90 + 0.04)); v2 = Math.Min(1.0, v * 1.05 + 0.01);
            } else if (s > 0.09 && InHue(h, 10, 52)) {
              h2 = 22; s2 = Math.Max(0.10, s * 0.46); v2 = Math.Min(1.0, v * 1.18 + 0.02);
            }
          } else if (mode == "single") {
            if (s > 0.07 && InHue(h, 220, 320)) {
              h2 = 344; s2 = Math.Min(0.58, Math.Max(0.20, s * 0.82 + 0.03)); v2 = Math.Min(1.0, v * 1.06 + 0.01);
            } else if (s > 0.12 && InHue(h, 35, 70)) {
              h2 = 28; s2 = Math.Min(0.50, Math.Max(0.16, s * 0.62)); v2 = Math.Min(1.0, v * 1.06 + 0.01);
            }
          } else if (mode == "dining") {
            if (s > 0.06 && InHue(h, 75, 185)) {
              h2 = 347; s2 = Math.Min(0.40, Math.Max(0.16, s * 0.85)); v2 = Math.Min(1.0, v * 1.09 + 0.03);
            }
          } else if (mode == "bentwood") {
            if (s > 0.08 && InHue(h, 10, 55)) {
              h2 = h * 0.70 + 12.0; s2 = s * 0.68; v2 = Math.Min(1.0, v * 1.27 + 0.03);
            }
          }
          double rr, gg, bb; FromHsv(h2, s2, v2, out rr, out gg, out bb);
          buf[i] = (byte)Math.Max(0, Math.Min(255, (int)Math.Round(bb * 255)));
          buf[i + 1] = (byte)Math.Max(0, Math.Min(255, (int)Math.Round(gg * 255)));
          buf[i + 2] = (byte)Math.Max(0, Math.Min(255, (int)Math.Round(rr * 255)));
        }
      }
      Marshal.Copy(buf, 0, data.Scan0, bytes);
      bmp.UnlockBits(data);
      bmp.Save(dst, ImageFormat.Png);
    }
  }
}

