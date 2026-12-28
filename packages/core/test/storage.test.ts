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

  it('starts, keeps and cancels the imbalance countdown around balance changes', () => {
    const config: StorageLevelConfig = {
      board: { width: 5, height: 1 },
      items: [
        { id: 'heavy', cells: [{ x: 0, y: 0 }], weight: 5 },
        { id: 'light', cells: [{ x: 0, y: 0 }], weight: 1 },
        { id: 'spare', cells: [{ x: 0, y: 0 }], weight: 1 },
      ],
      balance: { enabled: true, toleranceRatio: 0.1 },
    };
    const game = new StorageGame(config);
    expect(game.getImbalanceRemaining()).toBeNull();
    expect(game.tick(1)).toMatchObject({ ok: false, reason: 'no_countdown' });

    // Heavy at cell 1: COM 1.5 vs centre 2.5 outside ±0.5 → tilts left and can slide to cell 0.
    const first = game.place('heavy', 1, 0, 0);
    expect(first.ok).toBe(true);
    expect(first.events).toContainEqual({ type: 'imbalance_started', seconds: 3 });
    expect(game.getImbalanceRemaining()).toBe(3);

    // A tick that does not expire returns ok but emits no events.
    const partial = game.tick(2);
    expect(partial).toEqual({ ok: true, events: [] });
    expect(game.getImbalanceRemaining()).toBeCloseTo(1, 5);

    // Placing another item while still unbalanced keeps the countdown running (no reset).
    const second = game.place('light', 3, 0, 0);
    expect(second.ok).toBe(true);
    expect(second.events.some((event) => event.type === 'imbalance_started')).toBe(false);
    expect(game.getImbalanceRemaining()).toBeCloseTo(1, 5);

    // Moving back into the gold band cancels the countdown immediately.
    const balanced = game.move('heavy', 2, 0, 0);
    expect(balanced.ok).toBe(true);
    expect(balanced.events).toContainEqual({ type: 'imbalance_cancelled' });
    expect(game.getImbalanceRemaining()).toBeNull();
    expect(game.isBalanced()).toBe(true);
    expect(game.tick(5)).toMatchObject({ ok: false, reason: 'no_countdown' });

    // Retrieving the only placed item also cancels an active countdown.
    const emptied = new StorageGame(config);
    emptied.place('heavy', 1, 0, 0);
    expect(emptied.getImbalanceRemaining()).toBe(3);
    const retrieved = emptied.retrieve('heavy');
    expect(retrieved.ok).toBe(true);
    expect(retrieved.events).toContainEqual({ type: 'imbalance_cancelled' });
    expect(emptied.getImbalanceRemaining()).toBeNull();

    // Levels without the balance rule never start a countdown.
    const plain = new StorageGame({
      board: { width: 4, height: 1 },
      items: [{ id: 'heavy', cells: [{ x: 0, y: 0 }], weight: 5 }, { id: 'spare', cells: [{ x: 0, y: 0 }] }],
    });
    plain.place('heavy', 0, 0, 0);
    expect(plain.getImbalanceRemaining()).toBeNull();
    expect(plain.tick(5)).toMatchObject({ ok: false, reason: 'no_countdown' });
  });

  it('does not start a countdown when no placed item can slide in the tilt direction', () => {
    const game = new StorageGame({
      board: { width: 4, height: 1 },
      items: [
        { id: 'heavy', cells: [{ x: 0, y: 0 }], weight: 5 },
        { id: 'spare', cells: [{ x: 0, y: 0 }], weight: 1 },
      ],
      balance: { enabled: true, toleranceRatio: 0.25 },
    });
    // Heavy at cell 0 is already wedged against the left wall in the tilt direction.
    const placed = game.place('heavy', 0, 0, 0);
    expect(placed.ok).toBe(true);
    expect(placed.events.some((event) => event.type === 'imbalance_started')).toBe(false);
    expect(game.isBalanced()).toBe(false);
    expect(game.getImbalanceRemaining()).toBeNull();
    expect(game.tick(5)).toMatchObject({ ok: false, reason: 'no_countdown' });
    expect(game.getPlacement('heavy')).toMatchObject({ x: 0, y: 0 });
  });

  it('slides items to rest until blocked, counts moved blocks and undoes the slide as one step', () => {
    const game = new StorageGame({
      board: { width: 7, height: 1 },
      items: [
        { id: 'heavy', cells: [{ x: 0, y: 0 }], weight: 5 },
        { id: 'spare', cells: [{ x: 0, y: 0 }], weight: 1 },
      ],
      balance: { enabled: true, toleranceRatio: 0.1 },
    });
    // Heavy at cell 2: COM x = 2.5 vs board centre 3.5 outside ±0.7 → slides left until the wall.
    expect(game.place('heavy', 2, 0, 0).ok).toBe(true);
    expect(game.getImbalanceRemaining()).toBe(3);
    const result = game.tick(5);
    expect(result.ok).toBe(true);
    const slide = result.events.find((event) => event.type === 'items_slid');
    expect(slide).toBeDefined();
    if (!slide || slide.type !== 'items_slid') return;
    expect(slide.dx).toBe(-1);
    expect(slide.dy).toBe(0);
    expect(slide.phases).toEqual([{ dx: -1, dy: 0, cells: 2 }]);
    expect(slide.moved).toHaveLength(1);
    expect(slide.moved[0]).toMatchObject({
      itemId: 'heavy',
      from: { x: 2, y: 0 },
      to: { x: 0, y: 0 },
      ways: [{ x: 2, y: 0 }, { x: 0, y: 0 }],
    });
    expect(game.getPlacement('heavy')).toMatchObject({ x: 0, y: 0 });
    // Two cells slid but each moved block counts as one step; no failure without moveLimit.
    expect(game.getState().moves).toBe(2);
    expect(game.getState().status).toBe('playing');
    // After sliding into the corner it can no longer slide, so no new countdown appears.
    expect(game.getImbalanceRemaining()).toBeNull();

    expect(game.undo()).toBe(true);
    expect(game.getPlacement('heavy')).toMatchObject({ x: 2, y: 0 });
    expect(game.getState().moves).toBe(1);
    expect(game.getState().undoCount).toBe(1);
    expect(game.getImbalanceRemaining()).toBe(3);
  });

  it('stops a sliding item behind a blocked item and leaves the blocker in place', () => {
    const game = new StorageGame({
      board: { width: 4, height: 1 },
      items: [
        { id: 'front', cells: [{ x: 0, y: 0 }], weight: 5 },
        { id: 'back', cells: [{ x: 0, y: 0 }], weight: 1 },
        { id: 'spare', cells: [{ x: 0, y: 0 }], weight: 1 },
      ],
      balance: { enabled: true, toleranceRatio: 0.25 },
    });
    game.place('front', 0, 0, 0);
    game.place('back', 2, 0, 0);
    // COM x = 5/6 → direction left. Front is already at the left wall; back stops at cell 1.
    const result = game.tick(5);
    const slide = result.events.find((event) => event.type === 'items_slid');
    expect(slide).toMatchObject({ type: 'items_slid', dx: -1, dy: 0 });
    if (slide?.type === 'items_slid') {
      expect(slide.moved.map((move) => move.itemId)).toEqual(['back']);
      expect(slide.moved[0]?.to).toEqual({ x: 1, y: 0 });
    }
    expect(game.getPlacement('front')).toMatchObject({ x: 0, y: 0 });
    expect(game.getPlacement('back')).toMatchObject({ x: 1, y: 0 });
    expect(game.getState().moves).toBe(3);
    expect(game.getState().status).toBe('playing');
  });

  it('resolves a diagonal tilt as two axis phases to rest and counts one step per moved block', () => {
    const game = new StorageGame({
      board: { width: 4, height: 4 },
      items: [
        { id: 'heavy', cells: [{ x: 0, y: 0 }], weight: 5 },
        { id: 'spare', cells: [{ x: 0, y: 0 }], weight: 1 },
      ],
      balance: { enabled: true, toleranceRatio: 0.1 },
    });
    // Heavy at (2,2): COM offset (+0.5,+0.5) is outside ±0.4 on both axes → diagonal (+x,+y).
    expect(game.place('heavy', 2, 2, 0).ok).toBe(true);
    const result = game.tick(5);
    const slide = result.events.find((event) => event.type === 'items_slid');
    expect(slide).toMatchObject({ type: 'items_slid', dx: 1, dy: 1 });
    if (!slide || slide.type !== 'items_slid') return;
    expect(slide.phases).toEqual([
      { dx: 1, dy: 0, cells: 1 },
      { dx: 0, dy: 1, cells: 1 },
    ]);
    expect(slide.moved[0]?.ways).toEqual([
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 3, y: 3 },
    ]);
    expect(game.getPlacement('heavy')).toMatchObject({ x: 3, y: 3 });
    expect(game.getState().moves).toBe(2);
    expect(game.getState().status).toBe('playing');
  });

  it('keeps sliding a diagonal item after one axis is unblocked until no axis can move', () => {
    const game = new StorageGame({
      board: { width: 4, height: 4, blocked: [{ x: 0, y: 1 }] },
      items: [
        { id: 'heavy', cells: [{ x: 0, y: 0 }], weight: 5 },
        { id: 'spare', cells: [{ x: 0, y: 0 }], weight: 1 },
      ],
      balance: { enabled: true, toleranceRatio: 0.1 },
    });
    // (1,1) offset (-0.5,-0.5) → diagonal (-x,-y). The obstacle blocks the x sweep first; the
    // y sweep clears that row, then x can continue to the corner.
    expect(game.place('heavy', 1, 1, 0).ok).toBe(true);
    const result = game.tick(5);
    const slide = result.events.find((event) => event.type === 'items_slid');
    expect(slide).toMatchObject({ type: 'items_slid', dx: -1, dy: -1 });
    if (!slide || slide.type !== 'items_slid') return;
    expect(slide.phases).toEqual([
      { dx: 0, dy: -1, cells: 1 },
      { dx: -1, dy: 0, cells: 1 },
    ]);
    expect(slide.moved[0]?.ways).toEqual([
      { x: 1, y: 1 },
      { x: 1, y: 0 },
      { x: 0, y: 0 },
    ]);
    expect(game.getPlacement('heavy')).toMatchObject({ x: 0, y: 0 });
    expect(game.getState().moves).toBe(2);
  });

  it('fails a slide only when it reaches the challenge move limit, and allows undo', () => {
    const game = new StorageGame({
      board: { width: 4, height: 1 },
      items: [
        { id: 'front', cells: [{ x: 0, y: 0 }], weight: 5 },
        { id: 'back', cells: [{ x: 0, y: 0 }], weight: 1 },
        { id: 'spare', cells: [{ x: 0, y: 0 }], weight: 1 },
      ],
      balance: { enabled: true, toleranceRatio: 0.25 },
      moveLimit: 3,
    });
    game.place('front', 0, 0, 0);
    game.place('back', 2, 0, 0);
    const result = game.tick(5);
    expect(result.events).toContainEqual({ type: 'failed', reason: 'move_limit' });
    expect(game.getState().status).toBe('failed');
    expect(game.getState().failureReason).toBe('move_limit');
    expect(game.getImbalanceRemaining()).toBeNull();
    expect(game.undo()).toBe(true);
    expect(game.getState().status).toBe('playing');
    expect(game.getPlacement('back')).toMatchObject({ x: 2, y: 0 });
    expect(game.getState().moves).toBe(2);
    expect(game.getImbalanceRemaining()).toBe(3);
  });

  it('settles an interrupted slide at nearest cells and charges the manual operation one step', () => {
    const game = new StorageGame({
      board: { width: 7, height: 1 },
      items: [
        { id: 'heavy', cells: [{ x: 0, y: 0 }], weight: 5 },
        { id: 'spare', cells: [{ x: 0, y: 0 }], weight: 1 },
      ],
      balance: { enabled: true, toleranceRatio: 0.1 },
    });
    game.place('heavy', 2, 0, 0);
    game.tick(5); // logically at 0, one slide step counted
    const settled = game.settleInterruptedSlide([{ itemId: 'heavy', x: 1, y: 0, rotation: 0 }], 1);
    expect(settled.ok).toBe(true);
    expect(game.getPlacement('heavy')).toMatchObject({ x: 1, y: 0 });
    expect(game.getState().moves).toBe(3); // 1 place + 1 slide block + 1 manual interrupt
    expect(game.getState().status).toBe('playing');
    // The history snapshot still precedes the whole slide, so one undo reverts both.
    expect(game.undo()).toBe(true);
    expect(game.getPlacement('heavy')).toMatchObject({ x: 2, y: 0 });
    expect(game.getState().moves).toBe(1);
    // Invalid settle targets are rejected without mutating state.
    game.tick(5);
    expect(game.settleInterruptedSlide([{ itemId: 'heavy', x: 7, y: 0 }], 1)).toMatchObject({
      ok: false,
      reason: 'out_of_bounds',
    });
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
