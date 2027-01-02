#!/usr/bin/env python3
"""Render the detailed first-house single-floor overview (W13 §10 / preview ⑤).

Builds a 11.2 x 8.4 house shell with the four furnished rooms using the same furniture
builders / materials as the room variants, then renders a fixed-angle isometric still.
No rotation frames, no slot JSON: the overview is a pan/zoom static illustration.
"""
from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_room as br  # noqa: E402
import build_room_variants as bv  # noqa: E402
import cabinet_variants as cv  # noqa: E402

OUT_DIR = br.ROOT / "art-source/renders/storage/room"

# Room footprints in house logical coords (x east, y south; same as runtime house-plan).
BEDROOM = {"x0": 0.0, "x1": 4.6, "y0": 0.2, "y1": 4.4}
STORAGE = {"x0": 0.0, "x1": 3.2, "y0": 4.4, "y1": 8.4}
STUDY = {"x0": 6.6, "x1": 9.8, "y0": 0.2, "y1": 3.6}
LIVING_MAIN = {"x0": 6.6, "x1": 11.2, "y0": 3.6, "y1": 8.4}
Z_SCALE = 2.05


def apply_room_transform(root, rect, z_scale=Z_SCALE):
    # local logical x -> house X (world Y), local logical y -> house Y (world X)
    w = rect["x1"] - rect["x0"]
    d = rect["y1"] - rect["y0"]
    root.scale = (d, w, z_scale)
    root.location = (rect["y0"], rect["x0"], 0.0)


def make_room(name):
    coll, root = br.make_layer(name)
    return coll, root


def build_bedroom_group(m):
    coll, root = make_room("RoomBedroom")
    cv.build_cream_arch(m, coll, root, coll, root)
    br.import_external_model("double-bed", coll)
    br.build_desk(m, coll, root, coll, root)
    br.import_external_model("dining-chair", coll)
    for obj in list(coll.objects):
        if obj is not root and obj.parent is None:
            obj.parent = root
    apply_room_transform(root, BEDROOM)
    return coll


def build_study_group(m):
    coll, root = make_room("RoomStudy")
    cv.build_midcentury(m, coll, root, coll, root)
    br.build_desk(m, coll, root, coll, root)
    br.build_chair(m, coll, root)
    br.lbox("BenchPlinth", 0.48, 0.86, 0.075, 0.265, 0.025, 0.06, m["wood_dark"], coll, root, bevel=0.01)
    br.lbox("BenchBase", 0.48, 0.86, 0.07, 0.27, 0.06, 0.18, m["wood"], coll, root, bevel=0.018)
    br.lbox("BenchCushion", 0.49, 0.85, 0.08, 0.26, 0.18, 0.245, m["cream"], coll, root, bevel=0.038)
    br.lbox("BenchPillowA", 0.515, 0.605, 0.095, 0.20, 0.24, 0.37, m["cushion"], coll, root, bevel=0.032)
    br.lbox("BenchPillowB", 0.745, 0.835, 0.095, 0.20, 0.24, 0.37, m["blanket"], coll, root, bevel=0.032)
    bv.add_book_stack(m, coll, root, 0.63, 0.12, 0.245, 2, 0.042, 0.11, 0.022)
    br.lcyl_z("SideTableTop", 0.62, 0.44, 0.195, 0.23, 0.105, m["wood_light"], coll, root, vertices=36, bevel=0.01)
    br.lcyl_z("SideTablePole", 0.62, 0.44, 0.03, 0.195, 0.024, m["wood"], coll, root, vertices=20, bevel=0.005)
    br.lcyl_z("SideTableFoot", 0.62, 0.44, 0.0, 0.03, 0.075, m["wood"], coll, root, vertices=28, bevel=0.008)
    bv.add_book_stack(m, coll, root, 0.585, 0.40, 0.23, 2, 0.04, 0.085, 0.02)
    bv.add_floor_lamp(m, coll, root, 0.865, 0.52)
    for i, z in enumerate((0.58, 0.76)):
        br.lbox(f"WallShelf_{i}", 0.19, 0.43, 0.012, 0.07, z, z + 0.022, m["wood_light"], coll, root, bevel=0.006)
    bv.add_book_stack(m, coll, root, 0.235, 0.022, 0.602, 3, 0.04, 0.09, 0.024)
    bv.add_book_stack(m, coll, root, 0.33, 0.022, 0.602, 2, 0.042, 0.10, 0.024)
    br.lcyl_z("ShelfPlantPot", 0.39, 0.045, 0.782, 0.845, 0.032, m["plant_pot"], coll, root, vertices=20, bevel=0.006)
    br.lsphere("ShelfPlantLeaf", 0.39, 0.045, 0.885, 0.045, m["leaf"], coll, root, scale=(1.0, 1.0, 1.15))
    bv.add_plant(m, coll, root, 0.12, 0.86, 0.9)
    apply_room_transform(root, STUDY)
    return coll


def build_living_group(m):
    coll, root = make_room("RoomLiving")
    cv.build_cane_brass(m, coll, root, coll, root)
    bv.build_sofa(m, coll, root)
    br.lbox("CoffeeTop", 0.49, 0.73, 0.47, 0.65, 0.155, 0.195, m["wood_light"], coll, root, bevel=0.04)
    for i, (lx, ly) in enumerate([(0.525, 0.505), (0.695, 0.505), (0.525, 0.615), (0.695, 0.615)]):
        br.lcyl_z(f"CoffeeLeg_{i}", lx, ly, 0.0, 0.155, 0.02, m["wood"], coll, root, vertices=16, bevel=0.005)
    bv.add_book_stack(m, coll, root, 0.52, 0.52, 0.195, 2, 0.05, 0.11, 0.026)
    br.lbox("CoffeeTray", 0.625, 0.70, 0.54, 0.61, 0.195, 0.208, m["brass"], coll, root, bevel=0.008)
    br.lcyl_z("CoffeeCup", 0.665, 0.575, 0.208, 0.25, 0.026, m["cream"], coll, root, vertices=20, bevel=0.008)
    bv.add_plant(m, coll, root, 0.12, 0.84, 1.15)
    bv.add_floor_lamp(m, coll, root, 0.34, 0.12)
    bv.add_book_stack(m, coll, root, 0.26, 0.25, 0.0, 2, 0.05, 0.12, 0.03)
    apply_room_transform(root, LIVING_MAIN)
    return coll


def build_storage_group(m):
    coll, root = make_room("RoomStorage")
    cv.build_corner_arc(m, coll, root, coll, root)
    cardboard = br.new_material("Room_Cardboard", br.argb((0.83, 0.67, 0.48)), roughness=0.9, sheen=0.15)
    tape = br.new_material("Room_Tape", br.argb((0.95, 0.88, 0.76)), roughness=0.55, coat=0.1)
    br.lbox("MovingBoxBig", 0.52, 0.85, 0.10, 0.35, 0.0, 0.32, cardboard, coll, root, bevel=0.02)
    br.lbox("MovingBoxTapeTop", 0.665, 0.705, 0.098, 0.352, 0.32, 0.326, tape, coll, root, bevel=0.003)
    br.lbox("MovingBoxTapeFront", 0.665, 0.705, 0.10, 0.104, 0.0, 0.32, tape, coll, root, bevel=0.002)
    br.lbox("MovingBoxMid", 0.56, 0.78, 0.145, 0.31, 0.32, 0.52, cardboard, coll, root, bevel=0.018)
    br.lbox("MovingBoxMidTape", 0.655, 0.69, 0.143, 0.312, 0.52, 0.526, tape, coll, root, bevel=0.003)
    br.lbox("MovingBoxSmall", 0.39, 0.50, 0.42, 0.56, 0.0, 0.20, cardboard, coll, root, bevel=0.016)
    br.lbox("TrunkBase", 0.20, 0.45, 0.76, 0.93, 0.02, 0.20, m["wood"], coll, root, bevel=0.025)
    br.lbox("TrunkLid", 0.20, 0.45, 0.76, 0.93, 0.20, 0.255, m["wood_light"], coll, root, bevel=0.03)
    for i, bx in enumerate((0.245, 0.405)):
        br.lbox(f"TrunkStrap_{i}", bx - 0.016, bx + 0.016, 0.755, 0.935, 0.02, 0.257, m["leather"], coll, root, bevel=0.004)
    br.build_flat_suitcase(m, coll, root)
    br.lcyl_z("AtticStoolTop", 0.31, 0.60, 0.22, 0.26, 0.10, m["cushion"], coll, root, vertices=28, bevel=0.02)
    for i, (lx, ly) in enumerate([(0.26, 0.55), (0.36, 0.55), (0.26, 0.65), (0.36, 0.65)]):
        br.lcyl_z(f"AtticStoolLeg_{i}", lx, ly, 0.0, 0.22, 0.016, m["wood"], coll, root, vertices=14, bevel=0.004)
    br.lcyl_z("RolledBlanket", 0.86, 0.58, 0.02, 0.16, 0.065, m["blanket"], coll, root, vertices=24, bevel=0.02)
    apply_room_transform(root, STORAGE)
    return coll


def floor_rect(m, coll, root, x0, x1, y0, y1, mat):
    return br.lbox("Floor", x0, x1, y0, y1, 0.0, 0.06, mat, coll, root, bevel=0.01)


def wall_box(m, coll, root, x0, x1, y0, y1, z0, z1, mat, name="Wall", *extra, bevel=0.025):
    return br.lbox(name, x0, x1, y0, y1, z0, z1, mat, coll, root, bevel=bevel)


def build_house_shell(m):
    coll, root = make_room("HouseShell")
    # foundation
    br.lbox("HouseFoundation", -0.25, 11.45, -0.25, 8.65, -0.35, -0.02, m["wood_dark"], coll, root, bevel=0.05)
    # floors (wood) with slightly different tones, cream tiles in hall
    floor_rect(m, coll, root, 0.0, 4.6, 0.2, 4.4, m["floor_a"])
    floor_rect(m, coll, root, 0.0, 4.6, 4.4, 8.4, m["floor_c"])
    floor_rect(m, coll, root, 6.6, 9.8, 0.2, 3.6, m["floor_b"])
    floor_rect(m, coll, root, 6.6, 11.2, 3.6, 8.4, m["floor_a"])
    floor_rect(m, coll, root, 9.8, 11.2, 0.2, 3.6, m["floor_c"])
    # hall laminate
    for hp in [(4.6, 6.6, 0.2, 8.4), (3.2, 4.6, 4.4, 8.4)]:
        floor_rect(m, coll, root, *hp, m["cream_soft"])
    # hall tile strips
    for i in range(7):
        x = 4.6 + i * 0.5
        if x < 6.6:
            br.lbox("HallTileLine", x - 0.01, x + 0.01, 0.25, 8.35, 0.061, 0.064, m["cream"], coll, root, bevel=0.0)
    for i in range(6):
        y = 4.65 + i * 0.6
        br.lbox("HallTileLineY", 4.65, 6.55, y - 0.01, y + 0.01, 0.061, 0.064, m["cream"], coll, root, bevel=0.0)

    H = 2.0
    LOW = 0.28
    PART = 0.42
    wall_mat = m["wall"]
    # --- exterior north wall y=0..0.2: windows at bedroom 1.2..3.2, hall 5.0..6.2, study 7.4..8.8
    def north_seg(xa, xb, z1=H):
        if xb > xa:
            wall_box(m, coll, root, xa, xb, 0.0, 0.2, 0.0, z1, wall_mat, "WallN")
    for xa, xb in [(0, 1.2), (3.2, 5.0), (6.2, 7.4), (8.8, 11.2)]:
        north_seg(xa, xb)
    for xa, xb in [(1.2, 3.2), (5.0, 6.2), (7.4, 8.8)]:
        wall_box(m, coll, root, xa, xb, 0.0, 0.2, 0.0, 0.65, wall_mat, "WallNSill")
        wall_box(m, coll, root, xa, xb, 0.0, 0.2, 1.55, H, wall_mat, "WallNLintel")
        wall_box(m, coll, root, xa + 0.06, xb - 0.06, 0.04, 0.08, 0.68, 1.52, m["sky"], "SkyN", bevel=0.01)
        wall_box(m, coll, root, xa, xb, 0.0, 0.2, 0.63, 0.68, m["wood_light"], "SillN", bevel=0.01)
    # --- west exterior wall x=0..0.2: window y=1.2..2.8
    for ya, yb in [(0.2, 1.2), (2.8, 8.4)]:
        wall_box(m, coll, root, 0.0, 0.2, ya, yb, 0.0, H, wall_mat, "WallW")
    wall_box(m, coll, root, 0.0, 0.2, 1.2, 2.8, 0.0, 0.65, wall_mat, "WallWSill")
    wall_box(m, coll, root, 0.0, 0.2, 1.2, 2.8, 1.55, H, wall_mat, "WallWLintel")
    wall_box(m, coll, root, 0.04, 0.08, 1.26, 2.74, 0.68, 1.52, m["sky"], "SkyW", bevel=0.01)
    # --- front cutaway walls (south/east) low, with gaps for entrance / windows
    # south y=8.4..8.2? use wall strip y=8.2..8.4 inside footprint, low cutaway
    south_segments = [(0.0, 0.6, "wall"), (0.6, 1.8, "win"), (1.8, 3.8, "wall"), (5.0, 7.4, "wall"), (7.4, 9.4, "win"), (9.4, 11.2, "wall")]
    for xa, xb, kind in south_segments:
        wall_box(m, coll, root, xa, xb, 8.2, 8.4, 0.0, LOW, m["wood_light"] if kind == "win" else wall_mat, "WallS")
    # entrance frame
    wall_box(m, coll, root, 3.8, 5.0, 8.22, 8.4, 0.0, 0.05, m["wood_dark"], "DoorSill")
    east_segments = [(0.2, 1.0, "wall"), (1.0, 2.4, "win"), (2.4, 4.4, "wall"), (4.4, 6.4, "win"), (6.4, 8.2, "wall")]
    for ya, yb, kind in east_segments:
        wall_box(m, coll, root, 11.0, 11.2, ya, yb, 0.0, LOW, m["wood_light"] if kind == "win" else wall_mat, "WallE")

    # --- interior partitions (low cutaway) with door gaps
    # x=4.6 partition: bedroom east wall y 0.2..2.6 & 3.6..4.4
    wall_box(m, coll, root, 4.53, 4.67, 0.2, 2.6, 0.0, PART, wall_mat, "Part")
    wall_box(m, coll, root, 4.53, 4.67, 3.6, 4.4, 0.0, PART, wall_mat, "Part")
    # bedroom / storage-foyer wall y=4.4 x0..4.6
    wall_box(m, coll, root, 0.2, 4.6, 4.33, 4.47, 0.0, PART, wall_mat, "Part")
    # storage east wall x=3.2 y4.4..5.4 & 6.4..8.2 (door 5.4..6.4)
    wall_box(m, coll, root, 3.13, 3.27, 4.4, 5.4, 0.0, PART, wall_mat, "Part")
    wall_box(m, coll, root, 3.13, 3.27, 6.4, 8.2, 0.0, PART, wall_mat, "Part")
    # hall east wall x=6.6: study door gap 1.4..2.4, living arch 4.8..6.2
    wall_box(m, coll, root, 6.53, 6.67, 0.2, 1.4, 0.0, PART, wall_mat, "Part")
    wall_box(m, coll, root, 6.53, 6.67, 2.4, 4.8, 0.0, PART, wall_mat, "Part")
    wall_box(m, coll, root, 6.53, 6.67, 6.2, 8.2, 0.0, PART, wall_mat, "Part")
    # study / living wall y=3.6 x6.6..9.8
    wall_box(m, coll, root, 6.6, 9.8, 3.53, 3.67, 0.0, PART, wall_mat, "Part")
    # study/nook wall x=9.8 y0.2..3.6
    wall_box(m, coll, root, 9.73, 9.87, 0.2, 3.6, 0.0, PART, wall_mat, "Part")
    # door leaves (thin wood panels at openings, low cutaway height PART)
    door_mat = m["wood"]
    wall_box(m, coll, root, 4.5, 4.54, 2.62, 3.58, 0.0, 0.38, door_mat, "DoorLeaf")
    wall_box(m, coll, root, 3.1, 3.14, 5.42, 6.38, 0.0, 0.38, m["orange"], "DoorLeafStorage")
    wall_box(m, coll, root, 6.64, 6.68, 1.42, 2.38, 0.0, 0.38, door_mat, "DoorLeafStudy")
    # rugs in rooms (house logical coords)
    br.ldisk("RugBedroom", 2.3, 2.9, 0.065, 0.08, 1.15, 0.8, m["rug"], coll, root, segments=48, bevel=0.005)
    br.ldisk("RugBedroomIn", 2.3, 2.9, 0.08, 0.09, 0.85, 0.58, m["rug_cream"], coll, root, segments=40, bevel=0.004)
    br.ldisk("RugLiving", 8.9, 6.3, 0.065, 0.08, 1.55, 1.15, m["rug"], coll, root, segments=48, bevel=0.005)
    br.ldisk("RugLivingIn", 8.9, 6.3, 0.08, 0.09, 1.15, 0.82, m["rug_cream"], coll, root, segments=40, bevel=0.004)
    br.ldisk("RugStudy", 8.2, 1.9, 0.065, 0.08, 0.85, 0.65, m["rug_accent"], coll, root, segments=40, bevel=0.004)
    # hall doormat + side bench + coat rail
    br.lbox("Doormat", 3.9, 4.9, 7.2, 7.9, 0.065, 0.09, m["doormat"], coll, root, bevel=0.02)
    br.lbox("FoyerBench", 3.28, 3.6, 6.6, 7.9, 0.065, 0.34, m["wood_light"], coll, root, bevel=0.025)
    br.lbox("FoyerBenchTop", 3.25, 3.63, 6.55, 7.95, 0.34, 0.42, m["wood"], coll, root, bevel=0.02)
    # living nook reading chair + shelf + plant (actual house coords)
    br.lbox("NookShelf", 10.1, 10.9, 0.32, 0.62, 0.06, 1.25, m["wood"], coll, root, bevel=0.03)
    br.lbox("NookShelfTop", 10.05, 10.95, 0.28, 0.64, 1.25, 1.32, m["wood_light"], coll, root, bevel=0.02)
    br.lbox("NookChairSeat", 10.1, 10.8, 1.65, 2.35, 0.06, 0.45, m["cushion"], coll, root, bevel=0.07)
    br.lbox("NookChairBack", 10.15, 10.85, 1.6, 1.86, 0.45, 1.05, m["blanket"], coll, root, bevel=0.07)
    br.lcyl_z("NookPlantPot", 10.5, 2.9, 0.06, 0.42, 0.18, m["plant_pot"], coll, root, vertices=24, bevel=0.02)
    for i, (dx, dy, z, r) in enumerate([(0, 0, 0.95, 0.28), (0.22, 0.05, 0.8, 0.22), (-0.2, 0.08, 0.82, 0.22), (0.02, -0.18, 0.76, 0.2)]):
        br.lsphere(f"NookLeaf_{i}", 10.5 + dx, 2.9 + dy, z, r, m["leaf"], coll, root, scale=(1.0, 0.8, 0.55))
    # wall frames on right wall left of window (thin boxes on y=0.22 plane inside)
    br.lbox("PicFrameA", 0.55, 1.05, 0.22, 0.26, 1.1, 1.6, m["wood"], coll, root, bevel=0.01)
    br.lbox("PicFrameAIn", 0.62, 0.98, 0.26, 0.28, 1.17, 1.53, m["book_b"], coll, root, bevel=0.0)
    br.lbox("PicFrameB", 0.38, 0.6, 0.22, 0.26, 1.2, 1.65, m["wood"], coll, root, bevel=0.01)
    return coll


def setup_camera_and_lights(scene):
    # remove studio lights; add large soft lights for the house scale
    for obj in list(bpy.data.objects):
        if obj.type == "LIGHT":
            bpy.data.objects.remove(obj, do_unlink=True)
    cam = scene.camera
    if cam is None:
        cam_data = bpy.data.cameras.new("HouseCam")
        cam = bpy.data.objects.new("HouseCam", cam_data)
        scene.collection.objects.link(cam)
        scene.camera = cam
    cam.data.type = "ORTHO"
    az = math.radians(45.0)
    el = math.radians(36.0)
    toward = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))
    # look at house centre: logical (5.6,4.2) -> world (4.2,5.6)
    target = Vector((4.2, 5.6, 0.7))
    cam.data.ortho_scale = 15.6
    cam.location = target + toward * 32.0
    cam.rotation_euler = (-toward).to_track_quat("-Z", "Y").to_euler()

    def add_area(name, world_loc, energy, size, color=(1.0, 0.92, 0.85)):
        data = bpy.data.lights.new(name, type="AREA")
        data.energy = energy
        data.size = size
        data.color = color
        obj = bpy.data.objects.new(name, data)
        scene.collection.objects.link(obj)
        obj.location = world_loc
        direction = target - Vector(world_loc)
        obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return obj

    add_area("KeyLight", (-5.0, -2.0, 11.0), 420, 9.0, (1.0, 0.93, 0.86))
    add_area("FillLight", (12.0, -1.0, 9.0), 240, 9.0, (0.95, 0.93, 1.0))
    add_area("RimLight", (3.0, 14.0, 9.0), 280, 8.0, (1.0, 0.9, 0.82))
    # warm sun for crisp shadows
    sun_data = bpy.data.lights.new("HouseSun", type="SUN")
    sun_data.energy = 1.1
    sun_data.angle = math.radians(8)
    sun_data.color = (1.0, 0.9, 0.78)
    sun = bpy.data.objects.new("HouseSun", sun_data)
    scene.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(52), math.radians(-12), math.radians(38))
    return cam


def main():
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--samples", type=int, default=64)
    ap.add_argument("--scale", type=float, default=1.5)
    ap.add_argument("--out", default="house_overview_p1@2x.png")
    args = ap.parse_args(argv)

    br.open_studio()
    scene = bpy.context.scene
    for obj in list(scene.objects):
        if obj.type not in {"CAMERA", "LIGHT"}:
            bpy.data.objects.remove(obj, do_unlink=True)
    for coll in list(bpy.data.collections):
        if coll.users == 0 or coll.name.startswith("REF_"):
            bpy.data.collections.remove(coll)
    m = br.setup_materials("p1")
    build_house_shell(m)
    build_bedroom_group(m)
    build_study_group(m)
    build_living_group(m)
    build_storage_group(m)
    cam = setup_camera_and_lights(scene)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = True
    br.configure_render_device(scene, "auto")
    scene.render.resolution_x = int(1440 * args.scale)
    scene.render.resolution_y = int(1200 * args.scale)
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = -0.15
    if scene.world is not None:
        scene.world.use_nodes = True
        bg = scene.world.node_tree.nodes.get("Background")
        if bg is not None:
            bg.inputs["Color"].default_value = (0.46, 0.36, 0.35, 1.0)
            bg.inputs["Strength"].default_value = 0.45
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(OUT_DIR / args.out)
    bpy.ops.render.render(write_still=True)
    print("[house-overview] rendered", scene.render.filepath)


if __name__ == "__main__":
    main()
