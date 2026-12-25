#!/usr/bin/env python3
"""Batch-render sprite PNGs from a JSON job list using the shared studio.

Usage (Blender 4.x):
    blender -b -P render_batch.py -- --jobs art-source/manifests/render-jobs.example.json

Job list format:
[
  {
    "blend": "art-source/blender/storage/camera.blend",
    "output": "art-source/renders/storage/props/storage_item_camera_se@2x.png",
    "width": 640,
    "height": 640,
    "hide": ["REF_CalibrationBoard"],
    "subject_rotation_z_deg": 90,
    "transparent": true
  }
]

Each job opens its .blend (which should be built from _studio/studio.blend),
sets the output size, keeps the studio orthographic camera, adjusts ortho_scale
so 1 logical cell stays calibrated at 2x source scale, renders RGBA PNG, then
restores the starting file. Optional keys: `subject_rotation_z_deg` rotates the
`SubjectRoot` empty around +Z (for 4-direction prop renders); `transparent`
defaults to true (set false for opaque backgrounds).
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bpy

LOGICAL_TW = 108.0
SOURCE_SCALE = 2.0
PIXELS_PER_UNIT_2X = (LOGICAL_TW / math.sqrt(2.0)) * SOURCE_SCALE  # ~152.735


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--jobs", required=True, help="path to JSON job list")
    return parser.parse_args(argv)


def render_job(job: dict) -> None:
    # Resolve before opening the .blend: Blender changes the working directory
    # when loading files, which would otherwise redirect relative output paths.
    blend_path = Path(job["blend"]).resolve()
    output_path = Path(job["output"]).resolve()
    if not blend_path.exists():
        raise FileNotFoundError(f"blend not found: {blend_path}")

    bpy.ops.wm.open_mainfile(filepath=str(blend_path))
    scene = bpy.context.scene
    width = int(job.get("width", 640))
    height = int(job.get("height", 640))
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    transparent = bool(job.get("transparent", True))
    scene.render.film_transparent = transparent
    if "subject_rotation_z_deg" in job:
        subject = bpy.data.objects.get("SubjectRoot")
        if subject is None:
            raise RuntimeError("job requested subject_rotation_z_deg but SubjectRoot object is missing")
        subject.rotation_euler[2] = math.radians(float(job["subject_rotation_z_deg"]))
        bpy.context.view_layer.update()
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"

    cam = scene.camera
    if cam is None or cam.data.type != "ORTHO":
        raise RuntimeError("scene.camera must be the shared ORTHO StudioCam")
    cam.data.sensor_fit = "AUTO"
    cam.data.ortho_scale = max(width, height) / PIXELS_PER_UNIT_2X

    for name in job.get("hide", []):
        coll = bpy.data.collections.get(name)
        if coll is not None:
            coll.hide_render = True
            coll.hide_viewport = True
        for obj in bpy.data.objects:
            if obj.name == name:
                obj.hide_render = True

    output_path.parent.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(output_path)
    bpy.ops.render.render(write_still=True)
    print(f"[render] {output_path} ({width}x{height})")


def main() -> None:
    args = parse_args()
    jobs = json.loads(Path(args.jobs).read_text(encoding="utf-8"))
    if not isinstance(jobs, list):
        raise TypeError("jobs file must contain a JSON array")
    for job in jobs:
        render_job(job)


if __name__ == "__main__":
    main()
