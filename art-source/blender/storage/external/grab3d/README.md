# Grab3D CC0 公开模型（床 / 椅子）

用于 W11 房间「p1 · 奶油草莓」床与椅造型实验（静态预览阶段）。全部模型来自 **Grab3D**，页面标注 **CC0**（可商用、可修改、无需署名；仍在此记录来源）。

| 文件 | 原模型 | 来源页面 | 原始规格 |
| --- | --- | --- | --- |
| `double-bed.glb` | Double Bed | https://grab3d.com/models/furniture/bed | 1.803×2.145×1.12m，19,420 tris，2K PBR 贴图，床头在 +Y |
| `single-bed.glb` | Single Bed | https://grab3d.com/models/furniture/single-bed | 1.052×2.205×1.00m，床头在 +Y |
| `dining-chair.glb` | Dining Chair | https://grab3d.com/models/furniture/dining-chair | 0.47×0.478×0.912m，9,284 tris，靠背在 +Y |
| `bentwood-chair.glb` | Bentwood Café Chair | https://grab3d.com/models/furniture/cafe-chair-bentwood | 0.514×0.542×0.914m，7,904 tris，靠背在 +Y |

- 下载地址规律：`https://grab3d.com/dl/<slug>/<slug>.glb`（本目录只保留 GLB 与重上色后的 basecolor，便于 `build_room.py` 直接导入）。
- 原始模型为单 mesh + 单 PBR 材质，原点在底部中心，raw X=宽度、raw Y=长度、raw Z=高度；房间逻辑世界映射 `wp(x,y,z)=(y,x,z)`，因此 raw +Y（床头/靠背）自然落到逻辑 +x（床头靠右墙、椅子面向书桌），无需绕 Z 旋转。

## p1 奶油草莓重上色

`*-p1-basecolor.png` 为按 p1 配色重上色的 2K basecolor 贴图（normal / roughness 仍用 GLB 内嵌贴图）；重上色逻辑见 `recolor_models.cs`（`ToHsv` / `FromHsv` 为正确 HSV↔RGB）：

- **double-bed**：薄荷/青色区域（hue 95–200°）→ 草莓粉 hue 342°；木框（hue 10–52°）→ 浅奶油粉木 hue≈22°、sat×0.46、val×1.18，保留白枕/珊瑚靠垫。
- **single-bed**：薰衣草紫（hue 220–320°）→ 奶油粉 hue 344°；黄色毯（hue 35–70°）→ 蜜桃奶油 hue 28°。
- **dining-chair**：鼠尾草绿（hue 75–185°）→ 浅粉 hue 347°、val×1.09，保留橡木座面与奶油软垫。
- **bentwood-chair**：暖棕木整体提亮（hue×0.7+12、sat×0.68、val×1.27+0.03）以贴近 p1 蜂蜜木色。

## 在 `build_room.py` 中使用

`build_room.py` 已支持 `--bed-model` / `--chair-model`：

```bash
# 方案 A：Double Bed + Dining Chair
blender -b -P art-source/blender/storage/build_room.py -- --scale 2 --samples 48 --style p1 --elevation 36 --bed-model double-bed --chair-model dining-chair --tag bchairA
# 方案 B：Single Bed + Dining Chair
... --bed-model single-bed --chair-model dining-chair --tag bchairB
# 方案 C：Double Bed + Bentwood Chair
... --bed-model double-bed --chair-model bentwood-chair --tag bchairC
```

- 导入时按 `EXTERNAL_MODELS` 的 logical bounds 非均匀缩放到原家具占位，并让模型原始床面/座面高度对齐槽位 `surfaceZ`（床 0.225、椅 0.236）；床/椅的 14 槽位 `host_slots()` 与 `slots.json` 自动同步。
- 仅静态预览阶段，尚未接入 Cocos 运行时；确认方案后再把对应 base/front/slots 接入房间层。
