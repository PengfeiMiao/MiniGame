import { describe, expect, it } from 'vitest';

import {
  solveArrow,
  validateArrowPuzzle,
  type ArrowPuzzle,
} from '../../src/solvers/arrow';

describe('arrow solver', () => {
  it('clears a single unobstructed arrow in one click', () => {
    const puzzle: ArrowPuzzle = {
      width: 4,
      height: 4,
      arrows: [{ id: 'a1', cells: [{ x: 0, y: 1 }, { x: 1, y: 1 }] }],
    };
    const result = solveArrow(puzzle);
    expect(result.status).toBe('solved');
    if (result.status !== 'solved') return;
    expect(result.minClicks).toBe(1);
    expect(result.hint).toEqual({ arrowId: 'a1' });
    expect(result.steps).toEqual([
      { clickedArrowId: 'a1', removedArrowIds: ['a1'] },
    ]);
  });

  it('requires clearing the blocker first without chain', () => {
    const puzzle: ArrowPuzzle = {
      width: 5,
      height: 1,
      arrows: [
        { id: 'back', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }], dir: 'right' },
        { id: 'front', cells: [{ x: 2, y: 0 }, { x: 3, y: 0 }], dir: 'right' },
      ],
    };
    const result = solveArrow(puzzle);
    expect(result.status).toBe('solved');
    if (result.status !== 'solved') return;
    expect(result.minClicks).toBe(2);
    expect(result.steps[0]!.clickedArrowId).toBe('front');
    expect(result.steps[0]!.removedArrowIds).toEqual(['front']);
    expect(result.steps[1]!.removedArrowIds).toEqual(['back']);
  });

  it('same-direction chain clears front and behind arrows in one click', () => {
    const puzzle: ArrowPuzzle = {
      width: 5,
      height: 1,
      chain: true,
      arrows: [
        { id: 'back', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }], dir: 'right' },
        { id: 'front', cells: [{ x: 2, y: 0 }, { x: 3, y: 0 }], dir: 'right' },
      ],
    };
    const result = solveArrow(puzzle);
    expect(result.status).toBe('solved');
    if (result.status !== 'solved') return;
    expect(result.minClicks).toBe(1);
    expect(result.steps).toEqual([
      { clickedArrowId: 'front', removedArrowIds: ['front', 'back'] },
    ]);
  });

  it('does not chain arrows with a different direction on the same line', () => {
    const puzzle: ArrowPuzzle = {
      width: 4,
      height: 1,
      chain: true,
      arrows: [
        { id: 'frontRight', cells: [{ x: 2, y: 0 }, { x: 3, y: 0 }], dir: 'right' },
        { id: 'backLeft', cells: [{ x: 1, y: 0 }, { x: 0, y: 0 }], dir: 'left' },
      ],
    };
    const result = solveArrow(puzzle);
    expect(result.status).toBe('solved');
    if (result.status !== 'solved') return;
    expect(result.minClicks).toBe(2);
    expect(result.steps[0]!.removedArrowIds).toEqual(['frontRight']);
    expect(result.steps[1]!.removedArrowIds).toEqual(['backLeft']);
  });

  it('stops the chain when a blocker of another direction remains between arrows', () => {
    const puzzle: ArrowPuzzle = {
      width: 6,
      height: 3,
      chain: true,
      arrows: [
        { id: 'back', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }], dir: 'right' },
        { id: 'blocker', cells: [{ x: 2, y: 0 }, { x: 2, y: 1 }], dir: 'down' },
        { id: 'front', cells: [{ x: 3, y: 0 }, { x: 4, y: 0 }], dir: 'right' },
      ],
    };
    const result = solveArrow(puzzle);
    expect(result.status).toBe('solved');
    if (result.status !== 'solved') return;
    // Clearing the blocker first (1 click) lets front clear back with a chain (1 click).
    expect(result.minClicks).toBe(2);
    expect(result.steps[0]).toEqual({ clickedArrowId: 'blocker', removedArrowIds: ['blocker'] });
    expect(result.steps[1]).toEqual({ clickedArrowId: 'front', removedArrowIds: ['front', 'back'] });
  });

  it('cannot chain past a blocked cell on the line', () => {
    const puzzle: ArrowPuzzle = {
      width: 6,
      height: 1,
      chain: true,
      blocked: [{ x: 2, y: 0 }],
      arrows: [
        { id: 'back', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }], dir: 'right' },
        { id: 'front', cells: [{ x: 3, y: 0 }, { x: 4, y: 0 }], dir: 'right' },
      ],
    };
    // front can leave, but back is permanently blocked by the wall.
    expect(solveArrow(puzzle).status).toBe('unsolvable');
  });

  it('returns unsolvable for an arrow blocked by a wall and an empty board in zero clicks', () => {
    const blocked: ArrowPuzzle = {
      width: 3,
      height: 3,
      blocked: [{ x: 2, y: 1 }],
      arrows: [{ id: 'stuck', cells: [{ x: 0, y: 1 }, { x: 1, y: 1 }], dir: 'right' }],
    };
    const result = solveArrow(blocked);
    expect(result.status).toBe('unsolvable');

    const empty = solveArrow({ width: 3, height: 3, arrows: [] });
    expect(empty.status).toBe('solved');
    if (empty.status === 'solved') {
      expect(empty.minClicks).toBe(0);
      expect(empty.hint).toBeNull();
    }
  });

  it('respects the state cap', () => {
    const puzzle: ArrowPuzzle = {
      width: 5,
      height: 1,
      arrows: [
        { id: 'back', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }], dir: 'right' },
        { id: 'front', cells: [{ x: 2, y: 0 }, { x: 3, y: 0 }], dir: 'right' },
      ],
    };
    const result = solveArrow(puzzle, { maxStates: 1 });
    expect(result.status).toBe('limit_exceeded');
  });

  it('validates overlaps, bounds, and arrow shapes', () => {
    const issues = validateArrowPuzzle({
      width: 3,
      height: 3,
      arrows: [
        { id: 'single', cells: [{ x: 0, y: 0 }] },
        { id: 'badDir', cells: [{ x: 0, y: 1 }, { x: 1, y: 1 }], dir: 'up' },
        { id: 'overlap', cells: [{ x: 1, y: 1 }, { x: 2, y: 1 }], dir: 'right' },
        { id: 'gap', cells: [{ x: 0, y: 2 }, { x: 2, y: 2 }], dir: 'right' },
      ],
    });
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.stringContaining('must declare dir'),
        expect.stringContaining('does not match'),
        expect.stringContaining('overlaps another object'),
        expect.stringContaining('contiguous'),
      ]),
    );
  });
});
