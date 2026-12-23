# MiniGame

面向 1～2 人团队的微信 / 抖音小游戏原型验证工程。

当前阶段：**工程骨架初始化（W1 准备）**，尚未开始具体玩法逻辑和 Cocos Creator 场景制作。

## 先读文档

- [微信抖音小游戏赛道调研报告.md](./docs/reporting/微信抖音小游戏赛道调研报告.md)
- [微信抖音小游戏平台引流调研报告.md](./docs/reporting/微信抖音小游戏平台引流调研报告.md)
- [开发计划.md](./docs/开发计划.md)
- [三款小游戏IAA立项测算模板.xlsx](./docs/三款小游戏IAA立项测算模板.xlsx)
- [开源同类实现调研-W1.md](./docs/specs/开源同类实现调研-W1.md)（复用优先级与许可证边界）
- [事件词典-v1.md](./docs/specs/事件词典-v1.md)
- [关卡schema-v1.md](./docs/specs/关卡schema-v1.md)
- [三款玩法规格-W1草案.md](./docs/specs/三款玩法规格-W1草案.md)
- [小样本测试 SOP 与预注册评分表 v0.1](./docs/testing/小样本测试SOP与预注册评分表-v0.1.md)
- [玩法与美术设计 v1.2](./docs/specs/玩法与美术设计-v1.2.md)（当前权威：先复刻后差异 + 60° 俯角等距伪 3D）
- [设计 Skills 索引](./.agents/skills/README.md)（项目级美术/UI/手感/解谜/性能规范）

## 目录结构

```text
MiniGame/
  docs/                    # 调研、开发计划、规格、数据口径与决策记录
  .agents/skills/          # 项目级设计 skills（美术方向/等距数学/深度排序/UI/手感/解谜/性能/资产）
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
- Cocos Creator 3.8.8（候选版本：2026-12-21 核对官方下载页显示 3.8.8；本机尚未安装，需 W1 安装后完成构建验证）

## 当前完成度（W1 进行中）

- 工程骨架与 npm workspaces 已建立。
- `@minigame/analytics`：事件词典类型与运行时校验（16 个事件、广告 `ad_mode`、流量来源属性）。
- `@minigame/platform`：平台适配接口与 `MockPlatformAdapter`（存储、生命周期、埋点、激励视频结果）。
- `@minigame/levels`：关卡信封 schema v1 校验、发布前求解器校验。
- W1 规格草案：事件词典、关卡 schema、三款玩法规格、小样本测试 SOP/评分表、开源同类实现调研。
- 尚未完成：Cocos Creator 本地安装与双端构建验证、三款原型的 Cocos 工程生成、求解器实现、真实平台适配器。

## 开发命令

```bash
npm install
npm run typecheck
npm test
npm run check
```

当前测试位于各包 `test/` 目录（`packages/*/test/**/*.test.ts`）。`npm test` 允许无测试通过，后续新增测试继续放在该位置。

## 开源复用原则

同类实现优先复用，但只使用许可兼容的代码/算法并保留版权声明；详见 [开源同类实现调研-W1.md](./docs/specs/开源同类实现调研-W1.md)。无 LICENSE 或 source-available 项目只参考思路，不复制代码。引入第三方内容前必须在 `THIRD_PARTY_NOTICES.md` 登记来源、版本和许可证。

## 工程边界

- `packages/core` 不引入 Cocos Creator、平台 SDK 或 DOM 依赖。
- 平台差异只放在 `packages/platform`，玩法代码不直接散落微信 / 抖音判断。
- 所有原型共用 `packages/analytics` 的事件词典和 `packages/levels` 的关卡结构。
- 原型与公开测试阶段不接入自建后端，不提交任何密钥、账号凭据或真实用户数据。

## 下一步（W1 剩余 / W2）

1. 安装 Cocos Creator 3.8.8 并验证微信 / 抖音构建链路（本机当前未安装，属于 W1 阻塞项）。
2. W2 评审冻结事件词典、关卡 schema v1、三款玩法规格、评分表和测试 SOP。
3. 按开源复用调研执行 W2 评估：`CocosGameTemplate` 平台层/构建配置、`unblock-me-solver` 停车场求解器、空间收纳精确覆盖候选；先做最小验证并登记许可。
4. 实现三款求解器/生成器骨架与 `packages/tools` 关卡校验 CLI，补齐测试；在 `prototypes/storage` 生成空间收纳 Cocos 工程骨架。
