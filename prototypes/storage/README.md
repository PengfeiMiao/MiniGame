# 装箱时刻 · Cocos Creator 可玩原型

**引擎：** Cocos Creator 3.8.8（Windows，`C:\Cocos\CocosCreator\3.8.8\CocosCreator.exe`）  
**模板：** Cocos Creator 自带 `empty-2d` 模板 + 自建最小场景（节点结构参考 `tx7do/CocosGameTemplate` 的 MIT `main.scene`，已登记 `THIRD_PARTY_NOTICES.md`）。

## 当前内容（可玩 24 关）

- `assets/scenes/main.scene`：720×1280（FIXED_WIDTH）场景，Canvas + Camera；Canvas 仅挂载 `StorageStage` 组件（旧的 `PilotStage` / `PlatformProbe` 已移除并合并进主组件）。
- `assets/scripts/StorageStage.ts`：
  - 首页/关卡选择（24 关卡片、分档色条、解锁与星级、统计）、游玩界面（顶部 HUD + 等距行李箱 + 底部托盘 + 撤销/重开/提示操作栏）、胜利/失败结算弹窗；
  - 接管输入：`input` 的 TOUCH_START/MOVE/END/CANCEL（Web 预览下鼠标同样生效）；拖拽入箱/回托盘、点击旋转、提示自动转朝向并高亮目标格、撤销/重开；
  - 使用共享 `StorageGame`（`generated/game/`）+ 24 关 JSON（`generated/game/levels-data.ts`）+ `isoBoardCamera/isoPickCell/...` 等距数学；命中与拖拽吸附全部走逻辑坐标；
  - 平台：`createDefaultPlatformAdapter()`（wx→微信、tt→抖音、预览→mock）；进度存 `storage.progress.v1`；埋点由 `AnalyticsReporter` 校验后上报 `first_open/session_start/session_end/level_start/level_complete/level_fail/level_exit/hint_request`。
  - 调试钩子：`globalThis.__storageStage.debugState()` / `debugOpenLevel(n)`（仅本地验证用，上线前移除）。
- `assets/scripts/game/theme.ts`：色板、zh-CN 文案表、`GameButton`、圆角面板/彩带。
- `assets/scripts/game/iso-graphics.ts`：60° 等距三面明暗色块、行李箱内衬/网格、障碍格、平衡区虚线、重心标记、高亮。
- `assets/scripts/game/audio.ts`：7 个动作音效（拾起/旋转/落位/非法/合盖/过关/按钮），`AudioSource.playOneShot` 播放；音频文件在 `assets/resources/audio/storage_sfx_*.wav`，由 `npm run build:storage-audio` 生成（清单 `art-source/audio/storage/sfx.manifest.json`）。
- `assets/resources/art/`：背景 `storage_bg_desk@1.5x.png`、`storage_atlas_props_01.png`（行李箱 + 相机四朝向）、`storage_atlas_icons_01.png`（18 个物品徽章图标，1024×512，6×3 格 170px）。清单在 `art-source/manifests/storage.manifest.json`，由 `packages/art` 校验。
- `assets/scripts/generated/{platform,analytics,game}/`：由 `npm run sync:cocos-platform`（= `npm run sync:cocos`）从 `packages/*` 生成的只读副本（已 gitignore，构建前必须执行）；源文件以 `packages/*` 为准。
- `settings/v2/packages/project.json`：设计分辨率 720×1280，`fitWidth=true`、`fitHeight=false`（高度自适应，布局按 Canvas 实际高度计算安全区）。

**未完成：** 整格 4 朝向物品精灵、微信/抖音开发者工具导入与真机验证（阻塞于账号 AppID / 客户端授权，见 [W6 决策](../../docs/decisions/W6-装箱时刻音效与发布构建验证.md)）、真机绘制批次实测、人工试玩抽检；详见 [W5 决策](../../docs/decisions/W5-装箱时刻Cocos交互层与图标图集.md)。

## 构建命令（Windows）

> 若所在 shell 注入了 `ELECTRON_RUN_AS_NODE=1`，先移除该环境变量，否则 Creator 会按 Node 解析参数。构建前先同步共享代码（Cocos 只打包 `assets/` 内脚本）。

```powershell
npm run sync:cocos-platform
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue

# 微信小游戏（输出 prototypes/storage/build/wechatgame）
& 'C:\Cocos\CocosCreator\3.8.8\CocosCreator.exe' --project 'D:\MiniGame\prototypes\storage' --build "platform=wechatgame;debug=true;md5Cache=false;buildPath=project://build"

# 抖音小游戏（输出 prototypes/storage/build/bytedance-mini-game）
& 'C:\Cocos\CocosCreator\3.8.8\CocosCreator.exe' --project 'D:\MiniGame\prototypes\storage' --build "platform=bytedance-mini-game;debug=true;md5Cache=false;buildPath=project://build"

# Web（本地 360px 验收/调试，输出 prototypes/storage/build/web-mobile）
& 'C:\Cocos\CocosCreator\3.8.8\CocosCreator.exe' --project 'D:\MiniGame\prototypes\storage' --build "platform=web-mobile;debug=true;md5Cache=false;buildPath=project://build"

# Release（输出 prototypes/storage/build-release/<platform>，已 gitignore）
& 'C:\Cocos\CocosCreator\3.8.8\CocosCreator.exe' --project 'D:\MiniGame\prototypes\storage' --build "platform=wechatgame;debug=false;md5Cache=false;buildPath=project://build-release"
& 'C:\Cocos\CocosCreator\3.8.8\CocosCreator.exe' --project 'D:\MiniGame\prototypes\storage' --build "platform=bytedance-mini-game;debug=false;md5Cache=false;buildPath=project://build-release"
```

> **导入前必须替换 AppID：** release 产物的 `project.config.json` 里微信为构建模板 AppID（打开报"不存在此 AppID"），抖音为 `testappId`；需填入有开发权限的小游戏 AppID 后再导入对应开发者工具。抖音首次用 `douyinide` 还需在 IDE 弹窗中允许客户端授权。详见 [W6 决策](../../docs/decisions/W6-装箱时刻音效与发布构建验证.md) §3。

说明：三个命令均会打印 `build Task (...) Finished` 并产出完整目录；Creator CLI 进程退出码当前为 1（Electron 清理子任务时记录 `SIGTERM` debug 行），以构建产物与日志 `Finished` 为准。生成目录 `library/ local/ temp/ build/ profiles/` 已被根 `.gitignore` 忽略。

## 图标图集重建

```powershell
# 1) Blender 渲染 17 个图标（相机复用 camera_se 渲染）：art-source/renders/storage/icons/
& 'C:\Program Files\Blender Foundation\Blender 4.5\blender.exe' -b -P art-source\blender\storage\build_icons.py
# 2) 合成 1024×512 图集到 assets/resources/art/atlases/storage_atlas_icons_01.png
powershell -ExecutionPolicy Bypass -File scripts\build-storage-icon-atlas.ps1
```

## 当前状态

| 项 | 状态 |
| --- | --- |
| Cocos Creator 3.8.8 安装与 CLI 可用 | ✅ 2026-12-26 |
| 24 关可玩原型（拖拽/旋转/撤销/重开/提示/平衡/步数上限/结算/进度） | ✅ `StorageStage.ts`；360px 16:9 与 19.5:9 浏览器真实拖拽回归通过 |
| 微信小游戏构建产物 | ✅ `build/wechatgame`（debug 约 6.96MB，未压缩引擎/分包） |
| 抖音小游戏构建产物 | ✅ `build/bytedance-mini-game`（debug 约 7.33MB） |
| 360px 验收截图 | ✅ `docs/testing/screenshots/storage-{home,level1,level7,level19,flow-*}-360*.png`（见 W5 决策 §4） |
| 埋点 | ✅ `AnalyticsReporter` + `PlatformAdapter.track`；mock 适配器事件已验证 |
| 音效（7 个动作） | ✅ `StorageSfx` + `assets/resources/audio/`；Web `audioLoaded=7`，真机试听待做 |
| Release 构建体积 | ✅ 微信 3.79MB（≤4MB）、抖音 4.13MB（≤20MB）；均 `build Task Finished` |
| 微信/抖音开发者工具导入与预览 | ✅ 已用真实 AppID 部署到本机开发者工具项目目录；微信 `cli open` + `cli preview` 成功（预览包 3.8MB）；抖音 `create-preview-qrcode` 成功生成二维码（见 W6 §3） |
| 真机扫码与基本交互 | ✅ 微信/抖音真机扫码进入游戏，关卡基本交互正常（用户实测 2026-12-26） |
| 真机细分项（音效试听/安全区/帧率/绘制批次/后台切回） | ☐ 待补测 |
| 真机绘制批次 / 帧率 / 首屏 | ☐ 待真机实测 |

## 许可

- Cocos Creator 3.8.8 `empty-2d` 工程模板：Cocos 官方模板。
- 场景节点结构参考 `tx7do/CocosGameTemplate`（MIT，Copyright (c) 2026 Bobo，commit `226bdcd123f7311d9ca2f1acb952c5e38c4521e87950dd0006239c3787dc1ae1`），仅保留通用 Canvas/Camera 结构并移除模板业务脚本，详见 `THIRD_PARTY_NOTICES.md`。
- 物品图标与贴图：自研（Blender 程序几何 + 自研脚本，见 `docs/assets/ledger-storage.md`）。
