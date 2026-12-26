# 资产台账 · 装箱时刻（storage）

**预算：** ≤4 张运行时贴图、压缩后美术 payload ≤2.0MB、图集 ≤2048、绘制批次 ≤6（硬上限 ≤10）。  
**规范：** [`3D预渲染资产管线.md`](../specs/3D预渲染资产管线.md) · **视觉基准：** [`art-direction-v1.7.html`](../preview/art-direction-v1.7.html)  
**状态：** 计划 / 待制作 / 渲染中 / 已合图 / 已接入 / 已验收（字节以打包后实测填写）。

| 资产 id / 规则 | 用途·界面 | 朝向·变体 | 来源/作者 | 许可 | 源文件 | 输出文件 / 逻辑尺寸 | 字节 | 图集 | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `storage_bg_desk` | 主页背景：木质桌面 | 1（可选 2 层视差） | 自研 | 自研 | `storage/desk.blend` | `prototypes/storage/assets/resources/art/bg/storage_bg_desk@1.5x.png` / 720×1280（源 1080×1920） | 349,810 | 独立背景 | 已接入（360px 16:9 验收；tall 屏适配待做） |
| `storage_prop_suitcase_empty` | 打开的行李箱（空箱+内衬+拉链） | 1 | 自研 | 自研 | `storage/suitcase.blend` | `resources/art/atlases/storage_atlas_props_01.png` 帧 (0,0,720,640) / 360×320 | 图集共 179,285 | props_01 | 已接入（360px 16:9 验收） |
| `storage_prop_suitcase_closed` | 合盖态（结算/动画可选） | 1 | 自研 | 自研 | `storage/suitcase.blend` | 同上 / 约 360×320 | 待测 | props_01 | 计划 |
| `storage_item_camera` | 箱内物品·相机（2×2 格） | `se/sw/nw/ne` × 4 | 自研 | 自研 | `storage/camera.blend` | `resources/art/atlases/storage_atlas_props_01.png` 帧 4×480×480 / 240×240 | 图集共 179,285 | props_01 | 已接入（360px 16:9 验收） |
| `storage_item_headphones` | 箱内物品·耳机 | 4 朝向 | 自研 | 自研 | `storage/headphones.blend` | props_01 / 约 220×200 | 待测 | props_01 | 计划 |
| `storage_item_shoe` | 箱内物品·跑鞋 | 4 朝向 | 自研 | 自研 | `storage/shoe.blend` | props_01 / 约 240×180 | 待测 | props_01 | 计划 |
| `storage_item_book` | 箱内物品·书 | 4 朝向 | 自研 | 自研 | `storage/book.blend` | props_01 / 约 200×240 | 待测 | props_01 | 计划 |
| `storage_item_towel` | 箱内物品·毛巾卷 | 4 朝向（或 2） | 自研 | 自研 | `storage/towel.blend` | props_01 / 约 220×160 | 待测 | props_01 | 计划 |
| `storage_item_sunglasses` | 箱内物品·墨镜 | 4 朝向（或 2） | 自研 | 自研 | `storage/sunglasses.blend` | props_02 / 约 240×160 | 待测 | props_02 | 计划 |
| `storage_item_cup` | 下侧待整理·水杯 | 径向对称 1 朝向 | 自研 | 自研 | `storage/cup.blend` | props_02 / 约 140×160 | 待测 | props_02 | 计划 |
| `storage_item_bottle` | 下侧待整理·水瓶 | 径向对称 1 朝向 | 自研 | 自研 | `storage/bottle.blend` | props_02 / 约 110×160 | 待测 | props_02 | 计划 |
| `storage_item_hair_dryer` | 下侧待整理·吹风机 | 4 朝向 | 自研 | 自研 | `storage/hair_dryer.blend` | props_02 / 约 240×160 | 待测 | props_02 | 计划 |
| `storage_fx_shadow` | 可移动物品共享柔边阴影 | 1 | 自研（程序/渲染） | 自研 | `_studio/fx_shadow.blend` | fx_ui / 128×128 | 待测 | fx_ui | 计划 |
| `storage_fx_spark` | 落位/完成粒子（2～3 帧） | 3 | 自研 | 自研 | `_studio/fx_spark.blend` | fx_ui / 64×64 | 待测 | fx_ui | 计划 |
| `storage_icon_app` | 小游戏图标/分享海报图标 | 1 | 自研 | 自研 | `storage/app_icon.blend` | icon / 512×512 | 待测 | fx_ui | 计划 |
| UI（矢量/9-slice） | HUD、结算/分享/排行页 | — | 自研 | 自研 | `prototypes/storage` 代码 | — | — | 不占图集 | 进行中 |

**图集分组：** 背景 1 张独立（1080×1920 或 2 条 ≤2048）；`storage_atlas_props_01`（行李箱 + 相机/耳机/鞋/书/毛巾）；`storage_atlas_props_02`（墨镜 + 待整理 3 件、余量）；`storage_atlas_fx_ui`（1024）。运行时贴图 ≤4 张。

**360px / 同屏验收：** ☑ 首版试点已验收 360px 宽：16:9 [storage-pilot-360.png](../testing/screenshots/storage-pilot-360.png)（360×640 CSS @2x = 720×1280）、19.5:9 [storage-pilot-360x780.png](../testing/screenshots/storage-pilot-360x780.png)（360×780 CSS @2x = 720×1560，背景按 Canvas 覆盖缩放无空白带）  
**性能记录：** [docs/data/perf-storage.md](../data/perf-storage.md)（已建，首版试点实测 2 贴图 / 529 KB / 图集 2048×1024；360px 截图已归档）
