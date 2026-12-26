#!/usr/bin/env python3
"""Render four standalone open-suitcase body studies for the storage game.

Usage (Blender 4.5):
    blender -b -P art-source/blender/storage/build_suitcase_studies.py -- [--only a,b,c,d]

Outputs (560x520 RGBA transparent, shared 60-degree studio):
    art-source/renders/storage/suitcase-studies/storage_suitcase_study_<key>@2x.png
"""

from __future__ import annotations

import argparse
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
    link_to_subject,
    make_subject,
    new_material,
    open_studio,
)

RES_W, RES_H = 560, 520
PIXELS_PER_UNIT_2X = 152.735
OUT_DIR = ROOT / "art-source/renders/storage/suitcase-studies"


def argb(rgb, a=1.0):
    return (rgb[0], rgb[1], rgb[2], a)


def add_rounded(coll, root, name, size, loc, mat, bevel=0.08, rotation=(0.0, 0.0, 0.0)):
    return add_box(name, size, loc, mat, coll, root, bevel=bevel, rotation=rotation)


def add_lining(coll, root, inner_x, inner_y, floor_z, mat_floor, mat_edge, mat_dot, cell=0.4, dot_r=0.035):
    add_box("LiningFloor", (inner_x, inner_y, 0.07), (0.0, 0.0, floor_z), mat_floor, coll, root, bevel=0.02)
    top = floor_z + 0.035
    if dot_r > 0:
        for col in range(7):
            for row in range(7):
                x = -cell * 3 + col * cell
                y = -cell * 3 + row * cell
                add_cyl(f"GridDot_{col}_{row}", dot_r, 0.022, (x, y, top + 0.02), mat_dot, coll, root, vertices=18, bevel=0.006)
    # soft inner wall trim strip
    t = 0.04
    h = 0.16
    z = floor_z + 0.12
    add_box("InnerTrimF", (inner_x, t, h), (0.0, -inner_y / 2, z), mat_edge, coll, root, bevel=0.015)
    add_box("InnerTrimB", (inner_x, t, h), (0.0, inner_y / 2, z), mat_edge, coll, root, bevel=0.015)
    add_box("InnerTrimL", (t, inner_y, h), (-inner_x / 2, 0.0, z), mat_edge, coll, root, bevel=0.015)
    add_box("InnerTrimR", (t, inner_y, h), (inner_x / 2, 0.0, z), mat_edge, coll, root, bevel=0.015)
    return top


def add_panels(coll, root, inner_x, inner_y, z0, height, mat):
    t = 0.045
    zc = z0 + height / 2
    add_box("PanelF", (inner_x - 0.02, t, height), (0.0, -inner_y / 2 + t / 2, zc), mat, coll, root, bevel=0.018)
    add_box("PanelB", (inner_x - 0.02, t, height), (0.0, inner_y / 2 - t / 2, zc), mat, coll, root, bevel=0.018)
    add_box("PanelL", (t, inner_y - 0.02, height), (-inner_x / 2 + t / 2, 0.0, zc), mat, coll, root, bevel=0.018)
    add_box("PanelR", (t, inner_y - 0.02, height), (inner_x / 2 - t / 2, 0.0, zc), mat, coll, root, bevel=0.018)


def build_a(coll, root):
    """A · 奶油手绘软箱：圆角软壳 + 厚包边 + 皮革护角 + 弧形提手。"""
    cream = new_material("A_Cream", argb((0.84, 0.68, 0.45)), roughness=0.55, coat=0.18)
    cream_hi = new_material("A_CreamHi", argb((0.93, 0.80, 0.58)), roughness=0.5, coat=0.22)
    tan = new_material("A_Tan", argb((0.52, 0.35, 0.19)), roughness=0.6, coat=0.12)
    leather = new_material("A_Leather", argb((0.34, 0.21, 0.10)), roughness=0.58, coat=0.1)
    lining = new_material("A_Lining", argb((0.035, 0.20, 0.13)), roughness=0.86, sheen=0.35)
    lining_edge = new_material("A_LiningEdge", argb((0.055, 0.27, 0.18)), roughness=0.84)
    dot = new_material("A_Dot", argb((0.95, 0.78, 0.35)), roughness=0.4, emission=(0.9, 0.72, 0.35, 1.0), emission_strength=0.15)
    brass = new_material("A_Brass", argb((0.84, 0.60, 0.22)), roughness=0.25, metallic=0.9)
    dark_zip = new_material("A_Zip", argb((0.10, 0.085, 0.065)), roughness=0.5, metallic=0.2)

    ox, oy = 3.30, 3.10
    half_x, half_y = ox / 2, oy / 2
    base_h = 0.32
    wall_h = 0.34
    wall_t = 0.20
    add_rounded(coll, root, "Base", (ox, oy, base_h), (0, 0, base_h / 2), cream, bevel=0.16)
    z_wall = base_h + wall_h / 2
    add_rounded(coll, root, "WallF", (ox, wall_t, wall_h), (0, -half_y + wall_t / 2, z_wall), cream, bevel=0.10)
    add_rounded(coll, root, "WallB", (ox, wall_t, wall_h), (0, half_y - wall_t / 2, z_wall), cream, bevel=0.10)
    add_rounded(coll, root, "WallL", (wall_t, oy - 0.02, wall_h), (-half_x + wall_t / 2, 0, z_wall), cream, bevel=0.10)
    add_rounded(coll, root, "WallR", (wall_t, oy - 0.02, wall_h), (half_x - wall_t / 2, 0, z_wall), cream, bevel=0.10)

    # Thick leather piping around the top rim.
    rim_z = base_h + wall_h + 0.02
    add_rounded(coll, root, "RimF", (ox + 0.08, 0.26, 0.11), (0, -half_y + 0.03, rim_z), tan, bevel=0.055)
    add_rounded(coll, root, "RimB", (ox + 0.08, 0.26, 0.11), (0, half_y - 0.03, rim_z), tan, bevel=0.055)
    add_rounded(coll, root, "RimL", (0.26, oy + 0.06, 0.11), (-half_x + 0.03, 0, rim_z), tan, bevel=0.055)
    add_rounded(coll, root, "RimR", (0.26, oy + 0.06, 0.11), (half_x - 0.03, 0, rim_z), tan, bevel=0.055)

    # Corner leather patches.
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_rounded(coll, root, f"Corner_{sx}_{sy}", (0.40, 0.40, 0.40), (sx * (half_x - 0.16), sy * (half_y - 0.16), 0.44), tan, bevel=0.14)
            add_cyl(f"Rivet_{sx}_{sy}", 0.045, 0.05, (sx * (half_x - 0.18), sy * (half_y - 0.18), 0.67), brass, coll, root, vertices=24, bevel=0.012)

    inner_x = ox - 2 * wall_t - 0.04
    inner_y = oy - 2 * wall_t - 0.04
    floor_z = base_h + 0.04
    add_lining(coll, root, inner_x, inner_y, floor_z, lining, lining_edge, dot, cell=0.4)
    add_panels(coll, root, inner_x, inner_y, base_h + 0.06, wall_h - 0.10, lining_edge)

    # Zipper track (thin dark line on top of the rim).
    zz = rim_z + 0.065
    add_rounded(coll, root, "ZipF", (ox - 0.35, 0.05, 0.035), (0, -half_y + 0.03, zz), dark_zip, bevel=0.012)
    add_rounded(coll, root, "ZipB", (ox - 0.35, 0.05, 0.035), (0, half_y - 0.03, zz), dark_zip, bevel=0.012)
    add_rounded(coll, root, "ZipL", (0.05, oy - 0.35, 0.035), (-half_x + 0.03, 0, zz), dark_zip, bevel=0.012)
    add_rounded(coll, root, "ZipR", (0.05, oy - 0.35, 0.035), (half_x - 0.03, 0, zz), dark_zip, bevel=0.012)

    # Curved leather handle on the back-left side (-Y).
    for sx in (-1, 1):
        add_rounded(coll, root, f"HandleLug_{sx}", (0.16, 0.16, 0.15), (sx * 0.42, -half_y - 0.10, 0.50), leather, bevel=0.04)
    add_torus("HandleArc", 0.42, 0.06, (0.0, -half_y - 0.22, 0.50), leather, coll, root, rotation=(math.radians(90), 0.0, 0.0))
    add_rounded(coll, root, "HandleGrip", (0.46, 0.11, 0.10), (0.0, -half_y - 0.28, 0.50), leather, bevel=0.045)

    # Front brass latches on the right-front wall.
    for sy in (-1, 1):
        add_rounded(coll, root, f"Latch_{sy}", (0.10, 0.26, 0.20), (half_x + 0.035, sy * 0.55, 0.50), brass, bevel=0.04)
        add_rounded(coll, root, f"LatchBase_{sy}", (0.06, 0.32, 0.28), (half_x + 0.005, sy * 0.55, 0.50), tan, bevel=0.03)
    return 0.0


def build_b(coll, root):
    """B · 硬壳竖纹登机箱：浅奶油硬壳 + 金属框 + 伸缩拉杆 + 万向轮。"""
    shell = new_material("B_Shell", argb((0.90, 0.76, 0.50)), roughness=0.36, coat=0.45)
    shell_dark = new_material("B_ShellDark", argb((0.74, 0.59, 0.36)), roughness=0.42, coat=0.3)
    alu = new_material("B_Alu", argb((0.78, 0.80, 0.84)), roughness=0.22, metallic=0.85)
    dark_alu = new_material("B_AluDark", argb((0.38, 0.42, 0.47)), roughness=0.3, metallic=0.75)
    orange = new_material("B_Orange", argb((1.0, 0.32, 0.08)), roughness=0.34, coat=0.5)
    lining = new_material("B_Lining", argb((0.035, 0.20, 0.13)), roughness=0.86, sheen=0.3)
    lining_edge = new_material("B_LiningEdge", argb((0.055, 0.27, 0.18)), roughness=0.84)
    dot = new_material("B_Dot", argb((0.95, 0.80, 0.40)), roughness=0.38, emission=(0.9, 0.74, 0.36, 1.0), emission_strength=0.15)
    rubber = new_material("B_Rubber", argb((0.055, 0.06, 0.07)), roughness=0.65)

    ox, oy = 3.10, 2.82
    half_x, half_y = ox / 2, oy / 2
    base_h = 0.66
    add_rounded(coll, root, "ShellBase", (ox, oy, base_h), (0, 0, base_h / 2), shell_dark, bevel=0.20)

    # Hard-shell rim walls (slightly flared, rounded).
    wall_h = 0.36
    wall_t = 0.20
    z_wall = base_h + wall_h / 2 - 0.02
    add_rounded(coll, root, "ShellF", (ox, wall_t, wall_h), (0, -half_y + wall_t / 2, z_wall), shell, bevel=0.12)
    add_rounded(coll, root, "ShellB", (ox, wall_t, wall_h), (0, half_y - wall_t / 2, z_wall), shell, bevel=0.12)
    add_rounded(coll, root, "ShellL", (wall_t, oy - 0.02, wall_h), (-half_x + wall_t / 2, 0, z_wall), shell, bevel=0.12)
    add_rounded(coll, root, "ShellR", (wall_t, oy - 0.02, wall_h), (half_x - wall_t / 2, 0, z_wall), shell, bevel=0.12)

    # Vertical ribs on the two visible outer walls (+X and +Y).
    for i in range(5):
        off = -0.9 + i * 0.45
        add_rounded(coll, root, f"RibX_{i}", (0.07, 0.11, base_h + wall_h - 0.28), (half_x + 0.02, off, 0.44), shell, bevel=0.03)
        add_rounded(coll, root, f"RibY_{i}", (0.11, 0.07, base_h + wall_h - 0.28), (off * 0.92, half_y + 0.02, 0.44), shell, bevel=0.03)

    # Aluminum frame around the rim.
    rim_z = base_h + wall_h + 0.01
    add_rounded(coll, root, "FrameF", (ox + 0.04, 0.22, 0.12), (0, -half_y + 0.04, rim_z), alu, bevel=0.045)
    add_rounded(coll, root, "FrameB", (ox + 0.04, 0.22, 0.12), (0, half_y - 0.04, rim_z), alu, bevel=0.045)
    add_rounded(coll, root, "FrameL", (0.22, oy + 0.02, 0.12), (-half_x + 0.04, 0, rim_z), alu, bevel=0.045)
    add_rounded(coll, root, "FrameR", (0.22, oy + 0.02, 0.12), (half_x - 0.04, 0, rim_z), alu, bevel=0.045)

    # Metal corner caps.
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_rounded(coll, root, f"Cap_{sx}_{sy}", (0.32, 0.32, 0.30), (sx * (half_x - 0.14), sy * (half_y - 0.14), rim_z + 0.01), alu, bevel=0.09)

    inner_x = ox - 2 * wall_t - 0.05
    inner_y = oy - 2 * wall_t - 0.05
    floor_z = base_h + 0.02
    add_lining(coll, root, inner_x, inner_y, floor_z, lining, lining_edge, dot, cell=0.39)
    add_panels(coll, root, inner_x, inner_y, base_h + 0.04, wall_h - 0.08, lining_edge)

    # Interior divider strap (hard-shell compression belt).
    add_rounded(coll, root, "Belt", (inner_x - 0.1, 0.14, 0.05), (0, -0.55, floor_z + 0.08), new_material("B_Belt", argb((0.10, 0.10, 0.12)), roughness=0.6), bevel=0.02)
    add_rounded(coll, root, "BeltBuckle", (0.24, 0.22, 0.08), (0.35, -0.55, floor_z + 0.10), alu, bevel=0.03)

    # Telescopic handle behind the case (-Y): two chrome rods + orange grip.
    for sx in (-1, 1):
        add_cyl(f"TelescopeRod_{sx}", 0.045, 1.02, (sx * 0.36, -half_y + 0.22, 1.36), alu, coll, root, vertices=24, bevel=0.01)
        add_cyl(f"TelescopeBase_{sx}", 0.075, 0.10, (sx * 0.36, -half_y + 0.22, 0.87), dark_alu, coll, root, vertices=24, bevel=0.02)
    add_rounded(coll, root, "TelescopeGrip", (1.04, 0.17, 0.18), (0.0, -half_y + 0.22, 1.90), orange, bevel=0.08)
    add_rounded(coll, root, "TelescopeGripTop", (0.82, 0.08, 0.06), (0.0, -half_y + 0.22, 2.0), orange, bevel=0.025)

    # Spinner wheels at the four lower corners.
    for sx in (-1, 1):
        for sy in (-1, 1):
            wx = sx * (half_x - 0.18)
            wy = sy * (half_y - 0.20)
            add_rounded(coll, root, f"WheelMount_{sx}_{sy}", (0.26, 0.20, 0.14), (wx, wy, 0.20), dark_alu, bevel=0.05)
            add_cyl(f"Wheel_{sx}_{sy}", 0.17, 0.14, (wx, wy, 0.15), rubber, coll, root, axis="x", vertices=32, bevel=0.035)
            add_cyl(f"Hub_{sx}_{sy}", 0.085, 0.16, (wx, wy, 0.15), alu, coll, root, axis="x", vertices=24, bevel=0.02)
    return 0.0


def build_c(coll, root):
    """C · 复古黄铜皮箱：深棕皮箱 + 黄铜三角护角 + 皮带扣 + 弧形提手。"""
    leather = new_material("C_Leather", argb((0.50, 0.31, 0.15)), roughness=0.55, coat=0.18)
    leather_dark = new_material("C_LeatherDark", argb((0.30, 0.17, 0.08)), roughness=0.6, coat=0.1)
    leather_hi = new_material("C_LeatherHi", argb((0.62, 0.42, 0.22)), roughness=0.52, coat=0.2)
    brass = new_material("C_Brass", argb((0.86, 0.61, 0.22)), roughness=0.24, metallic=0.9)
    brass_dark = new_material("C_BrassDark", argb((0.55, 0.38, 0.12)), roughness=0.32, metallic=0.8)
    lining = new_material("C_Lining", argb((0.035, 0.20, 0.13)), roughness=0.86, sheen=0.3)
    lining_edge = new_material("C_LiningEdge", argb((0.055, 0.27, 0.18)), roughness=0.84)
    dot = new_material("C_Dot", argb((0.95, 0.78, 0.35)), roughness=0.38, emission=(0.9, 0.72, 0.35, 1.0), emission_strength=0.16)

    ox, oy = 3.30, 2.86
    half_x, half_y = ox / 2, oy / 2
    base_h = 0.52
    wall_h = 0.38
    wall_t = 0.22
    add_rounded(coll, root, "TrunkBase", (ox, oy, base_h), (0, 0, base_h / 2), leather_dark, bevel=0.10)
    z_wall = base_h + wall_h / 2
    add_rounded(coll, root, "TrunkF", (ox, wall_t, wall_h), (0, -half_y + wall_t / 2, z_wall), leather, bevel=0.07)
    add_rounded(coll, root, "TrunkB", (ox, wall_t, wall_h), (0, half_y - wall_t / 2, z_wall), leather, bevel=0.07)
    add_rounded(coll, root, "TrunkL", (wall_t, oy - 0.02, wall_h), (-half_x + wall_t / 2, 0, z_wall), leather, bevel=0.07)
    add_rounded(coll, root, "TrunkR", (wall_t, oy - 0.02, wall_h), (half_x - wall_t / 2, 0, z_wall), leather, bevel=0.07)

    # Dark leather rim binding.
    rim_z = base_h + wall_h + 0.025
    add_rounded(coll, root, "BindF", (ox + 0.05, 0.26, 0.09), (0, -half_y + 0.02, rim_z), leather_dark, bevel=0.035)
    add_rounded(coll, root, "BindB", (ox + 0.05, 0.26, 0.09), (0, half_y - 0.02, rim_z), leather_dark, bevel=0.035)
    add_rounded(coll, root, "BindL", (0.26, oy + 0.03, 0.09), (-half_x + 0.02, 0, rim_z), leather_dark, bevel=0.035)
    add_rounded(coll, root, "BindR", (0.26, oy + 0.03, 0.09), (half_x - 0.02, 0, rim_z), leather_dark, bevel=0.035)

    # Brass corner guards wrapping each corner.
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx = sx * (half_x - 0.06)
            cy = sy * (half_y - 0.06)
            add_rounded(coll, root, f"GuardTop_{sx}_{sy}", (0.44, 0.40, 0.13), (cx, cy, rim_z + 0.04), brass, bevel=0.05)
            add_rounded(coll, root, f"GuardSide_{sx}_{sy}", (0.16, 0.40, 0.52), (sx * (half_x + 0.015), cy, 0.42), brass, bevel=0.05)
            add_rounded(coll, root, f"GuardSideY_{sx}_{sy}", (0.40, 0.16, 0.52), (cx, sy * (half_y + 0.015), 0.42), brass, bevel=0.05)
            add_sphere(f"GuardStud_{sx}_{sy}", 0.055, (sx * (half_x + 0.095), cy, 0.58), brass_dark, coll, root)

    # Two leather straps across the rim on the left/right sides with brass buckles.
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_rounded(coll, root, f"Strap_{sx}_{sy}", (0.22, 0.62, 0.055), (sx * 0.86, sy * (half_y - 0.26), rim_z + 0.06), leather_hi, bevel=0.02)
            add_rounded(coll, root, f"Buckle_{sx}_{sy}", (0.27, 0.16, 0.06), (sx * 0.86, sy * (half_y - 0.46), rim_z + 0.085), brass, bevel=0.02)
            add_rounded(coll, root, f"BuckleHole_{sx}_{sy}", (0.15, 0.07, 0.035), (sx * 0.86, sy * (half_y - 0.46), rim_z + 0.105), leather_dark, bevel=0.012)

    inner_x = ox - 2 * wall_t - 0.04
    inner_y = oy - 2 * wall_t - 0.04
    floor_z = base_h + 0.04
    add_lining(coll, root, inner_x, inner_y, floor_z, lining, lining_edge, dot, cell=0.39)
    add_panels(coll, root, inner_x, inner_y, base_h + 0.06, wall_h - 0.10, lining_edge)

    # Curved leather handle on -Y side with brass lugs.
    for sx in (-1, 1):
        add_rounded(coll, root, f"HandleLug_{sx}", (0.17, 0.18, 0.17), (sx * 0.44, -half_y - 0.09, 0.56), brass, bevel=0.045)
    add_torus("HandleArc", 0.44, 0.07, (0.0, -half_y - 0.24, 0.56), leather_dark, coll, root, rotation=(math.radians(90), 0.0, 0.0))
    add_rounded(coll, root, "HandleGrip", (0.50, 0.13, 0.12), (0.0, -half_y - 0.30, 0.56), leather_dark, bevel=0.05)

    # Latches on the right (+X) wall.
    for sy in (-1, 1):
        add_rounded(coll, root, f"Latch_{sy}", (0.11, 0.28, 0.24), (half_x + 0.025, sy * 0.62, 0.52), brass, bevel=0.04)
        add_rounded(coll, root, f"LatchPlate_{sy}", (0.05, 0.38, 0.34), (half_x + 0.005, sy * 0.62, 0.52), brass_dark, bevel=0.03)
    return 0.0


def build_d(coll, root):
    """D · 橙边圆润轻旅箱：奶油圆角软壳 + 橙色包边与提手 + 深绿内衬。"""
    cream = new_material("D_Cream", argb((0.93, 0.82, 0.62)), roughness=0.46, coat=0.28)
    cream_dark = new_material("D_CreamDark", argb((0.78, 0.63, 0.40)), roughness=0.52, coat=0.2)
    orange = new_material("D_Orange", argb((1.0, 0.33, 0.08)), roughness=0.36, coat=0.45)
    orange_dark = new_material("D_OrangeDark", argb((0.78, 0.22, 0.04)), roughness=0.42, coat=0.35)
    yellow = new_material("D_Yellow", argb((1.0, 0.72, 0.16)), roughness=0.3, metallic=0.6)
    lining = new_material("D_Lining", argb((0.035, 0.20, 0.13)), roughness=0.86, sheen=0.3)
    lining_edge = new_material("D_LiningEdge", argb((0.055, 0.27, 0.18)), roughness=0.84)
    dot = new_material("D_Dot", argb((0.98, 0.90, 0.70)), roughness=0.4, emission=(0.9, 0.8, 0.55, 1.0), emission_strength=0.12)
    zip_mat = new_material("D_Zip", argb((0.16, 0.13, 0.10)), roughness=0.5, metallic=0.2)

    ox, oy = 3.16, 2.94
    half_x, half_y = ox / 2, oy / 2
    base_h = 0.42
    wall_h = 0.36
    wall_t = 0.24
    add_rounded(coll, root, "Base", (ox, oy, base_h), (0, 0, base_h / 2), cream, bevel=0.22)
    z_wall = base_h + wall_h / 2
    add_rounded(coll, root, "RimF", (ox, wall_t, wall_h), (0, -half_y + wall_t / 2, z_wall), orange, bevel=0.13)
    add_rounded(coll, root, "RimB", (ox, wall_t, wall_h), (0, half_y - wall_t / 2, z_wall), orange, bevel=0.13)
    add_rounded(coll, root, "RimL", (wall_t, oy - 0.02, wall_h), (-half_x + wall_t / 2, 0, z_wall), orange, bevel=0.13)
    add_rounded(coll, root, "RimR", (wall_t, oy - 0.02, wall_h), (half_x - wall_t / 2, 0, z_wall), orange, bevel=0.13)

    # Rounded orange corner bumps + small yellow studs.
    rim_z = base_h + wall_h + 0.02
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_sphere(f"Corner_{sx}_{sy}", 0.20, (sx * (half_x - 0.13), sy * (half_y - 0.13), 0.56), orange, coll, root, scale=(0.9, 0.9, 0.95))
            add_cyl(f"Stud_{sx}_{sy}", 0.055, 0.05, (sx * (half_x - 0.14), sy * (half_y - 0.14), 0.75), yellow, coll, root, vertices=24, bevel=0.015)

    # Thin cream piping channel + dark zipper line on the rim.
    add_rounded(coll, root, "PipeF", (ox - 0.5, 0.05, 0.04), (0, -half_y + 0.10, rim_z + 0.02), cream, bevel=0.014)
    add_rounded(coll, root, "PipeB", (ox - 0.5, 0.05, 0.04), (0, half_y - 0.10, rim_z + 0.02), cream, bevel=0.014)
    add_rounded(coll, root, "ZipF", (ox - 0.62, 0.045, 0.035), (0, -half_y + 0.03, rim_z + 0.06), zip_mat, bevel=0.012)
    add_rounded(coll, root, "ZipB", (ox - 0.62, 0.045, 0.035), (0, half_y - 0.03, rim_z + 0.06), zip_mat, bevel=0.012)
    add_rounded(coll, root, "ZipL", (0.045, oy - 0.62, 0.035), (-half_x + 0.03, 0, rim_z + 0.06), zip_mat, bevel=0.012)
    add_rounded(coll, root, "ZipR", (0.045, oy - 0.62, 0.035), (half_x - 0.03, 0, rim_z + 0.06), zip_mat, bevel=0.012)

    inner_x = ox - 2 * wall_t - 0.05
    inner_y = oy - 2 * wall_t - 0.05
    floor_z = base_h + 0.03
    add_lining(coll, root, inner_x, inner_y, floor_z, lining, lining_edge, dot, cell=0.39)
    add_panels(coll, root, inner_x, inner_y, base_h + 0.05, wall_h - 0.10, lining_edge)

    # Soft orange handle on -Y side with yellow lugs.
    for sx in (-1, 1):
        add_rounded(coll, root, f"HandleLug_{sx}", (0.17, 0.17, 0.16), (sx * 0.42, -half_y - 0.11, 0.56), yellow, bevel=0.05)
    add_torus("HandleArc", 0.42, 0.07, (0.0, -half_y - 0.25, 0.56), orange_dark, coll, root, rotation=(math.radians(90), 0.0, 0.0))
    add_rounded(coll, root, "HandleGrip", (0.50, 0.12, 0.13), (0.0, -half_y - 0.30, 0.56), orange, bevel=0.055)

    # Front leather band with yellow buckle on rim top.
    for sx in (-1, 1):
        add_rounded(coll, root, f"Strap_{sx}", (0.22, 0.50, 0.055), (sx * 0.86, -half_y + 0.08, rim_z + 0.07), cream_dark, bevel=0.02)
        add_rounded(coll, root, f"Buckle_{sx}", (0.26, 0.14, 0.06), (sx * 0.86, -half_y - 0.05, rim_z + 0.095), yellow, bevel=0.02)
    return 0.0


BUILDERS = {"a": build_a, "b": build_b, "c": build_c, "d": build_d}


def frame_subject(coll, root, scene, fraction=0.84):
    bpy.context.view_layer.update()
    cam_inv = scene.camera.matrix_world.inverted()
    xs, ys = [], []
    for obj in coll.objects:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            point = cam_inv @ (obj.matrix_world @ Vector(corner))
            xs.append(point.x)
            ys.append(point.y)
    if not xs:
        return
    width, height = max(xs) - min(xs), max(ys) - min(ys)
    cx, cy = (min(xs) + max(xs)) / 2.0, (min(ys) + max(ys)) / 2.0
    view_w = max(RES_W, RES_H) / PIXELS_PER_UNIT_2X
    view_h = view_w * RES_H / RES_W
    scale = min((view_w * fraction) / width, (view_h * fraction) / height)
    basis = scene.camera.matrix_world.to_3x3()
    right = basis @ Vector((1.0, 0.0, 0.0))
    up = basis @ Vector((0.0, 1.0, 0.0))
    root.scale = (scale, scale, scale)
    root.location = right * (-cx * scale) + up * (-cy * scale)
    bpy.context.view_layer.update()


def main():
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", default="")
    args = parser.parse_args(argv)
    keys = [k.strip() for k in args.only.split(",") if k.strip()] or list(BUILDERS.keys())
    unknown = [k for k in keys if k not in BUILDERS]
    if unknown:
        raise SystemExit(f"unknown suitcase studies: {unknown}")

    open_studio()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 72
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
        BUILDERS[key](coll, root)
        frame_subject(coll, root, scene)
        out_path = OUT_DIR / f"storage_suitcase_study_{key}@2x.png"
        scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)
        print(f"[suitcase-study] rendered {key} -> {out_path}")
        for obj in list(coll.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.collections.remove(coll)


if __name__ == "__main__":
    main()
