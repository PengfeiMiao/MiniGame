#!/usr/bin/env python3
"""Build per-yaw furniture foreground occlusion polygons from real room depth.

For every yaw keyframe (-30..+30 deg, 2.5 deg step, 25 frames) the script:
  1. builds the room scene (p1 bedroom or a pack variant via build_room_variants),
  2. renders a depth-only pass (Cycles 1 sample; transparent film; 720x1280),
  3. analytically intersects each pixel ray with every slot's item-volume proxy
     (vertical billboard + raised footprint covering the runtime icon 44/56px + pad),
  4. marks a pixel as foreground occluder when the room surface hit is CLOSER to the camera
     than that slot's proxy volume (room_depth < proxy_depth).

Why depth instead of the old magenta-proxy depth-buffer trick:
  the old single magenta pass rendered all slots' proxies together. A furniture surface
  hosting its own slot (e.g. the living-room side table under the cup slot) was covered by
  its own magenta proxy, so it disappeared from the foreground mask and cabinet items
  behind that table showed through. Comparing room depth against each slot's proxy depth
  solves every slot exactly and independent of other slots.

Outputs (art-source/renders/storage/room/):
  occ_polys.json                      p1 bedroom   (25 frames)
  pack_occ_{study,living}/occ_polys.json  pack variants (25 frames)
Format: {"frames":[{"index":i,"slots":[ [poly,...], ... 14 slots ]}]}; polygons are simplified
in 720x1280 design pixels (x right, y down), later encoded by encode_room_occluders.mjs /
encode_pack_room_occluders.mjs.

Usage (from project root, Blender 4.5):
  blender -b -P art-source/blender/storage/build_room_occluders.py -- --room p1
  blender -b -P art-source/blender/storage/build_room_occluders.py -- --room study
  blender -b -P art-source/blender/storage/build_room_occluders.py -- --room living
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
import build_room as br  # noqa: E402
import build_room_variants as bv  # noqa: E402

OUT_DIR = ROOT / "art-source/renders/storage/room"
FRAME_COUNT = 25
YAWS = [-30.0 + i * 2.5 for i in range(FRAME_COUNT)]
EPS = float(os.environ.get("OCC_EPS", "1.3"))
MIN_AREA = float(os.environ.get("OCC_MIN_AREA", "14"))
DEPTH_EPS = float(os.environ.get("OCC_DEPTH_EPS", "0.004"))

# Runtime item icons are drawn at 44px (wardrobe slot.size=36) or 56px (other slot.size=52),
# plus the soft contact pad AND per-item dx/dy offsets up to 12px (stacked/side-by-side items).
# Proxy volume covers the full icon + pad + offset with a small margin:
#   side half <= 22+10=32px -> 32/36 = 0.89 (size36), 28+10=38 -> 38/52 = 0.73 (size52)
#   footprint bottom <= surface + 27.5px (camera dy=12/bottomFrac=.18) + 10.3px raise -> 1.06
TOP_FRAC = 1.02
BOTTOM_FRAC = 1.06
SIDE_FRAC = 0.90
PX_PER_UNIT = 425.0
Z_PX_PER_UNIT = 343.8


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


def drop_speckles(mask: np.ndarray) -> np.ndarray:
    h, w = mask.shape
    seen = np.zeros_like(mask)
    ys, xs = np.nonzero(mask)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if seen[y0, x0]:
            continue
        stack = [(y0, x0)]
        seen[y0, x0] = True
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
    return mask


def trace_loops(mask: np.ndarray):
    """Trace boundary loops along pixel edges (clockwise around mask pixels, screen coords)."""
    h, w = mask.shape
    pad = np.zeros((h + 2, w + 2), dtype=bool)
    pad[1:-1, 1:-1] = mask
    m = pad
    edges: dict[tuple[int, int], list[tuple[int, int]]] = {}
    ys, xs = np.nonzero(mask)
    for y, x in zip(ys.tolist(), xs.tolist()):
        py, px = y + 1, x + 1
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


def render_depth(scene) -> np.ndarray:
    """Render a 720x1280 room-only depth map (distance from camera plane along view)."""
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 1
    scene.cycles.use_denoising = False
    br.configure_render_device(scene, "auto")
    scene.render.resolution_x = 720
    scene.render.resolution_y = 1280
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    bpy.context.view_layer.use_pass_z = True
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_depth = "32"
    scene.render.image_settings.color_mode = "RGB"
    scene.use_nodes = True
    nt = scene.node_tree
    nt.nodes.clear()
    rl = nt.nodes.new("CompositorNodeRLayers")
    comp = nt.nodes.new("CompositorNodeComposite")
    nt.links.new(rl.outputs["Depth"], comp.inputs["Image"])
    with tempfile.TemporaryDirectory(prefix="occ_depth_") as td:
        exr_path = Path(td) / "depth.exr"
        scene.render.filepath = str(exr_path)
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(str(exr_path))
        w, h = img.size
        px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
        bpy.data.images.remove(img)
    return px[::-1, :, 0].copy()


def intersect_quad(px, py, center, u_vec, u_half, v_vec, v_half, C, right, up, toward, w_world, h_world):
    """Orthographic pixel-ray vs oriented quad; returns camera-space depth (inf if no hit)."""
    a = ((px + 0.5) / 720.0 - 0.5) * w_world
    b = (0.5 - (py + 0.5) / 1280.0) * h_world
    Qx = C[0] + right[0] * a + up[0] * b
    Qy = C[1] + right[1] * a + up[1] * b
    Qz = C[2] + right[2] * a + up[2] * b
    n = np.cross(u_vec, v_vec)
    n = n / max(1e-9, float(np.linalg.norm(n)))
    denom = float(np.dot(toward, n))
    if abs(denom) < 1e-7:
        return np.full(px.shape, np.inf, dtype=np.float32)
    v0 = center - u_vec * u_half - v_vec * v_half
    num = (Qx - v0[0]) * n[0] + (Qy - v0[1]) * n[1] + (Qz - v0[2]) * n[2]
    s = num / denom
    Hx = Qx - toward[0] * s
    Hy = Qy - toward[1] * s
    Hz = Qz - toward[2] * s
    dx = Hx - center[0]
    dy = Hy - center[1]
    dz = Hz - center[2]
    cu = dx * u_vec[0] + dy * u_vec[1] + dz * u_vec[2]
    cv = dx * v_vec[0] + dy * v_vec[1] + dz * v_vec[2]
    ok = (np.abs(cu) <= u_half) & (np.abs(cv) <= v_half) & (s > 0.0)
    out = np.where(ok, s, np.inf)
    return out.astype(np.float32)


def compute_mask(scene, cam, slots, yaw: float, depth: np.ndarray) -> np.ndarray:
    h, w = depth.shape
    w_world = 720.0 / PX_PER_UNIT
    h_world = w_world * h / w
    basis = cam.rotation_euler.to_matrix()
    right = np.array(basis @ Vector((1, 0, 0)), dtype=np.float32)
    up = np.array(basis @ Vector((0, 1, 0)), dtype=np.float32)
    toward = np.array(basis @ Vector((0, 0, 1)), dtype=np.float32)
    C = np.array(cam.matrix_world.translation, dtype=np.float32)
    mask = np.zeros((h, w), dtype=bool)
    right_h = Vector((float(right[0]), float(right[1]), 0.0)).normalized()
    up_w = Vector((0.0, 0.0, 1.0))
    az = math.radians(45.0 + yaw)
    toward_h = Vector((math.cos(az), math.sin(az), 0.0))

    for s in slots:
        size = float(s["size"])
        anchor = Vector(br.wp(s["x"], s["y"], s["surfaceZ"]))
        hw_world = SIDE_FRAC * size / PX_PER_UNIT
        h_top_world = TOP_FRAC * size / Z_PX_PER_UNIT
        a_co = world_to_camera_view(scene, cam, anchor)
        b_co = world_to_camera_view(scene, cam, anchor + toward_h * 0.1)
        dy_per_unit = ((1.0 - b_co.y) * 1280.0) - ((1.0 - a_co.y) * 1280.0)
        foot_px = BOTTOM_FRAC * size
        foot_depth = foot_px / max(1e-6, dy_per_unit / 0.1)
        foot_center = anchor + up_w * 0.03 + toward_h * (foot_depth / 2.0)

        sx = a_co.x * 720.0
        sy = (1.0 - a_co.y) * 1280.0
        x0 = max(0, int(math.floor(sx - SIDE_FRAC * size)) - 1)
        x1 = min(w, int(math.ceil(sx + SIDE_FRAC * size)) + 2)
        y0 = max(0, int(math.floor(sy - TOP_FRAC * size)) - 1)
        y1 = min(h, int(math.ceil(sy + BOTTOM_FRAC * size)) + 2)
        if x1 <= x0 or y1 <= y0:
            continue
        py, px = np.mgrid[y0:y1, x0:x1]
        px = px.astype(np.float32)
        py = py.astype(np.float32)
        u_rh = np.array(right_h, dtype=np.float32)
        v_up = np.array(up_w, dtype=np.float32)
        v_th = np.array(toward_h, dtype=np.float32)
        s_bill = intersect_quad(
            px,
            py,
            np.array(anchor + up_w * (h_top_world / 2.0), dtype=np.float32),
            u_rh,
            hw_world,
            v_up,
            h_top_world / 2.0,
            C,
            right,
            up,
            toward,
            w_world,
            h_world,
        )
        s_foot = intersect_quad(
            px,
            py,
            np.array(foot_center, dtype=np.float32),
            u_rh,
            hw_world,
            v_th,
            foot_depth / 2.0,
            C,
            right,
            up,
            toward,
            w_world,
            h_world,
        )
        s_proxy = np.minimum(s_bill, s_foot)
        depth_sub = depth[y0:y1, x0:x1]
        hit = np.isfinite(s_proxy) & (depth_sub < 1e5)
        occl = hit & (depth_sub < s_proxy - DEPTH_EPS)
        mask[y0:y1, x0:x1] |= occl
    return mask


def render_room_frame(room: str, yaw: float):
    if room == "p1":
        base_coll, front_coll, cam, scene = br.build_room(
            style="p1",
            elevation_deg=36.0,
            tag="occtmp",
            bed_model="double-bed",
            chair_model="dining-chair",
            yaw_deg=yaw,
            zoom=1.0,
        )
        front_coll.hide_render = True
        base_coll.hide_render = False
        bed_spec = br.EXTERNAL_MODELS.get("double-bed")
        chair_spec = br.EXTERNAL_MODELS.get("dining-chair")
        slots = br.host_slots(
            bed_surface_z=bed_spec["surface_z"] if bed_spec else None,
            chair_surface_z=chair_spec["surface_z"] if chair_spec else None,
        )
        tmp_slots = OUT_DIR / "storage_room_p1_occtmp_slots.json"
        if tmp_slots.exists():
            tmp_slots.unlink()
    else:
        bv.CAMERA_YAW = float(yaw)
        scene, cam, m, coll, root = bv.build_variant_scene(room, yaw=float(yaw))
        slots = bv.variant_slots(room)
    bpy.context.view_layer.update()
    return scene, cam, slots


def mask_to_polys(mask: np.ndarray):
    """Dilate/speckle-filter a binary mask, trace simplified outer polygons, return (polys, points)."""
    mask = drop_speckles(dilate(mask))
    loops = trace_loops(mask)
    polys = []
    pts = 0
    for loop in loops:
        area = abs(signed_area(loop))
        if area < MIN_AREA:
            continue
        simple = simplify_closed(dedupe_collinear(loop), EPS)
        if len(simple) < 3:
            continue
        if signed_area(simple) < 0:
            continue
        if abs(signed_area(simple)) < MIN_AREA * 0.7:
            continue
        flat = []
        for x, y in simple:
            flat.extend([round(float(x), 1), round(float(y), 1)])
        polys.append(flat)
        pts += len(simple)
    return polys, pts


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--room", choices=["p1", "study", "living"], default="p1")
    args = ap.parse_args(argv)
    room = args.room
    out_file = OUT_DIR / "occ_polys.json" if room == "p1" else OUT_DIR / f"pack_occ_{room}" / "occ_polys.json"
    out_file.parent.mkdir(parents=True, exist_ok=True)
    frames = []
    total_pts = 0
    for i, yaw in enumerate(YAWS):
        scene, cam, slots = render_room_frame(room, yaw)
        depth = render_depth(scene)
        slot_polys = []
        for s in slots:
            mask = compute_mask(scene, cam, [s], yaw, depth)
            polys, pts = mask_to_polys(mask)
            slot_polys.append(polys)
            total_pts += pts
        frame_pts = sum(len(p) // 2 for sl in slot_polys for p in sl)
        frame_polys = sum(len(sl) for sl in slot_polys)
        frames.append({"index": i, "slots": slot_polys})
        print(f"[occ-depth] {room} frame {i:02d} yaw={yaw:.1f}: slots={len(slots)} polys={frame_polys} pts={frame_pts}")
    out_file.write_text(json.dumps({"frames": frames}), encoding="utf8")
    print(f"[occ-depth] {room} total points {total_pts}, json bytes {out_file.stat().st_size} -> {out_file}")


if __name__ == "__main__":
    main()
