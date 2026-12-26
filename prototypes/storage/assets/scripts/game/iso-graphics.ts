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

function strokeDashedPolygon(g: Graphics, points: readonly IsoPoint[], color: Color, lineWidth: number, dash: number, gap: number): void {
  g.lineWidth = lineWidth;
  g.strokeColor = color;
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
      g.moveTo(a.x + ux * traveled, a.y + uy * traveled);
      g.lineTo(a.x + ux * end, a.y + uy * end);
      g.stroke();
      traveled = end + gap;
    }
  }
}

/**
 * Balance band in continuous board coordinates (cell centers at x+0.5, y+0.5):
 * |cx - W/2| <= tol*W and |cy - H/2| <= tol*H → a parallelogram in iso view.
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
  fillPolygon(g, polygon, hexColor('#FFD24A', 62));
  strokeDashedPolygon(g, polygon, hexColor('#FFD24A', 250), 5, 14, 8);
  // Center crosshair marker (balance target).
  const center = isoBoardPoint(cam, cols / 2, rows / 2);
  g.lineWidth = 4;
  g.strokeColor = hexColor('#FFD24A', 245);
  g.moveTo(center.x - 14, center.y);
  g.lineTo(center.x + 14, center.y);
  g.moveTo(center.x, center.y - 14);
  g.lineTo(center.x, center.y + 14);
  g.stroke();
  g.lineWidth = 4;
  g.strokeColor = hexColor('#FFD24A', 235);
  g.circle(center.x, center.y, 11);
  g.stroke();
}

/** Gold ball + crosshair for current weighted center of mass. */
export function drawBalanceMarker(g: Graphics, x: number, y: number, balanced: boolean, active: boolean): void {
  g.clear();
  if (!active) return;
  const main = balanced ? '#F5B83D' : '#E05252';
  g.lineWidth = 4;
  g.strokeColor = hexColor(main, 235);
  g.moveTo(x - 22, y);
  g.lineTo(x + 22, y);
  g.moveTo(x, y - 22);
  g.lineTo(x, y + 22);
  g.stroke();
  g.fillColor = hexColor(main, 255);
  g.circle(x, y, 11);
  g.fill();
  g.lineWidth = 4;
  g.strokeColor = hexColor('#1B2333', 255);
  g.circle(x, y, 11);
  g.stroke();
  g.fillColor = hexColor('#FFF8EC', 255);
  g.circle(x - 3, y + 3, 3);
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
