# 资产台账 · 装箱时刻（storage）

**预算：** ≤4 张运行时贴图、压缩后美术 payload ≤2.0MB、图集 ≤2048、绘制批次 ≤6（硬上限 ≤10）。  
**规范：** [`3D预渲染资产管线.md`](../specs/3D预渲染资产管线.md) · **视觉基准：** [`art-direction-v1.7.html`](../preview/art-direction-v1.7.html)  
**状态：** 计划 / 待制作 / 渲染中 / 已合图 / 已接入 / 已验收（字节以打包后实测填写）。

| 资产 id / 规则 | 用途·界面 | 朝向·变体 | 来源/作者 | 许可 | 源文件 | 输出文件 / 逻辑尺寸 | 字节 | 图集 | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `storage_bg_desk` | 主页/游戏背景：木质桌面 | 1（可选 2 层视差） | 自研 | 自研 | `storage/desk.blend` | `prototypes/storage/assets/resources/art/bg/storage_bg_desk@1.5x.png` / 720×1280（源 1080×1920） | 349,810 | 独立背景 | 已接入（360px 16:9 与 19.5:9 验收，cover 缩放无空白带） |
| `storage_prop_suitcase_empty` | 打开的行李箱（空箱+内衬+拉链） | 1 | 自研 | 自研 | `storage/suitcase.blend` | `resources/art/atlases/storage_atlas_props_01.png` 帧 (0,0,720,640) / 360×320（运行时 0.95× 铺底，叠加自绘等距内衬与网格） | 图集共 179,285 | props_01 | 已接入（360px 流程截图验收） |
| `storage_prop_suitcase_closed` | 合盖态（结算/动画可选） | 1 | 自研 | 自研 | `storage/suitcase.blend` | 同上 / 约 360×320 | 待测 | props_01 | 计划（未做，结算用弹窗替代） |
| `storage_item_camera` | 试点物品·相机（4 朝向） | `se/sw/nw/ne` × 4 | 自研 | 自研 | `storage/camera.blend` | `resources/art/atlases/storage_atlas_props_01.png` 帧 4×480×480 / 240×240 | 图集共 179,285 | props_01 | 已接入（se 帧同时用于图标徽章） |
| `storage_icon_*`（18 个） | 物品徽章图标：相机/水杯/书/运动鞋/毛巾卷/耳机/墨镜/吹风机/水瓶/充电器/袜子/雨伞/帽子/围巾/剃须刀/梳子/钱包/零食 | 单朝向徽章 1 帧（170×170 格） | 自研 | 自研 | `storage/build_icons.py`（相机复用 `camera.blend`） | `resources/art/atlases/storage_atlas_icons_01.png`（1024×512，6×3 格）/ 48×48 显示 | 图集共 249,618 | icons_01 | 已接入（360px 游戏截图验收；brief 见 `briefs/storage-icons.md`） |
| 物品整格 4 朝向精灵 | 物品贴图（原计划：耳机/鞋/书/毛巾/墨镜/水杯/水瓶/吹风机等） | 4 朝向 | 自研（待做） | 自研 | — | props_02 / 待定 | 待测 | props_02 | 计划（当前可玩版用程序化等距色块 + 徽章图标，见 W5） |
| `storage_fx_shadow` | 可移动物品共享柔边阴影 | 1 | 自研（程序/渲染） | 自研 | — | fx_ui / 128×128 | 待测 | fx_ui | 计划（当前用 Graphics 偏移软阴影） |
| `storage_fx_spark` | 落位/完成粒子（2～3 帧） | 3 | 自研 | 自研 | — | fx_ui / 64×64 | 待测 | fx_ui | 计划（当前用代码圆点/彩带） |
| `storage_icon_app` | 微信小游戏头像（游戏类注册）；后续可作分享海报图标 | 1 | 自研（复用行李箱/图标/桌面渲染合成） | 自研 | `docs/assets/app-icon/storage-app-icon-master-576.png` | `docs/assets/app-icon/storage-app-icon-144.png` / 144×144（母版 576×576） | 52,953（144）；母版 698,520 | 不占运行时图集 | 已生成（144×144 规范；见 `docs/assets/app-icon/storage-app-icon.md`） |
| 音效 · `storage_sfx_*`（7 个） | 拾起/旋转/落位/非法/合盖/过关/按钮（见下表） | 7 条单声道 22.05kHz 16-bit WAV | 自研（程序合成） | 自研 / CC0-equivalent | `scripts/build-storage-audio.mjs` | `assets/resources/audio/storage_sfx_<action>.wav` / 源文件同字节 | 合计 85,866 B | 不占图集 | 已接入（Cocos AudioSource.playOneShot；`storage-audio.test.ts` 校验；未在真机试听） |
| UI（矢量/9-slice） | HUD、关卡选择、结算弹窗 | — | 自研 | 自研 | `prototypes/storage/assets/scripts/game/theme.ts` 等代码 | — | — | 不占图集 | 已接入（360px 截图验收） |

**音效表（`art-source/audio/storage/sfx.manifest.json`）：**

| 事件 | 文件 | 来源/许可 | 时长 | 字节 | 峰值 / RMS | 接入点 |
| --- | --- | --- | --- | --- | --- | --- |
| 拾起 | `storage_sfx_pickup.wav` | 自研程序合成 / CC0-equivalent | 130 ms | 5,778 | -1.72 / -11.79 dBFS | 拖拽激活幽灵 |
| 旋转 | `storage_sfx_rotate.wav` | 自研程序合成 / CC0-equivalent | 140 ms | 6,220 | -1.72 / -12.92 dBFS | 托盘点击旋转 / 已放物品旋转成功 |
| 落位 | `storage_sfx_place.wav` | 自研程序合成 / CC0-equivalent | 200 ms | 8,864 | -1.72 / -14.78 dBFS | 入箱成功 / 放回托盘 |
| 非法 | `storage_sfx_invalid.wav` | 自研程序合成 / CC0-equivalent | 200 ms | 8,864 | -1.72 / -11.63 dBFS | 放不下 / 转不开 / 挑战失败弹窗 |
| 合盖 | `storage_sfx_lid.wav` | 自研程序合成 / CC0-equivalent | 420 ms | 18,566 | -1.72 / -15.45 dBFS | 最后一件落位过关瞬间 |
| 过关 | `storage_sfx_win.wav` | 自研程序合成 / CC0-equivalent | 780 ms | 34,442 | -1.72 / -14.34 dBFS | 结算弹窗出现 |
| 按钮 | `storage_sfx_button.wav` | 自研程序合成 / CC0-equivalent | 70 ms | 3,132 | -1.72 / -13.71 dBFS | 所有按钮点击 |

**图集分组：** 运行时共 3 张贴图：背景 1 张独立（1080×1920，349,810 B）+ `storage_atlas_props_01`（2048×1024，179,285 B）+ `storage_atlas_icons_01`（1024×512，249,618 B）；合计 778,713 B（≤2.0MB，≤4 张预算）。`props_02` / `fx_ui` 尚未创建。

**360px / 同屏验收：** ☑ 可玩原型已验收 360px 宽（16:9 360×640 CSS @2x 与 19.5:9 360×780 CSS @2x），截图见 [W5 决策](../decisions/W5-装箱时刻Cocos交互层与图标图集.md) §4；首页、第 1/7/19 关、拖拽/提示/旋转/撤销/步数耗尽失败/结算流程均通过浏览器真实拖拽回归。首版试点截图保留：[storage-pilot-360.png](../testing/screenshots/storage-pilot-360.png)、[storage-pilot-360x780.png](../testing/screenshots/storage-pilot-360x780.png)。  
**真机反馈：** 微信/抖音真机扫码均成功进入游戏，关卡基本交互正常（用户实测 2026-12-26）；音效试听、安全区与真机性能待补。  
**性能记录：** [docs/data/perf-storage.md](../data/perf-storage.md)（3 贴图 / 778,713 B + 7 音效 / 85,866 B；debug、release 与微信预览包体积已记，绘制批次与真机细分项待补测）  
**音效与发布记录：** [W6 决策](../decisions/W6-装箱时刻音效与发布构建验证.md)

## P1 视觉重构新增资产（2026-12-26，W8）

| 资产 | 用途 | 运行时文件 | 来源（可复现） | 字节 | 许可 |
| --- | --- | --- | --- | --- | --- |
| P1 暖阳木桌背景 | 首页与游戏页共用背景 | `prototypes/storage/assets/resources/art/bg/storage_bg_desk@1.5x.png`（覆盖旧背景） | `art-source/backgrounds/storage_bg_warmdesk.html` + 该目录 README 的 Chrome headless 烘焙命令 | 134,027 B（1080×1920） | 自研（v1.2 色板） |
| Z · 圆润橙边轻旅箱板 | 第 1–24 关行李箱底板；2.90 方形深绿内衬（不含白点，点由 Cocos Graphics 按各尺寸格心逐格绘制） | `prototypes/storage/assets/resources/art/board/storage_board_z@2x.png` + `.meta` | `art-source/blender/storage/build_suitcase_ad.py --only z` → `art-source/renders/storage/suitcase-studies/storage_suitcase_study_z@2x.png/.json` | 247,612 B（560×520 @2x，透明 PNG；v3 棋盘铺满内衬） | 自研（Blender 程序几何） |
| Z 近侧箱沿前景层 | 3D 遮挡层：盖在足迹/物品/幽灵之上，使左下/右下边缘的放置被箱沿遮住一部分 | `prototypes/storage/assets/resources/art/board/storage_board_z_front@2x.png` + `.meta` | 同一 Blender 脚本 `--only z` 输出 `art-source/renders/storage/suitcase-studies/storage_suitcase_study_z_front@2x.png`（隐藏非近侧对象后以同相机再渲） | 126,137 B（560×520 @2x，透明 PNG） | 自研（Blender 程序几何） |

- P1 运行时实际加载的美术标签：背景 134,027 B + Z 行李箱板 247,612 B + Z 近侧箱沿前景层 126,137 B + 物品图标图集 780,352 B（18 物品 × 4 yaw 帧，1440×1280，统一取景+转台）= **1,288,128 B（≈1.23MB）**；旧 `storage_atlas_props_01` 175.1KB 仍在资源目录与 manifest 中但运行时不再加载。
- 新资产与视觉验收截图：`docs/testing/screenshots/storage-redesign-{home,level1,level7-empty,level7-dragging,level7-mid,level7-win,level8x8,tall-home,tall-level7,edgeA-topLeft,edgeB-topRight,edgeC-bottomLeft,edgeD-bottomRight,edges-four-corners}.png`；详见 [W8 决策](../decisions/W8-装箱时刻P1暖阳木桌视觉重构与落地.md)。
