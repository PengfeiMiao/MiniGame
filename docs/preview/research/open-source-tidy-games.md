# 房间整理 / 收纳 / 拆箱类开源项目调研

> 调研日期：2027-01-01。检索范围：GitHub 仓库、Web 试玩版与 itch.io / 商店页。  
> **最终锁定（2027-01-01 用户确认）**：仅保留 [zehao7911-eng/tidelight-post](https://github.com/zehao7911-eng/tidelight-post) 作为主要参考对象，[y85556138-sudo/minigame-room-sort](https://github.com/y85556138-sudo/minigame-room-sort) 的微信提审合规改造作为合规参考；其余项目不再作为参考。拆解见 `docs/decisions/W12-装箱时刻方案A正反馈重构-多箱分类与房屋拼合.md` §6–§8。  
> 许可提示：下表「无 LICENSE」表示仓库根目录未找到 LICENSE 文件，属于**源码公开但默认保留所有权利**，只能学习玩法与架构，不能直接拷贝代码、美术或音频；需商用或二次分发时先联系作者确认授权。

## 0. 第二轮：按「收好这一堆」玩法模板精确匹配（2027-01-01 补充）

「收好这一堆」模板核心：点击可取物品 → 若场上常驻箱（2 个、每箱 4~8 件同类）有匹配类别则直接飞入并计数；否则进 5 格暂存托盘；箱子装满后清空并补入下一箱；新箱出现时托盘里同类自动归位；托盘满且无法排出则失败；被压住的物品不可取；限时/三星。

| 项目 | 技术 / 许可 | 与「收好这一堆」逐条对照 |
|---|---|---|
| **[zehao7911-eng/tidelight-post](https://github.com/zehao7911-eng/tidelight-post)**（Tidelight Post） | **Cocos Creator 3.8.8 + TypeScript**；根目录**无 LICENSE**（源码可见但不可直接商用） | **目前找到的匹配度最高项目（几乎同款）**。① 两个开放箱位 `active=[0,1]`，物品类别匹配任一箱即入箱计数；② 不匹配进 5 格托盘；③ 计数达到配额后从队列 `queues` 取下一箱并切换 active；④ 每次拾取后循环把托盘中已可接收的物品自动归位；⑤ 托盘 `length>=5` 立即失败、全部入箱通关；⑥ 叠放/压住（`parent/under`）必须先取上层；⑦ 额外机制：钥匙/封条 `gates`、成对物品 `pairs`、首件样本 `leads`、物品藏在柜子抽屉/椅背/笔筒的裁剪与遮挡（`HarborFixtures.ts` 的 `clipToFurniture`/`hiddenByFixture`）；⑧ 10 个手绘房间 329 件物品、420×840 设计尺寸、第 2 关起双指/滚轮缩放+拖动看房、路线图册/邮票/邮资存档、WebAudio 合成音乐与音效；⑨ 在浏览器可直接试玩（`?room=1` / `?open=route`），仓库内 `creator-project/assets/Level.ts` 的 `Round` 类不到 150 行就完整表达核心规则，参考价值极高。 |
| [y85556138-sudo/minigame-room-sort](https://github.com/y85556138-sudo/minigame-room-sort)（疯狂收纳大师） | 原生 Canvas 2D 微信小游戏 + 浏览器壳；无 LICENSE | 同赛道完整上线级实现，玩法是「托盘合 3」变体：仅顶层无遮挡可点 → 飞入 7 格暂存槽 → 同类凑 3 自动入箱计分/连击 → 槽满无法消除失败 / 清空过关。含 12 主题 × 9 变体共 1080 关、死关防护（每类数量为 3 的倍数、7 槽≥最坏持有 2+2+2、全量审计 1~300 关 0 死关）、章节 BOSS、每日签到/任务/挑战/连胜/图鉴、金币商店皮肤与道具、激励视频广告降级、微信提审合规清单；主包 0.32MB，音效为脚本合成 + Kenney CC0，emoji 图标。可看留存系统与关卡审计。 |
| [Exieveland/ee-shouna](https://github.com/Exieveland/ee-shouna)（鹅鹅收纳） | 单页 HTML（约 2.7MB，内联脚本/资源）；无 LICENSE | 复原件演示，750×1334 竖屏，场景 750×1000 + 底部物品栏 308，单页可直接浏览器试玩，可用来对照「收好这一堆」手感和 UI 布局。 |
| [Reckless8314/Reckless8314.github.io](https://github.com/Reckless8314/Reckless8314.github.io)（收纳大作战） | 静态网页（压缩/混淆 JS 的微信小游戏网页体验版）；无 LICENSE | 可直接手机浏览器试玩的同类微信小游戏体验版，可作竞品试玩/对照，不适合读源码。 |
| [AtfTrust/workstation-clear-out](https://github.com/AtfTrust/workstation-clear-out)（工位清个空 / README 现名云朵鸭鸭茶铺） | TypeScript + Canvas 2D，微信小游戏/移动端 Web；无 LICENSE | 7 格托盘 + 三区叠层棋盘 + 同花色归拢/三消 + 经营双循环；工程组织很值得学：纯函数内核（托盘状态机、关卡解析、求解器、每日挑战、存档）、平台适配层（微信胶囊安全区动态退让）、WebAudio 合成 BGM/23 组拟音、80 关零道具 DFS 100% 有解审计。不是严格「两箱分类」但托盘+叠层+微信 IAA 架构高度可借鉴。 |
| [fornow330/fornow330.github.io](https://github.com/fornow330/fornow330.github.io)（内含 `tidy-up/` 三连收纳） | 单文件 HTML；**GPL-3.0** | 「三连收纳」100 关 + 周目，GPL-3.0 可合法复用但衍生须同协议开源；可看三连托盘与关卡节奏。 |
| [KBrown102/doudou-offwork](https://github.com/KBrown102/doudou-offwork)（豆豆下班了·拼豆收纳） | 网页 Canvas/WebAudio；**MIT** | 变体：只能拆最外圈（被外层压住不可取）、有限站台（4~6）接收对应颜色车辆、装满/取完即走、无倒计时、102 件图鉴；许可干净的「遮挡 + 有限缓冲位」设计参考。 |
| [zierbaolxy/shoushi-liangxia](https://github.com/lierbaolxy/shoushi-liangxia)（收拾两下） | 纯 Canvas 2D 微信小游戏（约 70KB 零图片、矢量绘制）；无 LICENSE | 30 关 + 无尽 + 每日挑战；拖动物件到对应槽位，猫扒乱；金币解锁「我的家」家具；含 `REVIEW-LESSONS.md`/`SUBMIT.md` 提审复盘。可看纯 Canvas 手绘资产、小包体与微信提审。 |
| [HarrisTran/Playable-Ads-Goods-Sort](https://github.com/HarrisTran/Playable-Ads-Goods-Sort) | **Cocos Creator 3.8.8 + TS**（3D）；无 LICENSE | 同版本引擎的 Goods Sort（货架三格三消）试玩广告源码：`DragDropManager`、`DropZone`、`LevelDataManager`、`GameController`、`SlideDownStep`、`TidyUpStep`、`LevelAnimation` 等，可看 Cocos 3.8.8 下拖拽/货架滑落/整理动画的写法。 |
| [AmanitaDev/GoodsSort](https://github.com/AmanitaDev/GoodsSort) / [bedrifa/goods-sorting-clone](https://github.com/bedrifa/goods-sorting-clone) | Unity 3D URP（2022.3 / Unity 6）；无 LICENSE | 「Goods Sorting: Match 3」（Falcon Games）克隆/复刻：三层货架拖拽三消，5 关循环；若走 3D 货架版可看相机/拖拽/货架布局。 |
| [Ckiio/tidy-house](https://github.com/Ckiio/tidy-house) | 纯 HTML/CSS/JS；无 LICENSE | Tidy House 网页克隆：顶部目标类别、点中飞箱计数、非目标进 5 格暂存、暂存满失败、清空过关、先取上层；与模板同构的最短实现，适合快速读懂规则。 |
| [YuutaTsubasa/RoomSorter](https://github.com/YuutaTsubasa/RoomSorter) | C# .NET11 / WASM；无 LICENSE | 2D 俯视；类别箱满即收走换下一箱、未出现类别进暂存篮、25 种随机点击顺序测试不卡死；纯函数 + 事件时间线。 |
| [paulrobello/curio-cove](https://github.com/paulrobello/curio-cove) | TS + Vite + Bun；**MIT** | 许可最干净的同类玩法：常驻多个配额篮、装满换新篮、5 格托盘、新篮出现自动归位；11 个主题 256 个独立物品精灵。 |

**第二轮结论**：
- 按「收好这一堆」模板逐条匹配，**Tidelight Post 是唯一同时满足「两常驻箱 + 5 格托盘 + 满箱自动补下一箱 + 托盘自动归位 + 托盘满失败 + 叠层遮挡 + 房间缩放平移 + Cocos Creator 3.8.8 源码可读」的项目**；但其根目录无 LICENSE，只能学习思路与架构，不能把代码/美术直接搬进商业项目，除非联系作者取得授权。
- 同类完整度次高的是 `y85556138-sudo/minigame-room-sort`（托盘合 3 变体、微信小游戏上线级、含死关审计与合规清单）与 `Ckiio/tidy-house` / `YuutaTsubasa/RoomSorter`（规则同构的最小实现）；`curio-cove`、`doudou-offwork` 是许可干净的 MIT 规则参考。
- 其余找到的中文收纳小游戏（`ee-shouna`、`Reckless8314`、`fornow330/tidy-up`、`AtfTrust/workstation-clear-out`、`shoushi-liangxia`）更适合作为手感对照、留存/合规/工程架构参考。

## 1. 与方案 A（多箱分类 + 动态刷新 + 托盘 + 点亮/拼屋）最贴近

| 项目 | 技术 / 许可 | 核心玩法与可借鉴点 |
|---|---|---|
| [paulrobello/curio-cove](https://github.com/paulrobello/curio-cove) | TypeScript + Vite + Bun；**MIT** | 移动优先隐藏物品 + 分类。多个「配额篮」同时在场，装满换新篮；篮内预览真实物品图案与数量；无对应篮的物品进 5 格暂存托盘，对应篮出现后自动归位；清空房间得金币；确定性谜题生成；11 个主题世界 / 256 个独立物品精灵。与方案 A 的「动态刷新箱子 + 暂存区」几乎一一对应。 |
| [YuutaTsubasa/RoomSorter](https://github.com/YuutaTsubasa/RoomSorter) | C# .NET11 / WASM；无 LICENSE | 2D 俯视，点物品飞入对应类别箱子；箱满收走并刷新下一箱，同类可多箱；未出现箱子时进「暂存篮」（无上限）；用 25 种随机点击顺序测试每间房均可清空，保证不卡死；纯函数 `RoomState.Tap()` + 事件时间线 + 表现层分离，带单测。 |
| [skyatgit/TidyUpGame](https://github.com/skyatgit/TidyUpGame) | React 19 + TS + Vite + Tailwind；无 LICENSE | 10×10 房间，只能拖最上层未被遮挡物品；3 个活跃箱位 + 排队区，箱满点「打包」清空腾位继续用；拖拽实时合法提示；R/滚轮旋转物品；纯前端随机主题/背景/物品；中英双语；计时计分。 |
| [Ckiio/tidy-house](https://github.com/Ckiio/tidy-house) | 纯 HTML/CSS/JS，无依赖；无 LICENSE | 《Tidy House》网页克隆：物品可叠放，先取上层；顶部显示目标类别；点中目标物品飞箱计数+1，非目标进 5 格暂存区；暂存满且无可用目标即失败；全部类别完成→清房过关；带布局单测 `test_layout.cjs`。 |
| [SpringRinbowCat/3d-tidy-room-demo](https://github.com/SpringRinbowCat/3d-tidy-room-demo) | Godot 4 + C# (.NET)；无 LICENSE | 中文项目，书房教学关 + 书房 1 + 晨光卧室 2 可玩 Demo。固定斜俯视 3D 房间：扫描房间→顶部订单→点击拾取→直接入箱或进 5 格托盘→清空房间结算。含堆叠/双支撑/`BehindStack` 遮挡、小物件最小可见度（50%/30%）、家具不挡点击、移走上层恢复目标，以及 headless 关卡校验求解器（算最低暂存峰值并输出通关路径）。对当前遮挡层与提示/求解很有参考价值。 |
| [GodrikGen-dev/marli-und-fina](https://github.com/GodrikGen-dev/marli-und-fina) | 单文件 HTML（含界面/规则/音效/字体）；LICENSE 为 **All rights reserved**（仅可看不可用） | 手机端德语整理游戏，单文件可玩。3 个篮子展示需求，点对物品；唤醒睡猫、打开箱子和抽屉、不合适物品放暂存区；7 房间 / 70 家具 / 82 物品 / 42 收集品相册；家具 2 套额外配色靠星星兑换；无限关卡自动验可解；无广告/内购/追踪。 |
| [ItsElectriix/messy-room-sort](https://github.com/ItsElectriix/messy-room-sort) | Android 7+（网页包壳）；无 LICENSE | 在乱房间里找东西分进 3 个罐子 + 小托盘，无广告；含 APK、更新版本清单；体量小，适合看移动端轻量实现与发版ITY。 |

## 2. 3D 房间 / Blender 管线 / 体感参考

| 项目 | 技术 / 许可 | 核心玩法与可借鉴点 |
|---|---|---|
| [mitchellcirey/Unpackin](https://github.com/mitchellcirey/Unpackin)（Little Landing） | Three.js；无 LICENSE | 最接近《Unpacking》体感：15 个地点 / 60 次拜访；拆箱、清理污渍、重新摆放；可开橱柜/冰箱/梳妆台并在近景格子里摆物品；抽屉、移动队列、撤销、提示、拍照模式；手机双指缩放/平移、拖动放大镜、触屏落点绿脚印；角色 6 套服装/宠物。 |
| [xianxie6/little-order](https://github.com/xianxie6/little-order)（收好·Little Order） | Three.js + Vite + Blender 脚本（`blender/` 可复现）；无 LICENSE | 可旋转四面柜 48 抽屉 × 每屉 16 件、共 156 件物品；点抽屉打开→点桌上物品自动按同类排列；可把物品扔回桌面、撤销/重开；本地合成拟音；GLB 模型；Playwright 测试。与我们的 Blender→运行时模型路线直接可比。 |
| [htanama/Moving-Day](https://github.com/htanama/Moving-Day) | Godot 4.5.1 + C#；无 LICENSE | 写实物理拆箱/布置：自定义 PID 风格抓取（不穿墙）、Y 轴旋转、X 轴 90° 翻转、保持直立防抖；实时全息 ghost 落点预览（No Depth Test 始终可见）；纸箱弹射物品；情境式 HUD 提示。 |
| [JohannesRabauer/k-messy-room](https://github.com/JohannesRabauer/k-messy-room) | 浏览器 3D（Three.js 类）；无 LICENSE | 3D 房间整理 + 经营循环：走过物品拾取放到同标识位置，连击；每个家出现新玩具制造新乱局；工具愿望单升级；每分钟房间检查按整洁度给星；星星解锁下一家；随机房屋（单间/多间/两层）；4 人合作/对抗；德/英双语。可看「星级→解锁下一屋」的流程设计。 |
| [jinji26/grab-everything](https://github.com/jinji26/grab-everything) | Three.js，手机优先；无 LICENSE（第三方资源：Poly Haven CC0、Three.js MIT） | 第一人称手机整理：Maple Street（卧室/浴室/厨房/客厅/车库）→ Sunny Side Mall → Paper Lantern Books → Holiday House → Wonder Hall Museum；每间房 429–489 件物品；按颜色排回同色行；只靠游玩获得扩容/雷达/磁铁等升级；本地存档+存档码。 |
| [Lilyqdp/3D-Isometric-Room-Game](https://github.com/lilyqdp/3D-Isometric-Room-Game) | Three.js + Blender→GLTFLoader；无 LICENSE | 等距 3D 宿舍清理，把垃圾/衣物分进对应桶；NPC 猫自主走动、跳家具并制造干扰；含等距相机与完整 Blender 资产管线。 |
| [nearbycoder/PackTheTrunk](https://github.com/nearbycoder/PackTheTrunk) | Unity 6.6 URP + Blender 4.5；无 LICENSE | 体素收纳装箱：116 件 Blender 体素物品严格占格；拖动/点选、三轴翻转、货架/缝隙、可绕舱旋转；无限撤销重做、一键重开；Hint 来自完整解；Tab X-ray；易碎品必须在上；放不下时说明原因；离线求解器保证 100% 可解。 |
| [nearbycoder/HandleWithCare](https://github.com/nearbycoder/HandleWithCare) | Unity 6 + Blender + 合成音频；无 LICENSE | 物理打包 + 确定性模拟：打包怪异快递并观看运输过程是否存活；适合参考「物理/模拟与逻辑解耦」。 |
| [oui22x/WhereThingsBelong](https://github.com/oui22x/WhereThingsBelong) | Unity 6 URP + Blender 体素 + Illustrator；无 LICENSE | 像素风童年卧室整理：5 个区域（书桌/床底/衣柜/书架/床），44 个小体素物品，拿对位置触发记忆；完成一个区域恢复一段记忆与场景变化。适合看区域完成度与叙事奖励，以及体素/像素资产管线。 |

## 3. 2D / 移动端 / Web 体感、UI、收集与音频参考

| 项目 | 技术 / 许可 | 核心玩法与可借鉴点 |
|---|---|---|
| [zaryabhaider/tidy-pop](https://github.com/zaryabhaider/tidy-pop) | Phaser 3.80+ + TypeScript + Vite 5；无 LICENSE | 竖屏 720×1280 休闲分类：把乱物品拖进正确容器，看房间从乱到整洁；错放回弹不扣分；按准确率给星；房间顺序 Laundry→Kitchen→Garage→Fridge→Desk→Makeup Drawer；面向 Poki/CrazyGames HTML5 门户，带 PortalSDK 抽象与埋点。分辨率、方向与商业化管线直接可抄。 |
| [guiqingle520/cozy-packing-puzzle](https://github.com/guiqingle520/cozy-packing-puzzle)（拾光收纳箱·Cozy Pack） | 原生 HTML5 Canvas + ES Modules + Web Audio + Capacitor Android；无 LICENSE | 手绘收纳拼图：16 个四季剧情关 + 按日期种子的「每日一箱」（全球同题 + 连续打卡）+ 生成式禅模式（100% 严丝合缝可解）；纯 Canvas 程序绘制 119 件专属物品、零外部图片；6 套季节粒子；2.5D 盖箱彩带；三合一收集系统（章节目录 + 带邮戳的明信片 + 物品图鉴）；Web Audio 生成八音盒 BGM + 场景白噪；触屏拖动上抬防手指遮挡 + 虚线牵引锚点 + 触觉震动 + Android 返回键导航。对 2D 手绘方向与留存系统参考价值极高。 |
| [Lorevdh/Unpacking-stories](https://github.com/Lorevdh/Unpacking-stories) | 网页；**MIT** | Game Jam 作品：帮三位租客搬进合租公寓并拆箱，通过每件物品触发对话碎片；i18n ready。许可干净，可参考叙事型拆箱。 |
| [jeremycryan/Pack](https://github.com/jeremycryan/Pack) | Python 3 + Pygame CE；**代码 MIT，美术/音频保留所有权利** | Ludum Dare 57 治愈系行李箱收纳：48 小时完成，5 关；拖拽/点选、物品栏、背包内整理；可用 pygbag 转 Web。 |
| [playingintraffic/love2d_packing_prototype](https://github.com/playingintraffic/love2d_packing_prototype) | Love2D + Lua；**MIT** | 简单背包/装箱原型（物品放进容器），无美术；适合快速验证「容器内嵌套物品」规则。 |
| [raresportan/catnap](https://github.com/raresportan/catnap) | 浏览器 + Mac；未找到 LICENSE | 治愈拼图：旋转并摆放睡猫填满箱子，24 个箱子；可看 2D 装箱体感与关卡量。 |
| [kevinwithay/cat-chaos-cleanup](https://github.com/kevinwithay/cat-chaos-cleanup) | Godot 4.8 Android，hi-bit 像素风；无 LICENSE | 多模式整理故事：Tidy Sort 40 关（6→30 件、3→5 区域、10 种房间主题；拖拽入箱回弹/吸附/进度/提示/撤销/整理前后对比），另含 Sand Block 25 关、Shelf Sort 20 关、Clean Swipe 10 关、Merge Room 5 章；适合参考多玩法组合与关卡量规划。 |
| [gujingyun/zhengli-dashi](https://github.com/gujingyun/zhengli-dashi) | Unity/团结引擎 2022.3 C#；README 声明 MIT；微信/抖音小游戏 | 同类平台小游戏：拖物品到对应收纳盒，3 个相同自动消除，步数用完前清空；MVC 结构。可直接参考微信/抖音发布适配。 |
| [techpool/room-reset](https://github.com/techpool/room-reset) | Swift；**MIT** | 离线房间整理游戏 + 文件整理工具（macOS/iOS/Android）；偏应用化，参考离线存档与跨端。 |

## 4. 非开源但同平台强参考（付费商业源码）

- Cocos Store [收好这一堆](https://store.cocos.com/dashboard/detail/9982) / [收好这一堆（50 关版本）](https://store.cocos.com/dashboard/detail/10056)
  - Cocos Creator 3.8.2 + TypeScript，微信小游戏竖屏，可构建 Web Mobile。
  - 点击拾取；被压住的物品必须先搬开；场上有对应箱则自动飞入，否则进 5 格缓冲；缓冲满且无对应箱即失败。
  - 常驻 2 个箱，每类 4~8 件，装满自动清空并补入下一箱（与方案 A「多箱分类 + 动态刷新」高度一致）。
  - 广告救援三选一：+第 3 箱 / 缓冲 +1（最多 2 次）/ 自动补齐缺口且可越过遮挡。
  - 评分：≤5 分钟 3 星、≤8 分钟 2 星、否则 1 星；体力上限 5 点、30 分钟恢复 1 点。
  - 主包约 3.2 MB，关卡/美术/音频/皮肤按需分包；微信云函数 + localStorage 版本化存档。
  - 商城文案称截至 2026-11-23 该玩法已有 8 款进入微信畅玩榜前 100 名。
  - **非开源/付费模板**，仅适合购买或研究其商城说明，不能直接复制。

## 5. 对《装箱时刻》的可用结论

1. **规则最接近**：`curio-cove`（MIT，且动态配额篮 + 自动归位托盘最像方案 A）、`RoomSorter`（测试保证任意顺序不卡死）、`3d-tidy-room-demo`（遮挡/可见度/托盘求解）、`TidyUpGame`（3 箱位 + 排队区）、`tidy-house`（5 格暂存 + 遮挡 + 失败条件）。
2. **留存/收集体系最值得看**：`cozy-packing-puzzle`（章节目录/明信片/图鉴 + 每日挑战 + 连续打卡，且零外部图片依赖）、`marli-und-fina`（房间/家具配色/相册/星级兑换）、`grab-everything`（多地点解锁与纯游玩升级）。
3. **3D 与 Blender 管线**：`little-order`（Blender 脚本可复现 + GLB + 旋转柜）、`Moving-Day`（抓取/旋转/ghost 落点）、`Unpackin`（近景柜格摆放/触屏放大镜）、`PackTheTrunk`（求解器提示 + X-ray + 体素占格）。
4. **许可最干净**：`curio-cove`、`Unpacking-stories`、`Pack`（仅代码）、`love2d_packing_prototype`、`room-reset` 为 MIT/明确许可；其余多数只是源码公开，**不可直接商用拷贝**。
5. **商业警示**：Cocos 平台已有「收好这一堆」这款同玩法（2 常驻箱 + 5 格缓冲 + 自动补箱 + 广告救援）并已有多款同类进入微信榜，方案 A 需要在美术、房间点亮/整屋拼合、叙事或 3D 旋转上做差异化，避免只做换皮。
