#!/usr/bin/env python3
"""Render A+D blended suitcase bodies and export projected dot-grid coordinates.

Three blends of the preferred A (soft cream body, thin rim) and D (orange piping,
cream shell, yellow buckles) suitcase studies:
    x = 奶油橙边软箱（A 软壳轮廓 + D 橙/黄配色）
    y = 暖橘护角软箱（蜂蜜奶油软壳 + 橙色护角 + 橙色提手）
    z = 圆润橙边轻旅箱（D 圆润轮廓 + 加厚橙色包边与奶油高光）

Usage (Blender 4.5):
    blender -b -P art-source/blender/storage/build_suitcase_ad.py -- [--only x,y,z]

Outputs (560x520 transparent PNG + projected 7x7 dot JSON):
    art-source/renders/storage/suitcase-studies/storage_suitcase_study_<key>@2x.png
    art-source/renders/storage/suitcase-studies/storage_suitcase_study_<key>@2x.json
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
from build_pilot import (  # noqa: E402
    ROOT,
    add_box,
    add_cyl,
    add_sphere,
    add_torus,
    make_subject,
    new_material,
    open_studio,
)
from build_suitcase_studies import (  # noqa: E402
    PIXELS_PER_UNIT_2X,
    RES_H,
    RES_W,
    add_lining,
    add_panels,
    add_rounded,
    argb,
    frame_subject,
)

OUT_DIR = ROOT / "art-source/renders/storage/suitcase-studies"


def mat_orange(name="Orange"):
    return new_material(name, argb((1.0, 0.33, 0.08)), roughness=0.36, coat=0.45)


def mat_orange_dark(name="OrangeDark"):
    return new_material(name, argb((0.78, 0.22, 0.04)), roughness=0.42, coat=0.35)


def mat_yellow(name="Yellow"):
    return new_material(name, argb((1.0, 0.72, 0.16)), roughness=0.28, metallic=0.62, coat=0.25)


def mat_lining(name="Lining"):
    return new_material(name, argb((0.035, 0.20, 0.13)), roughness=0.86, sheen=0.32)


def mat_lining_edge(name="LiningEdge"):
    return new_material(name, argb((0.055, 0.27, 0.18)), roughness=0.84)


def mat_dot(name="Dot", cream=False):
    rgb = (0.98, 0.90, 0.70) if cream else (0.95, 0.78, 0.35)
    return new_material(name, argb(rgb), roughness=0.4, emission=(rgb[0], rgb[1], rgb[2], 1.0), emission_strength=0.14)


def mat_zip(name="Zip"):
    return new_material(name, argb((0.12, 0.10, 0.08)), roughness=0.5, metallic=0.2)


def build_x(coll, root):
    """X · 奶油橙边软箱：A 软壳轮廓 + 橙色包边/提手/护角 + 黄色铆钉与锁扣。"""
    cream = new_material("X_Cream", argb((0.93, 0.82, 0.62)), roughness=0.48, coat=0.26)
    orange = mat_orange("X_Orange")
    orange_dark = mat_orange_dark("X_OrangeDark")
    yellow = mat_yellow("X_Yellow")
    lining, lining_edge, dot, zip_mat = mat_lining("X_Lining"), mat_lining_edge("X_LiningEdge"), mat_dot("X_Dot"), mat_zip("X_Zip")

    ox, oy = 3.30, 3.10
    half_x, half_y = ox / 2, oy / 2
    base_h, wall_h, wall_t = 0.32, 0.34, 0.20
    add_rounded(coll, root, "Base", (ox, oy, base_h), (0, 0, base_h / 2), cream, bevel=0.17)
    z_wall = base_h + wall_h / 2
    add_rounded(coll, root, "WallF", (ox, wall_t, wall_h), (0, -half_y + wall_t / 2, z_wall), cream, bevel=0.10)
    add_rounded(coll, root, "WallB", (ox, wall_t, wall_h), (0, half_y - wall_t / 2, z_wall), cream, bevel=0.10)
    add_rounded(coll, root, "WallL", (wall_t, oy - 0.02, wall_h), (-half_x + wall_t / 2, 0, z_wall), cream, bevel=0.10)
    add_rounded(coll, root, "WallR", (wall_t, oy - 0.02, wall_h), (half_x - wall_t / 2, 0, z_wall), cream, bevel=0.10)

    rim_z = base_h + wall_h + 0.02
    add_rounded(coll, root, "RimF", (ox + 0.08, 0.26, 0.12), (0, -half_y + 0.03, rim_z), orange, bevel=0.055)
    add_rounded(coll, root, "RimB", (ox + 0.08, 0.26, 0.12), (0, half_y - 0.03, rim_z), orange, bevel=0.055)
    add_rounded(coll, root, "RimL", (0.26, oy + 0.06, 0.12), (-half_x + 0.03, 0, rim_z), orange, bevel=0.055)
    add_rounded(coll, root, "RimR", (0.26, oy + 0.06, 0.12), (half_x - 0.03, 0, rim_z), orange, bevel=0.055)

    for sx in (-1, 1):
        for sy in (-1, 1):
            add_rounded(coll, root, f"Corner_{sx}_{sy}", (0.40, 0.40, 0.40), (sx * (half_x - 0.16), sy * (half_y - 0.16), 0.44), orange, bevel=0.15)
            add_cyl(f"Stud_{sx}_{sy}", 0.048, 0.05, (sx * (half_x - 0.18), sy * (half_y - 0.18), 0.675), yellow, coll, root, vertices=24, bevel=0.012)

    inner_x = ox - 2 * wall_t - 0.04
    inner_y = oy - 2 * wall_t - 0.04
    floor_z = base_h + 0.04
    add_lining(coll, root, inner_x, inner_y, floor_z, lining, lining_edge, dot, cell=0.4)
    add_panels(coll, root, inner_x, inner_y, base_h + 0.06, wall_h - 0.10, lining_edge)

    zz = rim_z + 0.07
    add_rounded(coll, root, "ZipF", (ox - 0.35, 0.045, 0.035), (0, -half_y + 0.03, zz), zip_mat, bevel=0.012)
    add_rounded(coll, root, "ZipB", (ox - 0.35, 0.045, 0.035), (0, half_y - 0.03, zz), zip_mat, bevel=0.012)
    add_rounded(coll, root, "ZipL", (0.045, oy - 0.35, 0.035), (-half_x + 0.03, 0, zz), zip_mat, bevel=0.012)
    add_rounded(coll, root, "ZipR", (0.045, oy - 0.35, 0.035), (half_x - 0.03, 0, zz), zip_mat, bevel=0.012)

    for sx in (-1, 1):
        add_rounded(coll, root, f"HandleLug_{sx}", (0.17, 0.17, 0.16), (sx * 0.42, -half_y - 0.10, 0.50), yellow, bevel=0.05)
    add_torus("HandleArc", 0.42, 0.065, (0.0, -half_y - 0.22, 0.50), orange_dark, coll, root, rotation=(math.radians(90), 0.0, 0.0))
    add_rounded(coll, root, "HandleGrip", (0.48, 0.12, 0.11), (0.0, -half_y - 0.29, 0.50), orange, bevel=0.05)

    for sy in (-1, 1):
        add_rounded(coll, root, f"LatchBase_{sy}", (0.06, 0.32, 0.28), (half_x + 0.005, sy * 0.55, 0.50), cream, bevel=0.03)
        add_rounded(coll, root, f"Latch_{sy}", (0.10, 0.26, 0.20), (half_x + 0.035, sy * 0.55, 0.50), yellow, bevel=0.045)
    return floor_z + 0.035 + 0.02


def build_y(coll, root):
    """Y · 暖橘护角软箱：蜂蜜奶油软壳 + 皮革包边 + 橙色护角/提手 + 黄色锁扣。"""
    cream = new_material("Y_Cream", argb((0.95, 0.80, 0.52)), roughness=0.5, coat=0.24)
    tan = new_material("Y_Tan", argb((0.80, 0.46, 0.13)), roughness=0.5, coat=0.22)
    orange = mat_orange("Y_Orange")
    orange_dark = mat_orange_dark("Y_OrangeDark")
    leather = new_material("Y_Leather", argb((0.42, 0.23, 0.08)), roughness=0.56, coat=0.12)
    yellow = mat_yellow("Y_Yellow")
    lining, lining_edge, dot, zip_mat = mat_lining("Y_Lining"), mat_lining_edge("Y_LiningEdge"), mat_dot("Y_Dot"), mat_zip("Y_Zip")

    ox, oy = 3.30, 3.10
    half_x, half_y = ox / 2, oy / 2
    base_h, wall_h, wall_t = 0.32, 0.34, 0.20
    add_rounded(coll, root, "Base", (ox, oy, base_h), (0, 0, base_h / 2), cream, bevel=0.17)
    z_wall = base_h + wall_h / 2
    add_rounded(coll, root, "WallF", (ox, wall_t, wall_h), (0, -half_y + wall_t / 2, z_wall), cream, bevel=0.10)
    add_rounded(coll, root, "WallB", (ox, wall_t, wall_h), (0, half_y - wall_t / 2, z_wall), cream, bevel=0.10)
    add_rounded(coll, root, "WallL", (wall_t, oy - 0.02, wall_h), (-half_x + wall_t / 2, 0, z_wall), cream, bevel=0.10)
    add_rounded(coll, root, "WallR", (wall_t, oy - 0.02, wall_h), (half_x - wall_t / 2, 0, z_wall), cream, bevel=0.10)

    rim_z = base_h + wall_h + 0.02
    add_rounded(coll, root, "RimF", (ox + 0.08, 0.26, 0.11), (0, -half_y + 0.03, rim_z), tan, bevel=0.055)
    add_rounded(coll, root, "RimB", (ox + 0.08, 0.26, 0.11), (0, half_y - 0.03, rim_z), tan, bevel=0.055)
    add_rounded(coll, root, "RimL", (0.26, oy + 0.06, 0.11), (-half_x + 0.03, 0, rim_z), tan, bevel=0.055)
    add_rounded(coll, root, "RimR", (0.26, oy + 0.06, 0.11), (half_x - 0.03, 0, rim_z), tan, bevel=0.055)

    for sx in (-1, 1):
        for sy in (-1, 1):
            add_rounded(coll, root, f"Corner_{sx}_{sy}", (0.44, 0.44, 0.42), (sx * (half_x - 0.17), sy * (half_y - 0.17), 0.45), orange, bevel=0.15)
            add_cyl(f"Stud_{sx}_{sy}", 0.05, 0.05, (sx * (half_x - 0.19), sy * (half_y - 0.19), 0.69), yellow, coll, root, vertices=24, bevel=0.012)

    inner_x = ox - 2 * wall_t - 0.04
    inner_y = oy - 2 * wall_t - 0.04
    floor_z = base_h + 0.04
    add_lining(coll, root, inner_x, inner_y, floor_z, lining, lining_edge, dot, cell=0.4)
    add_panels(coll, root, inner_x, inner_y, base_h + 0.06, wall_h - 0.10, lining_edge)

    zz = rim_z + 0.065
    add_rounded(coll, root, "ZipF", (ox - 0.35, 0.045, 0.035), (0, -half_y + 0.03, zz), zip_mat, bevel=0.012)
    add_rounded(coll, root, "ZipB", (ox - 0.35, 0.045, 0.035), (0, half_y - 0.03, zz), zip_mat, bevel=0.012)
    add_rounded(coll, root, "ZipL", (0.045, oy - 0.35, 0.035), (-half_x + 0.03, 0, zz), zip_mat, bevel=0.012)
    add_rounded(coll, root, "ZipR", (0.045, oy - 0.35, 0.035), (half_x - 0.03, 0, zz), zip_mat, bevel=0.012)

    for sx in (-1, 1):
        add_rounded(coll, root, f"HandleLug_{sx}", (0.16, 0.16, 0.15), (sx * 0.42, -half_y - 0.10, 0.50), yellow, bevel=0.045)
    add_torus("HandleArc", 0.42, 0.06, (0.0, -half_y - 0.22, 0.50), orange_dark, coll, root, rotation=(math.radians(90), 0.0, 0.0))
    add_rounded(coll, root, "HandleGrip", (0.46, 0.11, 0.10), (0.0, -half_y - 0.28, 0.50), orange, bevel=0.045)

    for sy in (-1, 1):
        add_rounded(coll, root, f"LatchBase_{sy}", (0.06, 0.32, 0.28), (half_x + 0.005, sy * 0.55, 0.50), leather, bevel=0.03)
        add_rounded(coll, root, f"Latch_{sy}", (0.10, 0.26, 0.20), (half_x + 0.035, sy * 0.55, 0.50), yellow, bevel=0.045)
    return floor_z + 0.035 + 0.02


def build_z(coll, root):
    """Z · 圆润橙边轻旅箱：D 圆润轮廓 + 加厚橙色包边/提手 + 奶油高光条 + 黄色搭扣。

    The 7x7 logical board spans 7 * 0.39 = 2.73 units. Inner lining is a square of
    2.90 units centered on the dot grid, so every edge keeps a 0.085-unit clear
    margin (about 6 px at 2x render / 7 px on screen) between the outer cell
    footprint and the lining wall — no edge is tighter or looser than another.

    Dots are NOT baked into this render (dot_r=0): Cocos Graphics draws one dot
    per logical cell centre for the active board size, so every white dot is the
    centre of a placeable cell on 6x6, 7x7 and 8x8 levels alike. The projected
    cell-centre coordinates are still exported in the JSON for reference.
    """
    cream = new_material("Z_Cream", argb((0.95, 0.84, 0.64)), roughness=0.44, coat=0.3)
    cream_dark = new_material("Z_CreamDark", argb((0.80, 0.65, 0.42)), roughness=0.5, coat=0.2)
    orange = mat_orange("Z_Orange")
    orange_dark = mat_orange_dark("Z_OrangeDark")
    yellow = mat_yellow("Z_Yellow")
    lining, lining_edge, dot, zip_mat = mat_lining("Z_Lining"), mat_lining_edge("Z_LiningEdge"), mat_dot("Z_Dot", cream=True), mat_zip("Z_Zip")

    ox, oy = 3.40, 3.40
    half_x, half_y = ox / 2, oy / 2
    base_h, wall_h, wall_t = 0.42, 0.36, 0.24
    add_rounded(coll, root, "Base", (ox, oy, base_h), (0, 0, base_h / 2), cream, bevel=0.23)
    z_wall = base_h + wall_h / 2
    add_rounded(coll, root, "RimF", (ox, wall_t, wall_h), (0, -half_y + wall_t / 2, z_wall), orange, bevel=0.14)
    add_rounded(coll, root, "RimB", (ox, wall_t, wall_h), (0, half_y - wall_t / 2, z_wall), orange, bevel=0.14)
    add_rounded(coll, root, "RimL", (wall_t, oy - 0.02, wall_h), (-half_x + wall_t / 2, 0, z_wall), orange, bevel=0.14)
    add_rounded(coll, root, "RimR", (wall_t, oy - 0.02, wall_h), (half_x - wall_t / 2, 0, z_wall), orange, bevel=0.14)

    rim_z = base_h + wall_h + 0.02
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_sphere(f"Corner_{sx}_{sy}", 0.21, (sx * (half_x - 0.13), sy * (half_y - 0.13), 0.56), orange, coll, root, scale=(0.92, 0.92, 0.95))
            add_cyl(f"Stud_{sx}_{sy}", 0.058, 0.055, (sx * (half_x - 0.14), sy * (half_y - 0.14), 0.755), yellow, coll, root, vertices=24, bevel=0.015)

    # Thick cream highlight piping on the rim + dark zipper line.
    add_rounded(coll, root, "PipeF", (ox - 0.5, 0.055, 0.045), (0, -half_y + 0.11, rim_z + 0.025), cream, bevel=0.016)
    add_rounded(coll, root, "PipeB", (ox - 0.5, 0.055, 0.045), (0, half_y - 0.11, rim_z + 0.025), cream, bevel=0.016)
    add_rounded(coll, root, "ZipF", (ox - 0.62, 0.045, 0.035), (0, -half_y + 0.03, rim_z + 0.065), zip_mat, bevel=0.012)
    add_rounded(coll, root, "ZipB", (ox - 0.62, 0.045, 0.035), (0, half_y - 0.03, rim_z + 0.065), zip_mat, bevel=0.012)
    add_rounded(coll, root, "ZipL", (0.045, oy - 0.62, 0.035), (-half_x + 0.03, 0, rim_z + 0.065), zip_mat, bevel=0.012)
    add_rounded(coll, root, "ZipR", (0.045, oy - 0.62, 0.035), (half_x - 0.03, 0, rim_z + 0.065), zip_mat, bevel=0.012)

    # Square lining exactly centered on the 7x7 dot grid (2.73 units) + 0.085 margin per side.
    inner_x = 2.90
    inner_y = 2.90
    root["inner_x"] = inner_x
    root["inner_y"] = inner_y
    root["cell"] = 0.39
    floor_z = base_h + 0.03
    add_lining(coll, root, inner_x, inner_y, floor_z, lining, lining_edge, dot, cell=0.39, dot_r=0.0)
    add_panels(coll, root, inner_x, inner_y, base_h + 0.05, wall_h - 0.10, lining_edge)

    for sx in (-1, 1):
        add_rounded(coll, root, f"HandleLug_{sx}", (0.17, 0.17, 0.16), (sx * 0.42, -half_y - 0.11, 0.56), yellow, bevel=0.05)
    add_torus("HandleArc", 0.42, 0.07, (0.0, -half_y - 0.25, 0.56), orange_dark, coll, root, rotation=(math.radians(90), 0.0, 0.0))
    add_rounded(coll, root, "HandleGrip", (0.50, 0.12, 0.13), (0.0, -half_y - 0.30, 0.56), orange, bevel=0.055)

    for sx in (-1, 1):
        add_rounded(coll, root, f"Strap_{sx}", (0.22, 0.52, 0.055), (sx * 0.86, -half_y + 0.09, rim_z + 0.075), cream_dark, bevel=0.02)
        add_rounded(coll, root, f"Buckle_{sx}", (0.27, 0.15, 0.06), (sx * 0.86, -half_y - 0.05, rim_z + 0.10), yellow, bevel=0.02)
    return floor_z + 0.035 + 0.02


BUILDERS = {"x": build_x, "y": build_y, "z": build_z}

# Near-side (positive local x / positive local y) parts of the Z suitcase that overlap the
# floor in the 2.5D projection and must be composited above items and footprints.
Z_FOREGROUND_EXACT = {
    "RimB",
    "RimR",
    "PipeB",
    "ZipB",
    "ZipR",
    "InnerTrimB",
    "InnerTrimR",
    "PanelB",
    "PanelR",
}


def z_is_foreground(obj):
    name = obj.name
    if name in Z_FOREGROUND_EXACT:
        return True
    if name.startswith("Corner_") or name.startswith("Stud_"):
        return not name.endswith("_-1_-1")
    return False


def dot_coordinates(root, scene, floor_top):
    bpy.context.view_layer.update()
    cam = scene.camera
    ortho = max(RES_W, RES_H) / PIXELS_PER_UNIT_2X
    view_w = ortho
    view_h = ortho * RES_H / RES_W
    cam_inv = cam.matrix_world.inverted()

    def project(lx, ly, z):
        world = root.matrix_world @ Vector((lx, ly, z))
        pc = cam_inv @ world
        return [round((pc.x / view_w + 0.5) * RES_W, 2), round((0.5 - pc.y / view_h) * RES_H, 2)]

    cell = float(root.get("cell", 0.39))
    dots = []
    for row in range(7):
        dots.append([project(-cell * 3 + col * cell, -cell * 3 + row * cell, floor_top + 0.02) for col in range(7)])
    inner_x = float(root.get("inner_x", 0.0)) or 7 * cell
    inner_y = float(root.get("inner_y", 0.0)) or 7 * cell
    hx, hy = inner_x / 2.0, inner_y / 2.0
    # Lining floor corners in the same projected space: top, left, bottom, right (as seen on screen).
    lining = [project(-hx, -hy, floor_top), project(hx, -hy, floor_top), project(hx, hy, floor_top), project(-hx, hy, floor_top)]
    return {
        "dots": dots,
        "lining": lining,
        "cell": round(cell, 4),
        "inner": [round(inner_x, 4), round(inner_y, 4)],
        # Clearance between the outer edge of a 7x7 board cell and the lining wall (world units).
        "margin": round((min(inner_x, inner_y) - 7 * cell) / 2.0, 4),
    }


def main():
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", default="")
    args = parser.parse_args(argv)
    keys = [k.strip() for k in args.only.split(",") if k.strip()] or list(BUILDERS.keys())
    unknown = [k for k in keys if k not in BUILDERS]
    if unknown:
        raise SystemExit(f"unknown suitcase blends: {unknown}")

    open_studio()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 80
    scene.cycles.use_denoising = True
    scene.cycles.device = "CPU"
    scene.render.resolution_x = RES_W
    scene.render.resolution_y = RES_H
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    cam = scene.camera
    if cam is None or cam.data.type != "ORTHO":
        raise RuntimeError("studio camera must be ORTHO")
    cam.data.sensor_fit = "AUTO"
    cam.data.ortho_scale = max(RES_W, RES_H) / PIXELS_PER_UNIT_2X

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for key in keys:
        coll, root = make_subject()
        floor_top = BUILDERS[key](coll, root)
        frame_subject(coll, root, scene)
        geo = dot_coordinates(root, scene, floor_top)
        out_png = OUT_DIR / f"storage_suitcase_study_{key}@2x.png"
        scene.render.filepath = str(out_png)
        bpy.ops.render.render(write_still=True)
        meta = {"key": key, "width": RES_W, "height": RES_H, **geo}
        (OUT_DIR / f"storage_suitcase_study_{key}@2x.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
        print(f"[suitcase-ad] rendered {key} -> {out_png}")
        if key == "z":
            # Near-rim foreground layer (same camera/root transform): drawn above footprints and
            # items in Cocos so placements at the bottom-left / bottom-right edges are partially
            # occluded by the near walls and rim, matching the 3D view.
            for obj in coll.objects:
                if not z_is_foreground(obj):
                    obj.hide_render = True
            out_front = OUT_DIR / "storage_suitcase_study_z_front@2x.png"
            scene.render.filepath = str(out_front)
            bpy.ops.render.render(write_still=True)
            print(f"[suitcase-ad] rendered z front -> {out_front}")
        for obj in list(coll.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.collections.remove(coll)


if __name__ == "__main__":
    main()
