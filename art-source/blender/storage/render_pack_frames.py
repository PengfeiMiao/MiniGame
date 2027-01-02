#!/usr/bin/env python3
"""Render rotation frames + per-yaw slots + occlusion proxy passes for the non-bedroom
pack room variants (study / living).

This is the single source of truth for adding a new pack room layout. For every yaw it:
  1. builds the variant through build_room_variants.build_variant_scene(),
  2. asserts the camera pivot stays fixed at (360.00, 665.25) on the 720x1280 design
     canvas (the yaw!=0 pivot drift bug happened when render aspect was set after camera
     setup -- never remove this guard),
  3. projects that variant's OWN slots (build_room_variants.variant_slots) to screen,
  4. renders the 720x1280 RGBA room frame,
  5. renders the magenta occluder proxy pass (build_room_occluders.render_proxy_pass).

Outputs (art-source/renders/storage/room/):
  packframes/{variant}-00..24.png            room frames (720x1280, transparent bg)
  pack_occ_{variant}/occ_proxy_00..24.png    occluder proxy passes
  pack_occ_{variant}/occ_proxy_00..24.json   slot proxy rect metadata
  pack_slots_{variant}.json                  25 camera/slot keyframes

Run from project root:
  blender -b -P art-source/blender/storage/render_pack_frames.py
  powershell -NoProfile -ExecutionPolicy Bypass -File art-source/blender/storage/crop_pack_frames.ps1
  node art-source/blender/storage/gen_room_pack_data.mjs
  blender -b -P art-source/blender/storage/extract_room_occluders.py -- --variant study
  blender -b -P art-source/blender/storage/extract_room_occluders.py -- --variant living
  node art-source/blender/storage/encode_pack_room_occluders.mjs
  npm run check
"""

from __future__ import annotations

import argparse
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
import build_room_occluders as bo  # noqa: E402
import build_room_variants as bv  # noqa: E402

OUT_ROOT = ROOT / "art-source/renders/storage/room"
OUT_FRAMES = OUT_ROOT / "packframes"
YAWS = [-30.0 + i * 2.5 for i in range(25)]
PIVOT_PX = (360.0, 665.25)
STYLES = {"study": "p3", "living": "p2"}


def configure_room_render(scene, style: str):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    br.configure_render_device(scene, "auto")
    scene.render.resolution_x = 720
    scene.render.resolution_y = 1280
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    cfg = br.STYLE_RENDER.get(style, br.STYLE_RENDER["default"])
    scene.view_settings.exposure = cfg["exposure"]
    if scene.world is not None:
        scene.world.use_nodes = True
        bg = scene.world.node_tree.nodes.get("Background")
        if bg is not None:
            wc = cfg["world_color"]
            bg.inputs["Color"].default_value = (wc[0], wc[1], wc[2], 1.0)
            bg.inputs["Strength"].default_value = cfg["world_strength"]


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--occluders-only", action="store_true", help="re-render only the occluder proxy passes (reuse existing room frames)")
    args = ap.parse_args(argv)
    OUT_FRAMES.mkdir(parents=True, exist_ok=True)
    for variant, style in STYLES.items():
        out_occ = OUT_ROOT / f"pack_occ_{variant}"
        out_occ.mkdir(parents=True, exist_ok=True)
        slots = bv.variant_slots(variant)
        frames = []
        for i, yaw in enumerate(YAWS):
            bv.CAMERA_YAW = float(yaw)
            scene, cam, m, coll, root = bv.build_variant_scene(variant, yaw=float(yaw))
            bpy.context.view_layer.update()
            co = world_to_camera_view(scene, cam, Vector(br.wp(0.5, 0.5, 0.45)))
            pivot = (round(co.x * 720.0, 2), round((1.0 - co.y) * 1280.0, 2))
            if abs(pivot[0] - PIVOT_PX[0]) > 0.05 or abs(pivot[1] - PIVOT_PX[1]) > 0.05:
                raise RuntimeError(
                    f"[packframe] {variant} yaw={yaw}: pivot drifted to {pivot} (expected {PIVOT_PX}). "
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

            if not args.occluders_only:
                configure_room_render(scene, style)
                scene.render.filepath = str(OUT_FRAMES / f"{variant}-{i:02d}.png")
                bpy.ops.render.render(write_still=True)
                print(f"[packframe] {variant} {i} yaw={yaw:.1f} pivot={pivot}")

            # Occluder proxy pass uses the exact same scene/camera/slots.
            bo.render_proxy_pass(scene, cam, slots, out_occ, i, yaw, style=style, samples=8, scale=1)

        (OUT_ROOT / f"pack_slots_{variant}.json").write_text(
            json.dumps({"variant": variant, "pivot": list(PIVOT_PX), "frames": frames}, ensure_ascii=False),
            encoding="utf8",
        )
        print(f"[packframe] wrote {variant} slots frames={len(frames)} slots={len(slots)}")


if __name__ == "__main__":
    main()
