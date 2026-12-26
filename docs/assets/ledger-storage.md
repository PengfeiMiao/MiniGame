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
| `storage_icon_app` | 小游戏图标/分享海报图标 | 1 | 自研 | 自研 | — | icon / 512×512 | 待测 | fx_ui | 计划 |
| 音效（7 个动作） | 拾起/旋转/落位/非法/合盖/过关/按钮 | — | 待定（CC0 或自研） | 待定 | — | `assets/resources/audio/` | — | 不占图集 | 计划（未接入） |
| UI（矢量/9-slice） | HUD、关卡选择、结算弹窗 | — | 自研 | 自研 | `prototypes/storage/assets/scripts/game/theme.ts` 等代码 | — | — | 不占图集 | 已接入（360px 截图验收） |

**图集分组：** 运行时共 3 张贴图：背景 1 张独立（1080×1920，349,810 B）+ `storage_atlas_props_01`（2048×1024，179,285 B）+ `storage_atlas_icons_01`（1024×512，249,618 B）；合计 778,713 B（≤2.0MB，≤4 张预算）。`props_02` / `fx_ui` 尚未创建。

**360px / 同屏验收：** ☑ 可玩原型已验收 360px 宽（16:9 360×640 CSS @2x 与 19.5:9 360×780 CSS @2x），截图见 [W5 决策](../decisions/W5-装箱时刻Cocos交互层与图标图集.md) §4；首页、第 1/7/19 关、拖拽/提示/旋转/撤销/步数耗尽失败/结算流程均通过浏览器真实拖拽回归。首版试点截图保留：[storage-pilot-360.png](../testing/screenshots/storage-pilot-360.png)、[storage-pilot-360x780.png](../testing/screenshots/storage-pilot-360x780.png)。  
**性能记录：** [docs/data/perf-storage.md](../data/perf-storage.md)（3 贴图 / 778,713 B；debug 构建体积已记，绘制批次与真机待实测）
