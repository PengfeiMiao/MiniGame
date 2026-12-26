# W5 装箱时刻 Cocos 交互层、埋点与图标图集

**日期：** 2026-12-26  
**状态：** 可玩原型首版已完成：首页 → 关卡选择 → 24 关游玩 → 结算/失败 → 进度存档；Web 360px 流程验证通过，微信/抖音构建通过；未做真机验证。  
**依据：** [玩法与美术设计 v1.2](../specs/玩法与美术设计-v1.2.md) §4、[W3 核心状态机](./W3-装箱时刻核心状态机.md)、[W4 24 关关卡数据](./W4-装箱时刻24关关卡数据.md)、`.agents/skills/minigame-{iso-math,ui-ux,game-feel,performance}`。

## 1. 交付内容

| 文件 | 说明 |
| --- | --- |
| `prototypes/storage/assets/scripts/StorageStage.ts` | Canvas 唯一主组件（替换旧的 `PilotStage` / `PlatformProbe`）：平台初始化、关卡流程、输入、拖拽/旋转、HUD、结算、进度、埋点 |
| `prototypes/storage/assets/scripts/game/theme.ts` | 色板/文案表（zh-CN）、`GameButton`、圆角面板工具、彩带 |
| `prototypes/storage/assets/scripts/game/iso-graphics.ts` | 60° 等距绘制：格子菱形、三面明暗色块、行李箱内衬/网格、障碍格、平衡区虚线、重心标记 |
| `packages/core/src/iso.ts` + `core/test/iso.test.ts` | 共享等距数学（TH/TW=sin60°、`isoPickCell` 统一 Math.round、`isoBoardCamera`、`isoLayoutShape`、`isoBoardPoint`）；7 个测试 |
| `packages/analytics/src/reporter.ts` + `analytics/test/reporter.test.ts` | 共享 `AnalyticsReporter`：公共属性信封、`first_open` 仅一次、会话开始/结束、事件校验、归因参数持久化；5 个测试 |
| `scripts/sync-cocos-platform.mjs` | 扩展为同时生成 `generated/platform`、`generated/analytics`、`generated/game`（levels 类型 + 求解器 + 24 关数据 + 核心状态机 + iso 数学） |
| `art-source/blender/storage/build_icons.py` | 17 个物品拟物图标建模/渲染脚本（相机复用 `camera_se` 渲染） |
| `scripts/build-storage-icon-atlas.ps1` | 合图：`storage_atlas_icons_01.png`（1024×512，6×3 格 × 170px，249,618 B） |
| `docs/assets/briefs/storage-icons.md` | 图标批次六行 brief |

> Cocos 脚本构建器不解析项目外导入，因此 `generated/` 均为 `npm run sync:cocos-platform` 生成物（已 gitignore）；源文件以 `packages/*` 为准。`StorageStage.ts` 合并了原 `PlatformProbe` 的平台初始化与 `session_start` 上报，场景中已移除两个旧组件。

## 2. 界面与状态机

状态：`Boot → Home（关卡选择）→ Playing → Win / Fail（结算弹窗）→ Home / 下一关`；弹窗期间输入只路由给结算按钮，底层玩法不响应。

- **Home**：标题、已通关/星数统计、4×6 关卡卡片（解锁/未解锁、分档色条、最好星级）；未解锁点击提示"先通过前面的关卡"。
- **Playing**：
  - 顶部 HUD（避开 120px 安全区）：左侧"关卡"返回按钮（88×88+）、中间"第 N 关 / 剩余 N 件"（挑战关附加"步数 m/上限"）、右侧平衡胶囊（第 7 关起：空盘"平衡"、达标绿点"稳"、偏离红点"偏"）。
  - 中部 60° 等距行李箱：`isoBoardCamera` 将 6×6/7×7/8×8 棋盘统一适配到 480px 投影包围盒；行李箱贴图 0.95×；覆盖自绘深绿内衬 + 网格 + 小圆点（对齐等距逻辑坐标）；障碍格为木箱块；平衡关绘制金色虚线平衡区与中心准星；已放物品实时重心金球/偏离红球 + 十字准星。
  - 底部托盘：按关卡全部物品一次性布局（放到箱里后槽位保留不跳动），按可用宽高自动选择 72→18px 等距格宽，最多 2 行；每个物品带彩色 3 面明暗色块、图标徽章、重量角标（第 7 关起）。
  - 操作栏（避开底部 100px 安全区）：撤销（无历史/非游玩态禁用）、重开、提示（主按钮，金色）。
- **输入与规则**（全部走 `StorageGame`，UI 不复制规则）：
  - 拖拽：托盘物品拖到棋盘，松手 `place(itemId, anchor, rotation)`；拖拽中实时显示幽灵 + 绿/红目标格高亮（越界/障碍/重叠为红）。已放置物品拖回托盘区域松手 `retrieve(itemId)`，拖到其他位置回弹不改变状态。
  - 点击：托盘物品旋转本地朝向（`trayRotations`）；已放置物品 `rotatePlaced(itemId)`（转不开时抖动脉冲 + 提示，不改状态）。
  - 提示：`getHint()`（平衡关优先平衡解，W3 已实现）；自动把托盘物品转到提示朝向，高亮目标格并提示物品名；`hint_request` 埋点。
  - 过关：最后一件放满 → 0.28s 后结算弹窗；星级 = `getStars()`（1★ 过关 / 2★ 未撤销 / 3★ 平衡关且重心达标）；平衡 3★ 弹窗有「稳装」印章与彩带。
  - 挑战失败：`moves >= move_limit` 且未完成 → 灰化弹窗"操作次数用完"，展示已操作/已放入件数，仅"再试一次 / 关卡"。
- **反馈**：拿起放大 1.08 回弹、落位/旋转脉冲、非法抖动 + 提示条、扣簇动画、结算卡片 0.92→1 backOut + 遮罩淡入；全部 Tween 回到静止值。
- **进度**：平台存储 `storage.progress.v1`（`{ unlocked, stars }`）；过关更新最好星级并解锁下一关。
- **埋点**（经 `AnalyticsReporter` 校验后交 `PlatformAdapter.track`）：`first_open`、`session_start`、`session_end`（切后台）、`level_start`（含重开 attempt+1）、`hint_request`、`level_complete`、`level_fail`、`level_exit`（局中返回关卡）。

## 3. 图标图集（第 2 步 · 物品贴图首批）

- 18 个 `sprite` 键全部有单朝向 3D 拟物图标：相机（复用 pilot 渲染）+ 水杯、书、运动鞋、毛巾卷、耳机、墨镜、吹风机、水瓶、充电器、袜子、雨伞、帽子、围巾、剃须刀、梳子、钱包、零食。
- 摄影棚沿用 `_studio/studio.blend`，`build_icons.py` 自动取景 + 渲染 256×256 透明 PNG 到 `art-source/renders/storage/icons/`；`build-storage-icon-atlas.ps1` 合成 `prototypes/storage/assets/resources/art/atlases/storage_atlas_icons_01.png`（1024×512，249,618 B）。
- `StorageStage.loadAtlas()` 异步加载 `storage_atlas_icons_01/spriteFrame`，按 6×3 格切 170×170 帧；加载失败或缺失时回退为汉字徽章，不阻塞游戏。
- **设计取舍**：原台账计划的是"物品整格 4 朝向预渲染精灵"；当前可玩版物品用程序化等距色块 + 图标徽章实现，因此图标只做单朝向徽章版。整格 4 朝向物品精灵留作后续美术升级项，不阻塞玩法验证。
- `storage.manifest.json` 已登记第 3 张贴图与 18 个 `storage_icon_*`（category `icon`），`packages/art` 测试更新为 3 贴图 / 24 sprites。

## 4. 验证证据

**360px 宽 Puppeteer 实测（Chromium headless，360×640 / 360×780 CSS @2x，真实鼠标点击与拖拽）**

| 流程 | 结果 | 截图 |
| --- | --- | --- |
| 首页（16:9 / 19.5:9） | 卡片、锁定态、统计、无空白带 | `docs/testing/screenshots/storage-home-360x640.png`、`storage-home-360x780.png` |
| 第 1 关拖拽三件 → 过关 | 3 步 `won`，2★，解锁第 2 关并存档 | `storage-level1-{start,dragging,result}-360x640.png`、`-360x780.png` |
| 第 7 关平衡关 | 8 步 `won`，平衡 3★，「稳装」印章 | `storage-level7-{start,result}-360x640.png` |
| 第 19 关挑战关 | 12 步 `won`，平衡 ±10% 3★，步数 0/14 → 12/14 | `storage-level19-{start,result}-360x640.png` |
| 点击已放物品旋转 / 拖回托盘 / 撤销 | 旋转 0→90；回托盘 tray 恢复且 moves 不变；撤销后 undoCount=1、moves 回退 | `storage-flow-rotate-360x640.png` |
| 第 2 关提示 | `hintsUsed=1`、`hint_request` 埋点、目标格高亮 + 提示条 + 自动转朝向 | `storage-flow-hint-360x640.png` |
| 第 19 关耗尽步数 | 重复放/取 14 次 → `failed / move_limit`、`level_fail` 埋点、失败弹窗 | `storage-flow-fail-360x640.png` |

- 全流程控制台无脚本报错；唯一 404 为 `/favicon.ico`。
- `npm run check`：**14 个测试文件 / 97 个通过（1 个仅再生成模式运行）**。
- Cocos 构建（debug）：`web-mobile`、`wechatgame`、`bytedance-mini-game` 均打印 `build Task (...) Finished`。debug 产物体积：wechatgame 6.96MB（assets 1.30MB + cocos-js 5.33MB + src 0.05MB），bytedance-mini-game 7.33MB；未做 release/分包，主包 ≤4MB 仍待实测。
- **构建踩坑记录**：Cocos 的 Babel loose 模式会把 `[...set]` 编译成 `[].concat(set)`（得到 Set 本身而非数组），导致 `getHint()` 运行时 `key.split` 报错。已将共享运行时代码中的 Set 展开改为 `Array.from(set)`（`packages/core/src/storage.ts`、`packages/platform/src/mock.ts`），并在 W3 的测试外新增浏览器回归。后续写共享包代码避免直接展开 Set/Map。

## 5. 未完成 / 风险

- [x] **音效**：规格 7 个动作音效已用自研程序合成完成并接入（`scripts/build-storage-audio.mjs` + `game/audio.ts`），Web 加载 7/7、无报错；真机试听待做 → 见 [W6 决策](./W6-装箱时刻音效与发布构建验证.md)。
- [x] **开发者工具导入与预览**：填入用户提供的真实 AppID 后，微信 `cli open` + `cli preview` 成功（预览包 3.8MB，二维码已生成）；抖音 `douyinide create-preview-qrcode` 成功（预览链接/二维码已生成）。
- [x] **真机基本验收**：微信/抖音真机扫码均成功进入游戏，关卡基本交互正常（用户实测 2026-12-26）。
- [ ] **真机细分项**：音效试听、安全区、帧率、内存、绘制批次与后台切回待补 → 见 [W6 决策](./W6-装箱时刻音效与发布构建验证.md) §3.3。
- [x] **主包体积（构建侧）**：release 微信 3.79MB（≤4MB）、抖音 4.13MB（≤20MB）；未做引擎分离/分包，真机首屏待测。
- [ ] **美术升级**：整格 4 朝向物品精灵、合盖态、特效图集（fx_ui）、App 图标未做；图标是单朝向徽章版，未经完整"块面→灰度"中间稿评审。
- [ ] **人工试玩**：`authoring.playtest_count` 仍为 0；尚未做 5～10 场观察式测试。
- [ ] 关卡分档口径（规格摘要 6/10/8 与结构表 6/12/6 冲突）仍待统一。
- [ ] `StorageStage` 在 Web 上暴露了 `__storageStage` 验证钩子（`debugState()` / `debugOpenLevel()`）；上线前应移除或仅在 debug 渠道启用。
- [ ] 托盘未实现横向滑动（当前靠自动缩放两行内展示）；20:9 / 平板比例未验收。
