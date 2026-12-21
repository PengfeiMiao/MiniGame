# 原型工程

三个候选方向保持独立，便于淘汰、归档和避免代码耦合：

| 目录 | 方向 | 优先级 | 计划开始 |
| --- | --- | --- | --- |
| `storage/` | 空间收纳谜题 | 第一优先 | W3 |
| `parking/` | 停车场调度谜题 | 第二优先 | W8 |
| `arrow/` | 箭头路径解谜 | 探索性 | W13 |

当前为占位目录。W1 核验并锁定 Cocos Creator 版本后，按开发计划创建对应的独立 Cocos Creator 工程；共享逻辑通过 `packages/` 中的纯 TypeScript 包引用。

约定：

- 不提交 Cocos 生成的 `library/`、`local/`、`temp/`、`build/`、`profiles/` 和 `native/engine/`。
- 每个原型的关卡、事件版本和测试构建需要可追溯，构建标签遵循开发计划中的 `build_channel` 约定。
- 不在原型工程中直接写平台 SDK 判断；统一通过 `@minigame/platform` 适配。
