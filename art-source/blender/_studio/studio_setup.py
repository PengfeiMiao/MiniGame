#!/usr/bin/env python3
"""Build the shared 60-degree isometric pre-render studio scene.

Usage (Blender 4.x):
    blender -b -P studio_setup.py -- --out art-source/blender/_studio/studio.blend

The scene locks the camera (orthographic, azimuth 45 deg, elevation 60 deg),
pixels-per-unit calibration, key/fill/rim lights (upper-left key), colour
management and transparent RGBA PNG output used by all three games.
See camera_rig.md and docs/specs/3D预渲染资产管线.md.
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

LOGICAL_TW = 108.0
SOURCE_SCALE = 2.0
# 2x source pixels per Blender world unit (1 unit = 1 logical cell).
PIXELS_PER_UNIT_2X = (LOGICAL_TW / math.sqrt(2.0)) * SOURCE_SCALE  # ~152.735
AZIMUTH_DEG = 45.0
ELEVATION_DEG = 60.0


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--out",
        default="art-source/blender/_studio/studio.blend",
        help="output .blend path",
    )
    parser.add_argument("--res", type=int, default=1400, help="square reference render size in px")
    return parser.parse_args(argv)


def aim_at(obj: bpy.types.Object, target: Vector) -> None:
    direction = target - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_area_light(
    name: str,
    location: Vector,
    target: Vector,
    energy: float,
    size: float,
    color: tuple[float, float, float],
) -> bpy.types.Object:
    data = bpy.data.lights.new(name, type="AREA")
    data.energy = energy
    data.size = size
    data.color = color
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = location
    aim_at(obj, target)
    return obj


def build_studio(res: int) -> tuple[bpy.types.Scene, bpy.types.Object]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    # Render settings: Cycles final quality, transparent RGBA PNG, sRGB Standard.
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 160
    scene.cycles.use_denoising = True
    scene.cycles.device = "CPU"
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.render.image_settings.compression = 30
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0

    # World: low cool ambient fill.
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg is not None:
        bg.inputs["Color"].default_value = (0.62, 0.72, 0.9, 1.0)
        bg.inputs["Strength"].default_value = 0.18

    # Camera: orthographic, azimuth 45 deg, elevation 60 deg (from horizontal).
    az = math.radians(AZIMUTH_DEG)
    el = math.radians(ELEVATION_DEG)
    toward_camera = Vector(
        (
            math.cos(el) * math.cos(az),
            math.cos(el) * math.sin(az),
            math.sin(el),
        )
    )
    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = res / PIXELS_PER_UNIT_2X
    cam_data.clip_start = 0.1
    cam_data.clip_end = 200.0
    cam = bpy.data.objects.new("StudioCam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = toward_camera * 24.0
    aim_at(cam, Vector((0.0, 0.0, 0.0)))
    scene.camera = cam
    bpy.context.view_layer.update()

    # Camera basis in world space: right = local +X, up = local +Y,
    # toward = local +Z (points from subject back to camera).
    basis = cam.matrix_world.to_3x3()
    right = (basis @ Vector((1.0, 0.0, 0.0))).normalized()
    up = (basis @ Vector((0.0, 1.0, 0.0))).normalized()
    toward = (basis @ Vector((0.0, 0.0, 1.0))).normalized()

    studio = bpy.data.collections.new("Studio")
    scene.collection.children.link(studio)
    studio.objects.link(cam)

    def link_light(obj: bpy.types.Object) -> None:
        for coll in list(obj.users_collection):
            coll.objects.unlink(obj)
        studio.objects.link(obj)

    # Upper-left key light (screen left = -right, screen up = +up).
    key = add_area_light(
        "Key_UpperLeft",
        -right * 7.0 + up * 7.0 + toward * 8.0,
        Vector((0.0, 0.0, 0.0)),
        energy=900.0,
        size=6.0,
        color=(1.0, 0.96, 0.9),
    )
    fill = add_area_light(
        "Fill_Right",
        right * 7.0 + up * 1.5 + toward * 5.0,
        Vector((0.0, 0.0, 0.0)),
        energy=240.0,
        size=8.0,
        color=(0.85, 0.92, 1.0),
    )
    rim = add_area_light(
        "Rim_BackRight",
        right * 4.5 + up * 8.0 - toward * 4.0,
        Vector((0.0, 0.0, 0.0)),
        energy=380.0,
        size=5.0,
        color=(1.0, 0.98, 0.92),
    )
    link_light(key)
    link_light(fill)
    link_light(rim)

    # Reference calibration board: 6x6 unit cells with alternating bluish/grey material.
    grid_collection = bpy.data.collections.new("REF_CalibrationBoard")
    scene.collection.children.link(grid_collection)
    mats = []
    for idx, color in enumerate([(0.32, 0.42, 0.58, 1.0), (0.82, 0.86, 0.94, 1.0)]):
        mat = bpy.data.materials.new(f"REF_Checker_{idx}")
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf is not None:
            bsdf.inputs["Base Color"].default_value = color
            bsdf.inputs["Roughness"].default_value = 0.55
        mats.append(mat)

    for c in range(6):
        for r in range(6):
            bpy.ops.mesh.primitive_plane_add(size=1.0, location=(c + 0.5, r + 0.5, 0.0))
            plane = bpy.context.object
            plane.name = f"REF_Cell_{c}_{r}"
            plane.data.materials.append(mats[(c + r) % 2])
            for coll in list(plane.users_collection):
                coll.objects.unlink(plane)
            grid_collection.objects.link(plane)

    # Reference unit cube at the origin (z=0 bottom face, origin at bottom center).
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.5, 0.5, 0.5))
    cube = bpy.context.object
    cube.name = "REF_UnitCube"
    for coll in list(cube.users_collection):
        coll.objects.unlink(cube)
    grid_collection.objects.link(cube)

    return scene, cam


def main() -> None:
    args = parse_args()
    scene, cam = build_studio(args.res)
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(out_path))
    print(f"[studio] saved {out_path}")
    print(f"[studio] camera ortho_scale={cam.data.ortho_scale:.4f}")
    print(
        f"[studio] reference {args.res}px render: 1 cell ~= "
        f"{LOGICAL_TW * SOURCE_SCALE:.1f} x {LOGICAL_TW * SOURCE_SCALE * math.sin(math.radians(60.0)):.2f} px"
    )
    print(f"[studio] 6x6 board ~= {6 * LOGICAL_TW * SOURCE_SCALE:.1f} px wide")


if __name__ == "__main__":
    main()
