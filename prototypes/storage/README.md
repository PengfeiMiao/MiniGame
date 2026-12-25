# 装箱时刻 · Cocos Creator 空壳（Gate 0）

**引擎：** Cocos Creator 3.8.8（Windows，`C:\Cocos\CocosCreator\3.8.8\CocosCreator.exe`）  
**模板：** Cocos Creator 自带 `empty-2d` 模板 + 自建最小场景（节点结构参考 `tx7do/CocosGameTemplate` 的 MIT `main.scene`，已登记 `THIRD_PARTY_NOTICES.md`）。

## 当前内容

- `assets/scenes/main.scene`：720×1280（FIXED_WIDTH）最小空壳，Canvas + Camera + 三行 `cc.Label`（无自定义脚本）。
- `settings/v2/packages/project.json`：设计分辨率 720×1280，`fitWidth=true`、`fitHeight=false`。
- `assets/art/`：装箱时刻试点运行时贴图（背景 + `storage_atlas_props_01.png` + atlas JSON）；清单在 `art-source/manifests/storage.manifest.json`，由 `packages/art` 校验。
- 其余平台层/玩法脚本/平台 SDK 接入尚未加入（下一步）。

## 构建命令（Windows）

> 若所在 shell 注入了 `ELECTRON_RUN_AS_NODE=1`，先移除该环境变量，否则 Creator 会按 Node 解析参数。

```powershell
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue

# 微信小游戏（输出 prototypes/storage/build/wechatgame）
& 'C:\Cocos\CocosCreator\3.8.8\CocosCreator.exe' --project 'D:\MiniGame\prototypes\storage' --build "platform=wechatgame;debug=true;md5Cache=false;buildPath=project://build"

# 抖音小游戏（输出 prototypes/storage/build/bytedance-mini-game）
& 'C:\Cocos\CocosCreator\3.8.8\CocosCreator.exe' --project 'D:\MiniGame\prototypes\storage' --build "platform=bytedance-mini-game;debug=true;md5Cache=false;buildPath=project://build"
```

说明：本机实测两个命令均打印 `build Task (...) Finished` 并产出完整小游戏构建目录；Creator CLI 进程退出码当前为 1（Electron 清理子任务时记录 `SIGTERM` debug 行），以构建产物与日志 `Finished` 为准。生成目录 `library/ local/ temp/ build/ profiles/` 已被根 `.gitignore` 忽略。

## Gate 0 状态

| 项 | 状态 |
| --- | --- |
| Cocos Creator 3.8.8 安装与 CLI 可用 | ✅ 2026-12-26 |
| 微信小游戏构建产物 | ✅ `build/wechatgame`（debug 约 5.88MB，仅空壳，未压缩引擎/分包） |
| 抖音小游戏构建产物 | ✅ `build/bytedance-mini-game`（debug 约 6.25MB） |
| 微信/抖音开发者工具导入与真机预览 | ☐ 待在有开发者工具的机器执行（`project.config.json` 中 appid 为测试占位，导入前替换） |
| `@minigame/platform` 真实平台层接入 | ☐ 下一步（参考 W2 复用决策提取） |
| 发货压缩后主包 ≤4MB | ☐ 待 release 构建 + 分包/压缩后实测 |

## 许可

- Cocos Creator 3.8.8 `empty-2d` 工程模板：Cocos 官方模板。
- 场景节点结构参考 `tx7do/CocosGameTemplate`（MIT，Copyright (c) 2026 Bobo，commit `226bdcd123f7311d9ca2f1acb952c5e38c4521e87950dd0006239c3787dc1ae1`），仅保留通用 Canvas/Camera 结构并移除模板业务脚本，详见 `THIRD_PARTY_NOTICES.md`。
