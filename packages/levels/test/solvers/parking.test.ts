import { describe, expect, it } from 'vitest';

import {
  applyParkingMove,
  cloneParkingVehicles,
  isParkingGoal,
  solveParking,
  validateParkingPuzzle,
  type ParkingPuzzle,
} from '../../src/solvers/parking';

function puzzle(overrides: Partial<ParkingPuzzle> = {}): ParkingPuzzle {
  return {
    board: { width: 6, height: 6 },
    vehicles: [
      { id: 'target', row: 2, col: 1, size: 2, orientation: 'horizontal', isTarget: true },
      { id: 'blocker', row: 1, col: 3, size: 3, orientation: 'vertical' },
    ],
    ...overrides,
  };
}

describe('parking solver', () => {
  it('finds the 2-move optimum and replays to the right exit', () => {
    const input = puzzle();
    const snapshot = cloneParkingVehicles(input.vehicles);
    const result = solveParking(input);

    expect(result.status).toBe('solved');
    if (result.status !== 'solved') return;
    expect(result.minSteps).toBe(2);
    expect(result.moves).toHaveLength(2);
    expect(result.hint).toEqual(result.moves[0]);
    expect(input.vehicles).toEqual(snapshot);

    const finalVehicles = result.moves.reduce(applyParkingMove, input.vehicles);
    expect(isParkingGoal(finalVehicles, input.board.width)).toBe(true);
  });

  it('solves the research baseline presets (adapted string ids)', () => {
    const beginner: ParkingPuzzle = {
      board: { width: 6, height: 6 },
      vehicles: [
        { id: 'goal', row: 2, col: 1, size: 2, orientation: 'horizontal', isTarget: true },
        { id: 'h1', row: 0, col: 0, size: 2, orientation: 'horizontal' },
        { id: 'v1', row: 1, col: 3, size: 3, orientation: 'vertical' },
        { id: 'h2', row: 3, col: 0, size: 2, orientation: 'horizontal' },
      ],
    };
    const intermediate: ParkingPuzzle = {
      board: { width: 6, height: 6 },
      vehicles: [
        { id: 'goal', row: 2, col: 0, size: 2, orientation: 'horizontal', isTarget: true },
        { id: 'v1', row: 0, col: 2, size: 2, orientation: 'vertical' },
        { id: 'v2', row: 3, col: 2, size: 2, orientation: 'vertical' },
        { id: 'h1', row: 0, col: 4, size: 2, orientation: 'horizontal' },
        { id: 'h2', row: 5, col: 0, size: 2, orientation: 'horizontal' },
        { id: 'v3', row: 1, col: 4, size: 3, orientation: 'vertical' },
        { id: 'h3', row: 4, col: 3, size: 2, orientation: 'horizontal' },
      ],
    };
    const advanced: ParkingPuzzle = {
      board: { width: 6, height: 6 },
      vehicles: [
        { id: 'goal', row: 2, col: 0, size: 2, orientation: 'horizontal', isTarget: true },
        { id: 'h1', row: 0, col: 0, size: 2, orientation: 'horizontal' },
        { id: 'h2', row: 0, col: 2, size: 3, orientation: 'horizontal' },
        { id: 'v1', row: 1, col: 5, size: 2, orientation: 'vertical' },
        { id: 'v2', row: 1, col: 2, size: 2, orientation: 'vertical' },
        { id: 'v3', row: 1, col: 3, size: 2, orientation: 'vertical' },
        { id: 'h3', row: 5, col: 0, size: 3, orientation: 'horizontal' },
        { id: 'h4', row: 4, col: 1, size: 2, orientation: 'horizontal' },
        { id: 'v4', row: 3, col: 5, size: 2, orientation: 'vertical' },
        { id: 'h5', row: 3, col: 2, size: 2, orientation: 'horizontal' },
      ],
    };

    for (const preset of [beginner, intermediate, advanced]) {
      const result = solveParking(preset);
      expect(result.status).toBe('solved');
      if (result.status !== 'solved') continue;
      expect(result.minSteps).toBe(result.moves.length);
      const finalVehicles = result.moves.reduce(applyParkingMove, preset.vehicles);
      expect(isParkingGoal(finalVehicles, 6)).toBe(true);
    }
  });

  it('supports 7x7 boards, 3-cell vehicles, and blocked cells', () => {
    const custom: ParkingPuzzle = {
      board: { width: 7, height: 7, blocked: [{ x: 6, y: 0 }, { x: 0, y: 6 }] },
      vehicles: [
        { id: 'target', row: 3, col: 1, size: 2, orientation: 'horizontal', isTarget: true },
        { id: 'van', row: 2, col: 4, size: 2, orientation: 'vertical' },
        { id: 'long', row: 5, col: 0, size: 3, orientation: 'horizontal' },
      ],
    };
    const result = solveParking(custom);
    expect(result.status).toBe('solved');
    if (result.status !== 'solved') return;
    expect(result.minSteps).toBeLessThanOrEqual(4);
    const finalVehicles = result.moves.reduce(applyParkingMove, custom.vehicles);
    expect(isParkingGoal(finalVehicles, 7)).toBe(true);
  });

  it('detects unsolvable puzzles (target permanently blocked)', () => {
    const unsolvable: ParkingPuzzle = {
      board: { width: 6, height: 6 },
      vehicles: [
        { id: 'target', row: 2, col: 0, size: 2, orientation: 'horizontal', isTarget: true },
        { id: 'wall', row: 0, col: 3, size: 6, orientation: 'vertical' },
      ],
    };
    const result = solveParking(unsolvable);
    expect(result.status).toBe('unsolvable');
  });

  it('solves an already-open exit in zero moves', () => {
    const open: ParkingPuzzle = {
      board: { width: 6, height: 6 },
      vehicles: [
        { id: 'target', row: 2, col: 4, size: 2, orientation: 'horizontal', isTarget: true },
      ],
    };
    const result = solveParking(open);
    expect(result.status).toBe('solved');
    if (result.status !== 'solved') return;
    expect(result.minSteps).toBe(0);
    expect(result.hint).toBeNull();
  });

  it('reports limit_exceeded instead of hanging on a tiny state cap', () => {
    const result = solveParking(puzzle(), { maxStates: 2 });
    expect(result.status).toBe('limit_exceeded');
    if (result.status === 'limit_exceeded') expect(result.limit).toBe(2);
  });

  it('validates layout errors', () => {
    const issues = validateParkingPuzzle({
      board: { width: 4, height: 4, blocked: [{ x: 0, y: 0 }] },
      vehicles: [
        { id: 't', row: 0, col: 1, size: 2, orientation: 'vertical', isTarget: true },
        { id: 'o', row: 0, col: 0, size: 2, orientation: 'horizontal' },
      ],
    });
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.stringContaining('must be horizontal'),
        expect.stringContaining('overlaps blocked cell'),
        expect.stringContaining('overlaps vehicle'),
      ]),
    );
    expect(() => solveParking({
      board: { width: 4, height: 4 },
      vehicles: [],
    })).toThrow(/Invalid parking puzzle/);
  });
});
