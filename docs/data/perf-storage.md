# 性能 / 体积记录 · 装箱时刻（storage）

**日期：** 2026-12-26（首版试点）  
**关联：** [资产台账 storage](../assets/ledger-storage.md) · [3D 预渲染资产管线](../specs/3D预渲染资产管线.md) · [storage.manifest.json](../../art-source/manifests/storage.manifest.json)

## 首版试点（desk + suitcase + camera ×4）实测

| 项 | 目标 | 实测 | 结论 |
| --- | --- | --- | --- |
| 运行时贴图数 | ≤4（storage 内控） | 2（1 背景 + 1 图集） | ✅ |
| 运行时美术 payload | ≤2.0 MB | 529,095 B（≈0.50 MB） | ✅ |
| 背景 `storage_bg_desk@1.5x.png` | 1080×1920，≤350 KB | 1080×1920，349,810 B（源渲染 3,048,833 B） | ✅ |
| 图集 `storage_atlas_props_01.png` | ≤2048×2048 | 2048×1024，179,285 B（原始合成 907,311 B） | ✅ |
| 单边最大边 | ≤2048 | 2048 | ✅ |
| 图集帧 | 2px padding（后续正式合图） | 5 帧：行李箱 720×640 + 相机 4×480×480 | ✅ 试点 |
| 源渲染 PNG（`art-source/renders/`） | 2× RGBA（背景 1.5×） | 行李箱 410,843 B；相机 4 帧约 160–168 KB/帧 | —（源文件不入包） |

**压缩方式：** 源渲染保持原始 PNG；运行时背景用 256 色量化 + `q=40`（`blur 1.0` 降木纹高频噪点）降至 ≤350KB；图集 2048×1024 透明 PNG 量化后 179KB。不引入额外运行时依赖。

**回归检查：** `packages/art/test/storage-manifest.test.ts` 读取清单并校验 schema/预算/文件字节一致；`npm run check` 通过。

## 2D 精灵样板接入（Cocos web-mobile debug 构建）

- 接入脚本：`prototypes/storage/assets/scripts/PilotStage.ts`（挂载在 Canvas，`resources.load` 从 `assets/resources/art/` 加载背景与 `spriteFrame`，运行时按清单 rect 切图集帧；`BgLayer`/`PropLayer` 分层避免异步加载顺序覆盖）。
- 场景：`assets/scenes/main.scene`（720×1280 FIXED_WIDTH；Canvas 下 `Title/Subtitle/Foot` 文本已加深颜色）。
- 360px 验收截图：[storage-pilot-360.png](../testing/screenshots/storage-pilot-360.png)（Chromium headless，viewport 360×640 CSS、deviceScaleFactor=2 → 720×1280 PNG；360px 宽、16:9）。
- 验收结果：背景、行李箱、箱内相机、四朝向 `se/sw/nw/ne` 均正常显示，颜色/阴影与源渲染一致；Cocos 控制台加载场景成功，无脚本报错；仅页面有 1 条静态资源 404（待核，不影响画面）。
- 已知限制：19.5:9（360×780）等更高屏幕上，720×1280 背景上下出现 clear color 空白带；后续需要背景延伸/视差或按设备高度裁剪方案。绘制批次未单独测（debug profiler 已隐藏）；待真机/发布构建实测。

## 待实测（尚未验收，不填假数）

- 更高屏幕比例（19.5:9 / 20:9）背景适配与安全区截图。
- 绘制批次实测（目标 ≤6，硬上限 ≤10）、微信小游戏 release 构建（分包/压缩后）主包与首屏时间。
- 真机内存/帧率（目标 60fps、低端 30fps 不塌）。
