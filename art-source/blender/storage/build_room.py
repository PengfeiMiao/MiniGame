#!/usr/bin/env python3
"""Render the isometric 3D storage room (base + foreground layers + slot calibration).

The room uses the same 60-degree studio camera / PBR lighting as the item props so
furniture and rendered item sprites share one visual language.

Usage (Blender 4.5):
    blender -b -P art-source/blender/storage/build_room.py -- [--samples 48] [--scale 2] [--draft]

Outputs (in art-source/renders/storage/room/):
    storage_room_base@2x.png       full 720x1280 composition background with transparent outside
    storage_room_front@2x.png      transparent foreground layer (wardrobe front frame / desk drawer fronts)
    storage_room_slots.json        calibrated design-pixel coordinates for the 14 furniture hosts + rug/suitcase
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_pilot import (  # noqa: E402
    ROOT,
    add_box,
    add_cyl,
    add_sphere,
    add_torus,
    link_to_subject,
    new_material,
    open_studio,
    wood_material,
)

OUT_DIR = ROOT / "art-source/renders/storage/room"
EXTERNAL_DIR = ROOT / "art-source/blender/storage/external/grab3d"

# Public-domain (Grab3D, CC0) bed/chair models, recoloured for the p1 cream-strawberry room.
# Bounds are logical room coordinates (world X = logical y, world Y = logical x); surface_z is the
# measured top of the blanket/seat so item host slots land exactly on the model.
EXTERNAL_MODELS = {
    "double-bed": {
        "file": "double-bed.glb",
        "texture": "double-bed-p1-basecolor.png",
        "x0": 0.43,
        "x1": 0.87,
        "y0": 0.055,
        "y1": 0.37,
        "raw_surface": 0.596,
        "surface_z": 0.225,
    },
    "single-bed": {
        "file": "single-bed.glb",
        "texture": "single-bed-p1-basecolor.png",
        "x0": 0.44,
        "x1": 0.87,
        "y0": 0.095,
        "y1": 0.335,
        "raw_surface": 0.536,
        "surface_z": 0.225,
    },
    "dining-chair": {
        "file": "dining-chair.glb",
        "texture": "dining-chair-p1-basecolor.png",
        # Shifted 0.08 toward the desk (x 0.29..0.43 -> 0.21..0.35) so the chair clears the
        # bottom-left wardrobe compartment at yaw 0 and the chair seat slot is visible at all yaws.
        "x0": 0.21,
        "x1": 0.35,
        "y0": 0.45,
        "y1": 0.59,
        "raw_surface": 0.505,
        "surface_z": 0.236,
    },
    "bentwood-chair": {
        "file": "bentwood-chair.glb",
        "texture": "bentwood-chair-p1-basecolor.png",
        "x0": 0.29,
        "x1": 0.43,
        "y0": 0.45,
        "y1": 0.59,
        "raw_surface": 0.479,
        "surface_z": 0.236,
    },
}

# Logical room grid: x runs right (left wall at x=0), y runs left (right wall at y=0), z up.
# Swapping world X/Y makes the 60-degree studio camera look from the (+x_logical,+y_logical)
# front corner exactly like the Cocos vector room (door left, window right, wardrobe back-left).
WALL_H = 0.95
SHELF_TOPS = [0.065, 0.265, 0.465, 0.665]
RUG_GRID = {"cx": 0.42, "cy": 0.66, "rx": 0.31, "ry": 0.255}
SUITCASE = {"x0": 0.74, "x1": 0.99, "y0": 0.43, "y1": 0.63, "z": 0.075}


def argb(rgb, a=1.0):
    return (rgb[0], rgb[1], rgb[2], a)


def wp(x, y, z):
    """Logical room (x, y, z) -> Blender world (X=y, Y=x, Z=z)."""
    return (y, x, z)


def make_layer(name):
    coll = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(coll)
    root = bpy.data.objects.new(name + "Root", None)
    coll.objects.link(root)
    return coll, root


def lbox(name, x0, x1, y0, y1, z0, z1, mat, coll, root, bevel=0.012, rot_z=0.0):
    cx = (x0 + x1) / 2.0
    cy = (y0 + y1) / 2.0
    cz = (z0 + z1) / 2.0
    sx = abs(x1 - x0)
    sy = abs(y1 - y0)
    sz = abs(z1 - z0)
    # logical x span -> Blender Y; logical y span -> Blender X
    return add_box(
        name,
        (max(sy, 0.0005), max(sx, 0.0005), max(sz, 0.0005)),
        (cy, cx, cz),
        mat,
        coll,
        root,
        bevel=min(bevel, min(sx, sy, sz) * 0.45),
        rotation=(0.0, 0.0, math.radians(rot_z)),
    )


def lcyl_z(name, x, y, z0, z1, radius, mat, coll, root, vertices=32, bevel=0.012):
    return add_cyl(
        name,
        radius,
        abs(z1 - z0),
        (y, x, (z0 + z1) / 2.0),
        mat,
        coll,
        root,
        axis="z",
        vertices=vertices,
        bevel=min(bevel, radius * 0.4),
    )


def lsphere(name, x, y, z, radius, mat, coll, root, scale=(1.0, 1.0, 1.0)):
    # scale is in logical (x, y, z) -> Blender (y, x, z)
    return add_sphere(name, radius, (y, x, z), mat, coll, root, scale=(scale[1], scale[0], scale[2]))


def ldisk(name, x, y, z0, z1, rx, ry, mat, coll, root, segments=64, rot_deg=0.0, bevel=0.004):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=segments,
        radius=1.0,
        depth=abs(z1 - z0),
        location=(y, x, (z0 + z1) / 2.0),
    )
    obj = bpy.context.object
    obj.name = name
    obj.scale = (ry, rx, 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler[2] = math.radians(rot_deg)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(40)
        mod.harden_normals = True
        obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.data.materials.append(mat)
    link_to_subject(obj, coll, root)
    return obj


def add_curtain_panel(name, x0, x1, y_base, z0, z1, waves, amp, mat, coll, root, thickness=0.012, columns=29):
    """Pleated cloth panel hanging parallel to the right wall (logical y wave depth)."""
    verts = []
    for i in range(columns):
        u = i / (columns - 1)
        x = x0 + (x1 - x0) * u
        y = y_base + amp * math.sin(u * waves * math.pi * 2.0) + 0.004 * math.sin(u * 17.0)
        # Slight flare near the bottom so it reads as soft fabric.
        z_top = z1
        z_bot = z0
        verts.append(wp(x, y, z_bot))
        verts.append(wp(x, y, z_top))
    faces = []
    for i in range(columns - 1):
        a = i * 2
        b = (i + 1) * 2
        faces.append((a, b, b + 1, a + 1))
    mesh = bpy.data.meshes.new(name + "Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    coll.objects.link(obj)
    obj.parent = root
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    solid = obj.modifiers.new("Solidify", "SOLIDIFY")
    solid.thickness = thickness
    solid.offset = 0.0
    sub = obj.modifiers.new("Smooth", "SUBSURF")
    sub.levels = 1
    return obj


STYLE_PALETTES = {
    "default": {
        "wall": (0.97, 0.91, 0.81),
        "wall_accent": (0.91, 0.83, 0.70),
        "wainscot": (0.94, 0.86, 0.74),
        "cream": (0.97, 0.94, 0.86),
        "cream_soft": (0.94, 0.88, 0.78),
        "white": (0.98, 0.96, 0.92),
        "sky": (0.57, 0.82, 0.92),
        "sky_emit": (0.42, 0.75, 0.90),
        "sun": (1.0, 0.78, 0.25),
        "sun_emit": (1.0, 0.72, 0.18),
        "cloud": (0.98, 0.96, 0.91),
        "cloud_emit": (0.90, 0.88, 0.82),
        "hill": (0.45, 0.68, 0.47),
        "hill2": (0.56, 0.76, 0.52),
        "floor_a": (0.84, 0.61, 0.36),
        "floor_b": (0.79, 0.55, 0.30),
        "floor_c": (0.88, 0.67, 0.42),
        "wood": (0.79, 0.55, 0.30),
        "wood_dark": (0.60, 0.39, 0.20),
        "wood_light": (0.88, 0.68, 0.43),
        "wood_inner": (0.55, 0.36, 0.19),
        "rug": (0.92, 0.77, 0.52),
        "rug_border": (0.76, 0.43, 0.21),
        "rug_accent": (0.88, 0.47, 0.25),
        "rug_cream": (0.97, 0.89, 0.70),
        "mattress": (0.95, 0.92, 0.84),
        "blanket": (0.34, 0.64, 0.52),
        "blanket_trim": (0.78, 0.90, 0.78),
        "cushion": (0.95, 0.82, 0.62),
        "curtain": (0.91, 0.53, 0.33),
        "curtain_light": (0.96, 0.68, 0.46),
        "doormat": (0.78, 0.58, 0.35),
        "doormat_stripe": (0.88, 0.74, 0.48),
        "door": (0.66, 0.40, 0.20),
        "plant_pot": (0.80, 0.48, 0.28),
        "leaf": (0.24, 0.55, 0.33),
        "book_a": (0.72, 0.30, 0.24),
        "book_b": (0.24, 0.48, 0.58),
    },
    # P1 · 奶油草莓：奶油粉墙 + 玫瑰粉床品/窗帘，明亮甜美
    "p1": {
        "wall": (0.995, 0.925, 0.915),
        "wall_accent": (0.945, 0.835, 0.835),
        "wainscot": (0.975, 0.885, 0.880),
        "cream": (0.995, 0.955, 0.925),
        "cream_soft": (0.965, 0.895, 0.885),
        "white": (0.995, 0.975, 0.960),
        "floor_a": (0.925, 0.760, 0.590),
        "floor_b": (0.885, 0.705, 0.540),
        "floor_c": (0.955, 0.810, 0.650),
        "wood": (0.895, 0.715, 0.555),
        "wood_dark": (0.745, 0.550, 0.420),
        "wood_light": (0.955, 0.810, 0.675),
        "wood_inner": (0.735, 0.555, 0.450),
        "door": (0.835, 0.655, 0.535),
        "rug": (0.980, 0.850, 0.835),
        "rug_border": (0.885, 0.570, 0.615),
        "rug_accent": (0.945, 0.670, 0.700),
        "rug_cream": (0.995, 0.945, 0.905),
        "mattress": (0.995, 0.955, 0.935),
        "blanket": (0.935, 0.605, 0.675),
        "blanket_trim": (0.995, 0.900, 0.910),
        "cushion": (0.970, 0.805, 0.795),
        "curtain": (0.950, 0.630, 0.690),
        "curtain_light": (0.990, 0.800, 0.830),
        "doormat": (0.900, 0.690, 0.640),
        "doormat_stripe": (0.970, 0.845, 0.805),
        "plant_pot": (0.920, 0.640, 0.610),
        "leaf": (0.400, 0.640, 0.450),
        "book_a": (0.860, 0.450, 0.490),
        "book_b": (0.550, 0.740, 0.800),
        "sky": (0.680, 0.860, 0.950),
        "sky_emit": (0.550, 0.790, 0.930),
        "hill": (0.550, 0.730, 0.560),
        "hill2": (0.680, 0.820, 0.640),
    },
    # P2 · 蜜桃奶油：杏桃奶霜墙 + 蜜桃橘粉床品/窗帘，暖阳下午茶感
    "p2": {
        "wall": (0.995, 0.930, 0.850),
        "wall_accent": (0.955, 0.825, 0.735),
        "wainscot": (0.980, 0.885, 0.790),
        "cream": (0.995, 0.950, 0.890),
        "cream_soft": (0.970, 0.895, 0.810),
        "white": (0.995, 0.970, 0.930),
        "floor_a": (0.930, 0.770, 0.570),
        "floor_b": (0.885, 0.710, 0.500),
        "floor_c": (0.960, 0.820, 0.640),
        "wood": (0.890, 0.710, 0.495),
        "wood_dark": (0.735, 0.540, 0.355),
        "wood_light": (0.955, 0.810, 0.620),
        "wood_inner": (0.725, 0.545, 0.390),
        "door": (0.825, 0.630, 0.455),
        "rug": (0.990, 0.865, 0.750),
        "rug_border": (0.905, 0.585, 0.440),
        "rug_accent": (0.955, 0.690, 0.540),
        "rug_cream": (0.995, 0.950, 0.870),
        "mattress": (0.995, 0.965, 0.910),
        "blanket": (0.955, 0.680, 0.515),
        "blanket_trim": (0.995, 0.895, 0.790),
        "cushion": (0.985, 0.830, 0.625),
        "curtain": (0.960, 0.665, 0.535),
        "curtain_light": (0.990, 0.820, 0.700),
        "doormat": (0.900, 0.700, 0.520),
        "doormat_stripe": (0.970, 0.850, 0.710),
        "plant_pot": (0.900, 0.640, 0.435),
        "leaf": (0.420, 0.650, 0.430),
        "book_a": (0.860, 0.495, 0.360),
        "book_b": (0.470, 0.670, 0.760),
        "sky": (0.700, 0.865, 0.925),
        "sky_emit": (0.570, 0.790, 0.900),
        "hill": (0.570, 0.720, 0.490),
        "hill2": (0.690, 0.800, 0.590),
    },
    # P3 · 樱花奶油：粉白墙 + 樱花粉/淡紫床品，淡雅温柔
    "p3": {
        "wall": (0.990, 0.925, 0.940),
        "wall_accent": (0.945, 0.825, 0.865),
        "wainscot": (0.970, 0.875, 0.900),
        "cream": (0.995, 0.955, 0.955),
        "cream_soft": (0.965, 0.895, 0.910),
        "white": (0.995, 0.975, 0.975),
        "floor_a": (0.915, 0.805, 0.710),
        "floor_b": (0.865, 0.745, 0.655),
        "floor_c": (0.945, 0.845, 0.760),
        "wood": (0.875, 0.745, 0.650),
        "wood_dark": (0.725, 0.585, 0.520),
        "wood_light": (0.945, 0.845, 0.785),
        "wood_inner": (0.705, 0.575, 0.525),
        "door": (0.825, 0.685, 0.650),
        "rug": (0.985, 0.865, 0.900),
        "rug_border": (0.865, 0.605, 0.730),
        "rug_accent": (0.935, 0.725, 0.810),
        "rug_cream": (0.995, 0.955, 0.950),
        "mattress": (0.995, 0.960, 0.960),
        "blanket": (0.820, 0.665, 0.845),
        "blanket_trim": (0.975, 0.905, 0.955),
        "cushion": (0.975, 0.825, 0.870),
        "curtain": (0.945, 0.710, 0.815),
        "curtain_light": (0.990, 0.845, 0.895),
        "doormat": (0.885, 0.725, 0.765),
        "doormat_stripe": (0.965, 0.865, 0.890),
        "plant_pot": (0.885, 0.685, 0.705),
        "leaf": (0.450, 0.655, 0.520),
        "book_a": (0.805, 0.505, 0.625),
        "book_b": (0.555, 0.665, 0.855),
        "sky": (0.720, 0.865, 0.960),
        "sky_emit": (0.600, 0.800, 0.940),
        "sun": (1.0, 0.840, 0.420),
        "sun_emit": (1.0, 0.800, 0.360),
        "hill": (0.600, 0.750, 0.620),
        "hill2": (0.720, 0.835, 0.680),
    },
}

STYLE_RENDER = {
    "default": {"world_color": (0.36, 0.31, 0.26), "world_strength": 0.78, "exposure": 0.0},
    "p1": {"world_color": (0.46, 0.36, 0.35), "world_strength": 0.90, "exposure": 0.14},
    "p2": {"world_color": (0.48, 0.37, 0.30), "world_strength": 0.92, "exposure": 0.12},
    "p3": {"world_color": (0.46, 0.37, 0.40), "world_strength": 0.90, "exposure": 0.14},
}


def setup_materials(style="default"):
    c = dict(STYLE_PALETTES["default"])
    c.update(STYLE_PALETTES.get(style, {}))
    m = {}
    m["wall"] = new_material("Room_Wall", argb(c["wall"]), roughness=0.86)
    m["wall_accent"] = new_material("Room_WallAccent", argb(c["wall_accent"]), roughness=0.82)
    m["wainscot"] = new_material("Room_Wainscot", argb(c["wainscot"]), roughness=0.70, coat=0.08)
    m["cream"] = new_material("Room_Cream", argb(c["cream"]), roughness=0.62, coat=0.10)
    m["cream_soft"] = new_material("Room_CreamSoft", argb(c["cream_soft"]), roughness=0.85, sheen=0.15)
    m["wardrobe_glow"] = new_material(
        "Room_WardrobeGlow",
        argb(c["cream"]),
        roughness=0.5,
        emission=argb(c["cream"]),
        emission_strength=0.85,
    )
    m["white"] = new_material("Room_White", argb(c["white"]), roughness=0.75, sheen=0.2)
    m["sky"] = new_material(
        "Room_Sky",
        argb(c["sky"]),
        roughness=0.4,
        emission=argb(c["sky_emit"]),
        emission_strength=0.35,
    )
    m["sun"] = new_material(
        "Room_Sun",
        argb(c["sun"]),
        roughness=0.4,
        emission=argb(c["sun_emit"]),
        emission_strength=1.1,
    )
    m["cloud"] = new_material("Room_Cloud", argb(c["cloud"]), roughness=0.7, emission=argb(c["cloud_emit"]), emission_strength=0.15)
    m["hill"] = new_material("Room_Hill", argb(c["hill"]), roughness=0.8)
    m["hill2"] = new_material("Room_Hill2", argb(c["hill2"]), roughness=0.8)

    # Wood family
    m["floor_a"] = wood_material("Room_FloorA", c["floor_a"])
    m["floor_b"] = wood_material("Room_FloorB", c["floor_b"])
    m["floor_c"] = wood_material("Room_FloorC", c["floor_c"])
    m["wood"] = wood_material("Room_Wood", c["wood"])
    m["wood_dark"] = wood_material("Room_WoodDark", c["wood_dark"])
    m["wood_light"] = wood_material("Room_WoodLight", c["wood_light"])
    m["wood_inner"] = wood_material("Room_WoodInner", c["wood_inner"])
    m["rug"] = new_material("Room_Rug", argb(c["rug"]), roughness=0.95, sheen=0.45)
    m["rug_border"] = new_material("Room_RugBorder", argb(c["rug_border"]), roughness=0.9, sheen=0.35)
    m["rug_accent"] = new_material("Room_RugAccent", argb(c["rug_accent"]), roughness=0.92, sheen=0.35)
    m["rug_cream"] = new_material("Room_RugCream", argb(c["rug_cream"]), roughness=0.92, sheen=0.4)

    # Fabric / soft goods
    m["mattress"] = new_material("Room_Mattress", argb(c["mattress"]), roughness=0.9, sheen=0.35)
    m["blanket"] = new_material("Room_Blanket", argb(c["blanket"]), roughness=0.92, sheen=0.45)
    m["blanket_trim"] = new_material("Room_BlanketTrim", argb(c["blanket_trim"]), roughness=0.88, sheen=0.35)
    m["cushion"] = new_material("Room_Cushion", argb(c["cushion"]), roughness=0.92, sheen=0.4)
    m["curtain"] = new_material("Room_Curtain", argb(c["curtain"]), roughness=0.9, sheen=0.45)
    m["curtain_light"] = new_material("Room_CurtainLight", argb(c["curtain_light"]), roughness=0.9, sheen=0.45)
    m["doormat"] = new_material("Room_Doormat", argb(c["doormat"]), roughness=0.94, sheen=0.35)
    m["doormat_stripe"] = new_material("Room_DoormatStripe", argb(c["doormat_stripe"]), roughness=0.92, sheen=0.35)
    m["door"] = new_material("Room_Door", argb(c["door"]), roughness=0.52, coat=0.18)

    # Accent / metal / orange suitcase
    m["brass"] = new_material("Room_Brass", argb((0.95, 0.66, 0.19)), roughness=0.25, metallic=0.85, coat=0.2)
    m["orange"] = new_material("Room_Orange", argb((1.0, 0.33, 0.08)), roughness=0.36, coat=0.45)
    m["orange_dark"] = new_material("Room_OrangeDark", argb((0.78, 0.22, 0.04)), roughness=0.42, coat=0.32)
    m["leather"] = new_material("Room_Leather", argb((0.34, 0.20, 0.09)), roughness=0.55, coat=0.15)
    m["plant_pot"] = new_material("Room_PlantPot", argb(c["plant_pot"]), roughness=0.55, coat=0.15)
    m["leaf"] = new_material("Room_Leaf", argb(c["leaf"]), roughness=0.72, coat=0.15)
    m["book_a"] = new_material("Room_BookA", argb(c["book_a"]), roughness=0.6, coat=0.15)
    m["book_b"] = new_material("Room_BookB", argb(c["book_b"]), roughness=0.6, coat=0.15)
    return m


def build_shell(m, coll, root):
    # Foundation slab with a warm lip around the front/side edges.
    lbox("FloorFoundation", -0.035, 1.035, -0.035, 1.035, -0.10, -0.025, m["wood_dark"], coll, root, bevel=0.022)
    # Individual honey-coloured planks (8 across logical x, grain along logical y).
    plank_count = 8
    plank_w = 1.0 / plank_count
    floor_mats = [m["floor_a"], m["floor_b"], m["floor_c"], m["floor_a"], m["floor_c"], m["floor_b"], m["floor_a"], m["floor_b"]]
    for i in range(plank_count):
        x0 = i * plank_w + 0.0015
        x1 = (i + 1) * plank_w - 0.0015
        lbox(f"FloorPlank_{i}", x0, x1, 0.0, 1.0, -0.048, 0.0, floor_mats[i % len(floor_mats)], coll, root, bevel=0.005)

    # Back walls: left wall x=0, right wall y=0 (thickness outward).
    t = 0.045
    lbox("WallLeft", -t, 0.0, -t, 1.0 + t, 0.0, WALL_H, m["wall"], coll, root, bevel=0.008)
    lbox("WallRight", -t, 1.0 + t, -t, 0.0, 0.0, WALL_H, m["wall"], coll, root, bevel=0.008)

    # Wainscot panels + baseboard + chair rail + crown moulding.
    lbox("WainscotL", 0.0, 0.012, 0.0, 1.0, 0.0, 0.165, m["wainscot"], coll, root, bevel=0.005)
    lbox("WainscotR", 0.0, 1.0, 0.0, 0.012, 0.0, 0.165, m["wainscot"], coll, root, bevel=0.005)
    lbox("ChairRailL", 0.0, 0.026, 0.0, 1.0, 0.165, 0.19, m["cream"], coll, root, bevel=0.006)
    lbox("ChairRailR", 0.0, 1.0, 0.0, 0.026, 0.165, 0.19, m["cream"], coll, root, bevel=0.006)
    lbox("BaseboardL", 0.0, 0.022, 0.0, 1.0, 0.0, 0.045, m["cream"], coll, root, bevel=0.006)
    lbox("BaseboardR", 0.0, 1.0, 0.0, 0.022, 0.0, 0.045, m["cream"], coll, root, bevel=0.006)
    # Crown trim along wall tops.
    lbox("CrownL", -0.055, 0.018, -0.055, 1.045, WALL_H - 0.055, WALL_H, m["wood"], coll, root, bevel=0.01)
    lbox("CrownR", -0.055, 1.045, -0.055, 0.018, WALL_H - 0.055, WALL_H, m["wood"], coll, root, bevel=0.01)
    lbox("CrownTopL", -0.06, 0.008, -0.06, 1.05, WALL_H - 0.012, WALL_H + 0.018, m["wood_light"], coll, root, bevel=0.008)
    lbox("CrownTopR", -0.06, 1.05, -0.06, 0.008, WALL_H - 0.012, WALL_H + 0.018, m["wood_light"], coll, root, bevel=0.008)
    # Corner cap covers the miter at the back corner.
    lbox("CrownCornerCap", -0.07, 0.035, -0.07, 0.035, WALL_H - 0.065, WALL_H + 0.030, m["wood_light"], coll, root, bevel=0.014)

    # Slim vertical wall battens above the chair rail (adds panel-moulding rhythm).
    for i, yv in enumerate([0.21, 0.44, 0.965]):
        lbox(f"BattenL_{i}", 0.0, 0.013, yv, yv + 0.022, 0.19, WALL_H - 0.055, m["wall_accent"], coll, root, bevel=0.004)
    for i, xv in enumerate([0.19, 0.37, 0.935]):
        lbox(f"BattenR_{i}", xv, xv + 0.022, 0.0, 0.013, 0.19, WALL_H - 0.055, m["wall_accent"], coll, root, bevel=0.004)


def build_rug(m, coll, root):
    cx, cy = RUG_GRID["cx"], RUG_GRID["cy"]
    rx, ry = RUG_GRID["rx"], RUG_GRID["ry"]
    # Outer border + inner field + stitched accent ring (lifted above the doormat).
    ldisk("RugBorder", cx, cy, 0.010, 0.024, rx, ry, m["rug_border"], coll, root, segments=72, bevel=0.005)
    ldisk("RugField", cx, cy, 0.022, 0.032, rx * 0.90, ry * 0.88, m["rug"], coll, root, segments=72, bevel=0.004)
    ldisk("RugInnerCream", cx, cy, 0.030, 0.037, rx * 0.72, ry * 0.70, m["rug_cream"], coll, root, segments=64, bevel=0.003)

    # Ring of raised oval stitches just inside the border.
    ring_n = 28
    for i in range(ring_n):
        a = (math.pi * 2 * i) / ring_n
        px = cx + math.cos(a) * rx * 0.815
        py = cy + math.sin(a) * ry * 0.80
        tag = f"RugStitch_{i}"
        ldisk(tag, px, py, 0.035, 0.043, 0.011, 0.007, m["rug_accent"], coll, root, segments=16, bevel=0.002)
    # Four small diamonds in the inner field.
    for i, (dx, dy) in enumerate([(-0.12, 0.0), (0.12, 0.0), (0.0, -0.085), (0.0, 0.085)]):
        lbox(f"RugDiamond_{i}", cx + dx - 0.028, cx + dx + 0.028, cy + dy - 0.028, cy + dy + 0.028, 0.036, 0.042, m["rug_accent"], coll, root, bevel=0.006, rot_z=45)
    # Centre medallion.
    ldisk("RugMedallion", cx, cy, 0.036, 0.043, 0.058, 0.045, m["rug_border"], coll, root, segments=32, bevel=0.003)
    ldisk("RugMedallionIn", cx, cy, 0.041, 0.047, 0.036, 0.028, m["rug_cream"], coll, root, segments=28, bevel=0.002)


def build_door_and_window(m, coll, root):
    # --- Door on the left wall (x=0 plane, near y=0.70..0.94) ---
    y0, y1, z0, z1 = 0.705, 0.94, 0.0, 0.755
    # Frame + inner door slab.
    lbox("DoorFrameL", 0.0, 0.028, y0 - 0.035, y0, z0, z1 + 0.05, m["wood"], coll, root, bevel=0.012)
    lbox("DoorFrameR", 0.0, 0.028, y1, y1 + 0.035, z0, z1 + 0.05, m["wood"], coll, root, bevel=0.012)
    lbox("DoorFrameTop", 0.0, 0.032, y0 - 0.035, y1 + 0.035, z1, z1 + 0.05, m["wood"], coll, root, bevel=0.012)
    lbox("DoorSlab", 0.010, 0.038, y0, y1, 0.012, z1, m["door"], coll, root, bevel=0.014)
    # Raised cream-ish door panels.
    for idx, (pz0, pz1) in enumerate([(0.08, 0.33), (0.40, 0.68)]):
        lbox(f"DoorPanelA_{idx}", 0.036, 0.047, y0 + 0.028, y1 - 0.028, pz0, pz1, m["wood_light"], coll, root, bevel=0.012)
        lbox(f"DoorPanelB_{idx}", 0.044, 0.053, y0 + 0.055, y1 - 0.055, pz0 + 0.035, pz1 - 0.035, m["door"], coll, root, bevel=0.010)
    # Brass knob + plate.
    lcyl_z("DoorKnobPlate", 0.052, y0 + 0.045, 0.365, 0.405, 0.020, m["brass"], coll, root, bevel=0.005)
    # knob faces +x: use a short cylinder along logical x (Blender Y)
    add_cyl("DoorKnob", 0.020, 0.032, wp(0.060, y0 + 0.045, 0.385), m["brass"], coll, root, axis="y", vertices=24, bevel=0.008)
    # Doormat in front of door (kept clear of the rug so the two surfaces never intersect).
    lbox("DoormatBase", 0.012, 0.108, 0.690, 0.955, 0.002, 0.011, m["doormat"], coll, root, bevel=0.010)
    lbox("DoormatInset", 0.027, 0.093, 0.710, 0.935, 0.009, 0.014, m["doormat_stripe"], coll, root, bevel=0.006)
    for i in range(4):
        yy = 0.745 + i * 0.045
        lbox(f"DoormatStripe_{i}", 0.032, 0.088, yy, yy + 0.018, 0.013, 0.016, m["doormat"], coll, root, bevel=0.003)

    # --- Window on the right wall (y=0 plane, x=0.48..0.86, z=0.34..0.86) ---
    wx0, wx1, wz0, wz1 = 0.48, 0.86, 0.34, 0.86
    # Sky recess panel (sits just proud of wall).
    lbox("WindowSky", wx0 + 0.035, wx1 - 0.035, 0.0, 0.016, wz0 + 0.035, wz1 - 0.035, m["sky"], coll, root, bevel=0.003)
    # Sun + clouds + low rolling hills as soft low-relief shapes on the sky panel.
    add_sphere("WindowSunBall", 0.042, wp(wx0 + 0.295, 0.018, wz1 - 0.175), m["sun"], coll, root, scale=(1.0, 0.24, 1.0))
    for i, (cx, cz, sx, sz) in enumerate([
        (wx0 + 0.155, wz1 - 0.13, 0.055, 0.024),
        (wx0 + 0.205, wz1 - 0.12, 0.040, 0.020),
        (wx0 + 0.115, wz1 - 0.148, 0.042, 0.018),
    ]):
        add_sphere(f"WindowCloud_{i}", 1.0, wp(cx, 0.019, cz), m["cloud"], coll, root, scale=(sx, 0.016, sz))
    # Low rolling hills across the bottom of the view.
    add_sphere("WindowHillA", 1.0, wp(wx0 + 0.125, 0.020, wz0 + 0.060), m["hill"], coll, root, scale=(0.165, 0.018, 0.052))
    add_sphere("WindowHillB", 1.0, wp(wx0 + 0.295, 0.020, wz0 + 0.055), m["hill2"], coll, root, scale=(0.135, 0.018, 0.044))

    # Window frame (cream wood) around opening + sill + mullions.
    fw = 0.032
    lbox("WinFrameL", wx0, wx0 + fw, 0.0, 0.045, wz0, wz1, m["cream"], coll, root, bevel=0.010)
    lbox("WinFrameR", wx1 - fw, wx1, 0.0, 0.045, wz0, wz1, m["cream"], coll, root, bevel=0.010)
    lbox("WinFrameB", wx0, wx1, 0.0, 0.045, wz0, wz0 + fw, m["cream"], coll, root, bevel=0.010)
    lbox("WinFrameT", wx0, wx1, 0.0, 0.045, wz1 - fw, wz1, m["cream"], coll, root, bevel=0.010)
    lbox("WinSill", wx0 - 0.035, wx1 + 0.035, 0.0, 0.085, wz0 - 0.032, wz0, m["wood_light"], coll, root, bevel=0.012)
    # Mullions.
    mx = (wx0 + wx1) / 2.0
    mz = (wz0 + wz1) / 2.0
    lbox("WinMullionV", mx - 0.010, mx + 0.010, 0.015, 0.036, wz0 + fw, wz1 - fw, m["cream"], coll, root, bevel=0.005)
    lbox("WinMullionH", wx0 + fw, wx1 - fw, 0.015, 0.036, mz - 0.010, mz + 0.010, m["cream"], coll, root, bevel=0.005)

    # Curtains: brass rod + finials + soft wavy pleated cloth panels on both sides.
    add_cyl("CurtainRod", 0.012, 0.58, wp(0.405, 0.070, wz1 + 0.040), m["brass"], coll, root, axis="y", vertices=24, bevel=0.004)
    for sx, x in [("L", 0.405), ("R", 0.965)]:
        add_sphere(f"CurtainFinial{sx}", 0.026, wp(x, 0.070, wz1 + 0.040), m["brass"], coll, root, scale=(1.0, 1.0, 1.0))
    # Left panel: x 0.395..0.548; right panel: x 0.790..0.945.
    for side, cx0, cx1, mat in [
        ("L", 0.395, 0.548, m["curtain"]),
        ("R", 0.790, 0.945, m["curtain"]),
    ]:
        add_curtain_panel(f"Curtain_{side}", cx0, cx1, 0.050, 0.375, wz1 + 0.025, 4.2, 0.019, mat, coll, root)
        # Soft tie-back band with a small brass ring accent.
        lbox(f"CurtainTie_{side}", cx0 + 0.002, cx1 - 0.002, 0.030, 0.095, 0.555, 0.590, m["cream"], coll, root, bevel=0.010)
        add_sphere(f"CurtainTieKnot_{side}", 0.020, wp((cx0 + cx1) / 2.0, 0.102, 0.572), m["cream"], coll, root, scale=(1.0, 0.7, 1.0))
        add_cyl(f"CurtainRing_{side}", 0.010, 0.016, wp((cx0 + cx1) / 2.0, 0.115, 0.572), m["brass"], coll, root, axis="y", vertices=20, bevel=0.003)
    # Subtle cream sheer curtain valance across the top of the rod.
    lbox("CurtainValance", 0.39, 0.95, 0.042, 0.070, wz1 + 0.006, wz1 + 0.045, m["cream"], coll, root, bevel=0.014)

    # Small potted plant on the window sill (adds life without touching host slots).
    px, py, pz = wx0 + 0.055, 0.050, wz0
    lcyl_z("SillPot", px, py, pz, pz + 0.072, 0.035, m["plant_pot"], coll, root, vertices=28, bevel=0.008)
    lcyl_z("SillPotRim", px, py, pz + 0.064, pz + 0.080, 0.041, m["plant_pot"], coll, root, vertices=28, bevel=0.006)
    for i, (dx, dy, dz, sc) in enumerate([
        (-0.025, 0.0, 0.105, 1.0),
        (0.025, 0.0, 0.125, 1.1),
        (0.0, 0.015, 0.145, 1.0),
        (0.0, -0.020, 0.110, 0.9),
    ]):
        add_sphere(
            f"SillLeaf_{i}",
            0.030,
            wp(px + dx, py + dy, pz + dz),
            m["leaf"],
            coll,
            root,
            scale=(sc, 0.65, 0.55),
        )


def build_wardrobe(m, coll, root, front_coll, front_root):
    # Open hollow wardrobe tucked into the back-left corner.
    x0, x1 = 0.02, 0.20
    y0, y1 = 0.04, 0.34
    z_top = 0.95
    # Skirting base.
    lbox("WardrobePlinth", x0 - 0.005, x1 + 0.005, y0 - 0.005, y1 + 0.005, 0.0, 0.05, m["wood_dark"], coll, root, bevel=0.012)
    # Side panels.
    lbox("WardrobeSideL", x0, x1, y0, y0 + 0.024, 0.05, z_top, m["wood"], coll, root, bevel=0.012)
    lbox("WardrobeSideR", x0, x1, y1 - 0.024, y1, 0.05, z_top, m["wood"], coll, root, bevel=0.012)
    # Back panel (inside face, recessed).
    lbox("WardrobeBack", x0 + 0.012, x0 + 0.034, y0 + 0.02, y1 - 0.02, 0.05, z_top - 0.025, m["wood_inner"], coll, root, bevel=0.008)
    # Back-panel horizontal board grooves (subtle depth).
    for i in range(3):
        zz = 0.20 + i * 0.22
        lbox(f"WardrobeBackGroove_{i}", x0 + 0.033, x0 + 0.038, y0 + 0.035, y1 - 0.035, zz, zz + 0.010, m["wood_dark"], coll, root, bevel=0.003)
    # Top board + crown.
    lbox("WardrobeTop", x0, x1, y0, y1, z_top - 0.05, z_top, m["wood"], coll, root, bevel=0.014)
    lbox("WardrobeCrown", x0 - 0.010, x1 + 0.012, y0 - 0.012, y1 + 0.012, z_top, z_top + 0.022, m["wood_light"], coll, root, bevel=0.010)
    # Outer top trim band on the visible side face: bridges the bevel seam between side panel
    # and top board, which otherwise reads as a dark slit from the lower 44° camera.
    lbox("WardrobeSideTopTrim", x0 - 0.006, x1 + 0.006, y1 - 0.003, y1 + 0.008, 0.922, 0.956, m["wood_light"], coll, root, bevel=0.005)
    # Inner ceiling shadow board.
    lbox("WardrobeInnerTop", x0 + 0.03, x1 - 0.02, y0 + 0.022, y1 - 0.022, z_top - 0.08, z_top - 0.05, m["wood_light"], coll, root, bevel=0.006)
    # Subtle warm LED strip tucked under the front top rail: lifts the top compartment.
    lbox("WardrobeLightStrip", x1 - 0.034, x1 - 0.026, y0 + 0.032, y1 - 0.032, 0.868, 0.875, m["wardrobe_glow"], coll, root, bevel=0.002)
    # Vertical divider.
    lbox("WardrobeDivider", x0 + 0.03, x1 - 0.022, 0.184, 0.196, 0.05, z_top - 0.05, m["wood"], coll, root, bevel=0.010)
    # Four real-thickness shelves (top faces at SHELF_TOPS).
    shelf_t = 0.028
    for i, top in enumerate(SHELF_TOPS):
        lbox(f"WardrobeShelf_{i}", x0 + 0.03, x1 - 0.018, y0 + 0.022, y1 - 0.022, top - shelf_t, top, m["wood_light"], coll, root, bevel=0.010)
        # Slightly darker front edge strip + warm highlight strip.
        lbox(f"WardrobeShelfEdge_{i}", x1 - 0.026, x1 - 0.016, y0 + 0.022, y1 - 0.022, top - shelf_t, top, m["wood"], coll, root, bevel=0.006)
    # Brass label-holder studs on the outer right side.
    for i, zz in enumerate([0.24, 0.44, 0.64]):
        add_cyl(
            f"WardrobeStud_{i}",
            0.010,
            0.014,
            wp(0.105, y1 + 0.004, zz),
            m["brass"],
            coll,
            root,
            axis="x",
            vertices=20,
            bevel=0.003,
        )
    # Front frame stiles + rails live in the BASE room render so they depth-sort naturally
    # against the chair/desk in front (previously a global foreground overlay clipped over the chair).
    frame_x0, frame_x1 = x1 - 0.022, x1
    fx0, fx1 = frame_x0, frame_x1
    fr = coll
    fr_root = root
    lbox("FrontStileL", fx0, fx1, y0, y0 + 0.024, 0.05, z_top, m["wood"], fr, fr_root, bevel=0.010)
    lbox("FrontStileR", fx0, fx1, y1 - 0.024, y1, 0.05, z_top, m["wood"], fr, fr_root, bevel=0.010)
    lbox("FrontTopRail", fx0, fx1, y0 + 0.024, y1 - 0.024, 0.885, z_top, m["wood"], fr, fr_root, bevel=0.010)
    lbox("FrontBottomRail", fx0, fx1, y0 + 0.024, y1 - 0.024, 0.05, 0.074, m["wood"], fr, fr_root, bevel=0.008)
    # Subtle highlight strip on the front frame lip.
    lbox("FrontTopHighlight", fx1 - 0.006, fx1 + 0.003, y0 + 0.03, y1 - 0.03, 0.89, 0.90, m["wood_light"], fr, fr_root, bevel=0.003)


def build_bed(m, coll, root):
    # Bed along the right side, headboard at the far right (x=0.86).
    x0, x1 = 0.44, 0.86
    y0, y1 = 0.07, 0.36
    # Frame + short tapered legs.
    for i, (lx, ly) in enumerate([(x0 + 0.035, y0 + 0.035), (x1 - 0.035, y0 + 0.035), (x0 + 0.035, y1 - 0.035), (x1 - 0.035, y1 - 0.035)]):
        lcyl_z(f"BedLeg_{i}", lx, ly, 0.0, 0.085, 0.022, m["wood_dark"], coll, root, vertices=20, bevel=0.008)
    lbox("BedFrame", x0, x1, y0, y1, 0.075, 0.145, m["wood"], coll, root, bevel=0.022)
    # Mattress.
    lbox("BedMattress", x0 + 0.012, x1 - 0.012, y0 + 0.012, y1 - 0.012, 0.14, 0.225, m["mattress"], coll, root, bevel=0.042)
    # Blanket + folded trim + soft quilted panels.
    lbox("BedBlanket", 0.565, x1 - 0.015, y0 + 0.006, y1 - 0.006, 0.218, 0.247, m["blanket"], coll, root, bevel=0.024)
    lbox("BedBlanketFold", 0.555, 0.615, y0 + 0.012, y1 - 0.012, 0.242, 0.258, m["blanket_trim"], coll, root, bevel=0.016)
    for i, qx in enumerate([0.66, 0.74, 0.82]):
        lbox(f"BedQuilt_{i}", qx, qx + 0.012, y0 + 0.030, y1 - 0.030, 0.246, 0.252, m["blanket_trim"], coll, root, bevel=0.004)
    # Pillow + bolster near the left end.
    lbox("BedPillow", 0.475, 0.585, 0.115, 0.315, 0.222, 0.292, m["white"], coll, root, bevel=0.048)
    lbox("BedPillowStripe", 0.500, 0.560, 0.13, 0.30, 0.286, 0.296, m["cushion"], coll, root, bevel=0.012)
    # Headboard with padded cushion + rounded wood frame.
    lbox("BedHeadboard", x1 - 0.02, x1 + 0.012, y0 - 0.018, y1 + 0.018, 0.02, 0.50, m["wood"], coll, root, bevel=0.035)
    lbox("BedHeadCushion", x1 - 0.030, x1 - 0.016, y0 + 0.02, y1 - 0.02, 0.14, 0.46, m["cushion"], coll, root, bevel=0.035)
    lbox("BedHeadRail", x1 - 0.036, x1 - 0.012, y0 - 0.01, y1 + 0.01, 0.48, 0.515, m["wood_light"], coll, root, bevel=0.016)
    # Upholstery buttons on the padded headboard.
    for i, by in enumerate([y0 + 0.075, y1 - 0.075]):
        for j, bz in enumerate([0.23, 0.37]):
            add_sphere(f"BedHeadButton_{i}_{j}", 0.012, wp(x1 - 0.034, by, bz), m["brass"], coll, root, scale=(0.65, 1.0, 1.0))
    # A small folded throw at the foot edge.
    lbox("BedThrow", x0 + 0.012, x0 + 0.10, y0 + 0.012, y1 - 0.012, 0.218, 0.243, m["cushion"], coll, root, bevel=0.018)


def build_desk(m, coll, root, front_coll, front_root):
    # Desk flush against the left wall and touching the wardrobe (y starts at 0.35).
    x0, x1 = 0.02, 0.20
    y0, y1 = 0.35, 0.69
    # Top slab with rounded front lip.
    lbox("DeskTop", x0 - 0.006, x1 + 0.012, y0 - 0.010, y1 + 0.010, 0.26, 0.30, m["wood_light"], coll, root, bevel=0.018)
    lbox("DeskApron", x0 + 0.015, x1 - 0.015, y0 + 0.02, y1 - 0.02, 0.215, 0.262, m["wood"], coll, root, bevel=0.012)
    # Drawer pedestal on the right/front side (y 0.52..0.68).
    lbox("DeskPedestal", x0 + 0.018, x1 - 0.018, 0.515, 0.675, 0.055, 0.26, m["wood"], coll, root, bevel=0.016)
    # Legs on the left/back side.
    for i, ly in enumerate([y0 + 0.055, y1 - 0.055]):
        lbox(f"DeskLegBack_{i}", x0 + 0.018, x0 + 0.046, ly - 0.014, ly + 0.014, 0.0, 0.26, m["wood"], coll, root, bevel=0.010)
        lbox(f"DeskLegFront_{i}", x1 - 0.044, x1 - 0.018, ly - 0.014, ly + 0.014, 0.0, 0.26, m["wood"], coll, root, bevel=0.010)
    # Drawer fronts face +x (into the room). Two stacked drawers + brass knobs.
    for i, (dz0, dz1) in enumerate([(0.075, 0.155), (0.170, 0.250)]):
        lbox(f"DeskDrawerFront_{i}", x1 - 0.022, x1 - 0.004, 0.535, 0.658, dz0, dz1, m["wood_light"], coll, root, bevel=0.012)
        lbox(f"DeskDrawerTrim_{i}", x1 - 0.010, x1 + 0.002, 0.553, 0.640, dz0 + 0.014, dz1 - 0.014, m["wood"], coll, root, bevel=0.008)
        add_sphere(f"DeskKnob_{i}", 0.018, wp(x1 + 0.006, 0.597, (dz0 + dz1) / 2.0), m["brass"], coll, root, scale=(0.85, 1.0, 0.85))
    # Side panel detail + keyhole plate.
    lbox("DeskSidePanel", x0 + 0.02, x1 - 0.02, y1 - 0.012, y1 + 0.004, 0.085, 0.245, m["wood_light"], coll, root, bevel=0.012)
    lbox("DeskSideInset", x0 + 0.045, x1 - 0.045, y1 - 0.004, y1 + 0.010, 0.115, 0.215, m["wood"], coll, root, bevel=0.008)
    # Small desk organizer/books tucked at the back corner (not blocking the 3 host slots).
    lbox("DeskBookA", 0.045, 0.145, 0.362, 0.395, 0.30, 0.345, m["book_a"], coll, root, bevel=0.010)
    lbox("DeskBookAPages", 0.050, 0.140, 0.398, 0.402, 0.308, 0.337, m["white"], coll, root, bevel=0.004)
    lbox("DeskBookB", 0.060, 0.150, 0.368, 0.398, 0.345, 0.378, m["book_b"], coll, root, bevel=0.010)
    lbox("DeskBookBPages", 0.066, 0.144, 0.399, 0.403, 0.352, 0.371, m["white"], coll, root, bevel=0.004)


def build_chair(m, coll, root):
    cx, cy = 0.36, 0.52
    x0, x1 = 0.30, 0.42
    y0, y1 = 0.46, 0.58
    # Four slim legs with brass foot caps.
    for i, (lx, ly) in enumerate([(x0 + 0.018, y0 + 0.018), (x1 - 0.018, y0 + 0.018), (x0 + 0.018, y1 - 0.018), (x1 - 0.018, y1 - 0.018)]):
        lcyl_z(f"ChairLeg_{i}", lx, ly, 0.0, 0.17, 0.015, m["wood"], coll, root, vertices=20, bevel=0.006)
        lcyl_z(f"ChairFoot_{i}", lx, ly, 0.0, 0.022, 0.019, m["brass"], coll, root, vertices=20, bevel=0.004)
    # Seat frame + soft cushion.
    lbox("ChairSeatFrame", x0, x1, y0, y1, 0.165, 0.205, m["wood"], coll, root, bevel=0.016)
    lbox("ChairCushion", x0 + 0.012, x1 - 0.012, y0 + 0.012, y1 - 0.012, 0.20, 0.236, m["cushion"], coll, root, bevel=0.026)
    # Back posts + upholstered back panel + top rail.
    for i, lx in enumerate([x0 + 0.018, x1 - 0.018]):
        lbox(f"ChairBackPost_{i}", lx - 0.012, lx + 0.012, y0 - 0.012, y0 + 0.016, 0.20, 0.455, m["wood"], coll, root, bevel=0.012)
    lbox("ChairBackPanel", x0 + 0.022, x1 - 0.022, y0 - 0.004, y0 + 0.014, 0.265, 0.40, m["cushion"], coll, root, bevel=0.026)
    lbox("ChairBackTopRail", x0 + 0.004, x1 - 0.004, y0 - 0.02, y0 + 0.022, 0.44, 0.475, m["wood_light"], coll, root, bevel=0.020)
    # Front stretcher.
    lbox("ChairStretcher", x0 + 0.02, x1 - 0.02, y1 - 0.026, y1 - 0.010, 0.075, 0.095, m["wood"], coll, root, bevel=0.008)


def _find_basecolor_image_node(socket, seen):
    for link in socket.links:
        node = link.from_node
        if node in seen:
            continue
        seen.add(node)
        if node.type == "TEX_IMAGE" and node.image is not None:
            return node
        for inp in node.inputs:
            found = _find_basecolor_image_node(inp, seen)
            if found is not None:
                return found
    return None


def import_external_model(kind, coll):
    """Import a CC0 Grab3D bed/chair GLB, swap in its p1 recoloured basecolor and fit it to
    the logical room bounds. Raw model X (width) maps to world X = logical y and raw Y (length,
    headboard/backrest at +Y) maps to world Y = logical x, so no extra Z rotation is needed."""
    spec = EXTERNAL_MODELS[kind]
    path = EXTERNAL_DIR / spec["file"]
    if not path.exists():
        raise FileNotFoundError(f"External model missing: {path}")
    before_objs = set(bpy.data.objects)
    before_colls = set(bpy.data.collections)
    bpy.ops.import_scene.gltf(filepath=str(path))
    new_objs = [o for o in bpy.data.objects if o not in before_objs]
    meshes = [o for o in new_objs if o.type == "MESH" and o.data is not None]
    if not meshes:
        raise RuntimeError(f"No mesh imported from {path}")
    obj = meshes[0]
    # Bake any importer transforms into the mesh, then unlink from imported collections.
    obj.data.transform(obj.matrix_world)
    obj.matrix_world = Matrix.Identity(4)
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    coll.objects.link(obj)
    for o in new_objs:
        if o is not obj:
            bpy.data.objects.remove(o, do_unlink=True)
    for c in list(set(bpy.data.collections) - before_colls):
        if len(c.objects) == 0:
            bpy.data.collections.remove(c)

    # Swap the basecolor texture for the p1 cream-strawberry recolour.
    tex_path = EXTERNAL_DIR / spec["texture"]
    if obj.data.materials and tex_path.exists():
        mat = obj.data.materials[0]
        if mat is not None and mat.use_nodes and mat.node_tree is not None:
            nodes = mat.node_tree.nodes
            bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf is not None:
                base_socket = bsdf.inputs.get("Base Color")
                if base_socket is not None:
                    tex_node = _find_basecolor_image_node(base_socket, set())
                    if tex_node is not None:
                        tex_node.image = bpy.data.images.load(str(tex_path), check_existing=True)
                        tex_node.image.colorspace_settings.name = "sRGB"

    # Fit bounds: raw X width -> world X (logical y); raw Y length -> world Y (logical x).
    xs = [v.co.x for v in obj.data.vertices]
    ys = [v.co.y for v in obj.data.vertices]
    zs = [v.co.z for v in obj.data.vertices]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    min_z = min(zs)
    cx = (min_x + max_x) / 2.0
    cy = (min_y + max_y) / 2.0
    sx = (spec["y1"] - spec["y0"]) / max(1e-6, max_x - min_x)
    sy = (spec["x1"] - spec["x0"]) / max(1e-6, max_y - min_y)
    sz = spec["surface_z"] / max(1e-6, spec["raw_surface"] - min_z)
    target_cx = (spec["y0"] + spec["y1"]) / 2.0
    target_cy = (spec["x0"] + spec["x1"]) / 2.0
    for v in obj.data.vertices:
        v.co.x = (v.co.x - cx) * sx + target_cx
        v.co.y = (v.co.y - cy) * sy + target_cy
        v.co.z = (v.co.z - min_z) * sz
    obj.data.update()
    obj.name = f"External_{kind}"
    return obj


def build_flat_suitcase(m, coll, root):
    x0, x1 = SUITCASE["x0"], SUITCASE["x1"]
    y0, y1 = SUITCASE["y0"], SUITCASE["y1"]
    # Rounded base + lid.
    lbox("FlatCaseBase", x0, x1, y0, y1, 0.008, 0.064, m["orange"], coll, root, bevel=0.036)
    lbox("FlatCaseLid", x0 + 0.010, x1 - 0.010, y0 + 0.010, y1 - 0.010, 0.060, 0.080, m["orange"], coll, root, bevel=0.028)
    # Cream zipper piping around lid edge.
    lbox("FlatCasePipeFront", x0 + 0.012, x1 - 0.012, y0 + 0.004, y0 + 0.022, 0.056, 0.078, m["cream"], coll, root, bevel=0.010)
    lbox("FlatCasePipeBack", x0 + 0.012, x1 - 0.012, y1 - 0.022, y1 - 0.004, 0.056, 0.078, m["cream"], coll, root, bevel=0.010)
    lbox("FlatCasePipeLeft", x0 + 0.004, x0 + 0.022, y0 + 0.018, y1 - 0.018, 0.056, 0.078, m["cream"], coll, root, bevel=0.010)
    lbox("FlatCasePipeRight", x1 - 0.022, x1 - 0.004, y0 + 0.018, y1 - 0.018, 0.056, 0.078, m["cream"], coll, root, bevel=0.010)
    # Two cream straps across the case + brass buckles.
    for i, sx in enumerate([x0 + 0.055, x1 - 0.055]):
        lbox(f"FlatCaseStrap_{i}", sx - 0.014, sx + 0.014, y0 - 0.003, y1 + 0.003, 0.076, 0.089, m["cream"], coll, root, bevel=0.006)
        lbox(f"FlatCaseBuckle_{i}", sx - 0.022, sx + 0.022, 0.505, 0.555, 0.086, 0.099, m["brass"], coll, root, bevel=0.008)
    # Brown leather carry handle loop lying on top.
    add_torus("FlatCaseHandle", 0.044, 0.0085, wp((x0 + x1) / 2.0 + 0.012, 0.532, 0.094), m["leather"], coll, root)
    lbox("FlatCaseHandleGrip", (x0 + x1) / 2.0 - 0.040, (x0 + x1) / 2.0 + 0.020, 0.520, 0.546, 0.087, 0.102, m["leather"], coll, root, bevel=0.012)
    # Cream luggage tag with orange stripe.
    lbox("FlatCaseTag", x1 - 0.072, x1 - 0.020, y0 + 0.012, y0 + 0.055, 0.078, 0.086, m["cream"], coll, root, bevel=0.010)
    lbox("FlatCaseTagStripe", x1 - 0.064, x1 - 0.056, y0 + 0.018, y0 + 0.050, 0.085, 0.090, m["orange_dark"], coll, root, bevel=0.004)


def host_slots(bed_surface_z=None, chair_surface_z=None):
    """Item slots calibrated so items stay visible on each furniture piece for the whole
    yaw range (-30..+30 deg) as far as the furniture geometry allows: shelf items sit near
    the front edge of the shelf boards, chair item on the seat front-left, bed items on the
    visible blanket area in front of the headboard."""
    import cabinet_variants as cv

    slots = cv.cabinet_slots("cream_arch", size=36)
    for y in [0.41, 0.52, 0.63]:
        slots.append({"host": "desk", "x": 0.105, "y": y, "z": 0.33, "surfaceZ": 0.30, "size": 52})
    chair_z = chair_surface_z if chair_surface_z is not None else 0.236
    # Seat top spans logical x 0.216..0.336, y 0.455..0.585 after the -0.08 chair shift; keep the
    # slot inside the seat front-left quadrant (on the seat surface, in front of the backrest).
    slots.append({"host": "chair", "x": 0.245, "y": 0.545, "z": 0.26, "surfaceZ": chair_z, "size": 52})
    for x, y in [(0.60, 0.21), (0.50, 0.29)]:
        bed_z = bed_surface_z if bed_surface_z is not None else (0.247 if x >= 0.565 else 0.225)
        slots.append({"host": "bed", "x": x, "y": y, "z": 0.22, "surfaceZ": bed_z, "size": 52})
    return slots


def setup_camera(scene, design_scale=425.0, origin_design=None, elevation_deg=60.0, yaw_deg=0.0, zoom=1.0):
    cam = scene.camera
    if cam is None or cam.data.type != "ORTHO":
        raise RuntimeError("studio camera must be ORTHO")
    # Camera basis for azimuth 45° and the requested elevation (degrees above horizontal).
    # 60° reproduces the locked studio camera used for item sprites; lower elevations give a
    # more eye-level, cozy room view with taller walls and shorter floor depth.
    el = math.radians(elevation_deg)
    if abs(yaw_deg) < 1e-9 and abs(zoom - 1.0) < 1e-9:
        # Legacy yaw=0 / zoom=1 path: keeps all previously rendered p1 assets pixel-identical.
        az = math.radians(45.0)
        toward = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))
        cam.data.sensor_fit = "HORIZONTAL"
        cam.data.ortho_scale = 720.0 / design_scale
        cam.location = toward * 24.0
        cam.rotation_euler = (-toward).to_track_quat("-Z", "Y").to_euler()
        bpy.context.view_layer.update()
        basis = cam.rotation_euler.to_matrix()
        right = basis @ Vector((1.0, 0.0, 0.0))
        up = basis @ Vector((0.0, 1.0, 0.0))
        if origin_design is None:
            origin_design = (360.0, 299.5 + design_scale * math.cos(el))
        shift_right = (origin_design[0] - 360.0) / design_scale
        shift_up = (640.0 - origin_design[1]) / design_scale
        cam.location = cam.location - right * shift_right - up * shift_up
        bpy.context.view_layer.update()
        return cam

    # Orbit around the vertical centre axis of the room (logical 0.5,0.5) and zoom about the
    # room's vertical centre. The pivot keeps the same screen pixel as the yaw=0 view so the
    # room turns/zooms in place instead of drifting around the frame.
    az = math.radians(45.0 + yaw_deg)
    scale = design_scale * zoom
    toward = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))
    cam.data.sensor_fit = "HORIZONTAL"
    cam.data.ortho_scale = 720.0 / scale
    cam.location = toward * 24.0
    cam.rotation_euler = (-toward).to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()
    basis = cam.rotation_euler.to_matrix()
    right = basis @ Vector((1.0, 0.0, 0.0))
    up = basis @ Vector((0.0, 1.0, 0.0))
    pivot_world = Vector(wp(0.5, 0.5, 0.45))
    pivot_px = (
        360.0,
        299.5 + 0.55 * design_scale * math.cos(el) + 0.70710678 * design_scale * math.sin(el),
    )
    co = world_to_camera_view(scene, cam, pivot_world)
    cur_px = co.x * 720.0
    cur_py = (1.0 - co.y) * 1280.0
    cam.location = cam.location - right * ((pivot_px[0] - cur_px) / scale) + up * ((pivot_px[1] - cur_py) / scale)
    bpy.context.view_layer.update()
    return cam


def project(cam, scene, x, y, z):
    co = world_to_camera_view(scene, cam, Vector(wp(x, y, z)))
    return [round(co.x * 720.0, 2), round((1.0 - co.y) * 1280.0, 2)]


def build_room(design_scale=425.0, origin_design=None, style="default", elevation_deg=60.0, tag="", bed_model="builtin", chair_model="builtin", yaw_deg=0.0, zoom=1.0):
    open_studio()
    scene = bpy.context.scene
    # Projection JSON is computed in the 720x1280 design aspect; keep this aspect for all
    # higher-resolution renders as well (normalized camera coords are unchanged).
    scene.render.resolution_x = 720
    scene.render.resolution_y = 1280
    scene.render.resolution_percentage = 100
    # Remove any non-light/non-camera leftovers from the studio file.
    for obj in list(scene.objects):
        if obj.type not in {"CAMERA", "LIGHT"}:
            bpy.data.objects.remove(obj, do_unlink=True)
    # Remove extra collections (keep scene collection).
    for coll in list(bpy.data.collections):
        if coll.users == 0 or coll.name.startswith("REF_"):
            bpy.data.collections.remove(coll)

    if origin_design is None:
        origin_design = (360.0, 299.5 + design_scale * math.cos(math.radians(elevation_deg)))
    cam = setup_camera(scene, design_scale, origin_design, elevation_deg, yaw_deg=yaw_deg, zoom=zoom)
    m = setup_materials(style)
    base_coll, base_root = make_layer("RoomBase")
    front_coll, front_root = make_layer("RoomFront")

    build_shell(m, base_coll, base_root)
    build_rug(m, base_coll, base_root)
    build_door_and_window(m, base_coll, base_root)
    # Selected corner cabinet for the p1 bedroom: A · 奶油拱门开放柜 (W13 §11.12).
    import cabinet_variants as cv

    cv.build_cream_arch(m, base_coll, base_root, front_coll, front_root)
    if bed_model == "builtin":
        build_bed(m, base_coll, base_root)
    else:
        import_external_model(bed_model, base_coll)
    build_desk(m, base_coll, base_root, front_coll, front_root)
    if chair_model == "builtin":
        build_chair(m, base_coll, base_root)
    else:
        import_external_model(chair_model, base_coll)
    build_flat_suitcase(m, base_coll, base_root)
    bpy.context.view_layer.update()

    # Slot calibration JSON.
    bed_spec = EXTERNAL_MODELS.get(bed_model)
    chair_spec = EXTERNAL_MODELS.get(chair_model)
    slots = host_slots(
        bed_surface_z=bed_spec["surface_z"] if bed_spec else None,
        chair_surface_z=chair_spec["surface_z"] if chair_spec else None,
    )
    out_slots = []
    for s in slots:
        out_slots.append(
            {
                "host": s["host"],
                "logical": {"x": s["x"], "y": s["y"], "z": s["z"]},
                "size": s["size"],
                "screen": project(cam, scene, s["x"], s["y"], s["z"]),
                "surfaceScreen": project(cam, scene, s["x"], s["y"], s["surfaceZ"]),
            }
        )
    ox, oy, oz = RUG_GRID["cx"], RUG_GRID["cy"], 0.02
    rug_outline = []
    for i in range(40):
        a = (math.pi * 2 * i) / 40
        rug_outline.append(project(cam, scene, ox + math.cos(a) * RUG_GRID["rx"], oy + math.sin(a) * RUG_GRID["ry"], 0.02))
    data = {
        "design": {"w": 720, "h": 1280},
        "camera": {
            "designScale": design_scale,
            "originDesign": list(origin_design),
            "origin": project(cam, scene, 0, 0, 0),
            "xAxis": project(cam, scene, 1, 0, 0),
            "yAxis": project(cam, scene, 0, 1, 0),
            "zAxis": project(cam, scene, 0, 0, 1),
        },
        "slots": out_slots,
        "rug": {"grid": RUG_GRID, "centerScreen": project(cam, scene, ox, oy, 0.02), "outline": rug_outline},
        "suitcase": {
            "logical": SUITCASE,
            "centerScreen": project(
                cam,
                scene,
                (SUITCASE["x0"] + SUITCASE["x1"]) / 2.0,
                (SUITCASE["y0"] + SUITCASE["y1"]) / 2.0,
                0.075,
            ),
        },
        "shelfTops": cv.CABINET_META["cream_arch"]["shelfTops"],
        "externalModels": {"bed": bed_model, "chair": chair_model},
    }
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    style_prefix = "storage_room" if style == "default" else f"storage_room_{style}"
    tag_suffix = f"_{tag}" if tag else ""
    slots_name = f"{style_prefix}{tag_suffix}_slots.json"
    # Include elevation in the calibration JSON for traceability.
    data["camera"]["elevationDeg"] = elevation_deg
    data["camera"]["yawDeg"] = yaw_deg
    data["camera"]["zoom"] = zoom
    (OUT_DIR / slots_name).write_text(json.dumps(data, indent=2), encoding="utf8")
    print("[room] slots:", json.dumps(data["camera"]), "first slot:", out_slots[0]["screen"])
    return base_coll, front_coll, cam, scene


def configure_render_device(scene, mode="auto"):
    """Select Cycles render device: auto prefers GPU (OptiX > CUDA > HIP > oneAPI) with CPU fallback."""
    if mode == "cpu":
        scene.cycles.device = "CPU"
        print("[room] render device: CPU (forced)")
        return "CPU"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
    except Exception as exc:  # pragma: no cover - defensive for older Blender builds
        print(f"[room] cycles preferences unavailable ({exc}); falling back to CPU")
        scene.cycles.device = "CPU"
        return "CPU"
    for backend in ("OPTIX", "CUDA", "HIP", "ONEAPI"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            gpu_devices = [d for d in prefs.devices if d.type == backend]
            if not gpu_devices:
                continue
            for device in prefs.devices:
                device.use = device.type == backend
            scene.cycles.device = "GPU"
            try:
                scene.cycles.denoiser = "OPTIX" if backend == "OPTIX" else "OPENIMAGEDENOISE"
            except Exception:
                pass
            print(f"[room] render device: GPU ({backend}: {gpu_devices[0].name}, {len(gpu_devices)} device(s))")
            return backend
        except Exception as exc:
            print(f"[room] GPU backend {backend} unavailable: {exc}")
    scene.cycles.device = "CPU"
    print("[room] render device: CPU (no compatible GPU backend found)")
    return "CPU"


def main():
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--samples", type=int, default=48)
    parser.add_argument("--scale", type=int, default=2)
    parser.add_argument("--draft", action="store_true")
    parser.add_argument("--style", choices=["default", "p1", "p2", "p3"], default="default")
    parser.add_argument("--elevation", type=float, default=60.0, help="camera elevation above horizontal (deg)")
    parser.add_argument("--tag", default="", help="optional filename tag for experiment renders")
    parser.add_argument("--bed-model", choices=["builtin", "double-bed", "single-bed"], default="builtin")
    parser.add_argument("--chair-model", choices=["builtin", "dining-chair", "bentwood-chair"], default="builtin")
    parser.add_argument("--yaw", type=float, default=0.0, help="orbit yaw around room centre axis (deg)")
    parser.add_argument("--zoom", type=float, default=1.0, help="zoom factor around room centre (1 = fit room)")
    parser.add_argument("--device", choices=["auto", "cpu", "gpu"], default="auto", help="Cycles render device")
    parser.add_argument("--no-render", action="store_true")
    args = parser.parse_args(argv)

    base_coll, front_coll, cam, scene = build_room(
        style=args.style,
        elevation_deg=args.elevation,
        tag=args.tag,
        bed_model=args.bed_model,
        chair_model=args.chair_model,
        yaw_deg=args.yaw,
        zoom=args.zoom,
    )
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16 if args.draft else args.samples
    scene.cycles.use_denoising = True
    configure_render_device(scene, args.device)
    scene.render.resolution_x = 720 * args.scale
    scene.render.resolution_y = 1280 * args.scale
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    render_cfg = STYLE_RENDER.get(args.style, STYLE_RENDER["default"])
    scene.view_settings.exposure = render_cfg["exposure"]
    # Slightly brighter, airy world so the room reads warm like the item sprite renders.
    if scene.world is not None:
        scene.world.use_nodes = True
        bg = scene.world.node_tree.nodes.get("Background")
        if bg is not None:
            wc = render_cfg["world_color"]
            bg.inputs["Color"].default_value = (wc[0], wc[1], wc[2], 1.0)
            bg.inputs["Strength"].default_value = render_cfg["world_strength"]
    if args.no_render:
        return

    base_coll.hide_render = False
    front_coll.hide_render = True
    suffix = "@2x" if args.scale == 2 else "@1x"
    if args.draft:
        suffix = "_draft"
    file_prefix = "storage_room" if args.style == "default" else f"storage_room_{args.style}"
    if args.tag:
        file_prefix += f"_{args.tag}"
    scene.render.filepath = str(OUT_DIR / f"{file_prefix}_base{suffix}.png")
    bpy.ops.render.render(write_still=True)
    print("[room] rendered base", scene.render.filepath)

    base_coll.hide_render = True
    front_coll.hide_render = False
    scene.render.filepath = str(OUT_DIR / f"{file_prefix}_front{suffix}.png")
    bpy.ops.render.render(write_still=True)
    print("[room] rendered front", scene.render.filepath)


if __name__ == "__main__":
    main()
