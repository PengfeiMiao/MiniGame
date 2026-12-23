# 项目自有 Skills（`.agents/skills/`）

本目录是给 AI 代理与本项目开发者共用的**项目级 skill**：从开源 skill 中取方法与检查清单，按本项目口径（60° 俯角等距伪 3D、商业卡通、720×1280 竖屏、Cocos Creator、微信/抖音小游戏）改写。每条的来源、版权与许可在仓库根 `THIRD_PARTY_NOTICES.md` 登记。

| Skill | 何时用 | 主要来源（均已改写） |
| --- | --- | --- |
| [minigame-art-direction](./minigame-art-direction/SKILL.md) | 出任何模型/贴图、改投影/光/色板、评审美术稿 | isometric-game-skills `isometric-art-direction`（MIT）、claude-mods `isometric-ops`（MIT） |
| [minigame-iso-math](./minigame-iso-math/SKILL.md) | 写等距格子↔屏幕换算、点击/拖拽命中、修错位 | isometric-game-skills `isometric-grid-math`（MIT） |
| [minigame-depth-sort](./minigame-depth-sort/SKILL.md) | 修物体遮挡顺序、拖拽置顶、多格物体前后关系 | isometric-game-skills `depth-sorting-occlusion`（MIT） |
| [minigame-ui-ux](./minigame-ui-ux/SKILL.md) | 做/审 HUD、弹窗、结算、适配与状态矩阵 | awesome-gamedev-agent-skills `game-ui-ux`（Apache-2.0）、gamedev-agent-skills `ui-craft`（MIT） |
| [minigame-game-feel](./minigame-game-feel/SKILL.md) | 给操作加反馈、动效、音效、震屏与顿帧 | awesome-gamedev `game-feel`（Apache-2.0）、claude-game-skills `game-detail-bar`（MIT） |
| [minigame-puzzle](./minigame-puzzle/SKILL.md) | 写规则引擎/求解器/生成器、修撤销与无解关 | awesome-gamedev `puzzle`（Apache-2.0） |
| [minigame-performance](./minigame-performance/SKILL.md) | 性能预算、Profiler 测量、掉帧与合批 | awesome-gamedev `performance-optimization`（Apache-2.0）、`game-detail-bar`（MIT） |
| [minigame-art-pipeline](./minigame-art-pipeline/SKILL.md) | 批量出图、资产/音频台账、完成度门槛 | claude-game-skills `game-asset-pipeline` / `game-detail-bar`（MIT）、gamedev-agent-skills `art-craft` / `ui-craft`（MIT） |

## 约定

- 数值与色板以 `docs/specs/玩法与美术设计-v1.2.md` 为准；skill 里的数字是该文件的执行版，冲突时以规格为准并同步改 skill。
- 不把外部 skill 整包拷进本仓库；只保留本项目需要的检查项与参数。
- 新增或修改 skill：同步补 `THIRD_PARTY_NOTICES.md` 与上表。
