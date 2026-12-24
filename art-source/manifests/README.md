# 运行时清单（manifest）

每款游戏一份：`storage.manifest.json`、`parking.manifest.json`、`arrow.manifest.json`。
字段与预算规则见 [`docs/specs/3D预渲染资产管线.md`](../../docs/specs/3D预渲染资产管线.md) §6 / §5，类型与校验实现在 `packages/art`。

## 结构摘要

```json
{
  "schema_version": 1,
  "game": "storage",
  "generated_at": "2026-12-24T12:00:00.000Z",
  "textures": [
    {
      "file": "storage_atlas_props_01.png",
      "kind": "atlas",
      "width": 2048,
      "height": 2048,
      "bytes": 480000
    }
  ],
  "sprites": [
    {
      "id": "storage_item_camera_se",
      "game": "storage",
      "category": "item",
      "file": "storage_atlas_props_01.png",
      "frame": { "x": 0, "y": 0, "w": 512, "h": 512 },
      "logical_size": [240, 240],
      "pivot": [0.5, 0.5],
      "footprint": { "cols": 2, "rows": 2 },
      "direction": "se",
      "z_order": "iso_row_col",
      "shadow": "runtime_blob",
      "source_blend": "art-source/blender/storage/camera.blend",
      "license": "自研"
    }
  ]
}
```

## 校验

在代码中调用 `@minigame/art`：

```ts
import { validateArtManifest, ART_GAME_BUDGETS } from '@minigame/art';

const result = validateArtManifest(manifestJson);
if (!result.ok) {
  console.error(result.errors); // { path, message }[]
}
```

校验项包括：

- `schema_version=1`、`game` 合法、ISO 时间戳；
- 文件名规则：`<game>_*`、atlas 必须为 `<game>_atlas_<group>_<NN>.png`；
- 每个 sprite 的 `id` 与 `game`/`category` 匹配且唯一；`file` 必须存在于 `textures`；
- `frame` 不越出对应贴图；`logical_size` 为正数；`pivot ∈ [0,1]`；
- `vehicle`/`token` 必须有 4 朝向之一，`bg`/`fx`/`icon` 必须为 `null`；
- `z_order` / `shadow` 枚举合法；`source_blend` 与 `license` 非空；
- 每款默认内控预算（`ART_GAME_BUDGETS`）：`storage` ≤4 张 / ≤2.0MB、`parking` ≤5 张 / ≤2.5MB、`arrow` ≤4 张 / ≤1.8MB；单边 ≤2048；硬上限贴图 ≤30 张。
