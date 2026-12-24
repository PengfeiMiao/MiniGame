# 资产台账 · 挪车时刻（parking）

**预算：** ≤5 张运行时贴图、压缩后美术 payload ≤2.5MB、图集 ≤2048、绘制批次 ≤7（硬上限 ≤10）。  
**规范：** [`3D预渲染资产管线.md`](../specs/3D预渲染资产管线.md) · **视觉基准：** [`art-direction-v1.7.html`](../preview/art-direction-v1.7.html)  
**状态：** 计划 / 待制作 / 渲染中 / 已合图 / 已接入 / 已验收。

| 资产 id / 规则 | 用途·界面 | 朝向·变体 | 来源/作者 | 许可 | 源文件 | 输出文件 / 逻辑尺寸 | 字节 | 图集 | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `parking_bg_lot` | 主页背景：夜间停车场整景（道路/标线/路灯/P 牌/安全岛/收费亭/出口底图） | 1 | 自研 | 自研 | `parking/lot.blend` | `parking_bg_lot@1.5x.png` / 720×1280（源 1080×1920） | 待测 | 独立背景 | 计划 |
| `parking_bg_lot_glow` | 发光叠加：收费亭窗光/路灯/出口霓虹 | 1（Additive） | 自研 | 自研 | `parking/lot.blend` | `parking_bg_lot_glow@1.5x.png` / 720×1280 | 待测 | 独立背景 | 计划 |
| `parking_vehicle_sedan_target` | 目标车·轿车（红 + 金边） | `se/sw/nw/ne` × 4 | 自研 | 自研 | `parking/sedan.blend` | `parking_atlas_vehicles_01.png` / 约 180×140 | 待测 | vehicles_01 | 计划 |
| `parking_vehicle_sedan_teal` | 轿车·青 | 4 朝向 | 自研 | 自研 | `parking/sedan.blend` | vehicles_01 / 180×140 | 待测 | vehicles_01 | 计划 |
| `parking_vehicle_sedan_pink` | 轿车·粉 | 4 朝向 | 自研 | 自研 | `parking/sedan.blend` | vehicles_01 / 180×140 | 待测 | vehicles_01 | 计划 |
| `parking_vehicle_sport_white` | 跑车·白 | 4 朝向 | 自研 | 自研 | `parking/sport.blend` | vehicles_01 / 约 190×140 | 待测 | vehicles_01 | 计划 |
| `parking_vehicle_sport_orange` | 跑车·橙 | 4 朝向 | 自研 | 自研 | `parking/sport.blend` | vehicles_01 / 190×140 | 待测 | vehicles_01 | 计划 |
| `parking_vehicle_rv_yellow` | 房车·黄 | 4 朝向 | 自研 | 自研 | `parking/rv.blend` | vehicles_02 / 约 210×150 | 待测 | vehicles_02 | 计划 |
| `parking_vehicle_rv_blue` | 房车·蓝 | 4 朝向 | 自研 | 自研 | `parking/rv.blend` | vehicles_02 / 210×150 | 待测 | vehicles_02 | 计划 |
| `parking_vehicle_bus_purple` | 大巴·紫 | 4 朝向 | 自研 | 自研 | `parking/bus.blend` | vehicles_02 / 约 280×160 | 待测 | vehicles_02 | 计划 |
| `parking_prop_barrier_arm` | 红白道闸杆（锚点旋转摆动） | 1 | 自研 | 自研 | `parking/barrier.blend` | props / 约 180×50 | 待测 | fx_props | 计划 |
| `parking_prop_cone` | 交通锥桶（可并入背景或动态） | 1 | 自研 | 自研 | `parking/cone.blend` | props / 约 90×110 | 待测 | fx_props | 计划 |
| `parking_fx_shadow` | 车辆共享柔边阴影 | 1 | 自研 | 自研 | `_studio/fx_shadow.blend` | fx_ui / 160×80 | 待测 | fx_ui | 计划 |
| `parking_fx_dust` | 轮胎尘粒 / 碰撞星点 | 2～3 | 自研 | 自研 | `_studio/fx_dust.blend` | fx_ui / 64×64 | 待测 | fx_ui | 计划 |
| `parking_fx_glow` | 出口/车灯/道闸灯共享光斑 | 1～2 | 自研 | 自研 | `_studio/fx_glow.blend` | fx_ui / 128×128 | 待测 | fx_ui | 计划 |
| `parking_icon_app` | 小游戏图标/分享海报图标 | 1 | 自研 | 自研 | `parking/app_icon.blend` | icon / 512×512 | 待测 | fx_ui | 计划 |
| UI（矢量/9-slice） | HUD、结算/分享/排行页 | — | 自研 | 自研 | `prototypes/parking` 代码 | — | — | 不占图集 | 进行中 |

**图集分组：** 背景 1～2 张独立；`parking_atlas_vehicles_01`（轿车/跑车 5 预设 ×4）、`parking_atlas_vehicles_02`（房车/大巴 3 预设 ×4，余量）；`parking_atlas_fx_ui`（1024，含 props/fx/icon）。运行时贴图 ≤5 张。

**车辆预设规则：** 只渲染 8 个预设 ×4 朝向 = 32 帧；新增颜色先改预设表，不做「4 车型 × 全色 × 全朝向」矩阵。

**360px / 同屏验收：** ☐ 未验收  
**性能记录：** `docs/data/perf-parking.md`（待建）
