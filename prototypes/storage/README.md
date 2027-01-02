# 装箱时刻 · Cocos Creator 可玩原型

**引擎：** Cocos Creator 3.8.8（Windows，`C:\Cocos\CocosCreator\3.8.8\CocosCreator.exe`）  
**模板：** Cocos Creator 自带 `empty-2d` 模板 + 自建最小场景（节点结构参考 `tx7do/CocosGameTemplate` 的 MIT `main.scene`，已登记 `THIRD_PARTY_NOTICES.md`）。

## 当前内容（可玩 24 关）

- `assets/scenes/main.scene`：720×1280（FIXED_WIDTH）场景，Canvas + Camera；Canvas 仅挂载 `StorageStage` 组件（旧的 `PilotStage` / `PlatformProbe` 已移除并合并进主组件）。
- `assets/scripts/StorageStage.ts`：
  - **P1 暖阳木桌 × Z 圆润橙边轻旅箱（已选定并落地，见 [W8 决策](../../docs/decisions/W8-装箱时刻P1暖阳木桌视觉重构与落地.md)）**：首页/关卡选择（48px 橙字描边标题、行李牌进度、半透明面板 + 4×6 白色关卡卡、贴边分档标签、下一关橙框、页脚提示胶囊）；游玩界面（圆形返回键 + 72px 标题牌 + 平衡仪 HUD、Z 行李箱 Blender 渲染板、桌面待整理物品 + 贴合形状的占位预览、操作栏）；胜利/失败结算弹窗；
  - 已放入箱内与待整理列表中的每件物品都用 `drawFootprint` 画出**占用点阵范围**：逐格填充物品主色 + 只描外轮廓（奶油白内线 + 同色外晕），L/T/U/长条等不规则多格形状沿真实多格外形闭合，不用外接矩形；待整理物品在桌面上同时显示占位预览与模型；
  - 接管输入：`input` 的 TOUCH_START/MOVE/END/CANCEL（Web 预览下鼠标同样生效）；拖拽入箱/回桌面、点击旋转、提示自动转朝向并高亮目标格、撤销/重开；
  - 使用共享 `StorageGame`（`generated/game/`）+ 24 关 JSON（`generated/game/levels-data.ts`）+ `isoPickCell/isoBoardPoint/...` 等距数学；行李箱板相机按 Z 渲染的 7×7 点阵投影标定（`suitcaseBoardCamera`，镜像负 `tw/th`），6×6 / 7×7 / 8×8 棋盘共用同一菱形区域；
  - 平台：`createDefaultPlatformAdapter()`（wx→微信、tt→抖音、预览→mock）；进度存 `storage.progress.v2`；埋点由 `AnalyticsReporter` 校验后上报 `first_open/session_start/session_end/level_start/level_complete/level_fail/level_exit/hint_request`。
  - 调试钩子：`globalThis.__storageStage.debugState()` / `debugOpenLevel(n)`（仅本地验证用，上线前移除）。
- `assets/scripts/game/theme.ts`：P1 色板（`#F5EBDD / #FFFCF5 / #FF7A2F / #FFC940 / #2B211A / #8C7A6B` 等）、zh-CN 文案表、`GameButton`（彩色底唇 + 顶部高光）、`drawTierTab`、`drawSoftEllipse`、圆角面板/彩带。
- `assets/scripts/game/iso-graphics.ts`：`drawFootprint`（多格并集轮廓）/`footprintCentroid`/`footprintBottomPoint`、障碍格、金色虚线平衡区、重心标记、高亮。
- `assets/scripts/game/audio.ts`：7 个动作音效（拾起/旋转/落位/非法/合盖/过关/按钮），`AudioSource.playOneShot` 播放；音频文件在 `assets/resources/audio/storage_sfx_*.wav`，由 `npm run build:storage-audio` 生成（清单 `art-source/audio/storage/sfx.manifest.json`）。
- `assets/resources/art/`：背景 `bg/storage_bg_desk@1.5x.png`（P1 暖阳木桌烘焙，源 `art-source/backgrounds/storage_bg_warmdesk.html` → `art-source/renders/storage/bg/`）、`board/storage_board_z@2x.png`（Z 行李箱底板 560×520 Blender 渲染，无烘焙白点）+ `board/storage_board_z_front@2x.png`（近侧箱沿前景遮挡层），源均为 `art-source/blender/storage/build_suitcase_ad.py --only z`、`atlases/storage_atlas_icons_01.png`（18 个物品 × 4 个竖直轴 yaw 朝向 = 72 帧，1440×1280，9×8 格 160px）；`storage_atlas_props_01.png` 为早期行李箱/相机图集，现运行时已不用但保留在清单中。清单在 `art-source/manifests/storage.manifest.json`，由 `packages/art` 校验。
- `assets/scripts/generated/{platform,analytics,game}/`：由 `npm run sync:cocos-platform`（= `npm run sync:cocos`）从 `packages/*` 生成的只读副本（已 gitignore，构建前必须执行）；源文件以 `packages/*` 为准。
- `settings/v2/packages/project.json`：设计分辨率 720×1280，`fitWidth=true`、`fitHeight=false`（高度自适应，布局按 Canvas 实际高度计算安全区）。
- `settings/v2/packages/engine.json`：引擎模块裁剪（关闭 spine / dragon-bones / tiled-map / particle-2d / physics-2d / rich-text / mask / video / webview），release 包体从约 4.0–4.4MB 降到约 2.9MB。

**未完成：** 整格 4 朝向物品精灵、真机绘制批次实测、人工试玩抽检；真机扫码复测新视觉、音效试听/安全区/帧率/后台切回待补测。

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
# 1) Blender 渲染 18 个物品 × 4 个竖直轴朝向（0/90/180/270°）：art-source/renders/storage/icons/storage_icon_<key>_r{0..3}@2x.png
& 'C:\Program Files\Blender Foundation\Blender 4.5\blender.exe' -b -P art-source\blender\storage\build_icons.py
# 2) 合成 1440×1280（9×8 格 × 160px）图集到 assets/resources/art/atlases/storage_atlas_icons_01.png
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
| P1 视觉重构（Z 箱体 + 暖阳木桌） | ✅ 720×1280 与 390×844 高屏截图 `docs/testing/screenshots/storage-redesign-*.png`；W8 决策 |
| 埋点 | ✅ `AnalyticsReporter` + `PlatformAdapter.track`；mock 适配器事件已验证 |
| 音效（7 个动作） | ✅ `StorageSfx` + `assets/resources/audio/`；Web `audioLoaded=7`，真机试听待做 |
| Release 构建体积（P1 v3 3D 对齐 + 引擎裁剪 + 前景遮挡层 + 分层帧 25 LO + 25 HI） | ✅ 微信 3,839,643 B（3.66MiB）、抖音 3,813,368 B（3.64MiB）；均 `build Task Finished`（2027-01-01） |
| 微信/抖音开发者工具导入与预览 | ✅ 已用真实 AppID 部署到本机开发者工具项目目录；微信 `cli preview` 成功（预览包 3,812,625 B / 3.6MB）并生成二维码；抖音 `create-preview-qrcode` 成功；二维码在 `C:\Users\Administrator\AppData\Local\Temp\opencode\{wechat,douyin}-preview-tiers-qr.png`（有时效） |
| 真机扫码与基本交互 | ✅ 旧版微信/抖音真机扫码进入游戏，关卡基本交互正常（用户实测 2026-12-26）；P1 重构版待真机复测 |
| 真机细分项（音效试听/安全区/帧率/绘制批次/后台切回） | ☐ 待补测 |
| 真机绘制批次 / 帧率 / 首屏 | ☐ 待真机实测 |

## 许可

- Cocos Creator 3.8.8 `empty-2d` 工程模板：Cocos 官方模板。
- 场景节点结构参考 `tx7do/CocosGameTemplate`（MIT，Copyright (c) 2026 Bobo，commit `226bdcd123f7311d9ca2f1acb952c5e38c4521e87950dd0006239c3787dc1ae1`），仅保留通用 Canvas/Camera 结构并移除模板业务脚本，详见 `THIRD_PARTY_NOTICES.md`。
- 物品图标与贴图：自研（Blender 程序几何 + 自研脚本，见 `docs/assets/ledger-storage.md`）。

## 房间前置玩法与完整流程（2026-12-29）

- 启动流程：加载动画（约 1.9s，物品飞入行李箱动画 + 进度条）→ 房间主界面（单房间：墙纸/窗户/门/地板/地毯/衣柜/书桌/椅子/床/置物架，行李箱在门口）→ 待收纳清单收集（把清单要求的物品从家具拖到地毯，满足后自动进入现有收纳页）。
- 顶部关卡名 + 左右箭头切换已解锁关卡；底部圆徽操作栏为 总览 / 撤销 / 重开 / 提示；通关后房间下方出现「下一关 · 第 N 关」。关卡总览不再默认展示（从总览可左上角返回房间）。
- 调试钩子：`debugOpenRoom(n)` 打开房间；`debugCollectAllRoomItems()` 跳过收集阶段；`debugOpenLevel(n)` 仍直接进收纳页；详见 [W11 决策](../../docs/decisions/W11-装箱时刻房间前置玩法与完整流程重构.md)。

- **2027-01-01 首屋点击整理竖切初版**：新增 `HousePackStage.ts` + `game/house-plan.ts` + `packages/core/src/roomSort.ts` + `packages/levels/data/storage/rooms.json`（3 间点击整理 + 第 4 间旧单箱占位）；总览/聚焦眼睛按钮、5 格托盘→广告 +2（mock）/不看失败、简单结算无星级、进度 `storage.progress.v3`；微信 release **4,038,533 B（3.85MiB）**、抖音 **4,012,258 B（3.83MiB）**、微信预览包 **4,011,369 B**；预览码 `{wechat,douyin}-preview-pack-qr.png`；截图 `docs/testing/screenshots/pack-*.png`；详见 W13 §11。

- **2027-01-01 反馈迭代 2**：总览换 Blender 整屋详细渲染图 `house-overview-p1.jpg` 并支持平移/缩放（无旋转）；单间面板紧凑化（箱卡 96 高、底部 338 高、按钮 64 高）；卧室恢复 25 帧旋转与双指缩放（书房/客厅暂为静态图缩放/平移）；结算弹窗优先「下一间」、全解锁优先「查看整屋」；release 微信 **4,140,697 B（3.95MiB）** / 抖音 **4,114,422 B（3.92MiB）** / 微信预览包 **4,113,489 B**；预览码 `{wechat,douyin}-preview-pack2-qr.png`；详见 W13 §11.3。

- **2027-01-01 反馈迭代 3**：总览底部默认落地样式 A（信息卡+房间状态胶囊+双按钮），另附 B/C 样式预览（`docs/preview/redesign/overview-style-{a,b,c}.png`）；修正总览纵向拖动反向；书房/客厅加入 13 帧（5°）旋转帧并支持单指旋转/双指缩放；release 微信 **4,176,198 B（3.98MiB）**、抖音 **4,149,923 B（3.96MiB）**、微信预览包 **4,131,076 B**；预览码 `{wechat,douyin}-preview-pack3-qr.png`。

- **2027-01-02 书房旋转抖动修复**：旋转帧改为 A/B 连续叠化（UIOpacity）+ 相邻槽位插值 + 松手吸附关键帧；书房/客厅与卧室一致按中心轴平滑旋转；截图 `pack-room-2-smooth-mid/settled.png`；预览码 `{wechat,douyin}-preview-pack4-qr.png`。

- **2027-01-02 书房旋转 25 帧修复**：书房/客厅由 13 帧/5° 改为 25 帧/2.5°（504×570），与卧室同参数叠化+槽位插值；删除未用 p1 HI 帧；release 微信 **3,898,159 B（3.72MiB）**、抖音 **3,871,884 B（3.69MiB）**、微信预览包 **3,870,950 B**；预览码 `{wechat,douyin}-preview-pack5-qr.png`。

- **2027-01-02 书房旋转真实根因修复**：`build_room_variants.setup_scene()` 先设 720×1280 再 setup_camera（此前 yaw≠0 帧 pivot 漂移 648~666px 导致抖动），重渲书房/客厅 25 帧；release 微信 **3,898,491 B（3.72MiB）**、抖音 **3,872,216 B（3.69MiB）**、微信预览包 **3,871,282 B**；预览码 `{wechat,douyin}-preview-pack6-qr.png`。
- **2027-01-02 书房/客厅穿模修复 + 防复发**：HousePackStage 恢复前景遮挡层（卧室 p1 轮廓 + 书房/客厅独立 25 帧轮廓），书房/客厅改为各自家具槽位（客厅重映射 14 槽并新增边几/坐墩）；`render_pack_frames.py` 逐帧断言 pivot 恒定，新增 `storage-room-packs.test.ts` 门禁 25 帧/槽位/遮挡；release 微信 **4,033,994 B（3.85MiB）**、抖音 **4,007,719 B（3.82MiB）**、微信预览包 **4,005,777 B**；预览码 `{wechat,douyin}-preview-pack7-qr.png`。
- **2027-01-02 旋转叠化落地灯穿模二次修复**：叠化前景遮挡改为两帧遮挡**并集 Mask**（A 不透明 + B `opacity=t`）消除重叠区 25% 物品鬼影；遮挡代理尺寸扩大到 TOP=1.02 / BOTTOM=0.62 / SIDE=0.62 覆盖 44/56px 图标+接触垫，重提取三房型遮罩；release 微信 **4,046,959 B（3.86MiB）**、抖音 **4,020,684 B（3.83MiB）**、微信预览包 **4,018,427 B**；预览码 `{wechat,douyin}-preview-pack8-qr.png`；截图 `pack-room-2-lamp-occlusion.png`。
- **2027-01-02 客厅边几穿模最终修复（深度逐槽位遮挡）**：`build_room_occluders.py` 改为房间深度图 + 代理体积解析求交，逐槽位输出 25 帧遮挡；`HousePackStage` 前景宿主物品使用倒置 Stencil Mask 按各自槽位裁剪（边几挡书架书+钥匙但不挡自己的杯子）；p1 遮挡统一 25 帧 2.5°；release 微信 **3,985,642 B（3.80MiB）**、抖音 **3,959,367 B（3.78MiB）**、微信预览包 **3,958,657 B**；预览码 `{wechat,douyin}-preview-pack9-qr.png`；截图 `pack-room-3-side-table.png`。

- **2027-01-02 一屋一柜落地（用户确认：卧室 A / 书房 C / 客厅 B / 打包间 D）**：`cabinet_variants.py` 4 款柜体接入 `build_room.py`（卧室 A）、`build_room_variants.py`（书房 C / 客厅 B / 打包间 D）、`build_house_overview.py`；各柜按实际层板重标 8 槽（`CABINET_META`/`cabinet_slots`）；新增 `render_p1_frames.py`/`crop_p1_frames.ps1` 重渲 25 帧卧室，三房型重渲 25 帧并重算深度逐槽位遮挡；总览图重渲四柜可见；截图 `pack-room-{1,2,3}.png`、`pack-room-{1,2,3}-rotated.png`、`pack-room-3-side-table.png`、`pack-overview-{empty,complete}.png`；release 微信 **4,059,159 B（3.87MiB）**、抖音 **4,032,884 B（3.85MiB）**、微信预览包 **4,032,114 B**；预览码 `{wechat,douyin}-preview-pack10-qr.png`；`npm run check` 17/123 通过。
