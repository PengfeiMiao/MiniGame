# art-source（3D 预渲染源与原始导出）

本目录存放 **Blender 源文件、原始 2× RGBA 渲染与打包清单**，**不进入小游戏主包**。
管线规范见 [`docs/specs/3D预渲染资产管线.md`](../docs/specs/3D预渲染资产管线.md)。

```text
art-source/
  blender/
    _studio/            # 共用摄影棚模板（相机/灯光/色管）与批量渲染脚本
    storage/            # 装箱时刻 .blend 源文件
    parking/            # 挪车时刻 .blend 源文件
    arrow/              # 飞箭时刻 .blend 源文件
  renders/              # 原始 2× RGBA PNG（按游戏/类别）
    storage/  parking/  arrow/
  manifests/            # 每款游戏的运行时清单（schema 与校验见 packages/art）
```

## 约定

- 1 Blender 单位 = 1 逻辑格；物体原点在占地脚底中心（`z=0`）。
- 相机、灯光、色彩管理、分辨率基准**只改 `_studio` 模板**，不要在单个 `.blend` 里私改。
- 源文件与原始导出可用 Git LFS；进入小游戏包的只有 `prototypes/<game>/assets/art/` 下压缩后的图集/背景与 manifest。
- 每个资产必须登记在 `docs/assets/ledger-<game>.md`；新资产先写六行 brief（可放 `docs/assets/briefs/`）。
- 运行时清单用 `@minigame/art` 的 `validateArtManifest` 校验，随 `npm run check` 一并跑。

## 首版试点

建议先做 `docs/assets/briefs/storage-pilot.md` 中的三件：木桌背景、打开的行李箱、相机（4 朝向）。
渲染完成后：
1. 导出到 `art-source/renders/storage/...`；
2. 按组打包进 `art-source/atlas-work/`（或直接放 `prototypes/storage/assets/art/atlases/`）；
3. 生成 `art-source/manifests/storage.manifest.json` 并跑校验；
4. 在 360px 宽与 `docs/preview/art-direction-v1.7.html` 同屏对照验收。
