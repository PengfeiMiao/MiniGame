# 关卡 Schema v1（W1 草案）

**状态：** 草案，W2 随三款玩法规格冻结；storage 的 `content` 字段与 24 关数据已在 [W4 决策](../decisions/W4-装箱时刻24关关卡数据.md) 中先行冻结（`board` + `content.items / allow_rotation / balance / move_limit`），parking/arrow 待冻结  
**代码对应：** `packages/levels/src/types.ts`、`packages/levels/src/validate.ts`  
**命名约定：** 关卡 JSON 字段统一使用 snake_case，与事件词典一致。

## 1. 统一信封

三个原型共用同一个关卡信封；`content` 内放各玩法的元素与规则参数，由各玩法求解器/W2 内容校验器负责细化。

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `schema_version` | number | 是 | 固定为 `1` |
| `id` | string | 是 | `<storage\|parking\|arrow>-<3位数字>`，如 `storage-001`；前缀必须与 `game` 一致 |
| `game` | enum | 是 | `storage` / `parking` / `arrow` |
| `version` | integer | 是 | 关卡内容修订号，从 1 开始，内容变更必须递增 |
| `theme` | string | 是 | 主题标识（单主题原型也需填写） |
| `difficulty_tier` | enum | 是 | `tutorial` / `intermediate` / `challenge` |
| `rules` | string[] | 是 | 本关启用的规则 ID，非空且不可重复（如 `storage.zone_compat`） |
| `board` | object | 是 | `{ width, height, blocked_cells? }`；`width`/`height` 为 1～100 的整数 |
| `goal` | object | 是 | `{ type, params? }`；`type` 非空；具体目标类型在玩法规格中冻结 |
| `content` | object | 是 | 各玩法元素数据（物品/车辆/箭头、障碍、限制等）；W2 增加分玩法校验 |
| `solver_meta` | object | 是 | 求解器校验结果与提示路径，见第 3 节 |
| `authoring` | object | 是 | 人工标注与试玩信息 |

### 1.1 棋盘坐标

- `board.width` 为列数、`board.height` 为行数；坐标 `(x, y)` 从 0 开始，`x` 向右、`y` 向下。
- `blocked_cells` 可选，坐标必须落在棋盘内且不可重复。
- 各玩法的 `content` 坐标/尺寸约定必须在对应玩法文档中明确，不得与棋盘坐标冲突。

### 1.2 难度分档

- `tutorial`：教学/引导关，建议每个原型 6 关。
- `intermediate`：进阶关，建议 10 关。
- `challenge`：挑战关，建议 8 关。
- `authoring.expected_difficulty`（1～5）用于人工预估，可不同于 `difficulty_tier`；实际分层结合求解器指标和试玩结果在 W2 冻结。

## 2. 示例（结构演示，非正式关卡）

```json
{
  "schema_version": 1,
  "id": "storage-001",
  "game": "storage",
  "version": 1,
  "theme": "suitcase",
  "difficulty_tier": "tutorial",
  "rules": ["storage.zone_compat"],
  "board": {
    "width": 6,
    "height": 6,
    "blocked_cells": [{ "x": 0, "y": 0 }]
  },
  "goal": { "type": "place_all" },
  "content": { "items": [], "allow_rotation": true },
  "solver_meta": {
    "status": "verified",
    "min_steps": 6,
    "solution": [{ "type": "place", "item_id": "item-1", "x": 0, "y": 0 }],
    "checked_at": "2026-12-21T08:00:00.000Z",
    "checked_by": "storage-solver@0.1.0"
  },
  "authoring": {
    "expected_difficulty": 1,
    "playtest_count": 0
  }
}
```

> 示例仅用于说明信封格式；`content` 与 `solution` 内部结构在 W2 由各玩法冻结后写入正式文档。

## 3. 求解器校验字段

`solver_meta`：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `status` | enum | `pending` / `verified` / `failed` |
| `min_steps` | integer ≥0 | 可选；最短解步数（按玩法定义的步） |
| `reference_steps` | integer ≥0 | 可选；用于难度分层的参考步数 |
| `solution` | object[] | 求解步骤；`status=verified` 时必填且非空 |
| `checked_at` | ISO-8601 string | 带时区；`status=verified` 时必填 |
| `checked_by` | string | 可选；求解器/版本或校验人标识 |

规则：

- 关卡 JSON 可先保存为 `pending` 草稿，但**不得进入测试包或公开测试包**。
- `validatePublishableLevel()` 在 `validateLevel()` 基础上要求 `status=verified`、`solution` 非空、`checked_at` 存在；不满足直接报错。
- 提示系统只能消费已验证关卡和求解结果；W2 实现生成器/求解器时，失败或超时关卡必须留在 `pending`/`failed` 并记录原因。

## 4. 人工标注

`authoring`：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `expected_difficulty` | integer 1～5 | 设计者预期难度 |
| `playtest_count` | integer ≥0 | 已完成的内部/外部试玩次数 |
| `notes` | string | 可选；问题、设计意图、已知歧义 |

## 5. 校验入口与测试

- `validateLevel(input)`：校验信封、id 规则、棋盘、规则唯一性、目标、`solver_meta` 基础字段、`authoring` 范围。
- `validatePublishableLevel(input)`：在冻结/构建阶段使用，拒绝未验证、缺少解的关卡。
- 当前 W1 校验只覆盖通用信封；`content` 当前仅要求为对象，W2 按玩法规格补充分玩法 schema 校验。
- 单元测试见 `packages/levels/test/validate.test.ts`；`npm run check` 必须通过。

## 6. W2 待冻结项

- [ ] 三款玩法的 `content` 字段、`goal.type`、规则 ID 与 `rules` 配置。
- [ ] `solution` 每步的判别联合类型（各玩法移动/放置操作）与提示路径格式。
- [ ] 难度指标与 `authoring.expected_difficulty`/`difficulty_tier` 的映射。
- [ ] 生成器与求解器接口、超时策略、批量校验 CLI。
- [ ] 关卡文件目录命名、批量导出/导入格式（计划为每款一个 JSON 关卡集或独立文件，W2 决定）。
