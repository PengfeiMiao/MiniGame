# 《装箱时刻》视觉重构方案预览（待选择）

**日期：** 2026-12-26  
**目的：** 针对真机反馈的界面问题（标题/统计看不清且偏上、关卡卡片丑、木纹背景丑、箱子模型不美、物品方块不拟真），提供 3 套重构方向供选择。当前仅为 HTML/CSS 效果预览，**尚未改入 Cocos 工程**。

| 方案 | 风格关键词 | 预览图 |
| --- | --- | --- |
| A · 奶油物语 | 明亮暖奶油 + 薄荷绿/珊瑚橙，柔和纸张质感，圆润立体卡片；深墨绿标题高对比，标题区下移 | [scheme-a.png](./scheme-a.png) |
| B · 午夜旅行 | 深墨绿渐变 + 暖金点缀，高级静谧夜航感；深色 HUD/卡片配金边，酒红内衬行李箱 | [scheme-b.png](./scheme-b.png) |
| C · 晴天手账 | 清透天蓝 + 奶油白 + 橙色高亮，旅行手账插画风；白底彩边卡片，浅蓝内衬旅行箱 | [scheme-c.png](./scheme-c.png) |
| D · 登机牌 | 1970s 航空海报世界：奶油纸底 + 深海蓝 + 番茄红 + 黄油黄；大标题 + 登机牌撕口关卡卡、路线虚线、太阳与云 | [scheme-d.png](./scheme-d.png) |
| E · 野餐日 | 红白格子布 + 牛皮纸布贴 + 手写楷体；缝线虚线卡片、胶带纸、野餐布景与蓝内衬旅行箱 | [scheme-e.png](./scheme-e.png) |
| F · 波普玩具箱 | 高饱和撞色（钴蓝/黄/番茄红）+ 粗墨线 + 硬投影；漫画包装盒般的关卡块与箱子 | [scheme-f.png](./scheme-f.png) |

> D/E/F 为第二轮用 `impeccable` skill 的 `bolder` 思路生成的非普通方向：避开上一轮偏安全的"渐变背景 + 圆角卡片"套路，改为有明确视觉世界的复古航空海报、野餐布艺拼贴、波普玩具包装。

## 第三轮 · 从《玩法与美术设计 v1.2》出发（G / H / I）

**约束：** 不回看 A–F 做变体，直接从 v1.2 §3（商业卡通 2.5D：明亮、高饱和、圆润、近景大头、每屏一个焦点；禁止低饱和纸感/留白/文艺配色）与 §4（装箱时刻：暖米色房间桌面 + 木纹/织物行李箱内衬、拟物小插画物品、底部或侧边大色块收纳箱）和 §3.5 色板令牌重新设计；全部采用 Cocos Creator 3.8.8 可完全复现的构成方式（预渲染贴图/9-slice + Graphics + Label + Tween），不使用 CSS-only 毛玻璃/滤镜/混合模式/网页字体。

| 方案 | 与 v1.2 的对应 | 预览图 |
| --- | --- | --- |
| G · 暖光木桌（规格基准版） | 居中标题 + 暖米色房间墙 + 浅木桌面，行李箱特写 + 深绿内衬点阵，橙色托盘大色块，2.5D 厚边卡片与按钮 | [scheme-g.png](./scheme-g.png) |
| H · 近景大头（贴纸卡通版） | 更大的行李箱与更近的物品、暖黄大色块标题牌、圆形数字徽章卡片、黄色储物箱 | [scheme-h.png](./scheme-h.png) |
| I · 绿内衬收纳箱（织物软包版） | 深绿织物收纳箱作为底部大色块托盘，奶油面板、橙黄主按钮与绿色品牌点缀 | [scheme-i.png](./scheme-i.png) |

## 第四轮 · 再次从 v1.2 文档出发（J / K / L，最新候选）

不回看 A–I，从 v1.2 §3「商业卡通 2.5D：高饱和、圆润、近景大头、暖色室内/行李箱特写」、§4.5「暖木桌面、箱子放上侧、物品随机散放在下侧桌面、保留『桌面上还有 N 件待整理』提示」与 §3.5 色板重新出发，并把「Cocos 3.8.8 可完全复现」作为硬约束（全部元素仅由预渲染 PNG/图集、9-slice、Graphics、Label、Tween 组成）：

| 方案 | 构成 | 预览图 |
| --- | --- | --- |
| J · 暖阳木桌实景 | 按 §4.5 做真实场景：暖阳窗边木桌，行李箱置上侧；物品直接散放在木桌下半区（不发托盘卡片），保留「桌面上还有 4 件待整理」胶囊；顶部三枚独立 HUD 胶囊；标题为 2.5D 挤出字 + 行李牌统计；关卡块坐在半透明桌面区域上 | [scheme-j.png](./scheme-j.png) |
| K · 收纳手账与箱盖 | 关卡选择放在一本奶油手账本上（邮票式关卡格 + 橙色标题贴）；游戏页 HUD 为挂牌，底部是黄色大色块收纳箱 | [scheme-k.png](./scheme-k.png) |
| L · 收纳抽屉柜 | 关卡选择是 24 个 3D 小抽屉组成的收纳柜（带把手与分档色舌）；游戏页为圆润高光按钮 + 深绿收纳箱 | [scheme-l.png](./scheme-l.png) |

**细节确认修订（2026-12-26）：**
- 关卡卡片分档标签改为**嵌入卡片边缘**：J 右上角贴边圆角标签、K 左上角贴边旗标、L 抽屉右上角贴边色舌，不再悬浮在卡片外。
- 三套行李箱样式区分：J 经典手绘软箱（弧形提手 + 圆形铆钉 + 金属扣）；K 硬壳竖纹旅行箱（三条菱纹壳筋 + 伸缩拉杆 + 银色包角）；L 复古皮箱（深棕箱体 + 黄铜三角护角 + 深色提手 + 铜钉）。
- 箱内每个已放物品下方绘制**占用点阵范围多边形**：按占用的 `cols×rows` 连续格坐标生成等距平行四边形，使用该物品主色（青/紫/粉/橙）半透明填充 (0.34) + 奶油白实线描边，**不使用金色/虚线**，与金色虚线重心平衡区明确区分；物品图叠放在多边形上方。Cocos 落地时用 `Graphics` 在平衡区之上、物品 Sprite 之下绘制同一多边形即可。

## 行李箱主体模型研究（Blender 实拍渲染）

单独预览 4 款开盖行李箱主体模型（真实 Blender 正交摄影棚渲染 · 60° 等距 · 透明 PNG · 自研模型，可经图集直接接入 Cocos）：

![行李箱主体模型 4 款](./suitcase-studies.png)

| 模型 | 设计要点 | 2x 透明源图 |
| --- | --- | --- |
| A · 奶油手绘软箱 | 圆角软壳 + 厚皮革包边 + 四角皮革护角与黄铜铆钉 + 弧形提手，最贴近 v1.2「米色箱体、包边、拉链、金属扣」 | `art-source/renders/storage/suitcase-studies/storage_suitcase_study_a@2x.png` |
| B · 硬壳竖纹登机箱 | 浅奶油硬壳 + 银色铝框 + 竖向壳筋 + 橙色伸缩拉杆 + 内部分隔带 | `.../storage_suitcase_study_b@2x.png` |
| C · 复古黄铜皮箱 | 深棕皮革箱体 + 黄铜三角护角 + 皮革搭扣带与铜钉 + 深色弧形提手 | `.../storage_suitcase_study_c@2x.png` |
| D · 橙边圆润轻旅箱 | 奶油圆润箱体 + 橙色包边/提手 + 黄色搭扣与铆钉，最活泼明亮 | `.../storage_suitcase_study_d@2x.png` |

- 生成脚本：`art-source/blender/storage/build_suitcase_studies.py`（可 `--only a,b,c,d` 单独渲染）。
- 四款均使用 v1.2 深绿 `#3A7D63` 内衬 + 7×7 金色/奶油点阵；选定后可继续调整配色/材质并用同一脚本重渲染。

**Cocos 工程前提：** 三套均不含 CSS-only 效果（无毛玻璃、混合模式、动态滤镜、网页字体）；背景/光影烘焙为 PNG，行李箱与拟真物品用 Blender 按 60° 等距与左上 45° 光重渲染，UI 用 Graphics/9-slice + Label + Tween；720×1280、顶部 120px / 底部 100px 安全区、热区 ≥88px、单款贴图 ≤30 张、图集 ≤2048、主包 ≤4MB 全部保持。

三套均严格使用 v1.2 色板：`#F5EBDD / #FFFCF5 / #FF7A2F / #FFC940 / #2B211A / #8C7A6B / #C9A97A / #8E7455 / #3A7D63` 与 6 个物品主色；等距 60° 点阵、金色平衡区、深绿内衬、暖色左上光；标题 48px、按钮 30px、圆角与接触阴影均为 Cocos 可直接实现的元素（渐变与柔和阴影可烘焙进 PNG/9-slice 贴图）。

## 与 Cocos 可实现性的关系

- 以上所有方案都是 **HTML/CSS/SVG 视觉概念稿**，用于确认风格与版式，**不是 Cocos 可直接运行的实现**。
- 视觉方向本身在 Cocos Creator 3.8.8 中均可实现，落地路径：背景/箱子/物品用 Blender 预渲染或矢量导出为 PNG/图集（9-slice 或整图 Sprite）+ `Resources.load` + `Label` + `Graphics` + `Tween`；文字用系统/内嵌字体（Label 描边可做波普描边字）；卡片圆角/描边/虚线/硬投影可用 9-slice 贴图或 Graphics 绘制。
- 需要规避或降级的 CSS-only 效果：`backdrop-filter` 毛玻璃、复杂多层 CSS 滤镜/混合模式、动态渐变、网页字体；在 Cocos 中改为预烘焙进贴图或直接简化。
- 物品与箱子最终需按选定方案重新用 Blender 渲染（并保持 60° 等距、三面明暗 1:0.78:0.60、可用图集 ≤2048、主包预算 ≤4MB）；预览中的物品只是复用现有 3D 渲染图示意。

每张预览包含：左＝关卡选择页（标题/副标/统计/24 关卡片），右＝第 7 关游戏页（HUD/平衡仪/等距行李箱点阵/拟真物品/托盘/操作栏）。

**三套共同改进点：**
- 放弃写实木纹背景，改用干净的渐变/纸张质感/点阵背景，标题区下移到安全线以下，深色标题与浅色统计胶囊保证对比度；
- 关卡卡片重做：圆角厚边/描边+分档色条胶囊+大号关卡数字+星级，未解锁为低对比虚线/暗态；
- 箱子从贴图换成圆润卡通等距箱体（包边、缝线、提手、金属扣、点阵内衬）；
- 物品展示改用已渲染的 3D 拟真物品模型（相机/水杯/书/毛巾卷/耳机/墨镜/吹风机/水瓶等），按点阵摆放；落地实现时需按新方案重新用 Blender 渲染箱子与物品并接入图集。

**选择方式：** 直接回复 A / B / C，或指定混搭（如「A 的配色 + B 的箱子 + C 的卡片」）；确认后再改 Cocos 实现与重新出图/预览。

## 第五轮 · A/D 行李箱风格 × 页面版式混搭（P1 / P2 / P3）

用户偏好 A（奶油手绘软箱，四周不遮挡 7×7 点阵）与 D（橙边圆润轻旅箱）两类行李箱，因此先新增 3 款 **A/D 混血箱体**（Blender 真实渲染，脚本 `art-source/blender/storage/build_suitcase_ad.py`，输出 `storage_suitcase_study_{x,y,z}@2x.png/.json`，JSON 记录 7×7 点阵在 560×520 画布中的投影坐标，SVG 覆盖层按该坐标对齐，Cocos 落地时直接用同一坐标或等距公式）：

| 混合箱体 | 特征 | 源文件 |
| --- | --- | --- |
| X · 奶油橙边软箱 | A 的软壳圆角轮廓与皮革护角 + D 的橙色包边/提手/护角、黄色铆钉与侧面锁扣 | `art-source/renders/storage/suitcase-studies/storage_suitcase_study_x@2x.png` |
| Y · 暖橘护角软箱 | 蜂蜜奶油软壳 + 琥珀橙包边、橙色护角与提手、深棕锁扣座、黄铜锁扣与铆钉 | `.../storage_suitcase_study_y@2x.png` |
| Z · 圆润橙边轻旅箱 | D 的圆润厚壳与加厚橙色包边、球面橙色护角、奶油高光条、前侧奶油搭扣带与黄色搭扣、奶油色点阵 | `.../storage_suitcase_study_z@2x.png` |

三款混血箱体的独立对照板：[suitcase-studies-ad.png](./suitcase-studies-ad.png) / [.html](./suitcase-studies-ad.html)。

> **已选定（2026-12-26）：Z · 圆润橙边轻旅箱 + 方案 1 · 暖阳木桌。** 已落地到 Cocos 原型（见 [W8 决策](../../decisions/W8-装箱时刻P1暖阳木桌视觉重构与落地.md) 与 `docs/testing/screenshots/storage-redesign-*.png`）。`scheme-p1.png` 已同步更新为「采用方案 · Z 箱体」并新增：待整理物品在列表中即显示贴合多格形状的占位预览、已放入物品的 U/L/长条轮廓足迹。

三套页面预览（每张均为 左＝关卡选择页 / 右＝第 7 关游戏页，720×1280 稿缩放对比）：

| 方案 | 版式来源 | 箱体 | 页面特征 | 预览 |
| --- | --- | --- | --- | --- |
| **P1 · 暖阳木桌 × 圆润橙边轻旅箱（✅ 已采用）** | J（暖阳木桌实景） | **Z** | 圆润橙边轻旅箱居中大头；物品不装托盘、直接散放木桌并带**贴合形状的占位预览**与重量角标；行李牌统计；四列白卡关卡（贴边分档标签、厚底接触阴影） | [scheme-p1.png](./scheme-p1.png) / [.html](./scheme-p1.html) |
| P2 · 收纳手账 × 圆润橙边轻旅箱 | K（收纳手账） | Z | 深绿书脊手账 + 橙色标题签 + 邮票式关卡卡（圆角贴边分档标签）；底部黄色托盘 + 深绿胶囊标题；顶部深绿返回键 HUD | [scheme-p2.png](./scheme-p2.png) / [.html](./scheme-p2.html) |
| P3 · 收纳抽屉柜 × 暖橘护角软箱 | L（抽屉柜） | Y | 24 个抽屉式关卡卡（底部小把手，贴边分档标签）；橙色标题牌与返回键；底部深绿托盘 + 黄色标题签与重量徽章 | [scheme-p3.png](./scheme-p3.png) / [.html](./scheme-p3.html) |

三套 P 方案统一包含：
- 行李箱使用 A/D 混血箱体的 Blender 透明渲染（左上 45° 光、60° 等距、深绿 `#3A7D63` 内衬、7×7 点阵），**A/D 共通的“箱沿不遮挡内部点阵”**；
- 每件已放置物品下方绘制**占用点阵范围多边形**（连续格 `cols×rows` 四角，物品主色 `0.34` 半透明填充 + 奶油白 3.4px 实线描边 + 同色细外线），不与金色虚线重心平衡区（`±35%`，`#FFC940` 虚线）冲突；
- 第 7 关页面使用 A/D 类暖奶油 + 橙色 + 黄色 + 深绿配色，HUD 保留返回/第 7 关/剩余件数/平衡仪，底部为撤销/重开/提示三按钮（≥88px 热区，30px 粗体字）；
- 视觉层均为 Cocos 可复现元素：箱子/物品是 Blender 预渲染 PNG，点阵/占用多边形/平衡区用 Graphics 按同一组坐标绘制，卡片/面板/按钮用 9-slice 贴图或 Graphics，文字用系统/内嵌粗体字体，无 CSS-only 毛玻璃/混合模式/网页字体；预览里的 `filter: drop-shadow` 仅为近似，Cocos 落地时用烘焙阴影或半透明椭圆 Sprite 替代。

**选择方式：** 回复 P1 / P2 / P3 或指定混搭（如「P2 版式 + X 箱体 + P1 的木桌背景」）；确认后再把选定方案与箱体落进 `StorageStage.ts` 并重渲染正式资产。

## 重心标记与金色平衡框样式预览（待选择，2026-12-27）

针对「重心标记」与「重心偏离判定金色虚线框」的 4 版美化预览（基于当前主界面真实截图叠加，均为 Cocos Graphics 可用圆/线/多边形/胶囊实现，不含滤镜/毛玻璃/渐变依赖；下方附「平衡·金」与「偏离·珊瑚红」两种标记状态）：

| 样式 | 关键词 | 预览图 |
| --- | --- | --- |
| A · 暖阳描金 | 柔光双层金边（外晕 + 金色圆头虚线 + 奶油高光芯）、四角菱形金饰、圆润高光宝珠 + 双向准星 | [balance-style-a.png](./balance-style-a.png) |
| B · 行李缝线 | 奶油皮革缝线宽边 + 金色圆头缝线 + 黄铜铆钉角、行李牌圆章重心扣 | [balance-style-b.png](./balance-style-b.png) |
| C · 卡通星芒 | 粗墨线底 + 金色圆头虚线、四角星钻、奶油外圈宝石重心扣 + 8 向星芒准星 | [balance-style-c.png](./balance-style-c.png) |
| D · 复古铜章 | 深棕底描古铜金虚线 + 行李角钉、复古黄铜罗盘/铜章重心标记 | [balance-style-d.png](./balance-style-d.png) |

- 预览源文件：`balance-style-{a,b,c,d}.html`（叠加在 `balance-base.png` 上，可直接浏览器打开对比）。
- **已选择样式 B（行李缝线）并落地到 Cocos，按反馈微调**：金色虚线框做得**更细更浅**（奶油缝线带 7.5px/α42、淡金圆头虚线 12/9 段宽 3.2px/α200、极浅暖金填充 α20、细奶油内线 1.2px/α115、四角小黄铜铆钉 r7、中心点改为 16 点虚线环 + 细十字 + 小金币菱形）；重心标记**整体缩小约 20%**（奶油圆章 r13 + 墨线描边、内彩球 r8.8、短黄铜准星臂 14→21、柔光晕 r20）。实机验收截图：`docs/testing/screenshots/storage-redesign-balance-style-b-empty.png`、`storage-redesign-balance-style-b-balanced.png`、`storage-redesign-balance-style-b-off.png`。

## 重量标签样式预览（2026-12-27，已选定 A 并微调）

针对重量标签「橙黄实心圆遮挡占位方块过多」的 4 版预览（基于真实第 10 关截图隐藏旧标签后在原锚点叠加，全部为 Cocos Graphics/Label 可复现的实色/描边元素）：

| 样式 | 关键点 | 预览 |
| --- | --- | --- |
| **A · 奶油小吊牌（已采用）** | 奶油底 + 橙色细描边 + 深橙数字的迷你胶囊；选定后按反馈微调：**奶油底 α≈70%、橙色描边 α≈77%，仅数字保持不透明** | [weight-tag-style-a.png](./weight-tag-style-a.png) |
| B · 迷你橙章 | 保留橙圆白字，半径 18→10.2，面积减少约 68% | [weight-tag-style-b.png](./weight-tag-style-b.png) |
| C · 空心描边章 | 内部透明只留橙环与描边数字，几乎不盖占位方块 | [weight-tag-style-c.png](./weight-tag-style-c.png) |
| D · 深咖小方牌 | 深咖圆角小牌 + 奶油数字 + 浅金描边，对比最强 | [weight-tag-style-d.png](./weight-tag-style-d.png) |

- 预览源文件：`weight-tag-style-{a,b,c,d}.html`，统一叠加在 `weight-tag-base.png` 上；实际落地见 `StorageStage.createWeightBadge()` 与 `docs/decisions/W8-装箱时刻P1暖阳木桌视觉重构与落地.md` §3.1.6。

## 底部操作栏按钮样式预览（待选择，2026-12-28）

针对底部「撤销 / 重开 / 提示」按钮的整体样式重设计 4 版预览（基于真实第 10 关空盘截图隐藏旧按钮后叠加；全部为 Cocos Graphics 圆角矩形/圆/弧线 + Label 可复现，不使用图片、渐变、滤镜或毛玻璃；页脚附「可用 / 禁用」小样）：

| 方案 | 关键点 | 预览 |
| --- | --- | --- |
| A · 一体式奶油工具坞 | 三按钮收进同一块奶油圆角工具条，提示键内嵌橙色胶囊，整体最干净 | [actionbar-style-a.png](./actionbar-style-a.png) |
| B · 深绿皮革工具箱 | 与箱内衬同色的深绿工具条 + 奶油线稿图标 + 橙色提示胶囊，沉稳高级 | [actionbar-style-b.png](./actionbar-style-b.png) |
| C · 圆扣双行按钮 | 三枚 92px 圆扣独立凸起，图标在上文字在下，Q 弹卡通 | [actionbar-style-c.png](./actionbar-style-c.png) |
| D · 描边贴纸按钮 | 白底粗墨线圆角贴纸 + 蓝/金/橙圆形图标徽章，提示键整块橙色，漫画贴纸感 | [actionbar-style-d.png](./actionbar-style-d.png) |

- 预览源文件：`actionbar-style-{a,b,c,d}.html`，统一叠加在 `actionbar-base.png` 上；确认方案后再落地到 `StorageStage.buildActionBar()` 与 `GameButton`。
### 追加 3 版协调向重设计（2026-12-28，A 反馈不够美观后）

| 方案 | 关键点 | 预览 |
| --- | --- | --- |
| E · 暖阳圆徽按钮 | 三枚奶油胶囊 + 蓝/金/橙圆形图标徽章 + 软底边，色彩与物品色块/木桌/橙箱呼应 | [actionbar-style-e.png](./actionbar-style-e.png) |
| F · 暖咖行李牌工具条 | 暖咖皮革工具条 + 奶油行李缝线 + 橙色提示胶囊，与 Z 箱体提手/橙边/行李缝线平衡框同一语言 | [actionbar-style-f.png](./actionbar-style-f.png) |
| G · 暖阳圆徽工具坞 | A 升级版：统一奶油工具条内嵌蓝/金/橙三色圆徽章，保留整体感并补色彩焦点 | [actionbar-style-g.png](./actionbar-style-g.png) |

- 预览源文件：`actionbar-style-{e,f,g}.html`，同样叠加在 `actionbar-base.png` 上并附可用/禁用小样。

> **已选定（2026-12-28）：方案 E · 暖阳圆徽按钮** 已落地到 Cocos（`StorageStage.drawActionBadge()` / `buildActionBar()`；三枚 198×88 胶囊 + 浅蓝/浅金/奶油圆形图标徽章 + 橙色提示键）；实机验收截图见 `docs/testing/screenshots/storage-redesign-actionbar-active.png`、`storage-redesign-actionbar-tutorial-disabled.png`。

## Blender 预渲染 3D 等距房间预览（2026-12-29，待确认接入 Cocos）

针对「房间家具矢量风格与写实物品不一致、精致度不够」的解决方案预览：Blender 60° PBR 预渲染整间房间（1440×2560 透明底背景 + 前景遮挡层）+ 14 个家具槽位 JSON，静态叠加真实物品图标与顶部/底部 UI。

- 预览图：[room-blender-preview.png](./room-blender-preview.png) / [.html](./room-blender-preview.html)
- 渲染脚本：`art-source/blender/storage/build_room.py`；资产：`art-source/renders/storage/room/storage_room_base@2x.png`、`storage_room_front@2x.png`、`storage_room_slots.json`
- 说明：本阶段仅静态预览，尚未替换 Cocos `room-art.ts`；确认后接入并重标槽位。

### 奶油粉温馨风格三版（2026-12-29 追加，待选择）

| 风格 | 关键色 | 预览 |
| --- | --- | --- |
| p1 · 奶油草莓（**已选定，36° 低机位**） | 奶油粉墙 + 浅玫粉木 + 草莓粉床品/窗帘 + 奶油粉地毯，最甜最奶 | [room-blender-p1.png](./room-blender-p1.png) |
| p2 · 蜜桃奶油 | 杏桃奶霜墙 + 蜂蜜蜜桃木 + 蜜桃橘粉床品/窗帘 + 奶油地毯，暖橘温馨 | [room-blender-p2.png](./room-blender-p2.png) |
| p3 · 樱花奶油 | 粉白墙 + 浅桦木色家具 + 樱花粉窗帘 + 淡紫粉床品 + 粉白地毯，清甜柔和 | [room-blender-p3.png](./room-blender-p3.png) |

- 三版几何/槽位与默认版一致，仅替换配色与光照；渲染资产见 `art-source/renders/storage/room/storage_room_p{1,2,3}_*@2x.png`。

- **2026-12-29**：用户选定 p1 并要求视角更低，p1 正式重渲染为 **36° 仰角**（先试 50°/44°/38° 后选 44°，再按反馈降到 36°；衣柜前框/书桌抽屉并入 base 修复遮挡穿模，去掉柜顶帽盒），`storage_room_p1_*@2x.png` / `storage_room_p1_slots.json`（`elevationDeg:36`）与预览图已更新；仍为静态预览，待接入 Cocos。

## 公开 CC0 床 / 椅模型重渲染预览（2026-12-30，待选择）

从 Grab3D（CC0）取 Double Bed / Single Bed / Dining Chair / Bentwood Chair 四个公开模型，按 p1 奶油草莓重上色后在 36° 房间内重渲染（48spp / 2x），叠真实 UI 与 14 个物品：

| 方案 | 组合 | 预览 |
| --- | --- | --- |
| A · 双人床 + 粉色餐椅 | Grab3D Double Bed（薄荷→草莓粉、木框浅奶油粉）+ Dining Chair（绿→浅粉） | [room-blender-p1-bedchair-a.png](./room-blender-p1-bedchair-a.png) |
| B · 单人床 + 粉色餐椅 | Grab3D Single Bed（紫→奶油粉、黄毯→蜜桃奶油）+ Dining Chair | [room-blender-p1-bedchair-b.png](./room-blender-p1-bedchair-b.png) |
| C · 双人床 + 曲木餐椅 | Grab3D Double Bed + Bentwood Chair（暖木提亮） | [room-blender-p1-bedchair-c.png](./room-blender-p1-bedchair-c.png) |

- 模型/来源/许可/重上色脚本：`art-source/blender/storage/external/grab3d/`；渲染参数：`build_room.py --style p1 --elevation 36 --bed-model ... --chair-model ... --tag bchair{A,B,C}`。

### 房间视角可调范围与视角调节器预览（2026-12-30，待确认）

- 主图（含右下角视角调节器 mock）：[room-p1-viewcontrol-preview.png](./room-p1-viewcontrol-preview.png) / [.html](./room-p1-viewcontrol-preview.html)
- 范围对照板（yaw -30°/0°/+30°；zoom 1.0×/1.6×/2.4×）：[room-p1-viewrange-preview.png](./room-p1-viewrange-preview.png) / [.html](./room-p1-viewrange-preview.html)
- 规则：左右拖动绕房间中心轴 ±30°；双指缩放 1.0×（整间完整）～2.4×（画面内至少一件完整家具：粉色餐椅）；右下角调节器可精确调旋转/缩放与重置。当前为静态预览，Cocos 交互待确认后接入。

- **2026-12-30 已实现到 Cocos；2026-12-31 平滑旋转二次升级**：房间改用 **49 帧（每 1.25°）** Blender yaw 关键帧（672×760 JPEG q22，总 1,025,792 B）+ `room-p1-data.ts` 槽位插值；图标图集缩至 112px/格（1008×896，430,076 B）控包体。支持单指空白拖动旋转（±30°）、双指缩放（1.0×–2.4×）、右下角视角调节器（旋转/缩放滑杆 + 重置）。旋转采用目标值指数平滑 + 相邻 1.25° 帧 A/B 交叉叠化，松手吸附最近 1.25° 关键帧（静止无鬼影）；详见 W11 §6.4。
- **2026-12-31 家具遮挡物品去透视（前景遮挡层）**：重标 14 槽位（衣柜层板前缘 size 36、餐椅模型实际左移 0.08 至 x 0.21..0.35 且槽位落在座面内 `(0.245, 0.545)`、床两槽到床头板前可见被面）并重渲 49 帧（高清化后 1,361,631 B）；由 Blender 品红代理渲染提取逐 yaw 家具前景遮挡多边形（49 帧 / 1,511 多边形 / 13,705 顶点），压缩进 `room-p1-occluders.ts`（49,389 B，无新增贴图）；Cocos 用两个 `GRAPHICS_STENCIL` Mask 在物品层之上重绘当前背景帧的遮挡区域，拖动物品时自动隐藏前景层，提示环保持在最上层。衣柜前框/侧板、椅背、床头板现在会真实遮住物品与接触阴影（不再整块画在家具上）；并修正首版餐椅未实际左移导致的“椅上物品悬浮”（截图 `storage-flow-room-chair-seat-yawm14.png`）。release 微信 4,047,486 B（3.86MB）、抖音 4,021,211 B（3.84MB），微信预览包 4,020,522 B（3.8MB）；截图 `docs/testing/screenshots/storage-flow-room-occlusion*.png`；详见 W11 §6.5。
- **2026-12-31 房间帧高清化（放大防模糊）**：49 帧从 672×760 q22 升级为 **1200×1357 JPEG q0.13**（1.79× 设计像素密度，49 帧共 1,361,631 B），`ROOM_P1_IMAGE_W/H=1200/1357`，显示逻辑尺寸仍 672×760；同步用引擎模块裁剪（−122 KB）与 PNG 量化重编（图标图集 265,597 B、箱体板 104,807 B、箱沿前景 51,700 B，共 −504 KB）腾出主包预算。2.4× 缩放时家具边缘明显清晰；详见 W11 §6.6。
- **2027-01-01 房间分层帧 + 物品零漂移（修复真机快速拖动卡顿/漂移）**：真机反馈快拖/大角度时有几百 ms 卡顿且物品漂移（根因：6.2MiB 高清帧在拖动中即时解码上传阻塞主线程 + 物品按未显示的平滑 yaw 更新）。改为 **25 帧 2.5° 步进双层资产**：LO `room-p1-lo-00..24.jpg`（672×760 q0.24，470,657 B，进房 25 帧全预加载，纹理 ≈1.95MiB/帧）用于拖动/叠化；HI `room-p1-hi-00..24.jpg`（1200×1357，694,932 B）只在松手静止且无触摸手势时加载当前 1 帧替换显示。物品/地毯/提示环/前景遮挡全部改用实际显示帧索引与插值系数（`roomDisplayFrameIndexA/B/T/IsHi`），不再漂移。Web 全角度往返 198 采样 fallback 0 / 空白帧 0 / 拖动中 HI 0；离开房间 LO+HI 全释放、重进恢复。旧帧窗口 LRU（W12 §9.4）作为历史保留。截图 `docs/testing/screenshots/storage-flow-room-tiers-{yawm30,yawp30,reopened,collected}.png`；详见 W12 §9.5。

## 玩法改造方案预览：点击整理 + 多箱分类 + 整屋拼合（2027-01-01，待确认）

参考 Tidelight Post 的主玩法改造预览（设计文档：[W13 装箱时刻玩法改造方案](../../decisions/W13-装箱时刻玩法改造方案-点击整理多箱与整屋拼合.md)）：

| 预览 | 关键点 | 文件 |
| --- | --- | --- |
| ① 点击整理主界面 | 顶部 2 个常驻分类箱（衣物 1/4、日用 3/4）+ 下一箱队列（零食/杂物）；房间物品点击高亮；底部 5 格暂存托盘（2/5）+ 撤销/重开/提示；保留 3D 房间帧与视角入口 | [gameplay-room-pack-main.png](./gameplay-room-pack-main.png) / [.html](./gameplay-room-pack-main.html) |
| ② 封箱 / 托盘警告 / 遮挡机制 | 衣物箱 4/4 已封箱、下一箱滑入；托盘 4/5 橙边警告 + 深咖提示条；封条锁、成对物品标签（机制示意） | [gameplay-room-pack-states.png](./gameplay-room-pack-states.png) / [.html](./gameplay-room-pack-states.html) |
| ③ 房间点亮与整屋拼合（简单结算） | 左：房间完成结算卡（本间归位 14/14、房屋拼图 +1、点亮下一间；已按反馈去掉星级/星星奖励）；右：草莓小屋户型图（4 间缩略图已换成不同房型 + 房屋插画 2/4 窗点亮 + 整屋奖励条） | [gameplay-room-pack-house-meta.png](./gameplay-room-pack-house-meta.png) / [.html](./gameplay-room-pack-house-meta.html) |
| ④ 房间差异方案（首屋 4 间房型） | 4 套布局模板：奶油卧室（p1 现有）/ 奶油书房（p3，窗边阅读榻+圆边几+落地灯+壁挂搁板）/ 奶油客厅（p2，沙发+茶几+展示柜+盆栽）/ 阁楼打包（p1，纸箱堆+旧木箱+行李箱）；均为静态单帧 Blender 渲染（注：同壳同门位，已由⑤⑥的独立户型取代） | [gameplay-room-pack-rooms.png](./gameplay-room-pack-rooms.png) / [.html](./gameplay-room-pack-rooms.html) |
| ⑤ 首屋单层户型 + 后续两层楼梯规划 | 11.2×8.4m 单层：卧室 4.6×4.2 / 书房 3.2×3.4 / 打包间 3.2×4.0 / L 形客厅 4.6×4.8+阅读角 1.4×3.4，由 T/L 形玄关走廊贯通，门位分别在东/西/东/西墙；右下附后续 2F 楼梯间（2.0×2.2m，U 形 12 级）与二层平面示意 | [gameplay-house-floorplan.png](./gameplay-house-floorplan.png) / [.html](./gameplay-house-floorplan.html) |
| ⑥ 总览模式 / 单间聚焦模式 | 左：4 间全部点亮后贯通完整平层总览，各房间上悬浮眼睛图标按钮；右：点击书房眼睛后聚焦只看该房间（左上角返回总览）；基于 `house-plan-preview.js` 同一户型数据绘制 | [gameplay-house-overview-focus.png](./gameplay-house-overview-focus.png) / [.html](./gameplay-house-overview-focus.html) |

- 预览源文件与 PNG 均在 `docs/preview/redesign/`；界面元素可按 Cocos `Graphics` + `Label` + 现有图集复现；房间差异渲染源：`room-variant-{bedroom,study,living,attic}.{jpg,png}`，生成脚本 `art-source/blender/storage/build_room_variants.py`（仅静态预览，非运行时帧集）；户型/总览/聚焦预览由 `house-plan-preview.js` 绘制（仅设计示意，非最终 Blender 帧）。
- 2027-01-01 追加：房间不能 4 间共用同一方形壳/门位；首屋为单层平层，后续两层房屋在玄关走廊北端加楼梯间与楼梯；总览点眼睛图标聚焦单间（W13 §10）。
- 2027-01-01 用户确认：点击主交互 + 保留旋转/缩放通过；托盘满 5 格改为「看视频解锁更多暂存格，不看直接失败」；首屋 4 间节奏与 6×4 结构通过；不做星级/降星，结算保持简单；房间需差异化 → 见预览④ 与 W13 §9（包体方案 A 分包 / C 固定 2D 待选）。


### 首屋竖切初版运行截图（2027-01-01）

- Web 360×640@2x 实际运行截图见 `docs/testing/screenshots/pack-overview-empty.png`、`pack-overview-1done.png`、`pack-overview-complete.png`、`pack-room-1.png`、`pack-room-1-picked.png`、`pack-room-1-complete.png`、`pack-room-2.png`、`pack-room-3.png`、`pack-room-2-trayfull.png`、`pack-room-2-ad-unlocked.png`、`pack-room-4-suitcase.png`。
- 当前运行时的单间背景仍是预览④的静态 672×760 房间图（非 §10 新户型的旋转帧集），第 4 间旧行李箱挑战为占位模态；详见 W13 §11.2。

- 2027-01-01 反馈迭代 2：总览运行图改为 Blender 整屋渲染（源 `docs/preview/redesign/house-overview-p1.jpg`，脚本 `art-source/blender/storage/build_house_overview.py`），总览可平移/缩放不可旋转；运行截图更新为 `pack-overview-empty/zoomed/complete.png`、`pack-room-1/rotated/zoomed/complete.png`、`pack-room-2/trayfull/3/4-suitcase.png`。

- 2027-01-01 反馈迭代 3 · **总览底部面板 3 版样式预览**：[overview-style-a.png](./overview-style-a.png)（奶油信息卡，当前默认落地）/ [overview-style-b.png](./overview-style-b.png)（四间房状态卡）/ [overview-style-c.png](./overview-style-c.png)（极简分段条+全宽主按钮）；均去掉眼睛图标说明条并修正按钮间距。源 HTML 同名；运行截图新增 `pack-room-2-rot0/rotated/rotated-zoom.png`。


### 角落柜子改款 4 版预览（2027-01-02，待选）
- **预览板**：[cabinet-variants.png](./cabinet-variants.png) / [.html](./cabinet-variants.html)（4 版独立造型 + 规格/材质/槽位说明 + 现状对比）
- **房间实景**：[cabinet-room-context.png](./cabinet-room-context.png) / [.html](./cabinet-room-context.html)（推荐分配：1-1 卧室 × A 奶油拱门 / 1-2 书房 × C 中古圆角 / 1-3 客厅 × B 藤编黄铜 / 1-4 打包间 × D 转角弧面）
- 渲染源文件：`docs/preview/redesign/cabinet-{cream_arch,cane_brass,midcentury,corner_arc,current}.png`、`cabinet-room-{bedroom,study,living,attic}.png`；生成脚本 `art-source/blender/storage/cabinet_variants.py` + `build_cabinet_previews.py`（复用房间 36° 相机 / 各房型色板，仅预览，未改运行时帧集与槽位）。
- 方案：A 奶油拱门开放柜（柔拱顶+粉调凹槽侧板+底部抽屉）；B 藤编黄铜展示柜（细腿+藤编侧板/抽屉+黄铜层板条/顶部围栏）；C 中古圆角书柜（圆润木壳+圆腿黄铜套+奶油内格）；D 转角弧面置物架（1/4 圆层板+弧形底座抽屉+黄铜弧栏）。均按 8 槽位设计，待用户选择/分配后重标槽位与遮挡并重渲 25 帧。


- **2027-01-02 已选方案落地**：用户确认推荐分配（卧室 A / 书房 C / 客厅 B / 打包间 D），已更新 4 间房场景源/槽位/遮挡/25 帧与整屋总览；运行时新截图见 `docs/testing/screenshots/pack-room-{1,2,3}.png`、`pack-room-{1,2,3}-rotated.png`、`pack-room-3-side-table.png`、`pack-overview-{empty,complete}.png`；详见 W13 §11.12。
