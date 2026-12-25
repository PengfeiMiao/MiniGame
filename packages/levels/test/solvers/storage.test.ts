import { describe, expect, it } from 'vitest';

import {
  solveStorage,
  validateStoragePuzzle,
  type StoragePuzzle,
} from '../../src/solvers/storage';

function assertPlacementValid(puzzle: StoragePuzzle, placements: { cells: { x: number; y: number }[] }[]): void {
  const occupied = new Set<string>();
  for (const cell of puzzle.board.blocked ?? []) occupied.add(`${cell.x},${cell.y}`);
  for (const placement of placements) {
    for (const cell of placement.cells) {
      expect(cell.x).toBeGreaterThanOrEqual(0);
      expect(cell.x).toBeLessThan(puzzle.board.width);
      expect(cell.y).toBeGreaterThanOrEqual(0);
      expect(cell.y).toBeLessThan(puzzle.board.height);
      const key = `${cell.x},${cell.y}`;
      expect(occupied.has(key)).toBe(false);
      occupied.add(key);
    }
  }
}

describe('storage solver', () => {
  it('packs every item and allows empty cells and blocked cells', () => {
    const puzzle: StoragePuzzle = {
      board: { width: 3, height: 3, blocked: [{ x: 2, y: 2 }] },
      items: [
        { id: 'bar', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }] },
        { id: 'single', cells: [{ x: 0, y: 0 }] },
      ],
    };
    const result = solveStorage(puzzle);
    expect(result.status).toBe('solved');
    if (result.status !== 'solved') return;
    expect(result.solution.placements).toHaveLength(2);
    assertPlacementValid(puzzle, result.solution.placements);
  });

  it('rotates vertical items when only a horizontal fit exists', () => {
    const puzzle: StoragePuzzle = {
      board: { width: 2, height: 1 },
      items: [{ id: 'bar', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }] }],
    };
    const result = solveStorage(puzzle);
    expect(result.status).toBe('solved');
    if (result.status !== 'solved') return;
    expect(result.solution.placements[0]!.rotation).toBe(90);
    expect(result.solution.placements[0]!.cells).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }]);
  });

  it('handles L/T/U shapes across a tighter 8x8 board', () => {
    const puzzle: StoragePuzzle = {
      board: { width: 8, height: 8, blocked: [{ x: 7, y: 7 }, { x: 0, y: 7 }] },
      items: [
        { id: 'L', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }, { x: 2, y: 2 }] },
        { id: 'T', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }] },
        { id: 'U', cells: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }] },
        { id: 'sq', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }] },
        { id: 'bar3', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }] },
        { id: 'dom', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }] },
        { id: 'mono', cells: [{ x: 0, y: 0 }] },
      ],
    };
    const result = solveStorage(puzzle);
    expect(result.status).toBe('solved');
    if (result.status !== 'solved') return;
    assertPlacementValid(puzzle, result.solution.placements);
    expect(result.solution.nodes).toBeLessThan(500_000);
  });

  it('enforces the balance band when requested (3-star check)', () => {
    const puzzle: StoragePuzzle = {
      board: { width: 2, height: 1 },
      items: [
        { id: 'heavy', cells: [{ x: 0, y: 0 }], weight: 5 },
        { id: 'light', cells: [{ x: 0, y: 0 }], weight: 1 },
      ],
    };
    // Both orders place heavy/light at opposite ends; center is 2/3 or 4/3.
    // Tight ±10% band around center 1.0 rejects both.
    const tight = solveStorage(puzzle, { balanceToleranceRatio: 0.1 });
    expect(tight.status).toBe('unsolvable');

    // Loose ±35% band: |0.667 - 1| = 0.333 <= 0.35*2? 0.35*width=0.7, accept.
    const loose = solveStorage(puzzle, { balanceToleranceRatio: 0.35 });
    expect(loose.status).toBe('solved');
    if (loose.status !== 'solved') return;
    expect(loose.solution.balanced).toBe(true);
    expect(loose.solution.centerOfMass.x).toBeCloseTo(2 / 3, 5);
  });

  it('returns unsolvable when valid pieces cannot be arranged together', () => {
    const puzzle: StoragePuzzle = {
      board: { width: 3, height: 1, blocked: [{ x: 1, y: 0 }] },
      items: [{ id: 'bar', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }] }],
    };
    const result = solveStorage(puzzle);
    expect(result.status).toBe('unsolvable');
  });

  it('validates duplicate ids/cells, weights, and total area', () => {
    const issues = validateStoragePuzzle({
      board: { width: 2, height: 2, blocked: [{ x: 0, y: 0 }] },
      items: [
        { id: 'a', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }] },
        { id: 'a', cells: [{ x: 0, y: 0 }], weight: 0 },
      ],
    });
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.stringContaining('duplicate item id'),
        expect.stringContaining('need 4 cells'),
        expect.stringContaining('weight must be'),
      ]),
    );
  });

  it('capped search reports limit_exceeded', () => {
    const puzzle: StoragePuzzle = {
      board: { width: 4, height: 4 },
      items: [
        { id: 'a', cells: [{ x: 0, y: 0 }] },
        { id: 'b', cells: [{ x: 0, y: 0 }] },
        { id: 'c', cells: [{ x: 0, y: 0 }] },
      ],
    };
    const result = solveStorage(puzzle, { maxNodes: 1 });
    expect(result.status).toBe('limit_exceeded');
  });
});
