#!/usr/bin/env python3
"""Build the storage pilot assets from the shared studio scene.

Usage (Blender 4.5):
    blender -b -P art-source/blender/storage/build_pilot.py -- --asset camera
    blender -b -P art-source/blender/storage/build_pilot.py -- --asset suitcase
    blender -b -P art-source/blender/storage/build_pilot.py -- --asset desk

Outputs:
    art-source/blender/storage/<asset>.blend
(render with art-source/blender/_studio/render_batch.py and
 art-source/manifests/render-jobs.storage-pilot.json).
"""

from __future__ import annotations

import argparse
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[3]
STUDIO_BLEND = ROOT / "art-source/blender/_studio/studio.blend"
OUT_DIR = ROOT / "art-source/blender/storage"


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--asset", required=True, choices=["desk", "suitcase", "camera"])
    parser.add_argument("--studio", default=str(STUDIO_BLEND))
    return parser.parse_args(argv)


def open_studio() -> None:
    bpy.ops.wm.open_mainfile(filepath=str(STUDIO_BLEND))
    ref = bpy.data.collections.get("REF_CalibrationBoard")
    if ref is not None:
        for obj in list(ref.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.collections.remove(ref)


def new_material(
    name: str,
    color: tuple[float, float, float, float],
    roughness: float = 0.5,
    metallic: float = 0.0,
    coat: float = 0.0,
    emission: tuple[float, float, float, float] | None = None,
    emission_strength: float = 0.0,
    sheen: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf is None:
        return mat
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    for key, value in (
        ("Coat Weight", coat),
        ("Coat Roughness", 0.08),
        ("Sheen Weight", sheen),
    ):
        if key in bsdf.inputs:
            bsdf.inputs[key].default_value = value
    if emission is not None:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_subject() -> tuple[bpy.types.Collection, bpy.types.Object]:
    coll = bpy.data.collections.new("Subject")
    bpy.context.scene.collection.children.link(coll)
    root = bpy.data.objects.new("SubjectRoot", None)
    root.empty_display_size = 0.3
    coll.objects.link(root)
    return coll, root


def link_to_subject(obj: bpy.types.Object, coll: bpy.types.Collection, root: bpy.types.Object) -> None:
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    coll.objects.link(obj)
    obj.parent = root


def add_box(
    name: str,
    size: tuple[float, float, float],
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    coll: bpy.types.Collection,
    root: bpy.types.Object,
    bevel: float = 0.04,
    rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    obj.rotation_euler = rotation
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(40)
        mod.harden_normals = True
        wn = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
        wn.keep_sharp = True
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.data.materials.append(mat)
    link_to_subject(obj, coll, root)
    return obj


def add_cyl(
    name: str,
    radius: float,
    depth: float,
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    coll: bpy.types.Collection,
    root: bpy.types.Object,
    axis: str = "z",
    vertices: int = 48,
    bevel: float = 0.02,
) -> bpy.types.Object:
    rot = (0.0, math.radians(90) if axis == "x" else 0.0, math.radians(90) if axis == "y" else 0.0)
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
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


def add_sphere(
    name: str,
    radius: float,
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    coll: bpy.types.Collection,
    root: bpy.types.Object,
    scale: tuple[float, float, float] = (1.0, 1.0, 1.0),
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=radius, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.data.materials.append(mat)
    link_to_subject(obj, coll, root)
    return obj


def add_torus(
    name: str,
    major: float,
    minor: float,
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    coll: bpy.types.Collection,
    root: bpy.types.Object,
    rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=48, minor_segments=16, location=loc, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.data.materials.append(mat)
    link_to_subject(obj, coll, root)
    return obj


def wood_material(name: str, tint: tuple[float, float, float]) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.58
    bsdf.inputs["Coat Weight"].default_value = 0.12
    coord = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (0.55, 5.0, 1.0)
    wave = nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "X"
    wave.wave_profile = "SIN"
    wave.inputs["Scale"].default_value = 1.35
    wave.inputs["Distortion"].default_value = 4.0
    wave.inputs["Detail"].default_value = 3.0
    wave.inputs["Detail Scale"].default_value = 1.6
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 3.2
    noise.inputs["Detail"].default_value = 6.0
    noise.inputs["Roughness"].default_value = 0.6
    mix = nodes.new("ShaderNodeMixRGB")
    mix.blend_type = "MIX"
    mix.inputs["Fac"].default_value = 0.35
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.18
    ramp.color_ramp.elements[0].color = (tint[0] * 0.55, tint[1] * 0.55, tint[2] * 0.55, 1.0)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (tint[0], tint[1], tint[2], 1.0)
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.16
    bump.inputs["Distance"].default_value = 0.03
    links.new(coord.outputs["Object"], mapping.inputs["Vector"])
    links.new(mapping.outputs["Vector"], wave.inputs["Vector"])
    links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    links.new(wave.outputs["Fac"], mix.inputs["Color1"])
    links.new(noise.outputs["Fac"], mix.inputs["Color2"])
    links.new(mix.outputs["Color"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(mix.outputs["Color"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def build_desk() -> None:
    coll, root = make_subject()
    # Underlay in case any plank gap shows through.
    under_mat = new_material("M_DeskGap", (0.09, 0.05, 0.025, 1.0), roughness=0.85)
    add_box("DeskUnderlay", (30.0, 30.0, 0.2), (0.0, 0.0, -0.16), under_mat, coll, root, bevel=0.0)

    random.seed(20261226)
    woods = [
        wood_material("M_WoodA", (0.62, 0.36, 0.17)),
        wood_material("M_WoodB", (0.56, 0.31, 0.145)),
        wood_material("M_WoodC", (0.68, 0.42, 0.21)),
    ]
    x_min, x_max = -11.0, 11.0
    y_min, y_max = -10.5, 10.5
    board_w = 1.08
    gap = 0.035
    row = 0
    y = y_min
    while y < y_max:
        start = x_min - random.uniform(0.0, 2.0)
        while start < x_max:
            length = random.uniform(4.5, 7.5)
            end = min(start + length, x_max)
            if end - start < 0.5:
                break
            mat = random.choice(woods)
            cx = (start + end) / 2
            cy = y + board_w / 2
            add_box(
                f"DeskPlank_{row}_{int(cx * 10)}",
                (end - start - gap, board_w - gap, 0.09),
                (cx, cy, -0.045),
                mat,
                coll,
                root,
                bevel=0.028,
            )
            start = end
        y += board_w
        row += 1

    # Soft warm top light for the large background surface (keeps the studio key/fill/rim intact).
    data = bpy.data.lights.new("DeskSoftbox", type="AREA")
    data.energy = 1500.0
    data.size = 16.0
    data.color = (1.0, 0.94, 0.84)
    light = bpy.data.objects.new("DeskSoftbox", data)
    bpy.context.scene.collection.children["Studio"].objects.link(light)
    light.location = Vector((-7.0, 3.5, 10.0))
    direction = Vector((0.0, 0.0, 0.0)) - light.location
    light.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    bpy.context.scene.render.film_transparent = False


def build_suitcase() -> None:
    coll, root = make_subject()
    shell = new_material("M_SuitcaseCream", (0.82, 0.68, 0.48, 1.0), roughness=0.62, coat=0.12)
    shell_dark = new_material("M_SuitcaseTrim", (0.58, 0.44, 0.29, 1.0), roughness=0.68)
    lining = new_material("M_LiningGreen", (0.025, 0.16, 0.105, 1.0), roughness=0.88, sheen=0.4)
    lining_edge = new_material("M_LiningEdge", (0.05, 0.24, 0.16, 1.0), roughness=0.85)
    grid_mat = new_material("M_GridGold", (0.62, 0.50, 0.20, 1.0), roughness=0.55)
    dot_mat = new_material("M_GridDot", (0.95, 0.85, 0.55, 1.0), roughness=0.45, emission=(0.9, 0.75, 0.4, 1.0), emission_strength=0.12)
    metal = new_material("M_Brass", (0.72, 0.55, 0.25, 1.0), roughness=0.28, metallic=0.9)
    zipper_mat = new_material("M_Zipper", (0.11, 0.09, 0.07, 1.0), roughness=0.5, metallic=0.25)
    rubber = new_material("M_Handle", (0.30, 0.17, 0.08, 1.0), roughness=0.55)

    outer = 3.1
    half = outer / 2
    wall_t = 0.20
    wall_center = half - wall_t / 2
    base_h = 0.16
    wall_h = 0.36
    wall_top = base_h + wall_h

    # Base and four walls (cream shell).
    add_box("SuitcaseBase", (outer, outer, base_h), (0.0, 0.0, base_h / 2), shell, coll, root, bevel=0.07)
    add_box("WallFront", (outer, wall_t, wall_h), (0.0, -wall_center, base_h + wall_h / 2), shell, coll, root, bevel=0.055)
    add_box("WallBack", (outer, wall_t, wall_h), (0.0, wall_center, base_h + wall_h / 2), shell, coll, root, bevel=0.055)
    add_box("WallLeft", (wall_t, outer - 0.02, wall_h), (-wall_center, 0.0, base_h + wall_h / 2), shell, coll, root, bevel=0.055)
    add_box("WallRight", (wall_t, outer - 0.02, wall_h), (wall_center, 0.0, base_h + wall_h / 2), shell, coll, root, bevel=0.055)

    # Darker corner bumpers.
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_box(
                f"Corner_{sx}_{sy}",
                (0.34, 0.34, 0.30),
                (sx * (half - 0.10), sy * (half - 0.10), 0.17),
                shell_dark,
                coll,
                root,
                bevel=0.09,
            )
            add_cyl(f"Rivet_{sx}_{sy}", 0.035, 0.04, (sx * (half - 0.11), sy * (half - 0.11), 0.335), metal, coll, root, bevel=0.01)

    # Deep green lining floor.
    inner = 2 * (half - wall_t)
    lining_t = 0.06
    add_box("LiningFloor", (inner, inner, lining_t), (0.0, 0.0, base_h + lining_t / 2), lining, coll, root, bevel=0.02)
    lining_top = base_h + lining_t

    # Lining panels on inner walls.
    panel_h = wall_h - 0.05
    panel_z = base_h + 0.03 + panel_h / 2
    add_box("LiningPanelFront", (inner - 0.02, 0.025, panel_h), (0.0, -(half - wall_t) + 0.0125, panel_z), lining_edge, coll, root, bevel=0.01)
    add_box("LiningPanelBack", (inner - 0.02, 0.025, panel_h), (0.0, (half - wall_t) - 0.0125, panel_z), lining_edge, coll, root, bevel=0.01)
    add_box("LiningPanelLeft", (0.025, inner - 0.02, panel_h), (-(half - wall_t) + 0.0125, 0.0, panel_z), lining_edge, coll, root, bevel=0.01)
    add_box("LiningPanelRight", (0.025, inner - 0.02, panel_h), ((half - wall_t) - 0.0125, 0.0, panel_z), lining_edge, coll, root, bevel=0.01)

    # 6x6 grid: subtle gold seams + cell-center dots.
    cell = inner / 6.0
    for i in range(1, 6):
        offset = -inner / 2 + i * cell
        add_box(f"GridV_{i}", (0.014, inner - 0.06, 0.008), (offset, 0.0, lining_top + 0.004), grid_mat, coll, root, bevel=0.004)
        add_box(f"GridH_{i}", (inner - 0.06, 0.014, 0.008), (0.0, offset, lining_top + 0.004), grid_mat, coll, root, bevel=0.004)
    for gx in range(6):
        for gy in range(6):
            px = -inner / 2 + (gx + 0.5) * cell
            py = -inner / 2 + (gy + 0.5) * cell
            add_cyl(f"GridDot_{gx}_{gy}", 0.032, 0.012, (px, py, lining_top + 0.008), dot_mat, coll, root, vertices=20, bevel=0.004)

    # Zipper track around the rim + pull.
    zip_z = wall_top + 0.012
    rim_pos = half - 0.09
    add_box("ZipTrackFront", (outer - 0.18, 0.075, 0.05), (0.0, -rim_pos, zip_z), zipper_mat, coll, root, bevel=0.018)
    add_box("ZipTrackBack", (outer - 0.18, 0.075, 0.05), (0.0, rim_pos, zip_z), zipper_mat, coll, root, bevel=0.018)
    add_box("ZipTrackLeft", (0.075, outer - 0.25, 0.05), (-rim_pos, 0.0, zip_z), zipper_mat, coll, root, bevel=0.018)
    add_box("ZipTrackRight", (0.075, outer - 0.25, 0.05), (rim_pos, 0.0, zip_z), zipper_mat, coll, root, bevel=0.018)
    add_box("ZipPullBody", (0.12, 0.16, 0.055), (0.95, -half - 0.015, wall_top - 0.06), metal, coll, root, bevel=0.015)
    add_torus("ZipPullRing", 0.075, 0.018, (0.95, -half - 0.06, wall_top - 0.16), metal, coll, root, rotation=(math.radians(90), 0.0, 0.0))

    # Leather side handle on the front side.
    for sx in (-1, 1):
        add_box(f"HandleLug_{sx}", (0.12, 0.14, 0.10), (sx * 0.48, -half - 0.015, wall_top - 0.13), metal, coll, root, bevel=0.03)
    add_torus("HandleArc", 0.42, 0.055, (0.0, -half - 0.14, wall_top - 0.10), rubber, coll, root, rotation=(math.radians(90), 0.0, 0.0))

    # Small brass brand plate on the front wall.
    add_box("FrontPlate", (0.42, 0.03, 0.12), (0.0, -half - 0.008, 0.30), metal, coll, root, bevel=0.02)

    root.scale = (0.92, 0.92, 0.92)
    root.location = (0.11, 0.11, 0.0)


def build_camera(coll=None, root=None) -> None:
    standalone = coll is None or root is None
    if standalone:
        coll, root = make_subject()
    body_mat = new_material("M_CamBody", (0.92, 0.62, 0.16, 1.0), roughness=0.40, coat=0.45)
    orange = new_material("M_CamOrange", (1.0, 0.28, 0.04, 1.0), roughness=0.36, coat=0.5)
    charcoal = new_material("M_CamCharcoal", (0.055, 0.065, 0.085, 1.0), roughness=0.42, coat=0.25)
    silver = new_material("M_CamSilver", (0.78, 0.80, 0.84, 1.0), roughness=0.24, metallic=0.85)
    brass = new_material("M_CamBrass", (0.86, 0.63, 0.25, 1.0), roughness=0.25, metallic=0.9)
    glass = new_material("M_CamGlass", (0.015, 0.06, 0.22, 1.0), roughness=0.06, metallic=0.45, coat=0.9)
    glass_inner = new_material("M_CamGlassInner", (0.02, 0.025, 0.05, 1.0), roughness=0.12, coat=0.7)
    flash = new_material("M_CamFlash", (0.97, 0.94, 0.82, 1.0), roughness=0.18, coat=0.4, emission=(1.0, 0.95, 0.8, 1.0), emission_strength=0.25)
    highlight = new_material("M_CamHighlight", (1.0, 1.0, 1.0, 1.0), roughness=0.1, emission=(1.0, 1.0, 1.0, 1.0), emission_strength=1.6)

    # Main rounded body: front is +X (se screen direction), top is +Z.
    body_c = (-0.10, 0.0, 0.82)
    add_box("Body", (2.05, 1.32, 1.44), body_c, body_mat, coll, root, bevel=0.22)
    # Top plate accent and bottom shadow strip.
    add_box("BodyTopPlate", (1.55, 1.05, 0.10), (-0.15, 0.0, 1.55), charcoal, coll, root, bevel=0.09)
    # Orange trim band on the front-below-lens area.
    add_box("FrontTrim", (0.07, 1.08, 0.15), (0.935, 0.0, 0.33), orange, coll, root, bevel=0.035)
    add_box("SideTrim", (0.06, 0.08, 1.05), (0.52, -0.68, 0.86), orange, coll, root, bevel=0.03)
    add_box("SideTrim2", (0.06, 0.08, 1.05), (0.52, 0.68, 0.86), orange, coll, root, bevel=0.03)

    # Grip on the front-left (visible side).
    add_box("Grip", (0.28, 0.34, 1.18), (0.86, -0.50, 0.82), charcoal, coll, root, bevel=0.12)
    add_box("GripAccent", (0.29, 0.10, 0.78), (0.87, -0.66, 0.82), orange, coll, root, bevel=0.045)

    # Lens assembly protruding along +X.
    lens_z = 0.86
    add_cyl("LensMount", 0.62, 0.20, (1.00, 0.08, lens_z), silver, coll, root, axis="x", bevel=0.04)
    add_cyl("LensOrangeRing", 0.56, 0.10, (1.11, 0.08, lens_z), orange, coll, root, axis="x", bevel=0.025)
    add_cyl("LensBarrel", 0.50, 0.22, (1.20, 0.08, lens_z), charcoal, coll, root, axis="x", bevel=0.03)
    add_cyl("LensBrassRing", 0.45, 0.06, (1.29, 0.08, lens_z), brass, coll, root, axis="x", bevel=0.015)
    add_cyl("LensGlass", 0.39, 0.05, (1.325, 0.08, lens_z), glass, coll, root, axis="x", bevel=0.01)
    add_cyl("LensPupil", 0.20, 0.04, (1.345, 0.08, lens_z), glass_inner, coll, root, axis="x", bevel=0.01)
    # Cartoon glass highlight.
    add_sphere("LensGlint", 0.075, (1.365, 0.19, 1.01), highlight, coll, root, scale=(0.18, 1.0, 0.55))
    add_sphere("LensGlint2", 0.035, (1.36, -0.01, 0.72), highlight, coll, root, scale=(0.18, 1.0, 0.7))

    # Top controls: shutter, mode dial, flash, viewfinder.
    add_cyl("ShutterBase", 0.17, 0.09, (-0.28, -0.30, 1.62), silver, coll, root, bevel=0.03)
    add_cyl("ShutterButton", 0.12, 0.12, (-0.28, -0.30, 1.69), orange, coll, root, bevel=0.04)
    add_cyl("ModeDial", 0.23, 0.14, (-0.48, 0.30, 1.64), charcoal, coll, root, bevel=0.04)
    add_cyl("ModeDialTop", 0.17, 0.05, (-0.48, 0.30, 1.725), silver, coll, root, bevel=0.02)
    add_box("FlashPanel", (0.34, 0.55, 0.055), (0.28, 0.18, 1.625), flash, coll, root, bevel=0.025)
    add_box("FlashFrame", (0.40, 0.62, 0.025), (0.28, 0.18, 1.60), silver, coll, root, bevel=0.02)
    add_box("Viewfinder", (0.20, 0.30, 0.08), (-0.78, -0.28, 1.60), charcoal, coll, root, bevel=0.03)
    add_box("ViewfinderGlass", (0.12, 0.21, 0.03), (-0.78, -0.28, 1.645), glass, coll, root, bevel=0.015)

    # Side strap lugs.
    for sy in (-1, 1):
        add_cyl(f"StrapLug_{sy}", 0.055, 0.10, (-0.55, sy * 0.69, 1.34), brass, coll, root, axis="y", bevel=0.015)
        add_torus(f"StrapRing_{sy}", 0.11, 0.022, (-0.55, sy * 0.76, 1.30), silver, coll, root, rotation=(math.radians(90), 0.0, 0.0))

    # Small brand-like dot marks (generic, no real brand).
    for i in range(3):
        add_cyl(f"FrontDot_{i}", 0.028, 0.025, (0.955, 0.25 + i * 0.09, 1.30), charcoal, coll, root, axis="x", vertices=20, bevel=0.005)

    # Fit and center in the 480x480 (2x of 240) frame (standalone pilot render only;
    # build_icons.py frames the camera itself for the 4 turntable orientations).
    if standalone:
        root.scale = (0.84, 0.84, 0.84)
        root.location = (0.18, 0.18, -0.05)


def main() -> None:
    args = parse_args()
    open_studio()
    if args.asset == "desk":
        build_desk()
    elif args.asset == "suitcase":
        build_suitcase()
    else:
        build_camera()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / f"{args.asset}.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(out_path))
    print(f"[storage-pilot] saved {out_path}")


if __name__ == "__main__":
    main()
