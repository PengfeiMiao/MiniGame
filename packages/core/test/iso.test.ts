import { describe, expect, it } from 'vitest';

import {
  ISO_TH_RATIO,
  createIsoCamera,
  isoBoardBounds,
  isoBoardCamera,
  isoBoardPoint,
  isoGridFromScreen,
  isoGridToScreen,
  isoLayoutShape,
  isoPickCell,
} from '../src/index';

describe('isometric math (60° elevation, 45° azimuth)', () => {
  it('uses TH/TW = sin(60°) ≈ 0.866 instead of 2:1 0.5', () => {
    expect(ISO_TH_RATIO).toBeCloseTo(0.8660254, 6);
    const cam = createIsoCamera(0, 0, 100);
    expect(cam.th).toBeCloseTo(86.60254, 4);
    expect(cam.th / cam.tw).toBeCloseTo(0.8660254, 6);
  });

  it('round-trips integer cells -8..20 through screen and back', () => {
    for (const tw of [40, 63.75, 100]) {
      const cam = createIsoCamera(360, 400, tw);
      for (let col = -8; col <= 20; col++) {
        for (let row = -8; row <= 20; row++) {
          const p = isoGridToScreen(cam, col, row);
          const picked = isoPickCell(cam, p.x, p.y);
          expect(picked).toEqual({ col, row });
          const back = isoGridFromScreen(cam, p.x, p.y);
          expect(back.col).toBeCloseTo(col, 9);
          expect(back.row).toBeCloseTo(row, 9);
        }
      }
    }
  });

  it('supports fractional grid coordinates for drag snapping', () => {
    const cam = createIsoCamera(0, 0, 80);
    const p = isoGridToScreen(cam, 2.5, 1.25);
    const g = isoGridFromScreen(cam, p.x, p.y);
    expect(g.col).toBeCloseTo(2.5, 9);
    expect(g.row).toBeCloseTo(1.25, 9);
    expect(isoPickCell(cam, p.x, p.y)).toEqual({ col: 3, row: 1 });
  });

  it('centers boards and keeps all four corners inside the requested box', () => {
    for (const size of [6, 7, 8]) {
      const cam = isoBoardCamera(size, size, 510, 510, 12, -34);
      const bounds = isoBoardBounds(cam, size, size);
      expect((bounds.left + bounds.right) / 2).toBeCloseTo(12, 6);
      expect((bounds.bottom + bounds.top) / 2).toBeCloseTo(-34, 6);
      expect(bounds.width).toBeLessThanOrEqual(510 + 1e-6);
      expect(bounds.height).toBeLessThanOrEqual(510 + 1e-6);
      expect(bounds.width).toBeCloseTo(size * cam.tw, 6);
      expect(bounds.height).toBeCloseTo(size * cam.th, 6);
      for (const [col, row] of [
        [0, 0],
        [size - 1, 0],
        [0, size - 1],
        [size - 1, size - 1],
      ] as const) {
        const p = isoGridToScreen(cam, col, row);
        expect(p.x).toBeGreaterThanOrEqual(bounds.left - cam.tw / 2 - 1e-6);
        expect(p.x).toBeLessThanOrEqual(bounds.right + cam.tw / 2 + 1e-6);
        expect(p.y).toBeGreaterThanOrEqual(bounds.bottom - 1e-6);
        expect(p.y).toBeLessThanOrEqual(bounds.top + 1e-6);
        const picked = isoPickCell(cam, p.x, p.y);
        expect(picked).toEqual({ col, row });
      }
    }
  });

  it('handles rectangular boards and the height offset z', () => {
    const cam = isoBoardCamera(6, 8, 520, 520, 0, 0);
    const bounds = isoBoardBounds(cam, 6, 8);
    expect((bounds.left + bounds.right) / 2).toBeCloseTo(0, 6);
    expect((bounds.bottom + bounds.top) / 2).toBeCloseTo(0, 6);
    expect(bounds.width).toBeCloseTo(7 * cam.tw, 6);
    expect(bounds.height).toBeCloseTo(7 * cam.th, 6);
    const ground = isoGridToScreen(cam, 2, 3);
    const lifted = isoGridToScreen(cam, 2, 3, 2);
    expect(lifted.x).toBeCloseTo(ground.x, 9);
    expect(lifted.y).toBeCloseTo(ground.y - 2 * cam.zs, 9);
  });

  it('maps continuous board coordinates so cell centers match (x+0.5, y+0.5)', () => {
    const cam = createIsoCamera(100, 200, 64);
    for (const [col, row] of [
      [0, 0],
      [3, 2],
      [7, 7],
    ] as const) {
      const discrete = isoGridToScreen(cam, col, row);
      const continuous = isoBoardPoint(cam, col + 0.5, row + 0.5);
      expect(continuous.x).toBeCloseTo(discrete.x, 9);
      expect(continuous.y).toBeCloseTo(discrete.y, 9);
    }
    const corner = isoBoardPoint(cam, 0, 0);
    expect(corner.x).toBeCloseTo(cam.cx, 9);
    expect(corner.y).toBeCloseTo(cam.cy - cam.th / 2, 9);
  });

  it('centers shape layouts for tray rendering and returns bounds', () => {
    const shape = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: 2 },
    ];
    const layout = isoLayoutShape(shape, 42, 300, -200);
    expect(layout.cells).toHaveLength(5);
    expect((layout.bounds.left + layout.bounds.right) / 2).toBeCloseTo(300, 6);
    expect((layout.bounds.bottom + layout.bounds.top) / 2).toBeCloseTo(-200, 6);
    // L pentomino spans col-row from -2..2 (width 3·TW) and col+row from 0..2
    // (height 2·TH), because the shape is not a full 3×3 rectangle.
    expect(layout.bounds.width).toBeCloseTo(3 * 42, 6);
    expect(layout.bounds.height).toBeCloseTo(2 * 42 * ISO_TH_RATIO, 6);
    // Every projected cell center lies within the returned bounds.
    for (const p of layout.cells) {
      expect(p.x).toBeGreaterThanOrEqual(layout.bounds.left);
      expect(p.x).toBeLessThanOrEqual(layout.bounds.right);
      expect(p.y).toBeGreaterThanOrEqual(layout.bounds.bottom);
      expect(p.y).toBeLessThanOrEqual(layout.bounds.top);
    }
  });
});
