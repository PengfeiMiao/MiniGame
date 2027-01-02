#!/usr/bin/env python3
"""Turn the rendered occluder proxy passes (occ_proxy_XX.png) into simplified occlusion
polygons for the Cocos room foreground layer.

For every 720x1280 design-pixel proxy frame:
  mask = inside a slot billboard/footprint rect AND room pixel visible AND NOT proxy magenta
  -> a pixel that belongs to furniture in front of the item plane.

The binary mask is dilated by 1px (seals anti-aliased edges), traced into boundary loops,
collinear points are dropped and loops are Douglas-Peucker simplified. Outer loops are kept
(holes can be ignored: the foreground layer simply re-draws the same room frame).

Run from project root:
    blender -b -P art-source/blender/storage/extract_room_occluders.py
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[3]
OUT_DIR = ROOT / "art-source/renders/storage/room"
EPS = float(os.environ.get("OCC_EPS", "1.3"))
MIN_AREA = float(os.environ.get("OCC_MIN_AREA", "14"))


def load_png(path: Path):
    img = bpy.data.images.load(str(path))
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1]  # top-down rows
    bpy.data.images.remove(img)
    return px, w, h


def dilate(mask: np.ndarray) -> np.ndarray:
    out = mask.copy()
    out[1:, :] |= mask[:-1, :]
    out[:-1, :] |= mask[1:, :]
    out[:, 1:] |= mask[:, :-1]
    out[:, :-1] |= mask[:, 1:]
    out[1:, 1:] |= mask[:-1, :-1]
    out[1:, :-1] |= mask[:-1, 1:]
    out[:-1, 1:] |= mask[1:, :-1]
    out[:-1, :-1] |= mask[1:, 1:]
    return out


def build_mask(idx: int, in_dir: Path):
    px, w, h = load_png(in_dir / f"occ_proxy_{idx:02d}.png")
    meta = json.loads((in_dir / f"occ_proxy_{idx:02d}.json").read_text(encoding="utf8"))
    rgb = px[:, :, :3]
    alpha = px[:, :, 3] > 0.5
    magenta = (rgb[:, :, 0] > 0.42) & (rgb[:, :, 2] > 0.42) & (rgb[:, :, 1] < 0.38)
    rect_mask = np.zeros((h, w), dtype=bool)
    for r in meta["rects"]:
        l = max(0, int(np.floor(r["left"])))
        rt = min(w, int(np.ceil(r["right"])) + 1)
        t = max(0, int(np.floor(r["top"])))
        b = min(h, int(np.ceil(r["bottom"])) + 1)
        rect_mask[t:b, l:rt] = True
    mask = rect_mask & alpha & (~magenta)
    mask = dilate(mask)
    # Drop speckles (tiny connected islands).
    seen = np.zeros_like(mask)
    for y in range(h):
        xs = np.nonzero(mask[y] & ~seen[y])[0]
        for x in xs:
            if seen[y, x]:
                continue
            stack = [(y, x)]
            seen[y, x] = True
            comp = []
            while stack:
                cy, cx = stack.pop()
                comp.append((cy, cx))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((ny, nx))
            if len(comp) < 8:
                for cy, cx in comp:
                    mask[cy, cx] = False
    return mask, w, h


def trace_loops(mask: np.ndarray):
    """Trace boundary loops along pixel edges (clockwise around mask pixels, screen coords)."""
    h, w = mask.shape
    pad = np.zeros((h + 2, w + 2), dtype=bool)
    pad[1:-1, 1:-1] = mask
    m = pad
    # Directed edges with the mask on the right (clockwise in y-down screen coordinates).
    edges: dict[tuple[int, int], list[tuple[int, int]]] = {}
    ys, xs = np.nonzero(mask)
    for y, x in zip(ys.tolist(), xs.tolist()):
        py, px = y + 1, x + 1
        # vertex coords in original pixel-corner space (x, y); mask pixel spans [x, x+1] x [y, y+1]
        if not m[py - 1, px]:
            edges.setdefault((x, y), []).append((x + 1, y))
        if not m[py, px + 1]:
            edges.setdefault((x + 1, y), []).append((x + 1, y + 1))
        if not m[py + 1, px]:
            edges.setdefault((x + 1, y + 1), []).append((x, y + 1))
        if not m[py, px - 1]:
            edges.setdefault((x, y + 1), []).append((x, y))
    loops = []
    while edges:
        start = next(iter(edges))
        loop = [start]
        cur = start
        prev_dir = None
        while True:
            outs = edges.get(cur)
            if not outs:
                break
            if len(outs) == 1 or prev_dir is None:
                nxt = outs.pop(0)
            else:
                # Prefer turning right (keeps mask on the right at diagonal pinch points).
                def turn_key(nv):
                    dx, dy = nv[0] - cur[0], nv[1] - cur[1]
                    px_, py_ = prev_dir
                    cross = px_ * dy - py_ * dx
                    dot = px_ * dx + py_ * dy
                    return (cross, dot)
                outs.sort(key=turn_key)
                nxt = outs.pop(0)
            if not outs:
                del edges[cur]
            prev_dir = (nxt[0] - cur[0], nxt[1] - cur[1])
            cur = nxt
            if cur == start:
                break
            loop.append(cur)
        if len(loop) >= 4:
            loops.append(loop)
    return loops


def dedupe_collinear(loop):
    pts = loop[:]
    changed = True
    while changed and len(pts) >= 3:
        changed = False
        out = []
        n = len(pts)
        for i in range(n):
            a = pts[i - 1]
            b = pts[i]
            c = pts[(i + 1) % n]
            cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
            dot = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])
            if cross == 0 and dot >= 0:
                changed = True
                continue
            out.append(b)
        pts = out
    return pts


def simplify_closed(pts, eps: float):
    if len(pts) <= 4:
        return pts
    # Split the closed loop at the two farthest points and simplify each half.
    p0 = pts[0]
    far = max(range(len(pts)), key=lambda i: (pts[i][0] - p0[0]) ** 2 + (pts[i][1] - p0[1]) ** 2)
    first = pts[: far + 1]
    second = pts[far:] + [pts[0]]

    def dp(line):
        if len(line) < 3:
            return line
        a, b = line[0], line[-1]
        dx, dy = b[0] - a[0], b[1] - a[1]
        den = (dx * dx + dy * dy) ** 0.5
        best_i, best_d = -1, -1.0
        for i in range(1, len(line) - 1):
            p = line[i]
            d = abs(dx * (a[1] - p[1]) - (a[0] - p[0]) * dy) / den if den > 1e-9 else ((p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2) ** 0.5
            if d > best_d:
                best_d, best_i = d, i
        if best_d <= eps:
            return [a, b]
        left = dp(line[: best_i + 1])
        right = dp(line[best_i:])
        return left[:-1] + right

    s1 = dp(first)
    s2 = dp(second)
    return s1[:-1] + s2[:-1]


def signed_area(pts):
    s = 0.0
    n = len(pts)
    for i in range(n):
        x0, y0 = pts[i]
        x1, y1 = pts[(i + 1) % n]
        s += x0 * y1 - x1 * y0
    return s / 2.0


def main():
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    variant = ""
    frames_count = 49
    i = 0
    while i < len(argv):
        if argv[i] == "--variant" and i + 1 < len(argv):
            variant = argv[i + 1]
            i += 2
        elif argv[i] == "--frames" and i + 1 < len(argv):
            frames_count = int(argv[i + 1])
            i += 2
        else:
            i += 1
    if variant:
        in_dir = OUT_DIR / f"pack_occ_{variant}"
        frames_count = 25
        out_file = in_dir / "occ_polys.json"
    else:
        in_dir = OUT_DIR
        out_file = OUT_DIR / "occ_polys.json"
    out = []
    total_pts = 0
    for idx in range(frames_count):
        mask, w, h = build_mask(idx, in_dir)
        loops = trace_loops(mask)
        polys = []
        for loop in loops:
            area = abs(signed_area(loop))
            if area < MIN_AREA:
                continue
            simple = simplify_closed(dedupe_collinear(loop), EPS)
            if len(simple) < 3:
                continue
            # Keep outer loops only (sign of outer loops = clockwise in screen coords).
            if signed_area(simple) < 0:
                continue
            # Drop near-degenerate simplified loops.
            if abs(signed_area(simple)) < MIN_AREA * 0.7:
                continue
            flat = []
            for x, y in simple:
                flat.extend([round(float(x), 1), round(float(y), 1)])
            polys.append(flat)
            total_pts += len(simple)
        out.append({"index": idx, "polys": polys})
        print(f"[occ-extract] {variant or 'p1'} frame {idx:02d}: loops={len(loops)} polys={len(polys)} pts={sum(len(p) // 2 for p in polys)}")
    out_file.write_text(json.dumps({"frames": out}), encoding="utf8")
    print(f"[occ-extract] {variant or 'p1'} total points {total_pts}, json bytes {out_file.stat().st_size}")


if __name__ == "__main__":
    main()
