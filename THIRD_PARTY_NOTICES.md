# Third-Party Notices

本项目包含改编自以下开源项目的 skill 文本（仅取方法论与检查清单，未原样搬运整包）。所有原始版权与许可声明保留如下。

## [0xheycat/isometric-game-skills](https://github.com/0xheycat/isometric-game-skills) — MIT

Copyright (c) 2026 0xheycat

使用来源：`isometric-art-direction`、`isometric-grid-math`、`depth-sorting-occlusion`。
改编去向：`.agents/skills/minigame-art-direction`、`.agents/skills/minigame-iso-math`、`.agents/skills/minigame-depth-sort`。
改动：投影参数改为本项目 60° 俯角 / 方位 45° / TH/TW=0.866；写入本项目参数与示例；补充 Cocos、720×1280 竖屏与三款玩法约定。

## [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) — Apache-2.0

Copyright 2026 Abhishek Barali and the awesome-gamedev-agent-skills contributors

NOTICE:

> awesome-gamedev-agent-skills
> Copyright 2026 Abhishek Barali and the awesome-gamedev-agent-skills contributors
>
> This product is licensed under the Apache License, Version 2.0 (see LICENSE).
>
> All skills in this repository are original works. They were authored from primary
> documentation (engine and framework docs, language references, and platform
> specifications). Third-party sources and other skill collections were studied for
> general patterns only; no text or code was copied from them.

使用来源：`game-ui-ux`、`game-feel`、`puzzle`、`performance-optimization`。
改编去向：`.agents/skills/minigame-ui-ux`、`.agents/skills/minigame-game-feel`、`.agents/skills/minigame-puzzle`、`.agents/skills/minigame-performance`。
改动：去掉 Godot/Unity 专属代码；改为 Cocos Creator + TypeScript、微信/抖音小游戏、720×1280 竖屏与本项目三款玩法口径；压缩为团队可直接执行的检查清单。

## [0xDarkMatter/claude-mods](https://github.com/0xDarkMatter/claude-mods) — MIT

Copyright (c) 2025-2026 0xDarkMatter

使用来源：`isometric-ops`。
改编去向：`.agents/skills/minigame-art-direction`（投影术语纪律、锚点与深度键 checklist）。
改动：仅保留与 2.5D 手绘/程序化资产相关部分，参数改为本项目 60° 俯角口径。

## [Xyloforge/claude-game-skills](https://github.com/Xyloforge/claude-game-skills) — MIT

Copyright (c) 2026 Xyloforge

使用来源：`game-detail-bar`、`game-asset-pipeline`。
改编去向：`.agents/skills/minigame-art-pipeline`、`.agents/skills/minigame-game-feel`（完成度门槛、资产管线与验收清单）。
改动：裁剪为 2D/2.5D 小游戏范围，去掉与本项目无关的引擎/工具命令。

## [twglhk/gamedev-agent-skills](https://github.com/twglhk/gamedev-agent-skills) — MIT

Copyright (c) 2026 John Shin

使用来源：`ui-craft`、`art-craft`。
改编去向：`.agents/skills/minigame-ui-ux`（UI 审查 pass 与证据规则）、`.agents/skills/minigame-art-pipeline`（美术质量门槛与预算）。

---

---

## [Kingsley1116/unblock-me-solver](https://github.com/Kingsley1116/unblock-me-solver) — MIT

Copyright (c) 2026 Kingsley1116

使用来源：`src/lib/solver.ts`（BFS 最优求解核心，commit `0349391a66367164db4accd006c908563caa6f9b`）。
改编去向：`packages/levels/src/solvers/parking.ts`。
改动：原实现固定 6×6 与数字 id；本项目适配为任意宽高棋盘、字符串车辆 id、静态障碍格、目标车右侧出口判定、三态结果（solved/unsolvable/limit_exceeded）、布局校验与走法回放辅助函数；移除了 Next.js/React 应用外壳。决策记录见 `docs/decisions/W2-开源复用决策.md`。

> 说明：`packages/levels/src/solvers/arrow.ts` 与 `packages/levels/src/solvers/storage.ts` 为独立自有实现，未复制开源代码。

## [tx7do/CocosGameTemplate](https://github.com/tx7do/CocosGameTemplate) — MIT

Copyright (c) 2026 Bobo

使用来源：`assets/home/scenes/main.scene` 的通用 Canvas + Camera 场景节点结构（commit `226bdcd123f7311d9ca2f1acb952c5e38c4521e87950dd0006239c3787dc1ae1`）。
改编去向：`prototypes/storage/assets/scenes/main.scene`。
改动：移除模板自定义业务脚本组件，改为 720×1280 空壳场景并加入三行通用 `cc.Label`；未复制模板平台层/大厅/热更/构建脚本。`prototypes/storage` 工程模板来自 Cocos Creator 3.8.8 自带 `empty-2d`。决策记录见 `docs/decisions/W2-开源复用决策.md`。

## MIT License（适用于以上标注 MIT 的作品）

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Apache License, Version 2.0（适用于 awesome-gamedev-agent-skills）

Licensed under the Apache License, Version 2.0 (the "License"); you may not use
these files except in compliance with the License. You may obtain a copy of the
License at http://www.apache.org/licenses/LICENSE-2.0
