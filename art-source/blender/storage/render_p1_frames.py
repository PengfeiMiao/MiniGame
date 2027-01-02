#!/usr/bin/env python3
"""Render the 25 rotation frames + 25 slot keyframes for the p1 bedroom (selected cabinet A).

The bedroom uses build_room.build_room() (external double-bed + dining-chair, p1 cream style)
and the selected corner cabinet A · cream_arch (W13 §11.12). Camera pivot must stay at
(360.00, 665.25) on the 720x1280 design canvas for every yaw.

Outputs (art-source/renders/storage/room/):
  p1frames/p1-00..24.png     1440x2560 RGBA room renders (cropped + downscaled by crop_p1_frames.ps1)
  p1_slots.json              25 camera/slot keyframes

Run from project root:
  blender -b -P art-source/blender/storage/render_p1_frames.py
  powershell -NoProfile -ExecutionPolicy Bypass -File art-source/blender/storage/crop_p1_frames.ps1
  node art-source/blender/storage/gen_room_p1_data.mjs
  blender -b -P art-source/blender/storage/build_room_occluders.py -- --room p1
  node art-source/blender/storage/encode_room_occluders.mjs
  npm run check
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
import build_room as br  # noqa: E402

OUT_ROOT = ROOT / "art-source/renders/storage/room"
OUT_FRAMES = OUT_ROOT / "p1frames"
YAWS = [-30.0 + i * 2.5 for i in range(25)]
PIVOT_PX = (360.0, 665.25)


def main():
    OUT_FRAMES.mkdir(parents=True, exist_ok=True)
    frames = []
    bed_spec = br.EXTERNAL_MODELS["double-bed"]
    chair_spec = br.EXTERNAL_MODELS["dining-chair"]
    slots = br.host_slots(bed_surface_z=bed_spec["surface_z"], chair_surface_z=chair_spec["surface_z"])
    if len(slots) != 14:
        raise RuntimeError(f"[p1frame] expected 14 slots, got {len(slots)}")

    for i, yaw in enumerate(YAWS):
        base_coll, front_coll, cam, scene = br.build_room(
            style="p1",
            elevation_deg=36.0,
            tag="p1tmp",
            bed_model="double-bed",
            chair_model="dining-chair",
            yaw_deg=float(yaw),
            zoom=1.0,
        )
        bpy.context.view_layer.update()
        co = world_to_camera_view(scene, cam, Vector(br.wp(0.5, 0.5, 0.45)))
        pivot = (round(co.x * 720.0, 2), round((1.0 - co.y) * 1280.0, 2))
        if abs(pivot[0] - PIVOT_PX[0]) > 0.05 or abs(pivot[1] - PIVOT_PX[1]) > 0.05:
            raise RuntimeError(
                f"[p1frame] yaw={yaw}: pivot drifted to {pivot} (expected {PIVOT_PX}). "
                "Set scene.render.resolution_x/y BEFORE br.setup_camera()."
            )
        origin = br.project(cam, scene, 0, 0, 0)
        xa = br.project(cam, scene, 1, 0, 0)
        ya = br.project(cam, scene, 0, 1, 0)
        za = br.project(cam, scene, 0, 0, 1)
        projected_slots = []
        for s in slots:
            surface = br.project(cam, scene, s["x"], s["y"], s["surfaceZ"])
            projected_slots.append(
                {
                    "host": s["host"],
                    "x": round(surface[0], 1),
                    "surfaceY": round(surface[1], 1),
                    "size": s["size"],
                }
            )
        frames.append(
            {
                "yaw": yaw,
                "origin": origin,
                "xv": [round(xa[0] - origin[0], 1), round(xa[1] - origin[1], 1)],
                "yv": [round(ya[0] - origin[0], 1), round(ya[1] - origin[1], 1)],
                "zv": [round(za[0] - origin[0], 1), round(za[1] - origin[1], 1)],
                "slots": projected_slots,
            }
        )

        scene.render.engine = "CYCLES"
        scene.cycles.samples = 32
        scene.cycles.use_denoising = True
        br.configure_render_device(scene, "auto")
        scene.render.resolution_x = 1440
        scene.render.resolution_y = 2560
        scene.render.resolution_percentage = 100
        scene.render.film_transparent = True
        scene.render.image_settings.file_format = "PNG"
        scene.render.image_settings.color_mode = "RGBA"
        scene.render.image_settings.color_depth = "8"
        scene.view_settings.view_transform = "Standard"
        scene.view_settings.look = "None"
        cfg = br.STYLE_RENDER["p1"]
        scene.view_settings.exposure = cfg["exposure"]
        if scene.world is not None:
            scene.world.use_nodes = True
            bg = scene.world.node_tree.nodes.get("Background")
            if bg is not None:
                wc = cfg["world_color"]
                bg.inputs["Color"].default_value = (wc[0], wc[1], wc[2], 1.0)
                bg.inputs["Strength"].default_value = cfg["world_strength"]
        base_coll.hide_render = False
        front_coll.hide_render = True
        scene.render.filepath = str(OUT_FRAMES / f"p1-{i:02d}.png")
        bpy.ops.render.render(write_still=True)
        print(f"[p1frame] {i} yaw={yaw:.1f} pivot={pivot}")
        tmp_slots = OUT_ROOT / "storage_room_p1_p1tmp_slots.json"
        if tmp_slots.exists():
            tmp_slots.unlink()

    (OUT_ROOT / "p1_slots.json").write_text(
        json.dumps({"variant": "p1", "pivot": list(PIVOT_PX), "frames": frames}, ensure_ascii=False),
        encoding="utf8",
    )
    print(f"[p1frame] wrote p1 slots frames={len(frames)} slots={len(slots)}")


if __name__ == "__main__":
    main()
