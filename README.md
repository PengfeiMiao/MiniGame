# MiniGame

面向 1～2 人团队的微信 / 抖音小游戏原型验证工程。

当前阶段：**工程骨架初始化（W1 准备）**，尚未开始具体玩法逻辑和 Cocos Creator 场景制作。

## 先读文档

- [微信抖音小游戏赛道调研报告.md](./docs/微信抖音小游戏赛道调研报告.md)
- [微信抖音小游戏平台引流调研报告.md](./docs/微信抖音小游戏平台引流调研报告.md)
- [开发计划.md](./docs/开发计划.md)
- [三款小游戏IAA立项测算模板.xlsx](./docs/三款小游戏IAA立项测算模板.xlsx)

## 目录结构

```text
MiniGame/
  docs/                    # 调研、开发计划、规格、数据口径与决策记录
  packages/
    core/                  # 纯 TypeScript 规则、状态机与求解器接口（不依赖 Cocos / 平台 SDK）
    levels/                # 关卡数据契约、校验、生成与求解结果
    analytics/             # 统一事件定义、序列化与校验
    platform/              # 平台适配接口与 mock / 微信 / 抖音实现
    tools/                 # 关卡校验、数据校验、导出等 Node CLI 工具
  prototypes/
    storage/               # 空间收纳原型（第一优先）
    parking/               # 停车场调度原型（第二优先）
    arrow/                 # 箭头路径原型（探索）
  prototypes/README.md     # 原型工程约定
  vitest.config.ts
  tsconfig.base.json
  tsconfig.json
  package.json             # npm workspaces 与统一检查命令
```

`prototypes/` 下先保留占位目录。实际的 Cocos Creator 工程将在 W1 核验并锁定当前稳定版本后，按开发计划在各阶段创建；Cocos 生成的 `library/`、`local/`、`temp/`、`build/`、`profiles/` 不提交到 Git（见 `.gitignore`）。

## 环境

- Node.js >= 24
- npm >= 11
- Git
- Cocos Creator（W1 核验版本后补充具体版本要求）

## 开发命令

```bash
npm install
npm run typecheck
npm test
npm run check
```

当前仅初始化 TypeScript / Vitest 工具链，尚无业务测试；`npm test` 允许无测试通过，后续新增测试放在各包的 `test/` 目录。

## 工程边界

- `packages/core` 不引入 Cocos Creator、平台 SDK 或 DOM 依赖。
- 平台差异只放在 `packages/platform`，玩法代码不直接散落微信 / 抖音判断。
- 所有原型共用 `packages/analytics` 的事件词典和 `packages/levels` 的关卡结构。
- 原型与公开测试阶段不接入自建后端，不提交任何密钥、账号凭据或真实用户数据。

## 下一步（对应开发计划 W1）

1. 核验 Cocos Creator 版本与微信 / 抖音构建链路。
2. 起草并冻结事件词典、关卡 schema v1、三款玩法规格和评分表。
3. 建立平台适配接口与 `mock` 实现、关卡校验/求解器骨架。
4. 在 `prototypes/storage` 生成空间收纳 Cocos 工程骨架。
