#!/usr/bin/env python3
"""Render preview images for the corner-cabinet redesign concepts (preview only).

Outputs (docs/preview/redesign/):
  cabinet-{cream_arch,cane_brass,midcentury,corner_arc,current}.png   720x720 hero shots
  cabinet-room-{bedroom,study,living,attic}.png                        720x1280 in-room shots

Usage:
  blender -b -P art-source/blender/storage/build_cabinet_previews.py
  blender -b -P art-source/blender/storage/build_cabinet_previews.py -- --only hero
"""
from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
import build_room as br  # noqa: E402
import build_room_variants as bv  # noqa: E402
import cabinet_variants as cv  # noqa: E402

OUT_DIR = ROOT / "docs/preview/redesign"


def configure_render(scene, style: str, samples: int = 48, transparent: bool = True):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    br.configure_render_device(scene, "auto")
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = transparent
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


def new_empty_studio(style: str):
    br.open_studio()
    scene = bpy.context.scene
    for obj in list(scene.objects):
        if obj.type not in {"CAMERA", "LIGHT"}:
            bpy.data.objects.remove(obj, do_unlink=True)
    for coll in list(bpy.data.collections):
        if coll.users == 0 or coll.name.startswith("REF_"):
            bpy.data.collections.remove(coll)
    m = br.setup_materials(style)
    return scene, m


def setup_hero_camera(scene, target_xyz, ortho_scale: float):
    cam = scene.camera
    if cam is None or cam.data.type != "ORTHO":
        raise RuntimeError("studio camera must be ORTHO")
    yaw = 0.0
    elevation = 36.0
    az = math.radians(45.0 + yaw)
    el = math.radians(elevation)
    toward = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))
    cam.data.type = "ORTHO"
    cam.data.sensor_fit = "HORIZONTAL"
    cam.data.ortho_scale = ortho_scale
    cam.location = Vector(br.wp(*target_xyz)) + toward * 24.0
    cam.rotation_euler = (-toward).to_track_quat("-Z", "Y").to_euler()
    scene.render.resolution_x = 720
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    bpy.context.view_layer.update()


def render_hero(name: str, builder, style: str, target, ortho_scale: float):
    scene, m = new_empty_studio(style)
    coll, root = br.make_layer("CabinetHero")
    # warm studio floor for a soft contact shadow matching the preview board (#F7ECD9)
    stage_mat = br.new_material("CabStage", br.argb((0.965, 0.922, 0.852)), roughness=0.94)
    br.lbox("PreviewFloor", -4.0, 5.0, -4.0, 5.0, -0.06, 0.0, stage_mat, coll, root, bevel=0.0)
    builder(m, coll, root, coll, root)
    setup_hero_camera(scene, target, ortho_scale)
    configure_render(scene, style, samples=48, transparent=False)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(OUT_DIR / f"cabinet-{name}.png")
    bpy.ops.render.render(write_still=True)
    print("[cabinet] hero", name, "->", scene.render.filepath)


def render_room(kind: str, design: str, style: str, path: Path, samples: int = 40):
    old_wardrobe = br.build_wardrobe
    br.build_wardrobe = cv.CABINET_BUILDERS[design]
    try:
        if kind == "bedroom":
            base_coll, front_coll, cam, scene = br.build_room(
                style="p1",
                elevation_deg=36.0,
                tag="cabprev",
                bed_model="double-bed",
                chair_model="dining-chair",
                yaw_deg=0.0,
                zoom=1.0,
            )
            bpy.context.scene.render.resolution_x = 720
            bpy.context.scene.render.resolution_y = 1280
            bpy.context.scene.render.resolution_percentage = 100
            configure_render(scene, style, samples=samples, transparent=True)
            scene.render.filepath = str(path)
            bpy.ops.render.render(write_still=True)
            tmp = br.OUT_DIR / "storage_room_p1_cabprev_slots.json"
            if tmp.exists():
                tmp.unlink()
        elif kind in ("study", "living"):
            bv.CAMERA_YAW = 0.0
            scene, cam, m, coll, root = bv.build_variant_scene(kind, yaw=0.0)
            configure_render(scene, style, samples=samples, transparent=True)
            scene.render.filepath = str(path)
            bpy.ops.render.render(write_still=True)
        elif kind == "attic":
            old_render = bv.render_variant

            def _save_attic(scene, style_name, _name, *args, **kwargs):
                configure_render(scene, style_name, samples=samples, transparent=True)
                scene.render.filepath = str(path)
                bpy.ops.render.render(write_still=True)

            bv.render_variant = _save_attic
            try:
                bv.build_attic()
            finally:
                bv.render_variant = old_render
        print("[cabinet] room", kind, "x", design, "->", path)
    finally:
        br.build_wardrobe = old_wardrobe


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=["hero", "rooms", "all"], default="all")
    args = ap.parse_args(argv)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    if args.only in ("hero", "all"):
        render_hero("cream_arch", cv.build_cream_arch, "p1", (0.118, 0.196, 0.48), 1.10)
        render_hero("cane_brass", cv.build_cane_brass, "p2", (0.120, 0.198, 0.49), 1.10)
        render_hero("midcentury", cv.build_midcentury, "p3", (0.116, 0.194, 0.45), 1.08)
        render_hero("corner_arc", cv.build_corner_arc, "p1", (0.122, 0.122, 0.49), 1.10)
        render_hero("current", br.build_wardrobe, "p1", (0.110, 0.190, 0.47), 1.10)

    if args.only in ("rooms", "all"):
        render_room("bedroom", "cream_arch", "p1", OUT_DIR / "cabinet-room-bedroom.png")
        render_room("study", "midcentury", "p3", OUT_DIR / "cabinet-room-study.png")
        render_room("living", "cane_brass", "p2", OUT_DIR / "cabinet-room-living.png")
        render_room("attic", "corner_arc", "p1", OUT_DIR / "cabinet-room-attic.png")


if __name__ == "__main__":
    main()
