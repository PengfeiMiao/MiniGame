import { Color, Graphics } from 'cc';

import {
  isoBoardPoint,
  isoGridToScreen,
  type IsoCamera,
  type IsoPoint,
  type IsoShapeLayout,
} from '../generated/game/iso';
import { hexColor, shade } from './theme';

export interface DiamondPoints {
  top: IsoPoint;
  right: IsoPoint;
  bottom: IsoPoint;
  left: IsoPoint;
}

export function diamondAt(cx: number, cy: number, tw: number, th: number, inset = 1): DiamondPoints {
  const hw = (tw / 2) * inset;
  const hh = (th / 2) * inset;
  return {
    top: { x: cx, y: cy + hh },
    right: { x: cx + hw, y: cy },
    bottom: { x: cx, y: cy - hh },
    left: { x: cx - hw, y: cy },
  };
}

export function cellDiamond(cam: IsoCamera, col: number, row: number, inset = 1): DiamondPoints {
  const center = isoGridToScreen(cam, col, row);
  return diamondAt(center.x, center.y, cam.tw, cam.th, inset);
}

export function fillPolygon(g: Graphics, points: readonly IsoPoint[], color: Color): void {
  if (points.length === 0) return;
  g.fillColor = color;
  g.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length; i++) g.lineTo(points[i]!.x, points[i]!.y);
  g.close();
  g.fill();
}

export function strokePolygon(g: Graphics, points: readonly IsoPoint[], color: Color, lineWidth: number): void {
  if (points.length === 0) return;
  g.lineWidth = lineWidth;
  g.strokeColor = color;
  g.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length; i++) g.lineTo(points[i]!.x, points[i]!.y);
  g.close();
  g.stroke();
}

/** Draw one isometric tile with top face + two shaded side faces + soft drop shadow. */
export function drawTileAt(
  g: Graphics,
  cx: number,
  cy: number,
  tw: number,
  th: number,
  colorHex: string,
  options: { inset?: number; depth?: number; alpha?: number; shadow?: boolean } = {},
): void {
  const inset = options.inset ?? 0.93;
  const depth = options.depth ?? Math.max(4, th * 0.16);
  const alpha = options.alpha ?? 255;
  const pts = diamondAt(cx, cy, tw, th, inset);

  if (options.shadow !== false) {
    const shadowPts = diamondAt(cx - 3, cy - depth - 4, tw, th, inset * 0.98);
    fillPolygon(
      g,
      [shadowPts.top, shadowPts.right, shadowPts.bottom, shadowPts.left],
      new Color(0, 0, 0, Math.round(alpha * 0.22)),
    );
  }

  const leftSide = [
    pts.left,
    pts.bottom,
    { x: pts.bottom.x, y: pts.bottom.y - depth },
    { x: pts.left.x, y: pts.left.y - depth },
  ];
  const rightSide = [
    pts.bottom,
    pts.right,
    { x: pts.right.x, y: pts.right.y - depth },
    { x: pts.bottom.x, y: pts.bottom.y - depth },
  ];
  // Light from upper-left: left face gets 0.78, right face 0.58.
  fillPolygon(g, leftSide, shade(colorHex, 0.78, alpha));
  fillPolygon(g, rightSide, shade(colorHex, 0.56, alpha));
  fillPolygon(g, [pts.top, pts.right, pts.bottom, pts.left], shade(colorHex, 1.04, alpha));
  strokePolygon(g, [pts.top, pts.right, pts.bottom, pts.left], shade(colorHex, 0.62, Math.round(alpha * 0.9)), 1.5);
}

export function drawCellTile(
  g: Graphics,
  cam: IsoCamera,
  col: number,
  row: number,
  colorHex: string,
  options: { inset?: number; depth?: number; alpha?: number; shadow?: boolean } = {},
): void {
  const center = isoGridToScreen(cam, col, row);
  drawTileAt(g, center.x, center.y, cam.tw, cam.th, colorHex, options);
}

export function drawCellOutline(
  g: Graphics,
  cam: IsoCamera,
  col: number,
  row: number,
  colorHex: string,
  alpha = 255,
  lineWidth = 4,
  inset = 0.97,
): void {
  const pts = cellDiamond(cam, col, row, inset);
  strokePolygon(g, [pts.top, pts.right, pts.bottom, pts.left], hexColor(colorHex, alpha), lineWidth);
}

export function drawCellFill(
  g: Graphics,
  cam: IsoCamera,
  col: number,
  row: number,
  colorHex: string,
  alpha = 120,
  inset = 0.96,
): void {
  const pts = cellDiamond(cam, col, row, inset);
  fillPolygon(g, [pts.top, pts.right, pts.bottom, pts.left], hexColor(colorHex, alpha));
}

export function boardOuterDiamond(cam: IsoCamera, cols: number, rows: number, padX: number, padY: number): IsoPoint[] {
  const topCenter = isoGridToScreen(cam, cols - 1, rows - 1);
  const rightCenter = isoGridToScreen(cam, cols - 1, 0);
  const bottomCenter = isoGridToScreen(cam, 0, 0);
  const leftCenter = isoGridToScreen(cam, 0, rows - 1);
  return [
    { x: topCenter.x, y: topCenter.y + cam.th / 2 + padY },
    { x: rightCenter.x + cam.tw / 2 + padX, y: rightCenter.y },
    { x: bottomCenter.x, y: bottomCenter.y - cam.th / 2 - padY },
    { x: leftCenter.x - cam.tw / 2 - padX, y: leftCenter.y },
  ];
}

export function drawBoardBase(g: Graphics, cam: IsoCamera, cols: number, rows: number, padX = 26, padY = 40): void {
  const outer = boardOuterDiamond(cam, cols, rows, padX, padY);
  fillPolygon(g, outer, hexColor('#2E6652', 255));
  strokePolygon(g, outer, hexColor('#1D3F32', 255), 10);
  // Inner liner: slightly inset outline for a stitched rim.
  const inner = boardOuterDiamond(cam, cols, rows, padX - 10, padY - 10);
  strokePolygon(g, inner, hexColor('#4C9077', 255), 3);
}

export function drawBoardGrid(g: Graphics, cam: IsoCamera, cols: number, rows: number): void {
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      drawCellOutline(g, cam, col, row, '#DCEFD2', 64, 2, 0.985);
      const center = isoGridToScreen(cam, col, row);
      g.fillColor = hexColor('#DCEFD2', 70);
      g.circle(center.x, center.y, 2.4);
      g.fill();
    }
  }
}

export function drawBlockedCell(g: Graphics, cam: IsoCamera, col: number, row: number): void {
  const pts = cellDiamond(cam, col, row, 0.94);
  const quad = [pts.top, pts.right, pts.bottom, pts.left];
  // Raised wooden crate block.
  const depth = Math.max(6, cam.th * 0.18);
  fillPolygon(
    g,
    [pts.left, pts.bottom, { x: pts.bottom.x, y: pts.bottom.y - depth }, { x: pts.left.x, y: pts.left.y - depth }],
    hexColor('#4F321D'),
  );
  fillPolygon(
    g,
    [pts.bottom, pts.right, { x: pts.right.x, y: pts.right.y - depth }, { x: pts.bottom.x, y: pts.bottom.y - depth }],
    hexColor('#3C2515'),
  );
  fillPolygon(g, quad, hexColor('#6B4526'));
  strokePolygon(g, quad, hexColor('#D2A36B'), 3);
  // Diagonal cross braces.
  const center = isoGridToScreen(cam, col, row);
  const cross = diamondAt(center.x, center.y, cam.tw, cam.th, 0.56);
  const crossQuad = [cross.top, cross.right, cross.bottom, cross.left];
  for (let i = 0; i < 4; i++) {
    const a = crossQuad[i]!;
    const b = crossQuad[(i + 2) % 4]!;
    g.lineWidth = 3;
    g.strokeColor = hexColor('#D2A36B', 220);
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
  }
}

/** Filled rounded-capsule segment (round dash) using only Graphics primitives. */
function fillCapsule(g: Graphics, ax: number, ay: number, bx: number, by: number, radius: number, color: Color): void {
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.hypot(dx, dy);
  g.fillColor = color;
  if (length <= 1e-6) {
    g.circle(ax, ay, radius);
    g.fill();
    return;
  }
  const nx = (-dy / length) * radius;
  const ny = (dx / length) * radius;
  g.moveTo(ax + nx, ay + ny);
  g.lineTo(bx + nx, by + ny);
  g.lineTo(bx - nx, by - ny);
  g.lineTo(ax - nx, ay - ny);
  g.close();
  g.fill();
  g.circle(ax, ay, radius);
  g.fill();
  g.circle(bx, by, radius);
  g.fill();
}

function strokeDashedPolygon(g: Graphics, points: readonly IsoPoint[], color: Color, dash: number, gap: number, radius: number): void {
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length <= 0) continue;
    const ux = dx / length;
    const uy = dy / length;
    let traveled = 0;
    while (traveled < length) {
      const end = Math.min(length, traveled + dash);
      fillCapsule(
        g,
        a.x + ux * traveled,
        a.y + uy * traveled,
        a.x + ux * end,
        a.y + uy * end,
        radius,
        color,
      );
      traveled = end + gap;
    }
  }
}

/**
 * Balance band in continuous board coordinates (cell centers at x+0.5, y+0.5):
 * |cx - W/2| <= tol*W and |cy - H/2| <= tol*H → a parallelogram in iso view.
 * Style B (行李缝线): soft cream stitched ribbon + fine pale-gold rounded stitches +
 * small brass corner rivets; kept fine and light so footprints stay readable.
 */
export function drawBalanceZone(
  g: Graphics,
  cam: IsoCamera,
  cols: number,
  rows: number,
  toleranceRatio: number,
): void {
  const x1 = cols / 2 - toleranceRatio * cols;
  const x2 = cols / 2 + toleranceRatio * cols;
  const y1 = rows / 2 - toleranceRatio * rows;
  const y2 = rows / 2 + toleranceRatio * rows;
  const polygon = [
    isoBoardPoint(cam, x1, y1),
    isoBoardPoint(cam, x2, y1),
    isoBoardPoint(cam, x2, y2),
    isoBoardPoint(cam, x1, y2),
  ];
  fillPolygon(g, polygon, hexColor('#FFE9A8', 20));
  // Soft cream ribbon band + faint inner piping.
  strokePolygon(g, polygon, hexColor('#FFF3D2', 42), 7.5);
  strokePolygon(g, polygon, hexColor('#FFF6D8', 115), 1.2);
  // Fine pale-gold rounded stitches.
  strokeDashedPolygon(g, polygon, hexColor('#FFE08A', 200), 12, 9, 1.6);
  // Corner brass rivets (small, with warm highlight and centre pin).
  for (const point of polygon) {
    g.fillColor = hexColor('#2B211A', 44);
    g.circle(point.x, point.y - 1.4, 7);
    g.fill();
    g.fillColor = hexColor('#FFC940', 255);
    g.circle(point.x, point.y, 7);
    g.fill();
    g.lineWidth = 2.2;
    g.strokeColor = hexColor('#6B4C36', 245);
    g.circle(point.x, point.y, 7);
    g.stroke();
    g.fillColor = hexColor('#FFF3C4', 225);
    g.circle(point.x - 1.9, point.y + 1.9, 2);
    g.fill();
    g.fillColor = hexColor('#9A6B10', 225);
    g.circle(point.x, point.y, 1.6);
    g.fill();
  }
  // Center target: dotted outer ring + soft inner badge + four ticks + gold diamond.
  const center = isoBoardPoint(cam, cols / 2, rows / 2);
  for (let i = 0; i < 16; i++) {
    const angle = (Math.PI * 2 * i) / 16;
    g.fillColor = hexColor('#FFE08A', 200);
    g.circle(center.x + Math.cos(angle) * 25, center.y + Math.sin(angle) * 25, 1.6);
    g.fill();
  }
  g.fillColor = hexColor('#FFC940', 28);
  g.circle(center.x, center.y, 18);
  g.fill();
  g.lineWidth = 2;
  g.strokeColor = hexColor('#FFE08A', 170);
  g.circle(center.x, center.y, 18);
  g.stroke();
  for (const angle of [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2]) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    fillCapsule(
      g,
      center.x + dx * 8,
      center.y + dy * 8,
      center.x + dx * 20,
      center.y + dy * 20,
      1.25,
      hexColor('#FFF3C4', 225),
    );
  }
  const r = 4.6;
  g.fillColor = hexColor('#FFD45A', 238);
  g.moveTo(center.x, center.y + r);
  g.lineTo(center.x + r, center.y);
  g.lineTo(center.x, center.y - r);
  g.lineTo(center.x - r, center.y);
  g.close();
  g.fill();
  g.lineWidth = 1.2;
  g.strokeColor = hexColor('#8A5A12', 185);
  g.moveTo(center.x, center.y + r);
  g.lineTo(center.x + r, center.y);
  g.lineTo(center.x, center.y - r);
  g.lineTo(center.x - r, center.y);
  g.close();
  g.stroke();
}

/**
 * Style B luggage-medallion centre-of-mass marker (compact): cream outer badge with
 * ink outline, coloured inner ball, soft halo and four short rounded reticle arms.
 * `alpha` (0..1) is baked into every colour because Graphics ignores partial UIOpacity;
 * callers redraw this small marker each frame while the breathing pulse runs.
 */
export function drawBalanceMarker(
  g: Graphics,
  x: number,
  y: number,
  balanced: boolean,
  active: boolean,
  alpha = 1,
): void {
  g.clear();
  const factor = Math.max(0, Math.min(1, alpha));
  if (!active || factor <= 0.002) return;
  const a = (base: number): number => Math.max(0, Math.min(255, Math.round(base * factor)));
  const main = balanced ? '#FFC940' : '#E05252';
  const dark = balanced ? '#C98A1A' : '#A6322C';
  const light = balanced ? '#FFF3C4' : '#FFE3DE';
  g.fillColor = hexColor(main, a(34));
  g.circle(x, y, 20);
  g.fill();
  for (const angle of [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2]) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    fillCapsule(
      g,
      x + dx * 14,
      y + dy * 14,
      x + dx * 21,
      y + dy * 21,
      2.4,
      hexColor('#2B211A', a(178)),
    );
    fillCapsule(
      g,
      x + dx * 14,
      y + dy * 14,
      x + dx * 21,
      y + dy * 21,
      1.3,
      hexColor(light, a(245)),
    );
  }
  g.fillColor = hexColor('#2B211A', a(64));
  g.circle(x, y - 1.5, 13);
  g.fill();
  g.fillColor = hexColor('#FFF7E2', a(255));
  g.circle(x, y, 13);
  g.fill();
  g.lineWidth = 2.5;
  g.strokeColor = hexColor('#2B211A', a(255));
  g.circle(x, y, 13);
  g.stroke();
  g.fillColor = hexColor(main, a(255));
  g.circle(x, y, 8.8);
  g.fill();
  g.lineWidth = 1.7;
  g.strokeColor = hexColor(dark, a(255));
  g.circle(x, y, 8.8);
  g.stroke();
  g.fillColor = hexColor(light, a(255));
  g.circle(x, y, 2.8);
  g.fill();
  g.fillColor = hexColor('#FFFFFF', a(180));
  g.ellipse(x - 2.4, y + 2.4, 2.3, 1.6);
  g.fill();
}

export function drawShapeTiles(
  g: Graphics,
  layout: IsoShapeLayout,
  colorHex: string,
  options: { depth?: number; inset?: number; shadow?: boolean } = {},
): void {
  for (const cell of layout.cells) {
    drawTileAt(g, cell.x, cell.y, layout.cam.tw, layout.cam.th, colorHex, options);
  }
}

export interface FootprintBounds {
  left: number;
  right: number;
  bottom: number;
  top: number;
  width: number;
  height: number;
}

export interface FootprintStyle {
  /** Fill opacity 0-255 of each occupied cell. */
  fillAlpha?: number;
  /** Cream inner outline colour and width. */
  creamColor?: string;
  creamWidth?: number;
  /** Item-colour halo drawn under the cream outline; pass 0 to skip. */
  haloWidth?: number;
  /** Boundary inset toward each cell centre (0-1). */
  inset?: number;
}

/**
 * Draw the exact occupied footprint of an item as the union of its cells.
 * Each cell is filled in the item colour; only edges that border an empty cell
 * are stroked, so irregular polyominoes (L / T / U / S shapes) get a silhouette
 * that hugs the real shape instead of a bounding rectangle. Works with the
 * mirrored (negative-tw) suitcase camera as well as positive tray cameras.
 */
export function drawFootprint(
  g: Graphics,
  cam: IsoCamera,
  cells: readonly { x: number; y: number }[],
  colorHex: string,
  style: FootprintStyle = {},
): FootprintBounds {
  const fillAlpha = style.fillAlpha ?? 86;
  const creamColor = style.creamColor ?? '#FFFCF5';
  const creamWidth = style.creamWidth ?? 4;
  const haloWidth = style.haloWidth ?? 6.5;
  const inset = style.inset ?? 0.96;
  if (cells.length === 0) {
    return { left: 0, right: 0, bottom: 0, top: 0, width: 0, height: 0 };
  }
  const key = (x: number, y: number): string => `${x},${y}`;
  const occupied = new Set<string>();
  for (const cell of cells) occupied.add(key(cell.x, cell.y));

  let left = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.POSITIVE_INFINITY;
  let top = Number.NEGATIVE_INFINITY;

  // 1) Fill every occupied cell (full-size so internal seams do not show).
  for (const cell of cells) {
    const c00 = isoBoardPoint(cam, cell.x, cell.y);
    const c10 = isoBoardPoint(cam, cell.x + 1, cell.y);
    const c11 = isoBoardPoint(cam, cell.x + 1, cell.y + 1);
    const c01 = isoBoardPoint(cam, cell.x, cell.y + 1);
    for (const p of [c00, c10, c11, c01]) {
      left = Math.min(left, p.x);
      right = Math.max(right, p.x);
      bottom = Math.min(bottom, p.y);
      top = Math.max(top, p.y);
    }
    fillPolygon(g, [c00, c10, c11, c01], hexColor(colorHex, fillAlpha));
  }

  // 2) Collect boundary edges where the neighbour cell is empty.
  const segments: Array<{ a: IsoPoint; b: IsoPoint }> = [];
  for (const cell of cells) {
    const center = isoGridToScreen(cam, cell.x, cell.y);
    const c00 = isoBoardPoint(cam, cell.x, cell.y);
    const c10 = isoBoardPoint(cam, cell.x + 1, cell.y);
    const c11 = isoBoardPoint(cam, cell.x + 1, cell.y + 1);
    const c01 = isoBoardPoint(cam, cell.x, cell.y + 1);
    const shrink = (p: IsoPoint): IsoPoint => ({
      x: center.x + (p.x - center.x) * inset,
      y: center.y + (p.y - center.y) * inset,
    });
    if (!occupied.has(key(cell.x + 1, cell.y))) segments.push({ a: shrink(c10), b: shrink(c11) });
    if (!occupied.has(key(cell.x - 1, cell.y))) segments.push({ a: shrink(c00), b: shrink(c01) });
    if (!occupied.has(key(cell.x, cell.y + 1))) segments.push({ a: shrink(c01), b: shrink(c11) });
    if (!occupied.has(key(cell.x, cell.y - 1))) segments.push({ a: shrink(c00), b: shrink(c10) });
  }

  const strokeSegments = (color: Color, width: number): void => {
    if (segments.length === 0) return;
    g.lineWidth = width;
    g.strokeColor = color;
    for (const seg of segments) {
      g.moveTo(seg.a.x, seg.a.y);
      g.lineTo(seg.b.x, seg.b.y);
    }
    g.stroke();
  };
  if (haloWidth > 0) strokeSegments(hexColor(colorHex, 255), haloWidth);
  if (creamWidth > 0) strokeSegments(hexColor(creamColor, 255), creamWidth);

  return { left, right, bottom, top, width: right - left, height: top - bottom };
}

/** Bounding-box size of an item's footprint (full cells) without drawing anything. */
export function footprintSize(cam: IsoCamera, cells: readonly { x: number; y: number }[]): { width: number; height: number } {
  if (cells.length === 0) return { width: 0, height: 0 };
  let left = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.POSITIVE_INFINITY;
  let top = Number.NEGATIVE_INFINITY;
  for (const cell of cells) {
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const) {
      const p = isoBoardPoint(cam, cell.x + dx, cell.y + dy);
      left = Math.min(left, p.x);
      right = Math.max(right, p.x);
      bottom = Math.min(bottom, p.y);
      top = Math.max(top, p.y);
    }
  }
  return { width: right - left, height: top - bottom };
}

/** Continuous board coordinates (cells span [x, x+1] x [y, y+1]) for a projected point. */
function screenToBoard(cam: IsoCamera, p: IsoPoint): IsoPoint {
  const u = (p.x - cam.cx) / (cam.tw / 2);
  const v = (p.y - cam.cy) / (cam.th / 2) + 1;
  return { x: (u + v) / 2, y: (v - u) / 2 };
}

function pointInFootprint(cam: IsoCamera, cells: readonly { x: number; y: number }[], p: IsoPoint): boolean {
  const b = screenToBoard(cam, p);
  for (const cell of cells) {
    if (b.x >= cell.x - 0.02 && b.x <= cell.x + 1.02 && b.y >= cell.y - 0.02 && b.y <= cell.y + 1.02) return true;
  }
  return false;
}

/** Fraction (0..1) of a badge circle (centre + 8 rim samples) that lies inside the footprint. */
export function footprintCoverage(
  cam: IsoCamera,
  cells: readonly { x: number; y: number }[],
  center: IsoPoint,
  radius: number,
): number {
  let inside = 0;
  let total = 0;
  if (pointInFootprint(cam, cells, center)) inside++;
  total++;
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8;
    if (pointInFootprint(cam, cells, { x: center.x + Math.cos(a) * radius, y: center.y + Math.sin(a) * radius })) {
      inside++;
    }
    total++;
  }
  return inside / total;
}

/**
 * Pick a weight-badge centre that never overlaps the prop model (iconSize square around
 * iconCenter) and keeps as much of the badge circle inside the footprint as possible.
 * For 1-2 cell footprints some overhang outside the block is accepted.
 */
export function weightBadgeAnchor(
  cam: IsoCamera,
  cells: readonly { x: number; y: number }[],
  iconCenter: IsoPoint,
  iconSize: number,
  radius: number,
  avoid: ReadonlyArray<{ x: number; y: number; size: number }> = [],
  avoidBadges: ReadonlyArray<{ x: number; y: number; radius: number }> = [],
): IsoPoint {
  // Icon props are auto-framed to ~74% of their sprite frame, so the visible model only reaches
  // about 0.37 * iconSize from its centre. Use 0.38 for safety: the chip must never sit on the
  // model, and should also stay off neighbouring items' models (avoid list).
  const visibleHalf = iconSize * 0.38;
  const clearsModel = (p: IsoPoint, center: IsoPoint, half: number): boolean => {
    const qx = Math.max(center.x - half, Math.min(p.x, center.x + half));
    const qy = Math.max(center.y - half, Math.min(p.y, center.y + half));
    return Math.hypot(p.x - qx, p.y - qy) >= radius * 0.96;
  };
  const allowed = (p: IsoPoint): boolean => {
    if (!clearsModel(p, iconCenter, visibleHalf)) return false;
    for (const other of avoid) {
      if (!clearsModel(p, { x: other.x, y: other.y }, other.size * 0.38)) return false;
    }
    return true;
  };

  const candidates: IsoPoint[] = [];
  // 1) Radial candidates around the model (bottom-right first) — main option for 1-cell items.
  const dirs: ReadonlyArray<readonly [number, number]> = [
    [1, -1],
    [-1, -1],
    [1, 0],
    [-1, 0],
    [0, -1],
    [0, 1],
    [1, 1],
    [-1, 1],
  ];
  for (const [dx, dy] of dirs) {
    const len = Math.hypot(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    const tExit = visibleHalf / Math.max(Math.abs(ux), Math.abs(uy));
    for (let k = 0; k < 7; k++) {
      const t = tExit + radius * (1.05 + k * 0.22);
      candidates.push({ x: iconCenter.x + ux * t, y: iconCenter.y + uy * t });
    }
  }
  // 2) Every footprint cell centre — lets bars / U / L shapes park the chip in an end cell.
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const cell of cells) {
    const c = isoGridToScreen(cam, cell.x, cell.y);
    candidates.push(c);
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const) {
      const corner = isoBoardPoint(cam, cell.x + dx, cell.y + dy);
      minX = Math.min(minX, corner.x);
      maxX = Math.max(maxX, corner.x);
      minY = Math.min(minY, corner.y);
      maxY = Math.max(maxY, corner.y);
    }
  }
  // 3) Dense grid over the footprint bounds — covers big footprints (2x2, U, T) where the
  //    chip has to sit near a block corner to stay clear of the central model.
  const step = Math.max(6, radius * 0.55);
  if (Number.isFinite(minX)) {
    for (let y = minY; y <= maxY + 0.01; y += step) {
      for (let x = minX; x <= maxX + 0.01; x += step) {
        candidates.push({ x, y });
      }
    }
  }

  let best: IsoPoint = { x: iconCenter.x + visibleHalf + radius, y: iconCenter.y };
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const cand of candidates) {
    if (!allowed(cand)) continue;
    const coverage = footprintCoverage(cam, cells, cand, radius);
    const centerInside = footprintCoverage(cam, cells, cand, 0.001) > 0.5;
    const dist = Math.hypot(cand.x - iconCenter.x, cand.y - iconCenter.y);
    const tieBreak = (cand.y < iconCenter.y ? 1.2 : 0) + (cand.x > iconCenter.x ? 0.6 : 0);
    // Strongly prefer chips whose whole circle fits inside the footprint; only fall back to
    // edge / overhanging spots when no fully-inside spot is clear of the item model.
    const fullyInsideBonus = coverage >= 0.999 ? 180 : 0;
    // Chips already placed earlier are never moved; the newcomer's chip gives way instead.
    let badgeOverlaps = 0;
    for (const other of avoidBadges) {
      // +4 clears the 2.6px cream stroke and the soft drop shadow around each chip.
      if (Math.hypot(cand.x - other.x, cand.y - other.y) < radius + other.radius + 4) badgeOverlaps++;
    }
    const score =
      coverage * 100 +
      fullyInsideBonus +
      (centerInside ? 45 : 0) -
      dist * 0.02 +
      tieBreak -
      badgeOverlaps * 500;
    if (score > bestScore + 0.01) {
      bestScore = score;
      best = cand;
    }
  }
  return best;
}

/** Screen centroid of an item's cells (mean of cell centres). */
export function footprintCentroid(cam: IsoCamera, cells: readonly { x: number; y: number }[]): IsoPoint {
  if (cells.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const cell of cells) {
    const p = isoGridToScreen(cam, cell.x, cell.y);
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / cells.length, y: sy / cells.length };
}

/** Cell of an item nearest to the bottom of the screen, for the weight badge. */
export function footprintBottomPoint(
  cam: IsoCamera,
  cells: readonly { x: number; y: number }[],
): { x: number; y: number } {
  let best = cells[0] ?? { x: 0, y: 0 };
  let bestY = Number.NEGATIVE_INFINITY;
  let bestPoint = { x: 0, y: 0 };
  for (const cell of cells) {
    const p = isoGridToScreen(cam, cell.x, cell.y);
    if (p.y > bestY) {
      bestY = p.y;
      best = cell;
      bestPoint = p;
    }
  }
  void best;
  return bestPoint;
}

export function drawHighlightCells(
  g: Graphics,
  cam: IsoCamera,
  cells: readonly { x: number; y: number }[],
  colorHex: string,
  fillAlpha = 110,
): void {
  g.clear();
  for (const cell of cells) {
    drawCellFill(g, cam, cell.x, cell.y, colorHex, fillAlpha);
    drawCellOutline(g, cam, cell.x, cell.y, colorHex, 255, 5);
  }
}
