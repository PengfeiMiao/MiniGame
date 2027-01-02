param(
  [string[]]$Variants = @('study', 'living'),
  [string]$FramesDir = (Join-Path $PSScriptRoot '..\..\..\art-source\renders\storage\room\packframes'),
  [string]$OutDir = (Join-Path $PSScriptRoot '..\..\..\prototypes\storage\assets\resources\art\room'),
  [int]$FrameCount = 25,
  [int]$Quality = 35
)
# Crop the 720x1280 transparent pack-frame renders to the runtime 672x760 viewport
# (left=24, top=280), composite on the cream page background and downscale to 504x570 JPEG.
# Usage:
#   powershell -NoProfile -ExecutionPolicy Bypass -File art-source/blender/storage/crop_pack_frames.ps1
Add-Type -AssemblyName System.Drawing

function Resolve-Full([string]$p) { return [System.IO.Path]::GetFullPath($p) }
$framesDirFull = Resolve-Full $FramesDir
$outDirFull = Resolve-Full $OutDir
if (-not (Test-Path $outDirFull)) { New-Item -ItemType Directory -Path $outDirFull -Force | Out-Null }

$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
$encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]$Quality)
$cream = [System.Drawing.Color]::FromArgb(255, 247, 236, 217)
$total = 0

foreach ($variant in $Variants) {
  for ($i = 0; $i -lt $FrameCount; $i++) {
    $nn = '{0:D2}' -f $i
    $src = Join-Path $framesDirFull "$variant-$nn.png"
    if (-not (Test-Path $src)) { throw "Missing source frame: $src" }
    $img = [System.Drawing.Bitmap]::new($src)
    try {
      $outBmp = [System.Drawing.Bitmap]::new(504, 570, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
      $g = [System.Drawing.Graphics]::FromImage($outBmp)
      try {
        $g.Clear($cream)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $srcRect = [System.Drawing.RectangleF]::new(24, 280, 672, 760)
        $dstRect = [System.Drawing.RectangleF]::new(0, 0, 504, 570)
        $g.DrawImage($img, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
      } finally { $g.Dispose() }
      $dst = Join-Path $outDirFull "room-pack-$variant-$nn.jpg"
      $outBmp.Save($dst, $jpegCodec, $encParams)
      $outBmp.Dispose()
      $total += (Get-Item $dst).Length
    } finally { $img.Dispose() }
  }
  Write-Output "[crop-pack] $variant frames=$FrameCount"
}
Write-Output "[crop-pack] total bytes=$total out=$outDirFull"
