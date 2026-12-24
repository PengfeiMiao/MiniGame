# 资产台账 · 飞箭时刻（arrow）

**预算：** ≤4 张运行时贴图、压缩后美术 payload ≤1.8MB、图集 ≤2048、绘制批次 ≤6（硬上限 ≤10）。  
**规范：** [`3D预渲染资产管线.md`](../specs/3D预渲染资产管线.md) · **视觉基准：** [`art-direction-v1.7.html`](../preview/art-direction-v1.7.html)  
**玩法口径：** 点击可飞出箭头 + 同向连发（3 颗心 / 0 失误 3★），无拖动、无步数 HUD。

| 资产 id / 规则 | 用途·界面 | 朝向·变体 | 来源/作者 | 许可 | 源文件 | 输出文件 / 逻辑尺寸 | 字节 | 图集 | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `arrow_bg_board` | 主页背景：浅色托盘棋盘 + 内衬点阵 + 四角箭靶（红/蓝靶面 + 支架 + 插箭） | 1（箭靶可并入背景） | 自研 | 自研 | `arrow/board.blend` | `arrow_bg_board@1.5x.png` / 720×1280（源 1080×1920） | 待测 | 独立背景 | 计划 |
| `arrow_token_arrow_len1` | 直箭头·1 格（中性白模，运行时调 6 色） | `se/sw/nw/ne` × 4 | 自研 | 自研 | `arrow/arrow_len1.blend` | `arrow_atlas_tokens_01.png` / 约 96×80 | 待测 | tokens_01 | 计划 |
| `arrow_token_arrow_len2` | 直箭头·2 格 | 4 朝向 | 自研 | 自研 | `arrow/arrow_len2.blend` | tokens_01 / 约 190×90 | 待测 | tokens_01 | 计划 |
| `arrow_token_arrow_len3` | 直箭头·3 格 | 4 朝向 | 自研 | 自研 | `arrow/arrow_len3.blend` | tokens_01 / 约 300×100 | 待测 | tokens_01 | 计划 |
| `arrow_prop_stone` | 障碍·石块（若未并入背景） | 1 | 自研 | 自研 | `arrow/stone.blend` | tokens_01 / 约 110×110 | 待测 | tokens_01 | 计划 |
| `arrow_prop_crate` | 障碍·木箱（若未并入背景） | 1 | 自研 | 自研 | `arrow/crate.blend` | tokens_01 / 约 120×120 | 待测 | tokens_01 | 计划 |
| `arrow_fx_shadow` | 可移动道具共享柔边阴影 | 1 | 自研 | 自研 | `_studio/fx_shadow.blend` | fx_ui / 128×128 | 待测 | fx_ui | 计划 |
| `arrow_fx_streak` | 飞出拖尾 / 连发残影 | 2～3 | 自研 | 自研 | `_studio/fx_streak.blend` | fx_ui / 128×64 | 待测 | fx_ui | 计划 |
| `arrow_fx_ring` | 选中光圈 / 横扫光环 / 扣心红闪 | 2～3 | 自研 | 自研 | `_studio/fx_ring.blend` | fx_ui / 128×128 | 待测 | fx_ui | 计划 |
| `arrow_icon_app` | 小游戏图标/分享海报图标 | 1 | 自研 | 自研 | `arrow/app_icon.blend` | icon / 512×512 | 待测 | fx_ui | 计划 |
| UI（矢量/9-slice） | HUD、结算/分享/排行页 | — | 自研 | 自研 | `prototypes/arrow` 代码 | — | — | 不占图集 | 进行中 |

**箭头调色规则：** 12 帧中性白模基色亮度 ≥85%，运行时调成 6 色（蓝 `#3A86FF`、紫 `#8338EC`、红 `#FF5A5F`、青 `#2EC4B6`、黄 `#FFB703`、粉 `#FF8FB1`）；360px 验收若高光发灰，再按关键色加渲并重新评估图集预算。

**图集分组：** 背景 1 张独立；`arrow_atlas_tokens_01`（12 箭头帧 + 石块/木箱/箭靶余量）；`arrow_atlas_fx_ui`（1024）。运行时贴图 ≤4 张。

**360px / 同屏验收：** ☐ 未验收  
**性能记录：** `docs/data/perf-arrow.md`（待建）
