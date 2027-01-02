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
- 360px 验收截图：
  - 16:9：[storage-pilot-360.png](../testing/screenshots/storage-pilot-360.png)（360×640 CSS @2x → 720×1280）
  - 19.5:9：[storage-pilot-360x780.png](../testing/screenshots/storage-pilot-360x780.png)（360×780 CSS @2x → 720×1560）
- 验收结果：背景、行李箱、箱内相机、四朝向 `se/sw/nw/ne` 均正常显示；`PilotStage` 按 Canvas 实际宽高对背景做 cover 缩放（保持宽高比、横向裁切桌面纹理），19.5:9 下无 clear color 空白带；Cocos 控制台加载场景成功，无脚本报错。唯一 404 已定位为浏览器请求 `/favicon.ico`（不影响游戏）。
- 绘制批次未单独测（debug profiler 已隐藏）；待真机/发布构建实测。

## 可玩原型（Cocos Web debug 构建 + 真实拖拽流程）

**日期：** 2026-12-26  
**构建：** `web-mobile;debug=true`、`wechatgame;debug=true`、`bytedance-mini-game;debug=true` 均 `build Task Finished`。

| 项 | 目标 | 实测 | 结论 |
| --- | --- | --- | --- |
| 运行时贴图数 | ≤4 | 3（背景 + `props_01` + `icons_01`） | ✅ |
| 运行时美术 payload | ≤2.0 MB | 778,713 B（≈0.74 MB：349,810 + 179,285 + 249,618） | ✅ |
| 单边最大边 | ≤2048 | 2048（props_01） | ✅ |
| 可玩原型流程 | 首页→24 关→结算/失败 | 浏览器 360px 真实点击/拖拽：第 1 关 3 步 2★、第 7 关 8 步平衡 3★、第 19 关 12 步平衡 3★；旋转/撤销/回托盘/提示/步数耗尽失败均通过 | ✅ 流程 |
| 控制台错误 | 0 | 0 脚本错误；仅 `/favicon.ico` 静态 404 | ✅ |
| 微信构建 debug 体积 | —（参考） | 6.96 MB：assets 1,334.1 KB + cocos-js 5,453.9 KB + src 52.6 KB | —（未压缩引擎） |
| 抖音构建 debug 体积 | —（参考） | 7.33 MB：assets 1,334.1 KB + cocos-js 5,873.5 KB + src 72.6 KB | —（未压缩引擎） |
| Web debug 体积 | —（参考） | 7.54 MB | — |
| 绘制批次 | ≤6（硬上限 ≤10） | 未测（debug profiler 已隐藏；场景大量使用 Graphics 与独立徽章节点，预计高于静态棋盘目标，需 Instrument 后优化） | ☐ 待实测 |
| 帧率 / 内存 / 首屏 | 60fps 目标，低端 ≥28fps；首屏 ≤3s | 未测真机 | ☐ 待实测 |

**表现实现说明：** 棋盘内衬/网格/障碍/平衡区一次性绘制在单个静态 `Graphics` 上，仅在进入关卡时重绘；物品色块、徽章、操作栏只在状态变化时重建；`update()` 未使用，无逐帧分配。拖拽幽灵在 `TOUCH_MOVE` 期间重绘（交互中，非待机热路径）。

## 音效与 Release 构建（2026-12-26 补充）

| 项 | 目标 | 实测 | 结论 |
| --- | --- | --- | --- |
| 动作音效数量 | ≤8 | 7（`storage_sfx_{pickup,rotate,place,invalid,lid,win,button}.wav`，22.05kHz 16-bit mono） | ✅ |
| 音效体积 | 越小越好 | 85,866 B（3.1～34.4 KB/条） | ✅ |
| 运行时资源合计（美术+音频） | 美术 ≤2.0MB | 美术 778,713 B + 音频 85,866 B = 864,579 B（≈0.82MB） | ✅ |
| Web 预览音效加载 | 7 条全部可加载 | `audioLoaded=7`，流程无音频报错 | ✅（headless 未试听） |
| 微信 release（`debug=false`） | 微信主包 ≤4MB | 总 **3.79 MB**：assets 1,152.8 KB + cocos-js 2,541.1 KB + src 28.7 KB（57 文件） | ✅ 体积 |
| 抖音 release（`debug=false`） | 抖音 ≤20MB | 总 **4.13 MB**：assets 1,152.8 KB + cocos-js 2,922.8 KB + src 47.6 KB（56 文件） | ✅ 体积 |
| 开发者工具导入与预览 | 两端均可编译预览 | 微信 `cli open` + `cli preview` 成功（预览包 3,957,115 B / 3.8 MB）；抖音 `douyinide create-preview-qrcode` 返回 `ok: true` 并生成二维码（详见 W6 §3） | ✅ 预览 |
| 真机扫码进入与基本交互 | 两端各 1 台 | ✅ 微信/抖音真机扫码均成功进入游戏，关卡基本交互正常（用户实测 2026-12-26） | ✅ 基本通过 |
| 真机细分项（音效试听/安全区/帧率/内存/绘制批次/后台切回） | 两端各 1 台 | 待补测并记录设备型号与数值 | ☐ 待补 |

Release 构建命令（输出在 `prototypes/storage/build-release/<platform>/`，已 gitignore）：

```powershell
& 'C:\Cocos\CocosCreator\3.8.8\CocosCreator.exe' --project 'D:\MiniGame\prototypes\storage' --build "platform=wechatgame;debug=false;md5Cache=false;buildPath=project://build-release"
& 'C:\Cocos\CocosCreator\3.8.8\CocosCreator.exe' --project 'D:\MiniGame\prototypes\storage' --build "platform=bytedance-mini-game;debug=false;md5Cache=false;buildPath=project://build-release"
```

## 待实测（尚未验收，不填假数）

- 20:9 / 平板等特殊比例安全区与背景细节取舍。
- 真机 Profiler 绘制批次 / 帧率 / 内存 / 首屏（微信与抖音各 1 台）；若徽章节点/Graphics 导致绘制批次偏高，优先合并图标图集并减少独立 Graphics 节点。
- 微信小游戏 release 构建（压缩 / 分包后）主包体积（目标 ≤4MB）与首屏时间。
- 音效接入后的响度与低端机性能。 

## P1 视觉重构（Z 箱体 + 暖阳木桌）与引擎裁剪（2026-12-26 补充）

| 项 | 目标 | 实测 | 结论 |
| --- | --- | --- | --- |
| 运行时新背景 `bg/storage_bg_desk@1.5x.png` | ≤350 KB | 1080×1920，**134,027 B**（P1 暖阳木桌烘焙，较旧木纹背景 −215 KB） | ✅ |
| Z 行李箱板 `board/storage_board_z@2x.png` | 单边 ≤2048 | 560×520，**247,612 B**（Blender Cycles 渲染 v3：2.90 方形内衬、无烘焙点阵；JSON 记录格心投影/内衬四角/净空） | ✅ |
| Z 近侧箱沿前景层 `board/storage_board_z_front@2x.png` | 单边 ≤2048 | 560×520，**126,137 B**（同一脚本同相机输出的近侧箱壁/包边/护角透明层，Cocos 叠加在物品之上做 3D 遮挡） | ✅ |
| 物品图标图集 `storage_atlas_icons_01.png` | ≤2048 | 1440×1280，**780,352 B**（18 个物品 × 4 个竖直轴 yaw 朝向 = 72 帧，9×8 格 × 160px；替代原 1024×512 单朝向图集） | ✅ |
| 运行时美术 payload（新） | ≤2.0 MB | 134,027 + 247,612 + 126,137 + 780,352 = **1,288,128 B（≈1.23 MB）**；另有未加载的旧 `props_01` 175.1 KB 仍在 `resources/art/atlases/` | ✅ |
| Web 360×640@2x 流程 | 首页→第 7 关 8 步 3★→结算 | 通过；另测第 1 关 6×6（36 点）、第 15 关 8×8（64 点）平衡关、390×844 高屏、四边/四角边界放置与近侧遮挡；无脚本/引擎报错（仅 favicon 404） | ✅ |
| 引擎模块裁剪 | 主包 ≤4 MiB | `engine.json` 移除 spine/dragon-bones/tiled-map/particle-2d/physics-2d/rich-text/mask/video/webview，cocos-js 由约 4.4 MB 降至约 2.9 MB | ✅ |
| 微信 release 总体积（P1 v3 + 裁剪 + R1 + 遮挡层 + 分层帧 25 LO + 25 HI） | ≤4 MB（主包） | **3,839,643 B（3.66 MB / 3.66 MiB）**，`build Task Finished`（6 s）；余量 ≈346 KB | ✅ |
| 抖音 release 总体积（P1 v3 + 裁剪 + R1 + 遮挡层 + 分层帧 25 LO + 25 HI） | ≤20 MB（本次同时压到 <4 MiB） | **3,813,368 B（3.64 MB / 3.64 MiB）**，`build Task Finished`（6 s） | ✅ |
| 微信预览包 | — | `cli preview` 成功，预览包 **3,812,625 B（3.6 MB）**，已生成新二维码 `wechat-preview-tiers-qr.png` | ✅ |
| 房间分层帧（Web 验证，2027-01-01） | 拖动零加载/零 HI 上传；零漂移 | 25 帧 LO 672×760 预加载（470,657 B）+ 25 帧 HI 1200×1357 静止按需（694,932 B），合计 1,165,589 B；全角度往返 198 采样 fallback 0 / 空白帧 0 / 拖动中 HI 0；物品与地毯按实际显示帧插值；离开房间 LO+HI 全释放，重进恢复；详见 W12 §9.5 | ✅（真机待测） |
| 房间分层 yaw 帧：25 帧 LO 672×760 q0.24 + 25 帧 HI 1200×1357 q0.13 | 672×760 拖动 / 1200×1357 静止 | LO **470,657 B**（约 18.8 KB/帧，25 帧全部预加载）+ HI **694,932 B**（约 27.8 KB/帧，静止时单帧按需加载）= **1,165,589 B**，比原 49 帧高清 1,361,631 B 省 196,042 B；步进 2.5°（旧 1.25°） | ✅ |
| 图标图集（量化重编 192 色 + 自适应 PNG 滤波） | ≤2048 | 1008×896，**265,597 B**（原 430,076 B，省 164,479 B；颜色观感与帧坐标不变） | ✅ |
| Z 行李箱板 / 近侧箱沿前景层（量化重编 256 色） | ≤2048 | `board_z` **104,807 B**（原 247,612 B，省 142,805 B）；`board_z_front` **51,700 B**（原 126,137 B，省 74,437 B） | ✅ |
| 引擎模块裁剪（移除 animation/profiler/intersection-2d/affine-transform） | 主包 ≤4 MiB | release `cocos-js/cc.js` 减 **122,481 B**；`start()` 去掉 `profiler.hideStats()` | ✅ |
| 家具前景遮挡层（逐 yaw 多边形） | 零新增贴图 | `room-p1-occluders.ts` 49,389 B（Base64 44,136 B；49 帧 / 1,511 多边形 / 13,705 顶点）；运行时 2 个 `GRAPHICS_STENCIL` Mask 复用现有帧贴图，无新增资源加载 | ✅ |
| 抖音预览 | — | `douyinide create-preview-qrcode` 返回 `ok: true`，已生成新二维码 | ✅ |
| 绘制批次 / 帧率 / 内存 / 首屏 / 安全区真机 | 60fps 目标 | 待真机扫码复测（新视觉含更多 Graphics 足迹节点） | ☐ 待实测 |

> 说明：release 体积为 `build-release/<platform>/` 目录全部文件字节数合计，与开发者工具预览打包后的数字（压缩方式不同）略有差异。


## W13 首屋点击整理竖切初版（2027-01-01）

- 新增 `HousePackStage` / `house-plan.ts` / `roomSort.ts` / `rooms.json` 与 3 张静态占位房型图（room-pack-bedroom/study/living.jpg，共约 139KB）；旧 StorageStage 代码保留但启动时切换到新流程。
- 微信 release：**4,038,533 B（3.85 MiB）**（余量 ≈155 KB，仍 ≤4 MiB）；抖音 release：**4,012,258 B（3.83 MiB）**；微信预览包：**4,011,369 B（3.8 MB）**；预览码：`wechat-preview-pack-qr.png` / `douyin-preview-pack-qr.png`。
- `npm run check`：16 个测试文件 / 120 通过（1 skipped）。Web 验证首屋总览（空/1 间/全亮）、房间 1-3 点击整理、撤销/重开/提示、托盘满→看视频+2/失败模态、完成简单结算、第 4 间占位模态；截图 `docs/testing/screenshots/pack-*.png`。
- 未完/后续：新房型 25 帧旋转集（方案 A 分包）、旋转/缩放接入新流程、第 4 间旧行李箱挑战接入、真实激励视频、真机验收；当前书房/客厅物品为 p1 槽位近似摆放。


## W13 反馈迭代 2（2027-01-01）

- 新增整屋总览渲染图 `art/room/house-overview-p1.jpg`（93,715 B）；总览支持平移/缩放（无旋转）；房间面板紧凑化（箱卡 96 高、底部面板 338 高、按钮 64 高）；卧室恢复 25 帧旋转 + 双指缩放。
- 微信 release：**4,140,697 B（3.95 MiB）**（余量 ≈53.6KB）；抖音 release：**4,114,422 B（3.92 MiB）**；微信预览包：**4,113,489 B（3.9 MB）**；预览码 `wechat-preview-pack2-qr.png` / `douyin-preview-pack2-qr.png`。


## W13 反馈迭代 3（2027-01-01）

- 总览面板默认落地样式 A（另有 B/C 预览待选）；修正总览纵向拖动方向；书房/客厅新增 13 帧/房旋转帧（共 26 张 448×507 JPEG ≈334KB），移除 3 张旧静态房图、旧背景/箱体资源约 336KB，总览图改 q0.8（77KB）。
- 微信 release：**4,176,198 B（3.98 MiB）**（余量 ≈18KB）；抖音 release：**4,149,923 B（3.96 MiB）**；微信预览包：**4,131,076 B（3.9 MB）**；预览码 `wechat-preview-pack3-qr.png` / `douyin-preview-pack3-qr.png`。


## W13 书房旋转平滑修复（2027-01-02）

- 旋转改为 A/B 双帧连续叠化 + 物品槽位插值 + 松手吸附关键帧；微信 release **4,177,499 B（3.98 MiB）**、抖音 **4,151,224 B（3.96 MiB）**、微信预览包 **4,174,066 B**；预览码 `{wechat,douyin}-preview-pack4-qr.png`。


## W13 书房旋转 25 帧修复（2027-01-02）

- 书房/客厅重渲 25 帧/2.5°（504×570 JPEG q0.35，共 751,050 B），删除未使用的 p1 HI 帧 25 张（694,932 B）；三房统一 25 帧叠化+槽位插值。
- 微信 release：**3,898,159 B（3.72 MiB）**（余量 ≈296KB）；抖音 release：**3,871,884 B（3.69 MiB）**；微信预览包：**3,870,950 B（3.7 MB）**；预览码 `wechat-preview-pack5-qr.png` / `douyin-preview-pack5-qr.png`。


## W13 书房旋转 pivot 根因修复（2027-01-02）

- 修复 `build_room_variants.setup_scene()` 在设置 720×1280 分辨率前调用 setup_camera 导致 yaw≠0 帧 pivot 漂移（648~666px）；重渲 25 帧书房/客厅。
- 微信 release **3,898,491 B（3.72 MiB）**、抖音 **3,872,216 B（3.69 MiB）**、微信预览包 **3,871,282 B（3.7 MB）**；预览码 `{wechat,douyin}-preview-pack6-qr.png`。

## W13 书房/客厅穿模修复与防复发管线（2027-01-02）

- 穿模根因：HousePackStage 缺少前景遮挡层，且书房/客厅复用 p1 槽位；修复为每房型独立槽位 + 逐 yaw 遮挡多边形 + A/B 前景遮挡层。
- 新增 `room-pack-data.ts`（44.6KB）、`room-pack-occluders.ts`（42.8KB）；书房/客厅 50 帧 JPEG 共 806,184 B（PS 裁切脚本 q35）；新增自动测试 `storage-room-packs.test.ts`（17 文件 / 123 通过）。
- 微信 release **4,033,994 B（3.85 MiB）**（余量 ≈160KB）、抖音 **4,007,719 B（3.82 MiB）**、微信预览包 **4,005,777 B（3.8 MB）**；预览码 `{wechat,douyin}-preview-pack7-qr.png`。

## W13 旋转叠化落地灯穿模修复（2027-01-02）

- 根因：A/B 前景遮罩分别 `opacity=(1-t)/t` 导致重叠区残留 `t(1-t)` 物品鬼影；代理矩形小于运行时 44/56px 图标与接触垫。
- 修复：叠化改用两帧遮挡多边形**并集 Mask**（A 整幅不透明 + B `opacity=t`）；代理系数扩大为 TOP=1.02 / BOTTOM=0.62 / SIDE=0.62 并重提取三房型遮罩。
- `room-pack-occluders.ts` 55,908 B、`room-p1-occluders.ts` 49,553 B；微信 release **4,046,959 B（3.86 MiB）**（余量 ≈147KB）、抖音 **4,020,684 B（3.83 MiB）**、微信预览包 **4,018,427 B（3.8 MB）**；预览码 `{wechat,douyin}-preview-pack8-qr.png`。

## W13 深度逐槽位遮挡重构（2027-01-02 客厅边几穿模最终修复）

- 根因：单次品红代理把有槽位的茶几/边几台面盖住导致自遮挡；全局前景 Mask 又无法区分“台面挡书架物品”与“台面不挡自己的杯子”。
- 修复：`build_room_occluders.py` 改用房间深度图 + 解析代理体积求交，逐槽位输出 25 帧遮挡掩码；`HousePackStage` 前景物品改用倒置 Stencil Mask（按自己槽位裁剪），后层物品留在全局前景 Mask 之下；p1 遮挡统一为 25 帧 2.5°。
- 遮挡数据：`room-p1-occluders.ts` **15,134 B**（432 多边形 / 3274 点）、`room-pack-occluders.ts` **25,250 B**（书房 462/3395、客厅 361/2543）。
- 微信 release **3,985,642 B（3.80 MiB）**（余量 ≈208KB）、抖音 **3,959,367 B（3.78 MiB）**、微信预览包 **3,958,657 B（3.8 MB）**；预览码 `{wechat,douyin}-preview-pack9-qr.png`。


## W13 一屋一柜落地（2027-01-02）

- 分配：卧室 A 奶油拱门 / 书房 C 中古圆角 / 客厅 B 藤编黄铜 / 打包间 D 转角弧面（整屋总览与 attic 场景源同步）。
- 帧：卧室 25 张 672×760 JPEG q24 共 **538,369 B**（+67,712 B）；书房/客厅 50 张 504×570 q35 共 **824,450 B**（+18,266 B）；总览 jpg **78,649 B**（+1,463 B）。
- 数据：`room-p1-data.ts` 23,491 B、`room-pack-data.ts` 44,555 B、`room-p1-occluders.ts` 15,612 B、`room-pack-occluders.ts` 27,444 B。
- 微信 release **4,059,159 B（3.87 MiB，余量 ≈135KB）**；抖音 release **4,032,884 B（3.85 MiB）**；微信预览包 **4,032,114 B（3.8 MB）**；预览码 `{wechat,douyin}-preview-pack10-qr.png`。
- 管线新增：`render_p1_frames.py` → `crop_p1_frames.ps1` → `gen_room_p1_data.mjs`；三房型统一深度逐槽位遮挡重算；`build_room_occluders.py` 复用新柜体/槽位。
