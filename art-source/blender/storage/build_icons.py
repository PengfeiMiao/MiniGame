#!/usr/bin/env python3
"""Render the 18 storage item badge icons from simple stylized 3D props.

Usage (Blender 4.5):
    blender -b -P art-source/blender/storage/build_icons.py -- [--only cup,book]

Outputs (2x source, 256x256 RGBA transparent):
    art-source/renders/storage/icons/storage_icon_<key>@2x.png

The camera icon reuses the existing camera pilot render; the other 17 are
built here from primitives and share the locked studio camera/lights.
All icons are auto-framed to 74% of the 256px frame so they read evenly on
the in-game item badges (runtime atlas: storage_atlas_icons_01.png).
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_pilot import (  # noqa: E402
    ROOT,
    add_box,
    add_cyl,
    add_sphere,
    add_torus,
    build_camera,
    link_to_subject,
    make_subject,
    new_material,
    open_studio,
)

RES = 256
PIXELS_PER_UNIT_2X = (108.0 / math.sqrt(2.0)) * 2.0
OUT_DIR = ROOT / "art-source/renders/storage/icons"


def argb(rgb: tuple[float, float, float]) -> tuple[float, float, float, float]:
    return (rgb[0], rgb[1], rgb[2], 1.0)


def add_cone(name, r1, r2, depth, loc, mat, coll, root, vertices=32, rotation=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.data.materials.append(mat)
    link_to_subject(obj, coll, root)
    return obj


def build_cup(coll, root):
    body = new_material("Cup_Body", argb((0.95, 0.36, 0.12)), roughness=0.38, coat=0.45)
    cream = new_material("Cup_Cream", argb((0.96, 0.92, 0.82)), roughness=0.42, coat=0.3)
    coffee = new_material("Cup_Coffee", argb((0.12, 0.06, 0.03)), roughness=0.25, coat=0.6)
    add_cyl("Cup", 0.42, 0.68, (0.0, 0.0, 0.0), body, coll, root, vertices=48, bevel=0.06)
    add_cyl("CupCoffee", 0.35, 0.03, (0.0, 0.0, 0.335), coffee, coll, root, vertices=40, bevel=0.01)
    add_torus("CupRim", 0.41, 0.05, (0.0, 0.0, 0.34), cream, coll, root)
    add_torus("CupHandle", 0.25, 0.07, (0.47, 0.0, 0.0), body, coll, root, rotation=(math.radians(90), 0.0, 0.0))
    add_cyl("CupBand", 0.428, 0.13, (0.0, 0.0, -0.06), cream, coll, root, vertices=48, bevel=0.015)


def build_book(coll, root):
    cover = new_material("Book_Cover", argb((0.13, 0.52, 0.82)), roughness=0.42, coat=0.35)
    dark = new_material("Book_Spine", argb((0.07, 0.32, 0.55)), roughness=0.5, coat=0.2)
    pages = new_material("Book_Pages", argb((0.96, 0.92, 0.8)), roughness=0.75)
    ribbon = new_material("Book_Ribbon", argb((0.98, 0.3, 0.12)), roughness=0.45, coat=0.2)
    rot = (0.0, 0.0, math.radians(-16))
    add_box("BookPages", (0.9, 0.68, 0.16), (0.02, 0.0, 0.0), pages, coll, root, bevel=0.04, rotation=rot)
    add_box("BookCoverTop", (1.0, 0.76, 0.06), (0.0, 0.0, 0.12), cover, coll, root, bevel=0.035, rotation=rot)
    add_box("BookCoverBottom", (1.0, 0.76, 0.06), (0.0, 0.0, -0.12), dark, coll, root, bevel=0.035, rotation=rot)
    add_box("BookSpine", (0.14, 0.78, 0.3), (-0.48, 0.0, 0.0), dark, coll, root, bevel=0.05, rotation=rot)
    add_box("BookLabel", (0.36, 0.25, 0.025), (0.12, 0.06, 0.16), pages, coll, root, bevel=0.02, rotation=rot)
    add_box("BookRibbon", (0.1, 0.32, 0.03), (0.24, -0.44, 0.04), ribbon, coll, root, bevel=0.01, rotation=rot)


def build_shoe(coll, root):
    sole = new_material("Shoe_Sole", argb((0.95, 0.93, 0.88)), roughness=0.6)
    upper = new_material("Shoe_Upper", argb((1.0, 0.4, 0.1)), roughness=0.5, coat=0.2)
    teal = new_material("Shoe_Teal", argb((0.12, 0.5, 0.55)), roughness=0.45, coat=0.25)
    lace = new_material("Shoe_Lace", argb((0.97, 0.95, 0.9)), roughness=0.7)
    rot = (0.0, 0.0, math.radians(14))
    add_box("ShoeSole", (1.26, 0.48, 0.15), (0.0, 0.0, -0.36), sole, coll, root, bevel=0.07, rotation=rot)
    add_box("ShoeToe", (0.64, 0.46, 0.34), (0.3, 0.0, -0.14), upper, coll, root, bevel=0.17, rotation=rot)
    add_box("ShoeHeel", (0.48, 0.46, 0.52), (-0.3, 0.0, -0.03), upper, coll, root, bevel=0.16, rotation=rot)
    add_box("ShoeCollar", (0.34, 0.36, 0.18), (-0.3, 0.0, 0.25), teal, coll, root, bevel=0.08, rotation=rot)
    add_box("ShoeStripe", (0.55, 0.49, 0.09), (-0.02, 0.0, -0.2), teal, coll, root, bevel=0.03, rotation=rot)
    for i in range(3):
        add_box(f"ShoeLace{i}", (0.08, 0.36, 0.055), (-0.02 + i * 0.14, 0.0, 0.06 - i * 0.035), lace, coll, root, bevel=0.02, rotation=rot)


def build_towel(coll, root):
    pink = new_material("Towel_Pink", argb((0.92, 0.36, 0.55)), roughness=0.85, sheen=0.4)
    cream = new_material("Towel_Cream", argb((0.96, 0.9, 0.8)), roughness=0.85, sheen=0.3)
    dark = new_material("Towel_Dark", argb((0.68, 0.2, 0.36)), roughness=0.85)
    add_cyl("TowelRoll", 0.39, 0.88, (0.0, 0.0, 0.0), pink, coll, root, axis="x", bevel=0.09, vertices=48)
    add_cyl("TowelBand", 0.4, 0.15, (-0.12, 0.0, 0.0), cream, coll, root, axis="x", bevel=0.025, vertices=48)
    add_cyl("TowelEnd", 0.31, 0.035, (0.455, 0.0, 0.0), cream, coll, root, axis="x", bevel=0.02)
    add_torus("TowelSwirlA", 0.22, 0.035, (0.47, 0.0, 0.0), dark, coll, root, rotation=(0.0, math.radians(90), 0.0))
    add_torus("TowelSwirlB", 0.11, 0.03, (0.485, 0.0, 0.0), pink, coll, root, rotation=(0.0, math.radians(90), 0.0))


def build_earphone(coll, root):
    band = new_material("Ear_Band", argb((0.1, 0.13, 0.2)), roughness=0.35, coat=0.35)
    orange = new_material("Ear_Cup", argb((1.0, 0.45, 0.12)), roughness=0.38, coat=0.4)
    cream = new_material("Ear_Pad", argb((0.95, 0.9, 0.82)), roughness=0.7)
    add_torus("EarBand", 0.48, 0.075, (0.0, 0.0, 0.16), band, coll, root, rotation=(math.radians(90), 0.0, 0.0))
    for side, label in ((-1, "L"), (1, "R")):
        add_cyl(f"EarCup{label}", 0.25, 0.24, (side * 0.48, 0.0, -0.26), orange, coll, root, axis="x", bevel=0.08, vertices=40)
        add_cyl(f"EarPad{label}", 0.17, 0.06, (side * 0.35, 0.0, -0.26), cream, coll, root, axis="x", bevel=0.025, vertices=32)
        add_cyl(f"EarCap{label}", 0.1, 0.05, (side * 0.61, 0.0, -0.26), band, coll, root, axis="x", bevel=0.02, vertices=24)


def build_sunglasses(coll, root):
    frame = new_material("Glasses_Frame", argb((0.98, 0.48, 0.12)), roughness=0.3, coat=0.5)
    lens = new_material("Glasses_Lens", argb((0.03, 0.07, 0.16)), roughness=0.06, metallic=0.35, coat=0.85)
    rot = (0.0, 0.0, math.radians(10))
    for side, label in ((-1, "L"), (1, "R")):
        add_cyl(f"GlassesLens{label}", 0.26, 0.09, (0.06, side * 0.3, 0.06), lens, coll, root, axis="x", bevel=0.03, vertices=40)
        add_torus(f"GlassesRim{label}", 0.28, 0.06, (0.07, side * 0.3, 0.06), frame, coll, root, rotation=(0.0, math.radians(90), 0.0))
        add_box(f"GlassesArm{label}", (0.62, 0.07, 0.08), (-0.26, side * 0.56, 0.1), frame, coll, root, bevel=0.025, rotation=rot)
    add_box("GlassesBridge", (0.12, 0.2, 0.08), (0.07, 0.0, 0.12), frame, coll, root, bevel=0.035)


def build_hairdryer(coll, root):
    body = new_material("Dryer_Body", argb((0.18, 0.62, 0.66)), roughness=0.36, coat=0.45)
    accent = new_material("Dryer_Accent", argb((1.0, 0.38, 0.12)), roughness=0.35, coat=0.5)
    dark = new_material("Dryer_Dark", argb((0.09, 0.11, 0.15)), roughness=0.45, coat=0.25)
    add_cyl("DryerBody", 0.3, 0.72, (0.0, 0.0, 0.1), body, coll, root, axis="x", bevel=0.09, vertices=44)
    add_cyl("DryerNozzle", 0.21, 0.26, (0.48, 0.0, 0.1), dark, coll, root, axis="x", bevel=0.045, vertices=36)
    add_torus("DryerNozzleRim", 0.22, 0.045, (0.61, 0.0, 0.1), accent, coll, root, rotation=(0.0, math.radians(90), 0.0))
    add_torus("DryerBackRing", 0.26, 0.045, (-0.38, 0.0, 0.1), accent, coll, root, rotation=(0.0, math.radians(90), 0.0))
    add_box("DryerHandle", (0.22, 0.22, 0.62), (-0.16, 0.0, -0.34), body, coll, root, bevel=0.09, rotation=(0.0, math.radians(-12), 0.0))
    add_box("DryerSwitch", (0.14, 0.07, 0.14), (0.04, -0.13, -0.08), accent, coll, root, bevel=0.025)


def build_bottle(coll, root):
    blue = new_material("Bottle_Blue", argb((0.16, 0.58, 0.86)), roughness=0.22, coat=0.6)
    dark = new_material("Bottle_Dark", argb((0.07, 0.32, 0.55)), roughness=0.3, coat=0.4)
    cream = new_material("Bottle_Label", argb((0.96, 0.92, 0.82)), roughness=0.5)
    orange = new_material("Bottle_Accent", argb((1.0, 0.42, 0.12)), roughness=0.32, coat=0.5)
    add_cyl("BottleBody", 0.27, 0.84, (0.0, 0.0, -0.08), blue, coll, root, bevel=0.09, vertices=44)
    add_sphere("BottleShoulder", 0.26, (0.0, 0.0, 0.34), blue, coll, root, scale=(1.0, 1.0, 0.62))
    add_cyl("BottleNeck", 0.12, 0.14, (0.0, 0.0, 0.48), dark, coll, root, bevel=0.03, vertices=28)
    add_cyl("BottleCap", 0.16, 0.15, (0.0, 0.0, 0.6), orange, coll, root, bevel=0.045, vertices=32)
    add_cyl("BottleLabel", 0.276, 0.32, (0.0, 0.0, -0.1), cream, coll, root, bevel=0.015, vertices=44)
    add_cyl("BottleStripe", 0.28, 0.08, (0.0, 0.0, -0.1), orange, coll, root, bevel=0.01, vertices=44)
    add_torus("BottleLoop", 0.14, 0.038, (0.22, 0.0, 0.57), orange, coll, root, rotation=(0.0, math.radians(90), 0.0))


def build_charger(coll, root):
    shell = new_material("Charger_Shell", argb((0.94, 0.9, 0.82)), roughness=0.4, coat=0.35)
    orange = new_material("Charger_Orange", argb((1.0, 0.42, 0.12)), roughness=0.35, coat=0.45)
    dark = new_material("Charger_Dark", argb((0.1, 0.12, 0.16)), roughness=0.45, coat=0.2)
    metal = new_material("Charger_Metal", argb((0.8, 0.82, 0.86)), roughness=0.22, metallic=0.9)
    add_box("ChargerBody", (0.74, 0.68, 0.66), (0.0, 0.0, 0.0), shell, coll, root, bevel=0.13)
    add_box("ChargerBand", (0.76, 0.2, 0.68), (0.0, 0.0, 0.02), orange, coll, root, bevel=0.06)
    for side, label in ((-1, "L"), (1, "R")):
        add_box(f"ChargerProng{label}", (0.28, 0.08, 0.055), (0.48, side * 0.17, 0.12), metal, coll, root, bevel=0.015)
    add_cyl("ChargerPort", 0.11, 0.09, (0.37, 0.0, -0.18), dark, coll, root, axis="x", bevel=0.025, vertices=24)
    add_torus("ChargerCable", 0.31, 0.05, (0.1, -0.36, -0.26), dark, coll, root, rotation=(math.radians(90), 0.0, 0.0))


def build_socks(coll, root):
    yellow = new_material("Socks_Yellow", argb((0.97, 0.74, 0.2)), roughness=0.8, sheen=0.35)
    blue = new_material("Socks_Blue", argb((0.2, 0.58, 0.86)), roughness=0.8, sheen=0.35)
    cream = new_material("Socks_Cream", argb((0.96, 0.92, 0.84)), roughness=0.85)
    orange = new_material("Socks_Heel", argb((1.0, 0.42, 0.12)), roughness=0.8)
    rot = (0.0, 0.0, math.radians(22))

    def one(prefix, color, dx, dy):
        add_box(f"{prefix}Leg", (0.3, 0.34, 0.62), (dx, dy, 0.08), color, coll, root, bevel=0.12, rotation=rot)
        add_box(f"{prefix}Foot", (0.56, 0.34, 0.27), (dx + 0.14, dy, -0.27), color, coll, root, bevel=0.12, rotation=rot)
        add_box(f"{prefix}Cuff", (0.33, 0.37, 0.13), (dx - 0.02, dy, 0.37), cream, coll, root, bevel=0.05, rotation=rot)
        add_sphere(f"{prefix}Heel", 0.16, (dx - 0.1, dy, -0.22), orange, coll, root, scale=(0.7, 1.0, 0.9))

    one("SockA", yellow, 0.02, 0.22)
    one("SockB", blue, -0.14, -0.24)


def build_umbrella(coll, root):
    purple = new_material("Umbrella_Canopy", argb((0.56, 0.38, 0.9)), roughness=0.45, coat=0.3)
    dark = new_material("Umbrella_Dark", argb((0.3, 0.18, 0.6)), roughness=0.5)
    metal = new_material("Umbrella_Shaft", argb((0.78, 0.8, 0.84)), roughness=0.25, metallic=0.85)
    wood = new_material("Umbrella_Handle", argb((0.62, 0.36, 0.16)), roughness=0.55, coat=0.2)
    add_cone("UmbrellaCanopy", 0.34, 0.06, 0.82, (0.0, 0.0, 0.16), purple, coll, root, vertices=36)
    add_sphere("UmbrellaTip", 0.055, (0.0, 0.0, 0.6), metal, coll, root)
    add_torus("UmbrellaFold", 0.33, 0.045, (0.0, 0.0, -0.24), dark, coll, root)
    add_cyl("UmbrellaShaft", 0.035, 0.92, (0.0, 0.0, -0.2), metal, coll, root, vertices=20, bevel=0.01)
    add_torus("UmbrellaHandle", 0.12, 0.045, (0.1, 0.0, -0.62), wood, coll, root, rotation=(math.radians(90), 0.0, 0.0))


def build_hat(coll, root):
    straw = new_material("Hat_Straw", argb((0.93, 0.78, 0.45)), roughness=0.65)
    band = new_material("Hat_Band", argb((0.9, 0.3, 0.2)), roughness=0.45, coat=0.2)
    add_cyl("HatBrim", 0.64, 0.08, (0.0, 0.0, -0.2), straw, coll, root, bevel=0.06, vertices=48)
    add_cyl("HatCrown", 0.37, 0.36, (0.0, 0.0, 0.02), straw, coll, root, bevel=0.11, vertices=48)
    add_torus("HatBand", 0.37, 0.065, (0.0, 0.0, -0.08), band, coll, root)
    add_sphere("HatButton", 0.07, (0.0, 0.0, 0.22), band, coll, root)
    add_box("HatRibbon", (0.14, 0.52, 0.05), (0.42, 0.34, -0.1), band, coll, root, bevel=0.03, rotation=(0.0, 0.0, math.radians(-40)))


def build_scarf(coll, root):
    red = new_material("Scarf_Red", argb((0.9, 0.28, 0.3)), roughness=0.82, sheen=0.4)
    cream = new_material("Scarf_Cream", argb((0.96, 0.9, 0.8)), roughness=0.85)
    orange = new_material("Scarf_Orange", argb((1.0, 0.55, 0.16)), roughness=0.82)
    add_torus("ScarfLoopA", 0.36, 0.15, (0.0, 0.0, 0.12), red, coll, root, rotation=(math.radians(18), 0.0, 0.0))
    add_torus("ScarfLoopB", 0.24, 0.12, (0.04, 0.04, 0.32), orange, coll, root, rotation=(math.radians(34), math.radians(12), 0.0))
    add_box("ScarfTailA", (0.26, 0.13, 0.62), (0.17, 0.1, -0.32), red, coll, root, bevel=0.07, rotation=(0.0, math.radians(10), 0.0))
    add_box("ScarfTailB", (0.24, 0.13, 0.54), (-0.12, -0.02, -0.28), cream, coll, root, bevel=0.07, rotation=(0.0, math.radians(-11), 0.0))
    for i in range(3):
        add_box(f"ScarfFringe{i}", (0.055, 0.1, 0.2), (0.02 + i * 0.11, 0.12, -0.63), cream, coll, root, bevel=0.025, rotation=(0.0, math.radians(10), 0.0))


def build_razor(coll, root):
    handle = new_material("Razor_Handle", argb((0.12, 0.62, 0.62)), roughness=0.34, coat=0.45)
    metal = new_material("Razor_Metal", argb((0.82, 0.84, 0.88)), roughness=0.2, metallic=0.9)
    accent = new_material("Razor_Accent", argb((1.0, 0.42, 0.12)), roughness=0.3, coat=0.4)
    dark = new_material("Razor_Dark", argb((0.1, 0.12, 0.16)), roughness=0.4)
    rot = (0.0, math.radians(-12), 0.0)
    add_cyl("RazorHandle", 0.14, 0.66, (-0.14, 0.0, -0.2), handle, coll, root, bevel=0.06, vertices=36)
    add_box("RazorNeck", (0.17, 0.15, 0.24), (-0.02, 0.0, 0.19), dark, coll, root, bevel=0.055)
    add_box("RazorHead", (0.66, 0.25, 0.17), (0.13, 0.0, 0.4), metal, coll, root, bevel=0.07, rotation=rot)
    for i in range(3):
        add_box(f"RazorBlade{i}", (0.62, 0.055, 0.035), (0.15, -0.01, 0.46 - i * 0.055), accent, coll, root, bevel=0.012, rotation=rot)


def build_brush(coll, root):
    wood = new_material("Brush_Wood", argb((0.64, 0.38, 0.18)), roughness=0.6, coat=0.2)
    pad = new_material("Brush_Pad", argb((0.15, 0.2, 0.28)), roughness=0.75)
    bristle = new_material("Brush_Bristle", argb((0.95, 0.9, 0.78)), roughness=0.7)
    add_box("BrushHandle", (0.2, 0.13, 0.56), (-0.16, 0.0, -0.36), wood, coll, root, bevel=0.08)
    add_sphere("BrushHead", 0.3, (0.06, 0.0, 0.18), wood, coll, root, scale=(0.95, 0.55, 1.3))
    add_sphere("BrushPad", 0.25, (0.12, 0.02, 0.24), pad, coll, root, scale=(0.82, 0.38, 1.15))
    for row in range(4):
        for col in range(3):
            add_sphere(f"BrushBristle{row}_{col}", 0.045, (-0.02 + col * 0.1, 0.11, 0.04 + row * 0.12), bristle, coll, root)


def build_wallet(coll, root):
    leather = new_material("Wallet_Leather", argb((0.62, 0.34, 0.16)), roughness=0.58, coat=0.2)
    dark = new_material("Wallet_Flap", argb((0.48, 0.25, 0.11)), roughness=0.58, coat=0.2)
    gold = new_material("Wallet_Snap", argb((0.9, 0.68, 0.25)), roughness=0.25, metallic=0.9)
    card = new_material("Wallet_Card", argb((0.22, 0.62, 0.86)), roughness=0.4, coat=0.3)
    add_box("WalletBody", (0.94, 0.72, 0.24), (0.0, 0.0, 0.0), leather, coll, root, bevel=0.11)
    add_box("WalletFlap", (0.96, 0.44, 0.11), (0.02, -0.12, 0.16), dark, coll, root, bevel=0.07)
    add_cyl("WalletSnap", 0.095, 0.06, (0.16, -0.14, 0.23), gold, coll, root, bevel=0.025, vertices=32)
    add_box("WalletCard", (0.46, 0.03, 0.3), (0.14, 0.36, 0.16), card, coll, root, bevel=0.02, rotation=(math.radians(8), 0.0, math.radians(-8)))
    add_box("WalletStitch", (0.8, 0.74, 0.03), (0.0, 0.0, -0.12), dark, coll, root, bevel=0.02)


def build_snack(coll, root):
    bag = new_material("Snack_Bag", argb((0.98, 0.68, 0.14)), roughness=0.42, coat=0.35)
    crimp = new_material("Snack_Crimp", argb((0.85, 0.42, 0.08)), roughness=0.55)
    cream = new_material("Snack_Label", argb((0.97, 0.93, 0.82)), roughness=0.45)
    red = new_material("Snack_Dot", argb((0.88, 0.22, 0.16)), roughness=0.4)
    green = new_material("Snack_Green", argb((0.3, 0.62, 0.3)), roughness=0.45)
    add_sphere("SnackBag", 0.56, (0.0, 0.0, 0.0), bag, coll, root, scale=(0.95, 0.42, 1.02))
    add_box("SnackCrimpTop", (0.72, 0.18, 0.11), (0.0, 0.0, 0.56), crimp, coll, root, bevel=0.045)
    add_box("SnackCrimpBottom", (0.72, 0.18, 0.11), (0.0, 0.0, -0.56), crimp, coll, root, bevel=0.045)
    add_sphere("SnackLabel", 0.3, (0.02, 0.22, 0.02), cream, coll, root, scale=(0.95, 0.2, 0.72))
    add_sphere("SnackDot", 0.1, (0.02, 0.29, 0.02), red, coll, root, scale=(1.0, 0.25, 1.0))
    add_sphere("SnackLeaf", 0.1, (-0.14, 0.28, 0.14), green, coll, root, scale=(1.0, 0.22, 0.45))


BUILDERS = {
    "cup": build_cup,
    "book": build_book,
    "shoe": build_shoe,
    "towel": build_towel,
    "earphone": build_earphone,
    "sunglasses": build_sunglasses,
    "hairdryer": build_hairdryer,
    "bottle": build_bottle,
    "charger": build_charger,
    "socks": build_socks,
    "umbrella": build_umbrella,
    "hat": build_hat,
    "scarf": build_scarf,
    "razor": build_razor,
    "brush": build_brush,
    "wallet": build_wallet,
    "snack": build_snack,
    "camera": build_camera,
}

YAWS = (0, 90, 180, 270)


def local_vertical_axis(coll, root):
    """Horizontal centre (cx, cy) of the prop in root-local space: the turntable axis."""
    xs: list[float] = []
    ys: list[float] = []
    for obj in coll.objects:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            p = obj.matrix_local @ Vector(corner)
            xs.append(p.x)
            ys.append(p.y)
    return ((min(xs) + max(xs)) / 2.0, (min(ys) + max(ys)) / 2.0)


def rotate_about_vertical(coll, center, degrees):
    """Rotate every mesh around the vertical line through `center` (3D yaw, model stays upright)."""
    cx, cy = center
    rot = (
        Matrix.Translation((cx, cy, 0.0))
        @ Matrix.Rotation(math.radians(degrees), 4, "Z")
        @ Matrix.Translation((-cx, -cy, 0.0))
    )
    for obj in coll.objects:
        if obj.type == "MESH":
            obj.matrix_local = rot @ obj.matrix_local
    bpy.context.view_layer.update()


def frame_subject(coll, root, scene, fraction=0.74):
    bpy.context.view_layer.update()
    cam_inv = scene.camera.matrix_world.inverted()
    xs: list[float] = []
    ys: list[float] = []
    for obj in coll.objects:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            point = cam_inv @ (obj.matrix_world @ Vector(corner))
            xs.append(point.x)
            ys.append(point.y)
    width = max(xs) - min(xs)
    height = max(ys) - min(ys)
    cx = (min(xs) + max(xs)) / 2.0
    cy = (min(ys) + max(ys)) / 2.0
    view_units = RES / PIXELS_PER_UNIT_2X
    scale = (view_units * fraction) / max(width, height)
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
        raise SystemExit(f"unknown icon builders: {unknown}")

    open_studio()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    scene.cycles.device = "CPU"
    scene.render.resolution_x = RES
    scene.render.resolution_y = RES
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    cam = scene.camera
    if cam is None or cam.data.type != "ORTHO":
        raise RuntimeError("studio camera must be ORTHO")
    cam.data.sensor_fit = "AUTO"
    cam.data.ortho_scale = RES / PIXELS_PER_UNIT_2X

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    cam_inv = scene.camera.matrix_world.inverted()
    basis = scene.camera.matrix_world.to_3x3()
    right = basis @ Vector((1.0, 0.0, 0.0))
    up = basis @ Vector((0.0, 1.0, 0.0))
    view_units = RES / PIXELS_PER_UNIT_2X

    def pose_yaw(coll, originals, center, yaw):
        for obj in coll.objects:
            if obj.type == "MESH" and obj.name in originals:
                obj.matrix_local = originals[obj.name].copy()
        if yaw != 0:
            rotate_about_vertical(coll, center, yaw)
        bpy.context.view_layer.update()

    def camera_extent(coll):
        xs: list[float] = []
        ys: list[float] = []
        for obj in coll.objects:
            if obj.type != "MESH":
                continue
            for corner in obj.bound_box:
                point = cam_inv @ (obj.matrix_world @ Vector(corner))
                xs.append(point.x)
                ys.append(point.y)
        return max(xs) - min(xs), max(ys) - min(ys)

    for key in keys:
        coll, root = make_subject()
        BUILDERS[key](coll, root)
        bpy.context.view_layer.update()
        center = local_vertical_axis(coll, root)
        originals = {obj.name: obj.matrix_local.copy() for obj in coll.objects if obj.type == "MESH"}
        # One shared framing for all 4 yaw views: same scale (from the widest orientation) and the
        # vertical rotation axis pinned to the frame centre, so the prop turns like a turntable
        # with constant size and pivot instead of re-framing each frame independently.
        extents = []
        for yaw in YAWS:
            pose_yaw(coll, originals, center, yaw)
            extents.append(camera_extent(coll))
        max_w = max(extent[0] for extent in extents)
        max_h = max(extent[1] for extent in extents)
        scale = (view_units * 0.74) / max(max_w, max_h)
        axis_cam = cam_inv @ Vector((center[0], center[1], 0.0))
        root.scale = (scale, scale, scale)
        root.location = right * (-axis_cam.x * scale) + up * (-axis_cam.y * scale)
        for yaw in YAWS:
            pose_yaw(coll, originals, center, yaw)
            out_path = OUT_DIR / f"storage_icon_{key}_r{yaw // 90}@2x.png"
            scene.render.filepath = str(out_path)
            bpy.ops.render.render(write_still=True)
            print(f"[icons] rendered {key} yaw={yaw} -> {out_path}")
        # Keep the legacy single-orientation filename pointing at the front view.
        legacy = OUT_DIR / f"storage_icon_{key}@2x.png"
        legacy.write_bytes((OUT_DIR / f"storage_icon_{key}_r0@2x.png").read_bytes())
        for obj in list(coll.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.collections.remove(coll)


if __name__ == "__main__":
    main()
