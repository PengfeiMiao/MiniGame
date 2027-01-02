#!/usr/bin/env python3
"""Corner cabinet concepts for the click-to-pack rooms (preview-only models).

Each builder mirrors build_room.build_wardrobe(m, coll, root, front_coll, front_root) so it can
be swapped into bedroom/study/living/attic scenes for in-room preview renders:

  A. cream_arch     奶油拱门开放柜   — 柔拱顶 + 抽屉 + 侧板凹槽（推荐卧室）
  B. cane_brass     藤编黄铜展示柜   — 细腿 + 藤编侧板 + 黄铜围栏（推荐客厅）
  C. midcentury     中古圆角书柜     — 圆润木壳 + 圆腿黄铜脚套（推荐书房）
  D. corner_arc     转角弧面置物架   — 1/4 圆弧层板 + 弧形底座抽屉（推荐打包间/未来转角）

All coordinates use the same logical room system as build_room.py: x depth from left wall,
y along back wall, z up. Only existing palette materials are used (m[...]), so each preview
inherits the room style (p1/p2/p3).
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_room as br  # noqa: E402


def _link_mesh(name, verts, faces, mat, coll, root, bevel=0.01, smooth=True):
    mesh = bpy.data.meshes.new(name + "Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    coll.objects.link(obj)
    obj.parent = root
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(38)
        mod.harden_normals = True
        obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    for poly in obj.data.polygons:
        poly.use_smooth = smooth
    obj.data.materials.append(mat)
    return obj


def _prism_yz(name, pts, x0, x1, mat, coll, root, bevel=0.01):
    """Extrude a 2D (y, z) profile along logical x (front/back depth)."""
    n = len(pts)
    verts = [(y, x, z) for x in (x0, x1) for (y, z) in pts]
    faces = [tuple(range(n, 2 * n)), tuple(range(n - 1, -1, -1))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    return _link_mesh(name, verts, faces, mat, coll, root, bevel=bevel)


def _arc_slab(name, cx, cy, r, z0, z1, mat, coll, root, a0=0.0, a1=90.0, seg=22, bevel=0.01):
    """Quarter-round (or wedge) horizontal shelf slab in logical x/y."""
    pts = [(cx, cy)]
    for i in range(seg + 1):
        a = math.radians(a0 + (a1 - a0) * i / seg)
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    n = len(pts)
    verts = [(y, x, z1) for (x, y) in pts] + [(y, x, z0) for (x, y) in pts]
    faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    return _link_mesh(name, verts, faces, mat, coll, root, bevel=bevel)


def _arch_profile(y0, y1, z_base, z_side, rise, seg=20):
    pts = [(y0, z_base), (y0, z_side)]
    for i in range(1, seg):
        t = i / seg
        y = y0 + (y1 - y0) * t
        dz = rise * math.sqrt(max(0.0, 1.0 - ((t - 0.5) / 0.5) ** 2))
        pts.append((y, z_side + dz))
    pts += [(y1, z_side), (y1, z_base)]
    return pts


def _cyl_log(name, radius, length, x, y, z, axis_logical, mat, coll, root, vertices=16, bevel=0.003):
    """Cylinder along logical x / y / z with the right world-axis rotation."""
    loc = br.wp(x, y, z)
    if axis_logical == "x":  # logical x = world Y
        rot = (math.radians(90), 0.0, 0.0)
    elif axis_logical == "y":  # logical y = world X
        rot = (0.0, math.radians(90), 0.0)
    else:
        rot = (0.0, 0.0, 0.0)
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=length, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = min(bevel, radius * 0.4)
        mod.segments = 2
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(40)
        mod.harden_normals = True
        obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.data.materials.append(mat)
    coll.objects.link(obj)
    obj.parent = root
    return obj


def _cyl_between(name, p0, p1, radius, mat, coll, root, vertices=14, bevel=0.002):
    a = Vector(br.wp(*p0))
    b = Vector(br.wp(*p1))
    d = b - a
    length = d.length
    if length < 1e-6:
        return None
    mid = (a + b) * 0.5
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=length, location=mid)
    obj = bpy.context.object
    obj.name = name
    obj.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = min(bevel, radius * 0.4)
        mod.segments = 2
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(40)
        mod.harden_normals = True
        obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.data.materials.append(mat)
    coll.objects.link(obj)
    obj.parent = root
    return obj


def _knob_x(br, name, x, y, z, m, coll, root, radius=0.013, depth=0.018):
    _cyl_log(name, radius, depth, x, y, z, "x", m["brass"], coll, root, vertices=24, bevel=radius * 0.35)


# --------------------------------------------------------------------------- A. cream arch


def build_cream_arch(m, coll, root, front_coll=None, front_root=None):
    """A · 奶油拱门开放柜: soft arched crown, blush drawer, fluted side panel, bright interior."""
    x0, x1 = 0.022, 0.208
    y0, y1 = 0.044, 0.348
    z_base = 0.052
    z_body = 0.892
    shelf_tops = [0.186, 0.368, 0.550, 0.732]
    shelf_t = 0.026

    # Plinth + body shell
    br.lbox("CabA_Plinth", x0 - 0.008, x1 + 0.006, y0 - 0.006, y1 + 0.006, 0.0, z_base, m["wood"], coll, root, bevel=0.014)
    br.lbox("CabA_SideL", x0, x1, y0, y0 + 0.022, z_base, z_body, m["wood_light"], coll, root, bevel=0.014)
    br.lbox("CabA_SideR", x0, x1, y1 - 0.022, y1, z_base, z_body, m["wood_light"], coll, root, bevel=0.014)
    br.lbox("CabA_Back", x0 + 0.010, x0 + 0.030, y0 + 0.018, y1 - 0.018, z_base, z_body - 0.02, m["cream_soft"], coll, root, bevel=0.008)
    # back heightening battens (soft vertical rhythm, light instead of dark)
    for i, yy in enumerate([0.105, 0.195, 0.285]):
        br.lbox(f"CabA_BackBatten_{i}", x0 + 0.029, x0 + 0.036, yy - 0.006, yy + 0.006, z_base + 0.02, z_body - 0.04, m["wall"], coll, root, bevel=0.004)
    br.lbox("CabA_Top", x0, x1, y0, y1, z_body - 0.038, z_body, m["wood_light"], coll, root, bevel=0.014)
    br.lbox("CabA_InnerTop", x0 + 0.022, x1 - 0.020, y0 + 0.020, y1 - 0.020, z_body - 0.060, z_body - 0.038, m["cream"], coll, root, bevel=0.006)

    # Arched crown: curved roof silhouette
    arch_pts = _arch_profile(y0 - 0.014, y1 + 0.014, z_body - 0.004, z_body + 0.048, 0.046)
    _prism_yz("CabA_ArchCrown", arch_pts, x0 - 0.012, x1 + 0.014, m["wood_light"], coll, root, bevel=0.010)
    # thin cream inlay band under the arch edge
    _prism_yz(
        "CabA_ArchBand",
        _arch_profile(y0 + 0.012, y1 - 0.012, z_body + 0.012, z_body + 0.026, 0.024),
        x1 + 0.010,
        x1 + 0.020,
        m["cream"],
        coll,
        root,
        bevel=0.004,
    )
    # small brass crest plate at the arch peak
    br.lsphere("CabA_Crest", 0.135, (y0 + y1) / 2.0, z_body + 0.074, 0.012, m["brass"], coll, root, scale=(0.45, 1.0, 1.0))

    # Inner side lining (cream, makes interior bright/airy)
    br.lbox("CabA_LiningL", x0 + 0.030, x0 + 0.042, y0 + 0.020, y0 + 0.026, z_base + 0.01, z_body - 0.04, m["cream"], coll, root, bevel=0.004)
    br.lbox("CabA_LiningR", x0 + 0.030, x0 + 0.042, y1 - 0.026, y1 - 0.020, z_base + 0.01, z_body - 0.04, m["cream"], coll, root, bevel=0.004)

    # Warm LED strip under top rail
    br.lbox("CabA_LightStrip", x1 - 0.040, x1 - 0.030, y0 + 0.030, y1 - 0.030, z_body - 0.052, z_body - 0.044, m["wardrobe_glow"], coll, root, bevel=0.003)

    # Vertical divider
    br.lbox("CabA_Divider", x0 + 0.030, x1 - 0.018, 0.185, 0.205, z_base + 0.01, z_body - 0.05, m["wood_light"], coll, root, bevel=0.010)

    # Four rounded shelf boards + warm front edge
    for i, top in enumerate(shelf_tops):
        br.lbox(f"CabA_Shelf_{i}", x0 + 0.030, x1 - 0.018, y0 + 0.020, y1 - 0.020, top - shelf_t, top, m["wood_light"], coll, root, bevel=0.010)
        br.lbox(f"CabA_ShelfEdge_{i}", x1 - 0.026, x1 - 0.014, y0 + 0.024, y1 - 0.024, top - shelf_t - 0.002, top + 0.002, m["wood"], coll, root, bevel=0.005)
        br.lbox(f"CabA_ShelfGlow_{i}", x0 + 0.035, x0 + 0.042, y0 + 0.034, y1 - 0.034, top - shelf_t - 0.006, top - shelf_t - 0.002, m["wardrobe_glow"], coll, root, bevel=0.002)

    # Bottom blush drawer
    br.lbox("CabA_DrawerFrame", x0 + 0.020, x1 + 0.004, y0 + 0.014, y1 - 0.014, z_base + 0.006, shelf_tops[0] - shelf_t - 0.004, m["wood_light"], coll, root, bevel=0.010)
    br.lbox("CabA_DrawerFront", x1 + 0.002, x1 + 0.014, y0 + 0.032, y1 - 0.032, z_base + 0.020, shelf_tops[0] - shelf_t - 0.018, m["cushion"], coll, root, bevel=0.012)
    br.lbox("CabA_DrawerInset", x1 + 0.012, x1 + 0.017, y0 + 0.052, y1 - 0.052, z_base + 0.036, shelf_tops[0] - shelf_t - 0.034, m["cream"], coll, root, bevel=0.006)
    for i, yy in enumerate([0.125, 0.265]):
        _knob_x(br, f"CabA_DrawerKnob_{i}", x1 + 0.017, yy, 0.112, m, coll, root, radius=0.012, depth=0.016)
        _knob_x(br, f"CabA_KnobPlate_{i}", x1 + 0.011, yy, 0.112, m, coll, root, radius=0.022, depth=0.006)

    # Front frame (stiles / rails)
    fx0, fx1 = x1 - 0.022, x1
    br.lbox("CabA_FrontStileL", fx0, fx1, y0, y0 + 0.024, z_base, z_body, m["wood_light"], coll, root, bevel=0.012)
    br.lbox("CabA_FrontStileR", fx0, fx1, y1 - 0.024, y1, z_base, z_body, m["wood_light"], coll, root, bevel=0.012)
    br.lbox("CabA_FrontTopRail", fx0, fx1, y0 + 0.022, y1 - 0.022, z_body - 0.048, z_body, m["wood_light"], coll, root, bevel=0.012)
    br.lbox("CabA_FrontBottomRail", fx0, fx1, y0 + 0.022, y1 - 0.022, z_base, z_base + 0.022, m["wood_light"], coll, root, bevel=0.008)

    # Outer visible side (y1): blush inset panel + fluted rounded slats + brass stud
    br.lbox("CabA_SidePanel", x0 + 0.028, x1 - 0.028, y1 - 0.004, y1 + 0.008, z_base + 0.035, z_body - 0.035, m["cushion"], coll, root, bevel=0.010)
    for i, xx in enumerate([0.070, 0.112, 0.154]):
        br.lcyl_z(f"CabA_SideFlute_{i}", xx, y1 + 0.010, z_base + 0.045, z_body - 0.045, 0.010, m["cream"], coll, root, vertices=18, bevel=0.004)
    br.lsphere("CabA_SideStud", 0.112, y1 + 0.013, z_base + 0.065, 0.011, m["brass"], coll, root, scale=(1.0, 0.6, 1.0))


# --------------------------------------------------------------------------- B. cane + brass


def build_cane_brass(m, coll, root, front_coll=None, front_root=None):
    """B · 藤编黄铜展示柜: slim legs, cane side/drawer, brass gallery rail, reeded back."""
    x0, x1 = 0.028, 0.212
    y0, y1 = 0.044, 0.352
    z_leg = 0.092
    z_body = 0.884
    shelf_tops = [0.274, 0.430, 0.586, 0.742]
    shelf_t = 0.024

    # Tapered look legs + brass ferrules
    for i, (lx, ly) in enumerate([(x0 + 0.030, y0 + 0.030), (x1 - 0.032, y0 + 0.030), (x0 + 0.030, y1 - 0.030), (x1 - 0.032, y1 - 0.030)]):
        br.lcyl_z(f"CabB_Leg_{i}", lx, ly, 0.026, z_leg + 0.012, 0.016, m["wood"], coll, root, vertices=20, bevel=0.005)
        br.lcyl_z(f"CabB_Ferrule_{i}", lx, ly, 0.0, 0.030, 0.018, m["brass"], coll, root, vertices=20, bevel=0.004)

    # Bottom / top plates (rounded body) + cane side panels + cream interior
    br.lbox("CabB_Bottom", x0, x1, y0, y1, z_leg, z_leg + 0.040, m["wood"], coll, root, bevel=0.014)
    br.lbox("CabB_Top", x0 - 0.006, x1 + 0.008, y0 - 0.006, y1 + 0.008, z_body - 0.046, z_body, m["wood"], coll, root, bevel=0.016)
    br.lbox("CabB_TopInset", x0 + 0.018, x1 - 0.016, y0 + 0.018, y1 - 0.018, z_body - 0.006, z_body + 0.004, m["wood_light"], coll, root, bevel=0.006)
    br.lbox("CabB_Back", x0 + 0.012, x0 + 0.032, y0 + 0.018, y1 - 0.018, z_leg + 0.040, z_body - 0.04, m["cream"], coll, root, bevel=0.008)
    # Reeded back panel (thin vertical half-rounds in warm wood)
    for i in range(9):
        yy = y0 + 0.046 + i * 0.032
        br.lcyl_z(f"CabB_BackReed_{i}", x0 + 0.036, yy, z_leg + 0.060, z_body - 0.062, 0.007, m["wood_light"], coll, root, vertices=12, bevel=0.002)
    br.lbox("CabB_GlowTop", x0 + 0.040, x0 + 0.048, y0 + 0.036, y1 - 0.036, z_body - 0.070, z_body - 0.060, m["wardrobe_glow"], coll, root, bevel=0.002)

    # Cane side panels: wood frame + cream backing + woven rattan strips
    for side, yy in [("L", y0), ("R", y1)]:
        y_out = yy - 0.010 if side == "L" else yy + 0.004
        br.lbox(f"CabB_SideBack_{side}", x0 + 0.012, x1 - 0.012, yy - 0.008 if side == "L" else yy - 0.004, yy + 0.004 if side == "L" else yy + 0.008, z_leg + 0.050, z_body - 0.060, m["cream_soft"], coll, root, bevel=0.006)
        # frame rails
        br.lbox(f"CabB_SideFrameTop_{side}", x0, x1, y_out, y_out + 0.014, z_body - 0.092, z_body - 0.050, m["wood"], coll, root, bevel=0.008)
        br.lbox(f"CabB_SideFrameBot_{side}", x0, x1, y_out, y_out + 0.014, z_leg + 0.048, z_leg + 0.082, m["wood"], coll, root, bevel=0.008)
        br.lbox(f"CabB_SideFrameA_{side}", x0, x0 + 0.020, y_out, y_out + 0.014, z_leg + 0.050, z_body - 0.050, m["wood"], coll, root, bevel=0.008)
        br.lbox(f"CabB_SideFrameB_{side}", x1 - 0.020, x1, y_out, y_out + 0.014, z_leg + 0.050, z_body - 0.050, m["wood"], coll, root, bevel=0.008)
        # woven strips (vertical + horizontal)
        if side == "R":
            for i in range(5):
                xx = x0 + 0.042 + i * 0.034
                br.lbox(f"CabB_CaneV_{side}_{i}", xx - 0.004, xx + 0.004, yy + 0.004, yy + 0.010, z_leg + 0.078, z_body - 0.092, m["wood_light"], coll, root, bevel=0.003)
            for i in range(5):
                zz = z_leg + 0.10 + i * 0.105
                br.lbox(f"CabB_CaneH_{side}_{i}", x0 + 0.028, x1 - 0.022, yy + 0.006, yy + 0.012, zz - 0.004, zz + 0.004, m["wood_light"], coll, root, bevel=0.003)
        else:
            for i in range(5):
                xx = x0 + 0.042 + i * 0.034
                br.lbox(f"CabB_CaneV_{side}_{i}", xx - 0.004, xx + 0.004, yy - 0.012, yy - 0.004, z_leg + 0.078, z_body - 0.092, m["wood_light"], coll, root, bevel=0.003)
            for i in range(5):
                zz = z_leg + 0.10 + i * 0.105
                br.lbox(f"CabB_CaneH_{side}_{i}", x0 + 0.028, x1 - 0.022, yy - 0.014, yy - 0.004, zz - 0.004, zz + 0.004, m["wood_light"], coll, root, bevel=0.003)

    # Front frame + divider
    fx0, fx1 = x1 - 0.020, x1
    br.lbox("CabB_FrontStileL", fx0, fx1, y0, y0 + 0.022, z_leg + 0.030, z_body - 0.030, m["wood"], coll, root, bevel=0.010)
    br.lbox("CabB_FrontStileR", fx0, fx1, y1 - 0.022, y1, z_leg + 0.030, z_body - 0.030, m["wood"], coll, root, bevel=0.010)
    br.lbox("CabB_FrontTopRail", fx0, fx1, y0 + 0.020, y1 - 0.020, z_body - 0.070, z_body - 0.030, m["wood"], coll, root, bevel=0.010)
    br.lbox("CabB_FrontBottomRail", fx0, fx1, y0 + 0.020, y1 - 0.020, z_leg + 0.030, z_leg + 0.050, m["wood"], coll, root, bevel=0.008)
    br.lbox("CabB_Divider", x0 + 0.030, x1 - 0.018, 0.187, 0.205, z_leg + 0.036, z_body - 0.060, m["wood_light"], coll, root, bevel=0.009)

    # Shelves
    for i, top in enumerate(shelf_tops):
        br.lbox(f"CabB_Shelf_{i}", x0 + 0.028, x1 - 0.016, y0 + 0.016, y1 - 0.016, top - shelf_t, top, m["wood_light"], coll, root, bevel=0.009)
        br.lbox(f"CabB_ShelfEdge_{i}", x1 - 0.024, x1 - 0.012, y0 + 0.022, y1 - 0.022, top - shelf_t - 0.003, top + 0.002, m["brass"], coll, root, bevel=0.003)

    # Bottom cane drawer
    dz0, dz1 = z_leg + 0.050, shelf_tops[0] - shelf_t - 0.010
    br.lbox("CabB_DrawerBox", x0 + 0.022, x1 + 0.004, y0 + 0.016, y1 - 0.016, dz0, dz1, m["wood"], coll, root, bevel=0.010)
    br.lbox("CabB_DrawerCaneBack", x1 + 0.002, x1 + 0.010, y0 + 0.034, y1 - 0.034, dz0 + 0.014, dz1 - 0.014, m["cream_soft"], coll, root, bevel=0.005)
    # cane strips on the drawer face (plane x=const, y-z)
    for i in range(6):
        yy = y0 + 0.055 + i * 0.040
        br.lbox(f"CabB_DrawerCaneV_{i}", x1 + 0.009, x1 + 0.014, yy - 0.004, yy + 0.004, dz0 + 0.014, dz1 - 0.014, m["wood_light"], coll, root, bevel=0.002)
    for i in range(2):
        zz = dz0 + 0.036 + i * 0.042
        br.lbox(f"CabB_DrawerCaneH_{i}", x1 + 0.010, x1 + 0.015, y0 + 0.036, y1 - 0.036, zz - 0.004, zz + 0.004, m["wood_light"], coll, root, bevel=0.002)
    br.lbox("CabB_DrawerTrim", x1 + 0.006, x1 + 0.014, y0 + 0.028, y1 - 0.028, dz1 - 0.012, dz1 - 0.004, m["brass"], coll, root, bevel=0.003)
    _knob_x(br, "CabB_DrawerPull", x1 + 0.016, (y0 + y1) / 2.0, (dz0 + dz1) / 2.0, m, coll, root, radius=0.013, depth=0.020)

    # Brass gallery rail on top (front + visible side, connected at the front-right corner)
    zr = z_body + 0.038
    rail_x = x1 - 0.024
    rail_y = y1 - 0.028
    for i, yy in enumerate([y0 + 0.026, (y0 + y1) / 2.0, rail_y]):
        br.lcyl_z(f"CabB_RailPostF_{i}", rail_x, yy, z_body, zr, 0.006, m["brass"], coll, root, vertices=14, bevel=0.002)
    _cyl_log("CabB_RailFront", 0.0055, y1 - y0 - 0.050, rail_x, (y0 + 0.026 + rail_y) / 2.0, zr, "y", m["brass"], coll, root, vertices=16)
    for i, xx in enumerate([rail_x, x0 + 0.044]):
        br.lcyl_z(f"CabB_RailPostR_{i}", xx, rail_y, z_body, zr, 0.006, m["brass"], coll, root, vertices=14, bevel=0.002)
    _cyl_log("CabB_RailSide", 0.0055, rail_x - (x0 + 0.044), (rail_x + x0 + 0.044) / 2.0, rail_y, zr, "x", m["brass"], coll, root, vertices=16)
    br.lsphere("CabB_RailFinialF", rail_x, y0 + 0.024, zr + 0.002, 0.010, m["brass"], coll, root)
    br.lsphere("CabB_RailFinialS", x0 + 0.040, rail_y, zr + 0.002, 0.010, m["brass"], coll, root)


# --------------------------------------------------------------------------- C. mid-century


def build_midcentury(m, coll, root, front_coll=None, front_root=None):
    """C · 中古圆角书柜: chunky rounded wood shell, round tapered legs + brass caps, cream cubbies."""
    x0, x1 = 0.020, 0.212
    y0, y1 = 0.040, 0.346
    z_leg = 0.125
    z_body = 0.858
    shelf_tops = [0.176, 0.344, 0.512, 0.680]
    shelf_t = 0.028

    # Round tapered legs with brass ferrules + angled little feet
    for i, (lx, ly) in enumerate([(x0 + 0.038, y0 + 0.040), (x1 - 0.042, y0 + 0.040), (x0 + 0.038, y1 - 0.040), (x1 - 0.042, y1 - 0.040)]):
        br.lcyl_z(f"CabC_Leg_{i}", lx, ly, 0.040, z_leg + 0.020, 0.013, m["wood"], coll, root, vertices=18, bevel=0.004)
        br.lcyl_z(f"CabC_LegCollar_{i}", lx, ly, z_leg - 0.014, z_leg + 0.014, 0.028, m["wood_light"], coll, root, vertices=20, bevel=0.006)
        br.lcyl_z(f"CabC_LegCap_{i}", lx, ly, 0.0, 0.044, 0.017, m["brass"], coll, root, vertices=18, bevel=0.005)

    # Rounded outer shell: bottom slab, top slab with rounded overhang, side walls + cream back
    br.lbox("CabC_Bottom", x0, x1, y0, y1, z_leg, z_leg + 0.050, m["wood"], coll, root, bevel=0.022)
    br.lbox("CabC_Top", x0 - 0.010, x1 + 0.010, y0 - 0.010, y1 + 0.010, z_body - 0.052, z_body, m["wood"], coll, root, bevel=0.024)
    br.lbox("CabC_TopInset", x0 + 0.016, x1 - 0.016, y0 + 0.016, y1 - 0.016, z_body - 0.010, z_body + 0.004, m["wood_light"], coll, root, bevel=0.008)
    br.lbox("CabC_SideL", x0, x1, y0, y0 + 0.026, z_leg + 0.020, z_body - 0.020, m["wood"], coll, root, bevel=0.020)
    br.lbox("CabC_SideR", x0, x1, y1 - 0.026, y1, z_leg + 0.020, z_body - 0.020, m["wood"], coll, root, bevel=0.020)
    br.lbox("CabC_Back", x0 + 0.012, x0 + 0.032, y0 + 0.022, y1 - 0.022, z_leg + 0.040, z_body - 0.040, m["cream"], coll, root, bevel=0.008)

    # Vertical divider + shelves (cream, warm wood front edge)
    br.lbox("CabC_Divider", x0 + 0.046, x1 - 0.028, 0.184, 0.206, z_leg + 0.030, z_body - 0.044, m["wood_light"], coll, root, bevel=0.012)
    for i, top in enumerate(shelf_tops):
        br.lbox(f"CabC_Shelf_{i}", x0 + 0.044, x1 - 0.026, y0 + 0.024, y1 - 0.024, top - shelf_t, top, m["cream"], coll, root, bevel=0.012)
        br.lbox(f"CabC_ShelfEdge_{i}", x1 - 0.034, x1 - 0.020, y0 + 0.028, y1 - 0.028, top - shelf_t - 0.002, top + 0.002, m["wood_light"], coll, root, bevel=0.006)
    # inner back lining (cream)
    br.lbox("CabC_InnerBack", x0 + 0.031, x0 + 0.040, y0 + 0.026, y1 - 0.026, z_leg + 0.036, z_body - 0.044, m["cream_soft"], coll, root, bevel=0.006)

    # Front rounded frame
    fx0, fx1 = x1 - 0.024, x1
    br.lbox("CabC_FrontStileL", fx0, fx1, y0 + 0.012, y0 + 0.038, z_leg + 0.018, z_body - 0.036, m["wood"], coll, root, bevel=0.014)
    br.lbox("CabC_FrontStileR", fx0, fx1, y1 - 0.038, y1 - 0.012, z_leg + 0.018, z_body - 0.036, m["wood"], coll, root, bevel=0.014)
    br.lbox("CabC_FrontTopRail", fx0, fx1, y0 + 0.034, y1 - 0.034, z_body - 0.076, z_body - 0.036, m["wood"], coll, root, bevel=0.014)
    br.lbox("CabC_FrontBottomRail", fx0, fx1, y0 + 0.034, y1 - 0.034, z_leg + 0.018, z_leg + 0.056, m["wood"], coll, root, bevel=0.012)
    # brass mid-century plate on top rail
    _knob_x(br, "CabC_FrontPlate", x1 + 0.004, (y0 + y1) / 2.0, z_body - 0.056, m, coll, root, radius=0.015, depth=0.008)

    # Visible side (y1): cream rounded inset panel + vertical slats + brass stud
    br.lbox("CabC_SideInset", x0 + 0.042, x1 - 0.046, y1 - 0.004, y1 + 0.008, z_leg + 0.056, z_body - 0.064, m["cream_soft"], coll, root, bevel=0.016)
    for i, xx in enumerate([0.070, 0.104, 0.138, 0.172]):
        br.lcyl_z(f"CabC_SideSlat_{i}", xx, y1 + 0.010, z_leg + 0.068, z_body - 0.076, 0.008, m["wood_light"], coll, root, vertices=14, bevel=0.003)
    br.lsphere("CabC_SideButton", 0.118, y1 + 0.013, z_leg + 0.082, 0.012, m["brass"], coll, root, scale=(1.0, 0.6, 1.0))


# --------------------------------------------------------------------------- D. corner arc


def build_corner_arc(m, coll, root, front_coll=None, front_root=None):
    """D · 转角弧面置物架: quarter-round shelves hugging the corner, curved drawer base."""
    cx, cy = 0.016, 0.016
    R = 0.312
    z_base_top = 0.095
    z_top = 0.930
    shelf_tops = [0.130, 0.330, 0.530, 0.730]
    shelf_t = 0.030

    # Corner L-shaped uprights tucked against both walls
    br.lbox("CabD_FinWallX", 0.016, 0.044, 0.016, 0.322, 0.060, z_top - 0.030, m["wood"], coll, root, bevel=0.012)
    br.lbox("CabD_FinWallY", 0.016, 0.322, 0.016, 0.044, 0.060, z_top - 0.030, m["wood"], coll, root, bevel=0.012)
    br.lbox("CabD_CornerPost", 0.034, 0.066, 0.034, 0.066, 0.060, z_top - 0.020, m["wood_light"], coll, root, bevel=0.012)

    # Quarter-round base plinth + curved drawer block
    _arc_slab("CabD_Base", cx, cy, R + 0.006, 0.0, 0.064, m["wood"], coll, root, seg=24, bevel=0.010)
    _arc_slab("CabD_BaseDrawer", cx, cy, R - 0.018, 0.060, z_base_top + 0.014, m["cream_soft"], coll, root, seg=24, bevel=0.012)
    br.lsphere("CabD_BaseKnob", cx + (R - 0.012) * math.cos(math.radians(42)), cy + (R - 0.012) * math.sin(math.radians(42)), 0.108, 0.015, m["brass"], coll, root, scale=(1.0, 1.0, 0.8))

    # Quarter shelves (wood_light with a thin wood rim)
    for i, top in enumerate(shelf_tops):
        rr = R - 0.018 + (0.014 if i >= 2 else 0.0)
        _arc_slab(f"CabD_Shelf_{i}", cx, cy, rr, top - shelf_t, top, m["wood_light"], coll, root, seg=24, bevel=0.010)
        _arc_slab(f"CabD_ShelfRim_{i}", cx, cy, rr + 0.004, top - 0.014, top + 0.002, m["wood"], coll, root, seg=24, bevel=0.006)

    # Top curved canopy + cream edge band + soft cream top inset (reads clearly as a flat quarter-disc)
    _arc_slab("CabD_Top", cx, cy, R - 0.002, z_top - 0.036, z_top, m["wood_light"], coll, root, seg=24, bevel=0.012)
    _arc_slab("CabD_TopBand", cx, cy, R - 0.010, z_top - 0.058, z_top - 0.034, m["cream_soft"], coll, root, seg=24, bevel=0.008)
    _arc_slab("CabD_TopInset", cx, cy, R - 0.070, z_top, z_top + 0.006, m["cushion"], coll, root, seg=24, bevel=0.004)

    # Warm glow strip under top canopy
    _arc_slab("CabD_Glow", cx + 0.0, cy + 0.0, 0.115, z_top - 0.066, z_top - 0.060, m["wardrobe_glow"], coll, root, seg=18, bevel=0.002)

    # Brass curved rail on top (posts + smooth arc segments)
    rail_r = R - 0.070
    rail_z = z_top + 0.040
    for i, ang in enumerate([10, 45, 80]):
        a = math.radians(ang)
        px, py = cx + rail_r * math.cos(a), cy + rail_r * math.sin(a)
        br.lcyl_z(f"CabD_RailPost_{i}", px, py, z_top, rail_z, 0.006, m["brass"], coll, root, vertices=14, bevel=0.002)
        br.lsphere(f"CabD_RailPostCap_{i}", px, py, rail_z + 0.004, 0.010, m["brass"], coll, root)
    prev = None
    for i in range(13):
        ang = 10 + i * (80 - 10) / 12
        a = math.radians(ang)
        p = (cx + rail_r * math.cos(a), cy + rail_r * math.sin(a), rail_z)
        if prev is not None:
            _cyl_between(f"CabD_RailSeg_{i}", prev, p, 0.0055, m["brass"], coll, root, vertices=12)
        prev = p


CABINET_BUILDERS = {
    "cream_arch": build_cream_arch,
    "cane_brass": build_cane_brass,
    "midcentury": build_midcentury,
    "corner_arc": build_corner_arc,
}

# Selected assignment for house-01 (W13 §11.12): bedroom A / study C / living B / storage D.
CABINET_BY_ROOM = {
    "bedroom": "cream_arch",
    "study": "midcentury",
    "living": "cane_brass",
    "attic": "corner_arc",
    "storage": "corner_arc",
}

# Logical foot-print & display metadata used by the preview generator and slot calibration.
CABINET_META = {
    "cream_arch": {
        "label": "A · 奶油拱门开放柜",
        "room": "1-1 奶油卧室",
        "size": "深 0.19 × 宽 0.30 × 高 0.95m",
        "shelves": "2 列 × 4 层 · 8 槽 + 底部抽屉",
        "style": "柔拱顶 / 侧板凹槽 / 暖光层板",
        "shelfTops": [0.186, 0.368, 0.550, 0.732],
        "slotX": 0.174,
        "slotY": [0.126, 0.266],
    },
    "cane_brass": {
        "label": "B · 藤编黄铜展示柜",
        "room": "1-3 奶油客厅",
        "size": "深 0.18 × 宽 0.31 × 高 0.96m",
        "shelves": "2 列 × 4 层 · 8 槽 + 藤编抽屉",
        "style": "细腿黄铜 / 藤编侧板 / 顶部围栏",
        "shelfTops": [0.274, 0.430, 0.586, 0.742],
        "slotX": 0.180,
        "slotY": [0.126, 0.268],
    },
    "midcentury": {
        "label": "C · 中古圆角书柜",
        "room": "1-2 奶油书房",
        "size": "深 0.19 × 宽 0.31 × 高 0.89m",
        "shelves": "2 列 × 4 层 · 8 槽",
        "style": "圆润木壳 / 圆腿黄铜套 / 奶油内格",
        "shelfTops": [0.176, 0.344, 0.512, 0.680],
        "slotX": 0.172,
        "slotY": [0.126, 0.264],
    },
    "corner_arc": {
        "label": "D · 转角弧面置物架",
        "room": "1-4 打包间 / 转角位",
        "size": "1/4 圆 R 0.31m × 高 0.97m",
        "shelves": "4 层弧形板 · 8 槽 + 弧形底座抽屉",
        "style": "整角贴合 / 弧形层板 / 黄铜弧栏",
        "shelfTops": [0.130, 0.330, 0.530, 0.730],
        "cornerCenter": [0.016, 0.016],
        "arcSlotRadius": 0.220,
        "arcSlotAngles": [27.0, 63.0],
    },
}


def cabinet_slots(design: str, size: int = 36):
    """Return the 8 wardrobe-host slots for a selected cabinet (row-major: row0 left/right...)."""
    meta = CABINET_META[design]
    slots = []
    if design == "corner_arc":
        cx, cy = meta["cornerCenter"]
        radius = meta["arcSlotRadius"]
        for top in meta["shelfTops"]:
            for ang in meta["arcSlotAngles"]:
                a = math.radians(ang)
                slots.append(
                    {
                        "host": "wardrobe",
                        "x": round(cx + radius * math.cos(a), 4),
                        "y": round(cy + radius * math.sin(a), 4),
                        "z": round(top + 0.066, 4),
                        "surfaceZ": top,
                        "size": size,
                    }
                )
    else:
        for top in meta["shelfTops"]:
            for yy in meta["slotY"]:
                slots.append(
                    {
                        "host": "wardrobe",
                        "x": meta["slotX"],
                        "y": yy,
                        "z": round(top + 0.066, 4),
                        "surfaceZ": top,
                        "size": size,
                    }
                )
    return slots
