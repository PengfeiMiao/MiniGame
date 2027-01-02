import sys, bpy
from pathlib import Path
sys.path.insert(0, r'D:/MiniGame/art-source/blender/storage')
import build_room as br, build_room_variants as bv
OUT = br.ROOT / 'art-source/renders/storage/room/packframes'
OUT.mkdir(parents=True, exist_ok=True)
bv.render_variant = lambda *a, **k: None
YAWS = [-30.0 + i * 2.5 for i in range(25)]
for room, fn, style in [('study', bv.build_study, 'p3'), ('living', bv.build_living, 'p2')]:
    for i, yaw in enumerate(YAWS):
        bv.CAMERA_YAW = float(yaw)
        scene0 = bpy.context.scene
        fn()
        scene = bpy.context.scene
        scene.render.engine = 'CYCLES'
        scene.cycles.samples = 32
        scene.cycles.use_denoising = True
        br.configure_render_device(scene, 'auto')
        scene.render.resolution_x = 720
        scene.render.resolution_y = 1280
        scene.render.resolution_percentage = 100
        scene.render.film_transparent = True
        scene.render.image_settings.file_format = 'PNG'
        scene.render.image_settings.color_mode = 'RGBA'
        scene.render.image_settings.color_depth = '8'
        scene.view_settings.view_transform = 'Standard'
        scene.view_settings.look = 'None'
        cfg = br.STYLE_RENDER.get(style, br.STYLE_RENDER['default'])
        scene.view_settings.exposure = cfg['exposure']
        if scene.world is not None:
            scene.world.use_nodes = True
            bg = scene.world.node_tree.nodes.get('Background')
            if bg is not None:
                wc = cfg['world_color']
                bg.inputs['Color'].default_value = (wc[0], wc[1], wc[2], 1.0)
                bg.inputs['Strength'].default_value = cfg['world_strength']
        scene.render.filepath = str(OUT / f'{room}-{i:02d}.png')
        bpy.ops.render.render(write_still=True)
        print('[packframe]', room, i, yaw)
