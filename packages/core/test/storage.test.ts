import { describe, expect, it } from 'vitest';

import {
  StorageGame,
  validateStorageLevelConfig,
  type StorageLevelConfig,
} from '../src/index';

function baseConfig(overrides: Partial<StorageLevelConfig> = {}): StorageLevelConfig {
  return {
    board: { width: 3, height: 2 },
    items: [
      { id: 'bar', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }] },
      { id: 'dot', cells: [{ x: 0, y: 0 }] },
    ],
    ...overrides,
  };
}

describe('StorageGame', () => {
  it('places, rotates, and wins with legal scoring', () => {
    const game = new StorageGame(baseConfig());
    expect(game.getTrayItemIds()).toEqual(['bar', 'dot']);

    const first = game.place('bar', 0, 0, 90);
    expect(first.ok).toBe(true);
    expect(first.events[0]).toEqual({
      type: 'placed',
      itemId: 'bar',
      cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
    });
    expect(game.getState().moves).toBe(1);

    const badDot = game.place('dot', 0, 0, 0);
    expect(badDot).toMatchObject({ ok: false, reason: 'overlap' });
    expect(game.getState().moves).toBe(1);

    const win = game.place('dot', 2, 1, 0);
    expect(win.ok).toBe(true);
    expect(win.events).toContainEqual({ type: 'won' });
    expect(game.getState().status).toBe('won');
    expect(game.getState().moves).toBe(2);
    // No balance rule on this config: a clean (no-undo) clear earns 3 stars.
    expect(game.getStars()).toBe(3);
    expect(game.getHint()).toBeNull();
    expect(game.place('dot', 0, 0, 0)).toMatchObject({ ok: false, reason: 'game_not_playing' });
  });

  it('rejects out-of-bounds, blocked cells, overlap, disabled rotation, and unknown items', () => {
    const game = new StorageGame(
      baseConfig({
        board: { width: 2, height: 2, blocked: [{ x: 1, y: 1 }] },
        allowRotation: false,
      }),
    );
    expect(game.place('bar', 0, 0, 90)).toMatchObject({ ok: false, reason: 'rotation_disabled' });
    expect(game.place('dot', 1, 1, 0)).toMatchObject({ ok: false, reason: 'blocked_cell' });
    expect(game.place('dot', 2, 0, 0)).toMatchObject({ ok: false, reason: 'out_of_bounds' });
    expect(game.place('nope', 0, 0, 0)).toMatchObject({ ok: false, reason: 'unknown_item' });
    expect(game.place('bar', 0, 0, 0).ok).toBe(true);
    expect(game.place('dot', 0, 0, 0)).toMatchObject({ ok: false, reason: 'overlap' });
    expect(game.getState().placements['bar']).toBeDefined();
  });

  it('retrieves and rotates placed items, and rejects invalid rotations', () => {
    const game = new StorageGame(
      baseConfig({
        board: { width: 3, height: 3 },
        items: [
          { id: 'L', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }] },
          { id: 'dot', cells: [{ x: 0, y: 0 }] },
        ],
      }),
    );
    expect(game.rotatePlaced('L')).toMatchObject({ ok: false, reason: 'not_placed' });
    expect(game.place('L', 0, 0, 0).ok).toBe(true);
    const rotated = game.rotatePlaced('L');
    expect(rotated.ok).toBe(true);
    expect(game.getPlacement('L')?.rotation).toBe(90);
    expect(game.retrieve('L').ok).toBe(true);
    expect(game.getPlacement('L')).toBeNull();
    expect(game.getTrayItemIds()).toEqual(['L', 'dot']);
  });

  it('moves placed items in one operation, ignores same-spot drops, and rejects invalid destinations', () => {
    const game = new StorageGame(
      baseConfig({
        board: { width: 5, height: 5 },
        items: [
          { id: 'L', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }] },
          { id: 'dot', cells: [{ x: 0, y: 0 }] },
          { id: 'spare', cells: [{ x: 0, y: 0 }] },
        ],
      }),
    );
    expect(game.move('L', 1, 1, 0)).toMatchObject({ ok: false, reason: 'not_placed' });
    expect(game.place('L', 0, 0, 0).ok).toBe(true);
    expect(game.place('dot', 3, 3, 0).ok).toBe(true);
    expect(game.getState().moves).toBe(2);

    // Same spot: accepted as a no-op, no move counted.
    const same = game.move('L', 0, 0, 0);
    expect(same).toEqual({ ok: true, events: [] });
    expect(game.getState().moves).toBe(2);

    // Valid move: one move, one history entry, moved event.
    const moved = game.move('L', 1, 1, 0);
    expect(moved.ok).toBe(true);
    expect(moved.events[0]).toMatchObject({ type: 'moved', itemId: 'L' });
    expect(game.getPlacement('L')).toMatchObject({ x: 1, y: 1, rotation: 0 });
    expect(game.getState().moves).toBe(3);

    // Overlap with another placed item / out of bounds: rejected, placement unchanged.
    expect(game.move('L', 3, 3, 0)).toMatchObject({ ok: false, reason: 'overlap' });
    expect(game.move('L', 4, 4, 0)).toMatchObject({ ok: false, reason: 'out_of_bounds' });
    expect(game.getPlacement('L')).toMatchObject({ x: 1, y: 1 });

    // Undo restores the previous spot and move count in one step.
    expect(game.undo()).toBe(true);
    expect(game.getPlacement('L')).toMatchObject({ x: 0, y: 0 });
    expect(game.getState().moves).toBe(2);
  });

  it('counts moves toward the challenge move limit and fails when exhausted', () => {
    const game = new StorageGame(
      baseConfig({
        board: { width: 5, height: 5 },
        moveLimit: 3,
        items: [
          { id: 'L', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }] },
          { id: 'dot', cells: [{ x: 0, y: 0 }] },
          { id: 'spare', cells: [{ x: 0, y: 0 }] },
        ],
      }),
    );
    expect(game.place('L', 0, 0, 0).ok).toBe(true);
    expect(game.place('dot', 3, 3, 0).ok).toBe(true);
    const moved = game.move('L', 1, 1, 0);
    expect(moved.ok).toBe(true);
    expect(moved.events.some((event) => event.type === 'failed')).toBe(true);
    expect(game.getState().status).toBe('failed');
    expect(game.getState().failureReason).toBe('move_limit');
  });

  it('undoes and restarts with full snapshot restore and undo count tracking', () => {
    const game = new StorageGame(baseConfig());
    const initial = game.getState();
    game.place('bar', 0, 0, 90);
    game.retrieve('bar');
    game.place('dot', 2, 1, 0);
    expect(game.getState().moves).toBe(2);

    expect(game.undo()).toBe(true);
    expect(game.getState().placements).toEqual({});
    expect(game.getState().moves).toBe(1);
    expect(game.getState().undoCount).toBe(1);
    expect(game.undo()).toBe(true);
    expect(game.getState().placements['bar']).toBeDefined();
    expect(game.undo()).toBe(true);
    const restored = game.getState();
    expect(restored.placements).toEqual(initial.placements);
    expect(restored.moves).toBe(initial.moves);
    expect(restored.undoCount).toBe(3);
    expect(game.undo()).toBe(false);

    game.restart();
    expect(game.getState()).toEqual(initial);
  });

  it('awards 3 stars only when balanced and without undo', () => {
    const config: StorageLevelConfig = {
      board: { width: 2, height: 1 },
      items: [
        { id: 'heavy', cells: [{ x: 0, y: 0 }], weight: 5 },
        { id: 'light', cells: [{ x: 0, y: 0 }], weight: 1 },
      ],
      balance: { enabled: true, toleranceRatio: 0.35 },
    };
    const game = new StorageGame(config);
    game.place('heavy', 0, 0, 0);
    game.place('light', 1, 0, 0);
    expect(game.getCenterOfMass().x).toBeCloseTo(2 / 3, 5);
    expect(game.isBalanced()).toBe(true);
    expect(game.getStars()).toBe(3);

    const undone = new StorageGame(config);
    undone.place('heavy', 0, 0, 0);
    undone.place('light', 1, 0, 0);
    undone.undo();
    undone.place('light', 1, 0, 0);
    expect(undone.getState().undoCount).toBe(1);
    expect(undone.getStars()).toBe(1);

    const unbalanced = new StorageGame({
      ...config,
      balance: { enabled: true, toleranceRatio: 0.05 },
    });
    unbalanced.place('heavy', 0, 0, 0);
    unbalanced.place('light', 1, 0, 0);
    expect(unbalanced.isBalanced()).toBe(false);
    expect(unbalanced.getStars()).toBe(2);
  });

  it('fails at the challenge move limit when not all items are placed', () => {
    const game = new StorageGame({
      board: { width: 2, height: 1 },
      items: [
        { id: 'a', cells: [{ x: 0, y: 0 }] },
        { id: 'b', cells: [{ x: 0, y: 0 }] },
      ],
      moveLimit: 1,
    });
    const result = game.place('a', 0, 0, 0);
    expect(result.ok).toBe(true);
    expect(result.events).toContainEqual({ type: 'failed', reason: 'move_limit' });
    expect(game.getState().status).toBe('failed');
    expect(game.getState().failureReason).toBe('move_limit');
    expect(game.getStars()).toBe(0);
    expect(game.retrieve('a')).toMatchObject({ ok: false, reason: 'game_not_playing' });

    const wonAtLimit = new StorageGame({
      board: { width: 1, height: 1 },
      items: [{ id: 'only', cells: [{ x: 0, y: 0 }] }],
      moveLimit: 1,
    });
    wonAtLimit.place('only', 0, 0, 0);
    expect(wonAtLimit.getState().status).toBe('won');
  });

  it('returns solver-backed hints that can lead to a win', () => {
    const game = new StorageGame({
      board: { width: 4, height: 2, blocked: [{ x: 3, y: 1 }] },
      items: [
        { id: 'L', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }] },
        { id: 'bar', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }] },
        { id: 'dot', cells: [{ x: 0, y: 0 }] },
      ],
    });
    let steps = 0;
    while (game.getState().status === 'playing' && steps < 10) {
      const hint = game.getHint();
      expect(hint).not.toBeNull();
      if (!hint) break;
      expect(game.place(hint.itemId, hint.x, hint.y, hint.rotation).ok).toBe(true);
      steps++;
    }
    expect(game.getState().status).toBe('won');
    expect(steps).toBe(3);
  });

  it('validates level config issues', () => {
    const issues = validateStorageLevelConfig({
      board: { width: 2, height: 2, blocked: [{ x: 2, y: 0 }] },
      items: [
        { id: 'big', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }] },
        { id: 'big', cells: [{ x: 0, y: 0 }], weight: 9 },
      ],
      balance: { toleranceRatio: 1.5 },
      moveLimit: 0,
    });
    expect(issues.map((issue) => issue.path)).toEqual(
      expect.arrayContaining([
        'board.blocked[0]',
        'items[0].cells',
        'items[1].id',
        'items[1].weight',
        'balance.toleranceRatio',
        'moveLimit',
      ]),
    );
    expect(() => new StorageGame({ board: { width: 0, height: 2 }, items: [] })).toThrow(/Invalid storage level config/);
  });
});
