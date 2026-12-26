/**
 * 60° top-down isometric projection math shared by all three prototypes.
 *
 * Camera: azimuth 45°, elevation 60° → TH = TW * sin(60°) = TW * 0.8660254.
 * Logical grid cell (col, row) center maps to screen:
 *   x = cx + (col - row) * TW / 2
 *   y = cy + (col + row) * TH / 2 - z * zs
 *
 * Rendering may scale/skew nodes for feel, but picking and drag snapping always
 * go through these logical functions (see .agents/skills/minigame-iso-math).
 */

export const ISO_TH_RATIO = Math.sqrt(3) / 2;
export const ISO_ZS = 1.5;

export interface IsoCamera {
  /** Screen position of logical cell (0, 0) center. */
  cx: number;
  cy: number;
  /** Cell width in screen pixels. */
  tw: number;
  /** Cell height in screen pixels (tw * 0.8660254). */
  th: number;
  /** Vertical pixels per height unit. */
  zs: number;
}

export interface IsoPoint {
  x: number;
  y: number;
}

export interface IsoCell {
  col: number;
  row: number;
}

export function createIsoCamera(cx: number, cy: number, tw: number, zs = ISO_ZS): IsoCamera {
  return { cx, cy, tw, th: tw * ISO_TH_RATIO, zs };
}

/** Logical grid (may be fractional during drag) → screen point. */
export function isoGridToScreen(cam: IsoCamera, col: number, row: number, z = 0): IsoPoint {
  return {
    x: cam.cx + (col - row) * (cam.tw / 2),
    y: cam.cy + (col + row) * (cam.th / 2) - z * cam.zs,
  };
}

/** Screen point → fractional logical grid coordinates. */
export function isoGridFromScreen(cam: IsoCamera, sx: number, sy: number): { col: number; row: number } {
  const u = (sx - cam.cx) / (cam.tw / 2);
  const v = (sy - cam.cy) / (cam.th / 2);
  return { col: (u + v) / 2, row: (v - u) / 2 };
}

/** Screen point → nearest logical cell (project-wide rounding rule: Math.round). */
export function isoPickCell(cam: IsoCamera, sx: number, sy: number): IsoCell {
  const grid = isoGridFromScreen(cam, sx, sy);
  const col = Math.round(grid.col);
  const row = Math.round(grid.row);
  return { col: col === 0 ? 0 : col, row: row === 0 ? 0 : row };
}

/**
 * Build a camera such that a cols×rows board's projected bounding box is
 * centered at (centerX, centerY) and fits within maxWidth×maxHeight.
 */
export function isoBoardCamera(
  cols: number,
  rows: number,
  maxWidth: number,
  maxHeight: number,
  centerX = 0,
  centerY = 0,
  zs = ISO_ZS,
): IsoCamera {
  if (cols < 1 || rows < 1) throw new Error('cols and rows must be >= 1');
  const span = cols + rows;
  const twByWidth = (2 * maxWidth) / span;
  const twByHeight = (2 * maxHeight) / (span * ISO_TH_RATIO);
  const tw = Math.min(twByWidth, twByHeight);
  const th = tw * ISO_TH_RATIO;
  // Mean cell center in local camera coordinates.
  const meanX = ((cols - rows) * tw) / 4;
  const meanY = ((cols + rows - 2) * th) / 4;
  return {
    cx: centerX - meanX,
    cy: centerY - meanY,
    tw,
    th,
    zs,
  };
}

/** Projected bounding box of a board (outer diamond) for a camera. */
export function isoBoardBounds(cam: IsoCamera, cols: number, rows: number): {
  left: number;
  right: number;
  bottom: number;
  top: number;
  width: number;
  height: number;
} {
  const left = cam.cx - (rows * cam.tw) / 2;
  const right = cam.cx + (cols * cam.tw) / 2;
  const bottom = cam.cy - cam.th / 2;
  const top = cam.cy + ((cols + rows - 1) * cam.th) / 2;
  return { left, right, bottom, top, width: right - left, height: top - bottom };
}

/**
 * Continuous board coordinate → screen point. Unlike cell indices, continuous
 * coordinates use cell corners at integers and cell centers at (x + 0.5, y + 0.5),
 * matching StorageGame's center-of-mass math.
 */
export function isoBoardPoint(cam: IsoCamera, bx: number, by: number, z = 0): IsoPoint {
  return {
    x: cam.cx + (bx - by) * (cam.tw / 2),
    y: cam.cy + (bx + by - 1) * (cam.th / 2) - z * cam.zs,
  };
}

export interface IsoShapeLayout {
  cam: IsoCamera;
  /** Screen centers of each shape cell, in input order. */
  cells: IsoPoint[];
  bounds: { left: number; right: number; bottom: number; top: number; width: number; height: number };
}

/**
 * Lay out a shape (normalized cell coordinates) so its projected bounding box
 * is centered at (centerX, centerY) with cell width tw.
 */
export function isoLayoutShape(
  cells: readonly { x: number; y: number }[],
  tw: number,
  centerX: number,
  centerY: number,
  zs = ISO_ZS,
): IsoShapeLayout {
  const local = createIsoCamera(0, 0, tw, zs);
  const raw = cells.map((cell) => isoGridToScreen(local, cell.x, cell.y));
  const halfW = tw / 2;
  const halfH = local.th / 2;
  const left = Math.min(...raw.map((p) => p.x)) - halfW;
  const right = Math.max(...raw.map((p) => p.x)) + halfW;
  const bottom = Math.min(...raw.map((p) => p.y)) - halfH;
  const top = Math.max(...raw.map((p) => p.y)) + halfH;
  const dx = centerX - (left + right) / 2;
  const dy = centerY - (bottom + top) / 2;
  return {
    cam: createIsoCamera(dx, dy, tw, zs),
    cells: raw.map((p) => ({ x: p.x + dx, y: p.y + dy })),
    bounds: { left: left + dx, right: right + dx, bottom: bottom + dy, top: top + dy, width: right - left, height: top - bottom },
  };
}
