#!/usr/bin/env python3
"""Render static layout-variant previews for the first house rooms.

This is a design-preview script only; it does not produce runtime frame sets or slot JSON.
It reuses the studio, materials and furniture builders from build_room.py and composes
three additional room layouts (study / living / attic) next to the existing p1 bedroom.

Run from project root:
    blender -b -P art-source/blender/storage/build_room_variants.py -- --variant study
    blender -b -P art-source/blender/storage/build_room_variants.py -- --variant all
"""
from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_room as br  # noqa: E402
import cabinet_variants as cv  # noqa: E402

OUT_DIR = br.ROOT / "docs/preview/redesign"
CAMERA_YAW = 0.0


def setup_scene(style: str, yaw: float | None = None):
    br.open_studio()
    scene = bpy.context.scene
    for obj in list(scene.objects):
        if obj.type not in {"CAMERA", "LIGHT"}:
            bpy.data.objects.remove(obj, do_unlink=True)
    for coll in list(bpy.data.collections):
        if coll.users == 0 or coll.name.startswith("REF_"):
            bpy.data.collections.remove(coll)
    # setup_camera() keeps the room pivot fixed on screen using 720x1280 reference pixels;
    # the render aspect MUST already be 720x1280 before calling it (studio.blend default differs).
    scene.render.resolution_x = 720
    scene.render.resolution_y = 1280
    scene.render.resolution_percentage = 100
    origin = (360.0, 299.5 + 425.0 * math.cos(math.radians(36.0)))
    cam = br.setup_camera(scene, 425.0, origin, 36.0, yaw_deg=CAMERA_YAW if yaw is None else yaw, zoom=1.0)
    m = br.setup_materials(style)
    base_coll, base_root = br.make_layer("RoomBase")
    br.build_shell(m, base_coll, base_root)
    br.build_rug(m, base_coll, base_root)
    br.build_door_and_window(m, base_coll, base_root)
    return scene, cam, m, base_coll, base_root


def _wardrobe_slots(variant: str):
    """8 cabinet slots calibrated to the selected cabinet of THIS variant (W13 §11.12)."""
    design = cv.CABINET_BY_ROOM[variant]
    return cv.cabinet_slots(design, size=36)


def variant_slots(variant: str):
    """Item host slots calibrated to THIS variant's own furniture geometry.

    Never reuse the p1 bedroom slot table for another layout: every variant must declare
    its own 14 logical positions so runtime items sit on real surfaces and occluder
    proxies can be generated from the same coordinates.
    """
    if variant not in cv.CABINET_BY_ROOM:
        raise ValueError(f"variant_slots: unknown variant {variant}")
    slots = _wardrobe_slots(variant)
    if variant == "study":
        for y in (0.41, 0.52, 0.63):
            slots.append({"host": "desk", "x": 0.105, "y": y, "z": 0.33, "surfaceZ": 0.30, "size": 52})
        # Builtin chair (x .30-.42, y .46-.58) seat top z=.236.
        slots.append({"host": "chair", "x": 0.36, "y": 0.55, "z": 0.26, "surfaceZ": 0.236, "size": 52})
        # Window bench cushion top z=.245; front edge strip clear of the two cushions.
        slots.append({"host": "bench", "x": 0.55, "y": 0.235, "z": 0.245, "surfaceZ": 0.245, "size": 52})
        slots.append({"host": "bench", "x": 0.79, "y": 0.235, "z": 0.245, "surfaceZ": 0.245, "size": 52})
    elif variant == "living":
        # Clean coffee table top (no clutter objects) z=.195.
        slots.append({"host": "table", "x": 0.54, "y": 0.56, "z": 0.195, "surfaceZ": 0.195, "size": 52})
        slots.append({"host": "table", "x": 0.675, "y": 0.56, "z": 0.195, "surfaceZ": 0.195, "size": 52})
        # Sofa seat cushions top z=.305; front strip in front of the throw pillows.
        slots.append({"host": "sofa", "x": 0.595, "y": 0.305, "z": 0.305, "surfaceZ": 0.305, "size": 52})
        slots.append({"host": "sofa", "x": 0.745, "y": 0.305, "z": 0.305, "surfaceZ": 0.305, "size": 52})
        # Small round side table top z=.30 and floor pouf top z=.19.
        slots.append({"host": "sidetable", "x": 0.35, "y": 0.41, "z": 0.30, "surfaceZ": 0.30, "size": 52})
        slots.append({"host": "pouf", "x": 0.36, "y": 0.62, "z": 0.19, "surfaceZ": 0.19, "size": 52})
    else:
        raise ValueError(f"variant_slots: unknown variant {variant}")
    return slots


def render_variant(scene, style: str, name: str, samples: int = 48):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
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
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(OUT_DIR / f"room-variant-{name}.png")
    bpy.ops.render.render(write_still=True)
    print("[variant] rendered", scene.render.filepath)


def add_book_stack(m, coll, root, x, y, z, count=2, w=0.045, d=0.11, h=0.024):
    mats = [m["book_a"], m["book_b"], m["cream"]]
    zz = z
    for i in range(count):
        yy = y + i * 0.012
        br.lbox(f"Book_{x:.2f}_{y:.2f}_{i}", x, x + w, yy, yy + d, zz, zz + h, mats[i % len(mats)], coll, root, bevel=0.004)
        zz += h


def add_plant(m, coll, root, x, y, scale=1.0):
    br.lcyl_z("PlantPot", x, y, 0.0, 0.16 * scale, 0.06 * scale, m["plant_pot"], coll, root, vertices=24, bevel=0.01)
    br.lcyl_z("PlantSoil", x, y, 0.155 * scale, 0.165 * scale, 0.052 * scale, m["wood_dark"], coll, root, vertices=20, bevel=0.002)
    br.lcyl_z("PlantStem", x, y, 0.16 * scale, 0.42 * scale, 0.012 * scale, m["leaf"], coll, root, vertices=12, bevel=0.002)
    leaves = [
        (0.0, 0.0, 0.50, 0.12, (1.0, 0.72, 0.62)),
        (0.07, 0.02, 0.44, 0.10, (1.15, 0.62, 0.55)),
        (-0.07, 0.03, 0.42, 0.10, (1.15, 0.62, 0.55)),
        (0.02, -0.07, 0.43, 0.10, (0.65, 1.12, 0.55)),
        (-0.03, 0.07, 0.40, 0.09, (0.65, 1.12, 0.55)),
    ]
    for i, (dx, dy, z, r, sc) in enumerate(leaves):
        br.lsphere(f"PlantLeaf_{i}", x + dx * scale, y + dy * scale, z * scale, r * scale, m["leaf"], coll, root, scale=sc)


def add_floor_lamp(m, coll, root, x, y):
    br.lcyl_z("LampBase", x, y, 0.0, 0.026, 0.085, m["brass"], coll, root, vertices=24, bevel=0.008)
    br.lcyl_z("LampPole", x, y, 0.026, 0.78, 0.012, m["brass"], coll, root, vertices=16, bevel=0.003)
    shade = br.lsphere("LampShade", x, y, 0.86, 0.115, m["cream"], coll, root, scale=(1.0, 1.0, 0.72))
    shade.data.materials.clear()
    shade.data.materials.append(m["cream_soft"])
    glow = br.lsphere("LampGlow", x, y, 0.79, 0.055, m["wardrobe_glow"], coll, root, scale=(1.0, 1.0, 0.8))
    return shade, glow


def build_variant_scene(variant: str, yaw: float | None = None):
    """Build a room variant and return (scene, cam, materials, coll, root).

    Shared by static previews and the runtime frame/occluder/slot pipeline so both always
    use identical geometry, camera and slot calibration.
    """
    if variant == "study":
        style = "p3"
        scene, cam, m, coll, root = setup_scene(style, yaw)
        cv.build_midcentury(m, coll, root, coll, root)
        br.build_desk(m, coll, root, coll, root)
        br.build_chair(m, coll, root)
        # Window seat bench on the right side (replaces the bed).
        br.lbox("BenchPlinth", 0.48, 0.86, 0.075, 0.265, 0.025, 0.06, m["wood_dark"], coll, root, bevel=0.01)
        br.lbox("BenchBase", 0.48, 0.86, 0.07, 0.27, 0.06, 0.18, m["wood"], coll, root, bevel=0.018)
        br.lbox("BenchCushion", 0.49, 0.85, 0.08, 0.26, 0.18, 0.245, m["cream"], coll, root, bevel=0.038)
        br.lbox("BenchPillowA", 0.515, 0.605, 0.095, 0.20, 0.24, 0.37, m["cushion"], coll, root, bevel=0.032)
        br.lbox("BenchPillowB", 0.745, 0.835, 0.095, 0.20, 0.24, 0.37, m["blanket"], coll, root, bevel=0.032)
        # Books and tray on the bench.
        add_book_stack(m, coll, root, 0.63, 0.12, 0.245, 2, 0.042, 0.11, 0.022)
        # Round reading side table + books.
        br.lcyl_z("SideTableTop", 0.62, 0.44, 0.195, 0.23, 0.105, m["wood_light"], coll, root, vertices=36, bevel=0.01)
        br.lcyl_z("SideTablePole", 0.62, 0.44, 0.03, 0.195, 0.024, m["wood"], coll, root, vertices=20, bevel=0.005)
        br.lcyl_z("SideTableFoot", 0.62, 0.44, 0.0, 0.03, 0.075, m["wood"], coll, root, vertices=28, bevel=0.008)
        add_book_stack(m, coll, root, 0.585, 0.40, 0.23, 2, 0.04, 0.085, 0.02)
        # Floor lamp.
        add_floor_lamp(m, coll, root, 0.865, 0.52)
        # Floating shelves on the right wall left of the window.
        for i, z in enumerate((0.58, 0.76)):
            br.lbox(f"WallShelf_{i}", 0.19, 0.43, 0.012, 0.07, z, z + 0.022, m["wood_light"], coll, root, bevel=0.006)
            br.lbox(f"WallShelfBracket_{i}", 0.22, 0.24, 0.02, 0.06, z - 0.035, z, m["wood"], coll, root, bevel=0.004)
            br.lbox(f"WallShelfBracket2_{i}", 0.38, 0.40, 0.02, 0.06, z - 0.035, z, m["wood"], coll, root, bevel=0.004)
        add_book_stack(m, coll, root, 0.235, 0.022, 0.602, 3, 0.04, 0.09, 0.024)
        add_book_stack(m, coll, root, 0.33, 0.022, 0.602, 2, 0.042, 0.10, 0.024)
        br.lcyl_z("ShelfPlantPot", 0.39, 0.045, 0.782, 0.845, 0.032, m["plant_pot"], coll, root, vertices=20, bevel=0.006)
        br.lsphere("ShelfPlantLeaf", 0.39, 0.045, 0.885, 0.045, m["leaf"], coll, root, scale=(1.0, 1.0, 1.15))
        # Small potted plant in the front-left corner.
        add_plant(m, coll, root, 0.12, 0.86, 0.9)
        # Wall frame on the right wall near the door.
        br.lbox("StudyFrame", 0.22, 0.40, 0.014, 0.032, 0.33, 0.47, m["wood"], coll, root, bevel=0.006)
        br.lbox("StudyFrameArt", 0.236, 0.384, 0.011, 0.017, 0.345, 0.455, m["cream"], coll, root, bevel=0.0)
        return scene, cam, m, coll, root
    if variant == "living":
        style = "p2"
        scene, cam, m, coll, root = setup_scene(style, yaw)
        cv.build_cane_brass(m, coll, root, coll, root)
        build_sofa(m, coll, root)
        # Low coffee table (kept clear of clutter so the two host slots sit on the tabletop).
        br.lbox("CoffeeTop", 0.49, 0.73, 0.47, 0.65, 0.155, 0.195, m["wood_light"], coll, root, bevel=0.04)
        for i, (lx, ly) in enumerate([(0.525, 0.505), (0.695, 0.505), (0.525, 0.615), (0.695, 0.615)]):
            br.lcyl_z(f"CoffeeLeg_{i}", lx, ly, 0.0, 0.155, 0.02, m["wood"], coll, root, vertices=16, bevel=0.005)
        # Potted plant and floor lamp for silhouette variety.
        add_plant(m, coll, root, 0.12, 0.84, 1.15)
        add_floor_lamp(m, coll, root, 0.34, 0.12)
        # Framed art on the wall between door and window.
        br.lbox("LivingFrame", 0.22, 0.42, 0.014, 0.032, 0.36, 0.56, m["wood"], coll, root, bevel=0.006)
        br.lbox("LivingFrameArt", 0.238, 0.402, 0.011, 0.017, 0.378, 0.542, m["blanket"], coll, root, bevel=0.0)
        br.lbox("LivingFrameArt2", 0.255, 0.385, 0.010, 0.016, 0.40, 0.52, m["cream"], coll, root, bevel=0.0)
        # Small round side table + pouf to host extra items on real surfaces.
        br.lcyl_z("LivingSideTop", 0.35, 0.41, 0.255, 0.30, 0.095, m["wood_light"], coll, root, vertices=36, bevel=0.008)
        br.lcyl_z("LivingSidePole", 0.35, 0.41, 0.03, 0.255, 0.022, m["wood"], coll, root, vertices=20, bevel=0.004)
        br.lcyl_z("LivingSideFoot", 0.35, 0.41, 0.0, 0.03, 0.068, m["wood"], coll, root, vertices=28, bevel=0.006)
        br.lcyl_z("LivingPoufBody", 0.36, 0.62, 0.025, 0.19, 0.072, m["cushion"], coll, root, vertices=32, bevel=0.032)
        br.lcyl_z("LivingPoufStitch", 0.36, 0.62, 0.170, 0.184, 0.052, m["blanket"], coll, root, vertices=28, bevel=0.004)
        # Book stack tucked against the cabinet base.
        add_book_stack(m, coll, root, 0.26, 0.25, 0.0, 2, 0.05, 0.12, 0.03)
        return scene, cam, m, coll, root
    raise ValueError(f"build_variant_scene: unknown variant {variant}")


def build_study():
    scene, cam, m, coll, root = build_variant_scene("study")
    render_variant(scene, "p3", "study")


def build_sofa(m, coll, root):
    x0, x1, y0, y1 = 0.45, 0.89, 0.06, 0.34
    for i, (lx, ly) in enumerate([(x0 + 0.045, y0 + 0.06), (x1 - 0.045, y0 + 0.06), (x0 + 0.045, y1 - 0.06), (x1 - 0.045, y1 - 0.06)]):
        br.lcyl_z(f"SofaLeg_{i}", lx, ly, 0.0, 0.075, 0.024, m["wood_dark"], coll, root, vertices=20, bevel=0.006)
    br.lbox("SofaBase", x0, x1, y0, y1, 0.075, 0.225, m["wood"], coll, root, bevel=0.035)
    br.lbox("SofaBackFrame", x0 + 0.01, x1 - 0.01, y0, y0 + 0.095, 0.20, 0.53, m["blanket"], coll, root, bevel=0.05)
    br.lbox("SofaArmL", x0, x0 + 0.06, y0 + 0.02, y1, 0.20, 0.37, m["cream_soft"], coll, root, bevel=0.035)
    br.lbox("SofaArmR", x1 - 0.06, x1, y0 + 0.02, y1, 0.20, 0.37, m["cream_soft"], coll, root, bevel=0.035)
    # Two seat + two back cushions.
    for i, (cx0, cx1) in enumerate([(x0 + 0.075, x0 + 0.215), (x0 + 0.225, x1 - 0.075)]):
        br.lbox(f"SofaSeat_{i}", cx0, cx1, y0 + 0.105, y1 - 0.008, 0.225, 0.305, m["cream"], coll, root, bevel=0.038)
        br.lbox(f"SofaBack_{i}", cx0, cx1, y0 + 0.065, y0 + 0.15, 0.30, 0.50, m["blanket"], coll, root, bevel=0.04)
    # Throw pillows.
    br.lbox("SofaPillowA", x0 + 0.10, x0 + 0.20, y0 + 0.155, y0 + 0.23, 0.305, 0.41, m["cushion"], coll, root, bevel=0.035, rot_z=-10)
    br.lbox("SofaPillowB", x0 + 0.265, x0 + 0.36, y0 + 0.16, y0 + 0.235, 0.305, 0.40, m["cream_soft"], coll, root, bevel=0.035, rot_z=8)


def build_living():
    scene, cam, m, coll, root = build_variant_scene("living")
    render_variant(scene, "p2", "living")


def build_attic():
    style = "p1"
    scene, cam, m, coll, root = setup_scene(style)
    cv.build_corner_arc(m, coll, root, coll, root)
    cardboard = br.new_material("Room_Cardboard", br.argb((0.83, 0.67, 0.48)), roughness=0.9, sheen=0.15)
    tape = br.new_material("Room_Tape", br.argb((0.95, 0.88, 0.76)), roughness=0.55, coat=0.1)
    # Moving boxes stacked on the right side where the bed used to be.
    br.lbox("MovingBoxBig", 0.52, 0.85, 0.10, 0.35, 0.0, 0.32, cardboard, coll, root, bevel=0.02)
    br.lbox("MovingBoxTapeTop", 0.665, 0.705, 0.098, 0.352, 0.32, 0.326, tape, coll, root, bevel=0.003)
    br.lbox("MovingBoxTapeFront", 0.665, 0.705, 0.10, 0.104, 0.0, 0.32, tape, coll, root, bevel=0.002)
    br.lbox("MovingBoxLabel", 0.56, 0.63, 0.30, 0.302, 0.16, 0.25, m["cream"], coll, root, bevel=0.0)
    br.lbox("MovingBoxMid", 0.56, 0.78, 0.145, 0.31, 0.32, 0.52, cardboard, coll, root, bevel=0.018)
    br.lbox("MovingBoxMidTape", 0.655, 0.69, 0.143, 0.312, 0.52, 0.526, tape, coll, root, bevel=0.003)
    br.lbox("MovingBoxSmall", 0.39, 0.50, 0.42, 0.56, 0.0, 0.20, cardboard, coll, root, bevel=0.016)
    br.lbox("MovingBoxSmallTape", 0.435, 0.465, 0.418, 0.562, 0.20, 0.206, tape, coll, root, bevel=0.003)
    # Old trunk on the left-front side.
    br.lbox("TrunkBase", 0.20, 0.45, 0.76, 0.93, 0.02, 0.20, m["wood"], coll, root, bevel=0.025)
    br.lbox("TrunkLid", 0.20, 0.45, 0.76, 0.93, 0.20, 0.255, m["wood_light"], coll, root, bevel=0.03)
    for i, bx in enumerate((0.245, 0.405)):
        br.lbox(f"TrunkStrap_{i}", bx - 0.016, bx + 0.016, 0.755, 0.935, 0.02, 0.257, m["leather"], coll, root, bevel=0.004)
        br.lbox(f"TrunkBuckle_{i}", bx - 0.024, bx + 0.024, 0.748, 0.76, 0.165, 0.21, m["brass"], coll, root, bevel=0.006)
    br.lbox("TrunkHandle", 0.30, 0.35, 0.745, 0.77, 0.17, 0.195, m["leather"], coll, root, bevel=0.01)
    # Flat suitcase near the front-right corner.
    br.build_flat_suitcase(m, coll, root)
    # A small stool and a rolled blanket in the corner.
    br.lcyl_z("AtticStoolTop", 0.31, 0.60, 0.22, 0.26, 0.10, m["cushion"], coll, root, vertices=28, bevel=0.02)
    for i, (lx, ly) in enumerate([(0.26, 0.55), (0.36, 0.55), (0.26, 0.65), (0.36, 0.65)]):
        br.lcyl_z(f"AtticStoolLeg_{i}", lx, ly, 0.0, 0.22, 0.016, m["wood"], coll, root, vertices=14, bevel=0.004)
    br.lcyl_z("RolledBlanket", 0.86, 0.58, 0.02, 0.16, 0.065, m["blanket"], coll, root, vertices=24, bevel=0.02)
    render_variant(scene, style, "attic")


def main():
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--variant", choices=["study", "living", "attic", "all"], default="all")
    ap.add_argument("--samples", type=int, default=48)
    args = ap.parse_args(argv)
    variants = ["study", "living", "attic"] if args.variant == "all" else [args.variant]
    for v in variants:
        if v == "study":
            build_study()
        elif v == "living":
            build_living()
        elif v == "attic":
            build_attic()
        # apply samples handled inside per-variant render? pass global after rebuild
        print(f"[variant] done {v}")


if __name__ == "__main__":
    main()
