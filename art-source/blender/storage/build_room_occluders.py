#!/usr/bin/env python3
"""Render occluder proxy passes for the p1 room yaw keyframes.

For each yaw keyframe we place a screen-aligned magenta proxy quad at every item slot
(covering the item sprite + its contact pad) and render the room on a transparent film.
Pixels inside a proxy rectangle that are NOT magenta are furniture in FRONT of the item
plane -> they become the occlusion mask so furniture hides items instead of items
drawing on top of furniture.

Run from project root:
    blender -b -P art-source/blender/storage/build_room_occluders.py -- --frames 0-48 --scale 1
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_room as br  # noqa: E402

OUT_DIR = br.ROOT / "art-source/renders/storage/room"
TMP_TAG = "occtmp"

# Union of every runtime item sprite (HousePackStage draws wardrobe slots at 44px and other
# slots at 56px, plus the soft contact pad) relative to the calibrated slot.size (36 / 52):
#   side radius <= 22 / 36 = 0.611 (44px icon), <= 28 / 52 = 0.538 (56px icon)
#   top  <= (0.40 * 36 + 22) / 36 = 1.011; bottom (pad) <= 22 / 36 = 0.611
# Use a small margin so the foreground mask covers the full icon + pad, never just its centre.
TOP_FRAC = 1.02
BOTTOM_FRAC = 0.62
SIDE_FRAC = 0.62


def magenta_material():
    mat = bpy.data.materials.get("OccProxyMagenta")
    if mat is None:
        mat = bpy.data.materials.new("OccProxyMagenta")
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        nodes.clear()
        out = nodes.new("ShaderNodeOutputMaterial")
        em = nodes.new("ShaderNodeEmission")
        em.inputs["Color"].default_value = (1.0, 0.0, 1.0, 1.0)
        em.inputs["Strength"].default_value = 1.0
        mat.node_tree.links.new(em.outputs[0], out.inputs[0])
    return mat


def add_billboard(scene, mat, base: Vector, right_h: Vector, up_w: Vector, w_world: float, h_top: float, h_bottom: float):
    """Standing billboard spanning the slot's item volume: from slightly below the contact
    surface (sprite base + contact pad) up to the item top. It is a world-vertical plane, so
    the surface the item rests on does NOT hide the item itself, while anything standing in
    front of it (shelf lip / stile, chair back, bed headboard, ...) does.
    """
    hw = w_world / 2.0
    lo = base - up_w * h_bottom
    hi = base + up_w * h_top
    verts = [
        lo - right_h * hw,
        lo + right_h * hw,
        hi + right_h * hw,
        hi - right_h * hw,
    ]
    mesh = bpy.data.meshes.new("OccProxy")
    mesh.from_pydata([tuple(v) for v in verts], [], [(0, 1, 2, 3)])
    mesh.update()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new("OccProxy", mesh)
    scene.collection.objects.link(obj)


def add_footprint(scene, mat, center: Vector, right_h: Vector, toward_h: Vector, w_world: float, d_world: float):
    hw = w_world / 2.0
    hd = d_world / 2.0
    verts = [
        center - right_h * hw - toward_h * hd,
        center + right_h * hw - toward_h * hd,
        center + right_h * hw + toward_h * hd,
        center - right_h * hw + toward_h * hd,
    ]
    mesh = bpy.data.meshes.new("OccFoot")
    mesh.from_pydata([tuple(v) for v in verts], [], [(0, 1, 2, 3)])
    mesh.update()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new("OccFoot", mesh)
    scene.collection.objects.link(obj)


def add_slot_proxies(scene, cam, slots, yaw):
    """Add magenta item-volume proxies for `slots`; returns per-slot screen rect metadata."""
    basis = cam.rotation_euler.to_matrix()
    right = (basis @ Vector((1, 0, 0))).normalized()
    # Vertical billboards face the camera horizontally: width along the camera's horizontal
    # right axis, height along world Z. On screen Z is foreshortened by cos(elevation)=0.809.
    right_h = Vector((right.x, right.y, 0.0)).normalized()
    up_w = Vector((0.0, 0.0, 1.0))
    px_per_unit = 425.0
    z_px_per_unit = 343.8  # measured from slots JSON: 1 world unit in Z projects to 343.8 screen px
    mat = magenta_material()
    rects = []
    # Horizontal unit vector pointing toward the camera; used for the item footprint proxy.
    az = math.radians(45.0 + yaw)
    toward_h = Vector((math.cos(az), math.sin(az), 0.0))
    for s in slots:
        size = float(s["size"])
        anchor = Vector(br.wp(s["x"], s["y"], s["surfaceZ"]))
        w_world = (2.0 * SIDE_FRAC * size) / px_per_unit
        h_top = (TOP_FRAC * size) / z_px_per_unit
        # 1) Standing billboard: from the contact surface up to the item top.
        add_billboard(scene, mat, anchor, right_h, up_w, w_world, h_top, 0.0)
        # 2) Flat footprint on the surface (sprite base + contact pad dip below the contact
        #    line on screen); flat surface in front does not hide it, raised furniture does.
        a_co = br.world_to_camera_view(scene, cam, anchor)
        b_co = br.world_to_camera_view(scene, cam, anchor + toward_h * 0.1)
        dy_per_unit = ((1.0 - b_co.y) * 1280.0) - ((1.0 - a_co.y) * 1280.0)
        foot_px = BOTTOM_FRAC * size
        foot_depth = foot_px / max(1e-6, dy_per_unit / 0.1)
        # Raise the footprint plane slightly above the resting surface so soft bumps
        # (blanket quilting, seat cushion) do not clip the contact pad, while anything
        # standing in front (chair back, headboard, shelf frame, organizer) still does.
        foot_center = anchor + up_w * 0.03 + toward_h * (foot_depth / 2.0)
        add_footprint(scene, mat, foot_center, right_h, toward_h, w_world, foot_depth)
        co = a_co
        sx = co.x * 720.0
        sy = (1.0 - co.y) * 1280.0
        left = sx - SIDE_FRAC * size
        right_px = sx + SIDE_FRAC * size
        top = sy - TOP_FRAC * size
        bottom = sy + BOTTOM_FRAC * size
        rects.append(
            {
                "host": s["host"],
                "size": size,
                "left": round(left, 2),
                "top": round(top, 2),
                "right": round(right_px, 2),
                "bottom": round(bottom, 2),
            }
        )
    return rects


def render_proxy_pass(scene, cam, slots, out_dir: Path, idx: int, yaw: float, style: str = "p1", samples: int = 8, scale: int = 1, out_suffix: str = ""):
    """Render one magenta-proxy pass + rect metadata into `out_dir`."""
    rects = add_slot_proxies(scene, cam, slots, yaw)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.cycles.filter_width = 0.01
    br.configure_render_device(scene, "auto")
    scene.render.resolution_x = 720 * scale
    scene.render.resolution_y = 1280 * scale
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = br.STYLE_RENDER.get(style, br.STYLE_RENDER["p1"])["exposure"]
    bpy.context.view_layer.update()
    out_dir.mkdir(parents=True, exist_ok=True)
    out_png = out_dir / f"occ_proxy_{idx:02d}{out_suffix}.png"
    scene.render.filepath = str(out_png)
    bpy.ops.render.render(write_still=True)
    rect_file = out_dir / f"occ_proxy_{idx:02d}{out_suffix}.json"
    rect_file.write_text(json.dumps({"index": idx, "yaw": yaw, "rects": rects}), encoding="utf8")
    print(f"[occ] rendered {idx} yaw={yaw:.2f} -> {out_png.name}")


def render_frame(idx: int, yaw: float, scale: int, samples: int, slot_override=None, out_suffix: str = ""):
    base_coll, front_coll, cam, scene = br.build_room(
        style="p1",
        elevation_deg=36.0,
        tag=TMP_TAG,
        bed_model="double-bed",
        chair_model="dining-chair",
        yaw_deg=yaw,
        zoom=1.0,
    )
    front_coll.hide_render = True
    base_coll.hide_render = False

    if slot_override is not None:
        slots = slot_override
    else:
        bed_spec = br.EXTERNAL_MODELS.get("double-bed")
        chair_spec = br.EXTERNAL_MODELS.get("dining-chair")
        slots = br.host_slots(
            bed_surface_z=bed_spec["surface_z"] if bed_spec else None,
            chair_surface_z=chair_spec["surface_z"] if chair_spec else None,
        )

    render_proxy_pass(scene, cam, slots, OUT_DIR, idx, yaw, style="p1", samples=samples, scale=scale, out_suffix=out_suffix)
    tmp_slots = OUT_DIR / f"storage_room_p1_{TMP_TAG}_slots.json"
    if tmp_slots.exists():
        tmp_slots.unlink()


def main():
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--frames", default="0-48")
    ap.add_argument("--scale", type=int, default=1)
    ap.add_argument("--samples", type=int, default=8)
    ap.add_argument("--slots-json", default="")
    ap.add_argument("--suffix", default="")
    args = ap.parse_args(argv)
    slot_override = None
    if args.slots_json:
        slot_override = json.loads(Path(args.slots_json).read_text(encoding="utf8"))
    if "-" in args.frames:
        a, b = args.frames.split("-")
        indices = list(range(int(a), int(b) + 1))
    else:
        indices = [int(x) for x in args.frames.split(",")]
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for i in indices:
        yaw = -30.0 + i * 1.25
        render_frame(i, yaw, args.scale, args.samples, slot_override, args.suffix)


if __name__ == "__main__":
    main()
