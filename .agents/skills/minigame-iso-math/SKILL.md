---
name: minigame-iso-math
description: 本项目 60° 俯角等距投影（方位 45°、TH/TW=0.866）的格坐标↔屏幕像素换算与拾取公式。写等距棋盘、放置/拖拽/点击命中、把逻辑格转成屏幕坐标时使用；当格子画歪、点击错位、换分辨率就错位时先读这条。
---

# MiniGame 等距坐标数学（60° 俯角）

> 改编自 `0xheycat/isometric-game-skills` 的 `isometric-grid-math`（MIT），参数改为本项目的 60° 俯角口径。许可见根目录 `THIRD_PARTY_NOTICES.md`。

## 权威常量

- 相机：方位角 45°、相对水平面俯角 **60°**（不是 2:1 的 26.565°）。
- 格宽 `TW`，格高 `TH = TW × sin 60° = TW × 0.8660254`。
  - 示例：`TW = 108 → TH = 93.53`；`TW = 100 → TH = 86.6`。
- 原点 `(cx, cy)` 为逻辑格 `(0, 0)` 中心在屏幕上的位置。
- 高度方向：`z` 沿屏幕向上，`y -= z × zs`（`zs ≈ 1.45～1.55`，见 `minigame-art-direction`）。

## 格 → 屏幕

```ts
// 世界坐标允许小数（用于动画中段）；格中心是整数 (c, r)
export function gridToScreen(c: number, r: number, z = 0) {
  return {
    x: cx + (c - r) * (TW / 2),
    y: cy + (c + r) * (TH / 2) - z * zs,
  };
}
```

## 屏幕 → 格（用于点击、拖拽吸附、高亮）

```ts
export function screenToGrid(sx: number, sy: number) {
  const u = (sx - cx) / (TW / 2);
  const v = (sy - cy) / (TH / 2);
  return {
    col: (u + v) / 2,
    row: (v - u) / 2,
  };
}

// 拾取时四舍五入到最近格中心
export const pickCell = (sx: number, sy: number) => {
  const g = screenToGrid(sx, sy);
  return { col: Math.round(g.col), row: Math.round(g.row) };
};
```

> 对角边界用 `Math.round`（最近中心）比 `Math.floor`（落进上方菱形）更顺手，但**全项目统一一种**并写进测试；一旦混用，拖拽吸附会错半格。

## 必备检查

- [ ] **往返测试**：对 `-8..20` 的整数格跑 `gridToScreen → screenToGrid → round`，必须回到原格；写成单元测试。
- [ ] **边界测试**：`TW/TH` 用 0.866 而不是 0.5；`TW` 改变后 `TH` 自动跟随。
- [ ] **四角测试**：棋盘最上/最下/最左/最右格的屏幕包围盒不越出安全区。
- [ ] **命中用逻辑坐标**：节点上的缩放、skew、轻透视只作用于渲染层；点击先用 `convertToNodeSpaceAR` 或在逻辑坐标里算，**不许用变换后的世界包围盒做命中**。
- [ ] **高低层叠加**：有 `z` 的物体（车顶、箱壁）拾取时用其占地格（`z=0`）而不是顶面屏幕点；或单独给顶面做命中层。
- [ ] **拖拽吸附**：拖拽中只用 `screenToGrid` 的小数部分找最近格，显示幽灵落点；松手才提交。

## 与 2:1 写法的区别（别抄错）

| 项 | 常见 2:1 帖子 | 本项目 |
| --- | --- | --- |
| 俯角 | 26.565° | **60°** |
| `TH / TW` | 0.5 | **0.866** |
| 适用 | 常见等距游戏 | 本项目三款原型、视觉稿 v1.4 |

## 参考实现

`docs/preview/art-direction-v1.4.html` 的 `makeIso(cx, cy, tw, th, zs)` 与 `iso.pt(c, r, z)` 是当前视觉基准；Cocos 侧移植时保持同样的参数名与符号顺序，先跑往返测试再接 UI。
