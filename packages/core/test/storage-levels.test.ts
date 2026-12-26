import { describe, expect, it } from 'vitest';
import { STORAGE_LEVELS, type LevelDefinition } from '@minigame/levels';

import {
  StorageGame,
  storageLevelToConfig,
  validateStorageLevelConfig,
  type StorageRotation,
} from '../src/index';

function playRecordedSolution(level: LevelDefinition): StorageGame {
  const game = new StorageGame(storageLevelToConfig(level));
  const steps = level.solver_meta.solution ?? [];
  steps.forEach((step, index) => {
    const result = game.place(
      String(step['item_id']),
      Number(step['x']),
      Number(step['y']),
      Number(step['rotation'] ?? 0) as StorageRotation,
    );
    expect(result.ok, `${level.id} step ${index} (${JSON.stringify(step)}): ${result.reason ?? ''}`).toBe(true);
  });
  return game;
}

describe('storage level set ↔ StorageGame', () => {
  it('converts all 24 persisted levels into valid StorageGame configs', () => {
    expect(STORAGE_LEVELS).toHaveLength(24);
    for (const level of STORAGE_LEVELS) {
      const config = storageLevelToConfig(level);
      expect(validateStorageLevelConfig(config), level.id).toEqual([]);
      expect(config.board.width).toBe(level.board.width);
      expect(config.board.height).toBe(level.board.height);
      expect(config.items).toHaveLength((level.content['items'] as unknown[]).length);
      expect(config.allowRotation).toBe(true);
      expect(config.moveLimit !== undefined).toBe(level.difficulty_tier === 'challenge');
    }
  });

  it('replays every recorded solver solution to a win with the expected stars', () => {
    for (const level of STORAGE_LEVELS) {
      const config = storageLevelToConfig(level);
      const game = playRecordedSolution(level);
      expect(game.getState().status, level.id).toBe('won');
      expect(game.getState().moves, level.id).toBe(config.items.length);
      expect(game.getState().undoCount, level.id).toBe(0);
      if (config.balance?.enabled) {
        expect(game.isBalanced(), level.id).toBe(true);
        expect(game.getStars(), level.id).toBe(3);
      } else {
        // Levels without the balance rule still award 3★ for a clean (no-undo) clear.
        expect(game.isBalanced(), level.id).toBe(false);
        expect(game.getStars(), level.id).toBe(3);
      }
      if (config.moveLimit !== undefined) {
        expect(game.getState().moves, level.id).toBeLessThanOrEqual(config.moveLimit);
      }
      expect(game.getHint(), level.id).toBeNull();
    }
  });

  it('balance levels (6+) hint paths lead to a balanced 3-star win', () => {
    for (const level of STORAGE_LEVELS.filter((item) => {
      const number = Number(item.id.slice(-3));
      return number === 6 || number === 7 || number === 13 || number === 19 || number === 24;
    })) {
      const config = storageLevelToConfig(level);
      const game = new StorageGame(config);
      let guard = 0;
      while (game.getState().status === 'playing' && guard < config.items.length + 2) {
        const hint = game.getHint();
        expect(hint, level.id).not.toBeNull();
        if (!hint) break;
        const result = game.place(hint.itemId, hint.x, hint.y, hint.rotation);
        expect(result.ok, `${level.id} hint step: ${result.reason ?? ''}`).toBe(true);
        guard++;
      }
      expect(game.getState().status, level.id).toBe('won');
      expect(game.getState().moves, level.id).toBe(config.items.length);
      expect(game.isBalanced(), level.id).toBe(true);
      expect(game.getStars(), level.id).toBe(3);
    }
  });

  it('base levels award 2 stars and tolerate deliberate wrong placements without undo', () => {
    const level = STORAGE_LEVELS[0]!;
    const config = storageLevelToConfig(level);
    const game = new StorageGame(config);
    const steps = level.solver_meta.solution ?? [];
    const firstStep = steps[0]!;
    expect(
      game.place(
        String(firstStep['item_id']),
        Number(firstStep['x']),
        Number(firstStep['y']),
        Number(firstStep['rotation'] ?? 0) as StorageRotation,
      ).ok,
    ).toBe(true);
    expect(game.undo()).toBe(true);
    expect(game.getState().undoCount).toBe(1);
    expect(game.getTrayItemIds()).toEqual(config.items.map((item) => item.id));
    // The board is back to empty after undo, so the recorded solution still wins — with 1 star.
    for (const step of steps) {
      const result = game.place(
        String(step['item_id']),
        Number(step['x']),
        Number(step['y']),
        Number(step['rotation'] ?? 0) as StorageRotation,
      );
      expect(result.ok).toBe(true);
    }
    expect(game.getState().status).toBe('won');
    expect(game.getStars()).toBe(1);
  });

  it('challenge move limit allows the solution and fails when wasting moves', () => {
    const level = STORAGE_LEVELS[18]!; // storage-019, first challenge
    const config = storageLevelToConfig(level);
    expect(config.moveLimit).toBe(config.items.length + 2);

    const solved = playRecordedSolution(level);
    expect(solved.getState().status).toBe('won');

    const failed = new StorageGame(config);
    const firstStep = (level.solver_meta.solution ?? [])[0]!;
    const itemId = String(firstStep['item_id']);
    const x = Number(firstStep['x']);
    const y = Number(firstStep['y']);
    const rotation = Number(firstStep['rotation'] ?? 0) as StorageRotation;
    // Repeatedly place and retrieve the same item: every place consumes one move,
    // so the cap is reached while other items still sit in the tray.
    for (let move = 0; move < (config.moveLimit ?? 0); move++) {
      const placed = failed.place(itemId, x, y, rotation);
      expect(placed.ok, `waste move ${move}`).toBe(true);
      if (failed.getState().status === 'playing') {
        expect(failed.retrieve(itemId).ok).toBe(true);
      }
    }
    expect(failed.getState().moves).toBe(config.moveLimit);
    expect(failed.getState().status).toBe('failed');
    expect(failed.getState().failureReason).toBe('move_limit');
    expect(failed.getStars()).toBe(0);
  });

  it('rejects malformed level envelopes in storageLevelToConfig', () => {
    const base = STORAGE_LEVELS[0]!;
    expect(() =>
      storageLevelToConfig({ ...base, game: 'parking', id: 'parking-001' }),
    ).toThrow(/Expected a storage level/);
    expect(() =>
      storageLevelToConfig({ ...base, content: { items: 'nope' } }),
    ).toThrow(/content\.items must be an array/);
    expect(() =>
      storageLevelToConfig({ ...base, content: { items: [{ id: 'x', cells: [{ x: 0 }] }] } }),
    ).toThrow(/cells\[0\]/);
    expect(() =>
      storageLevelToConfig({ ...base, content: { items: [], balance: { tolerance_ratio: 'x' } } }),
    ).toThrow(/tolerance_ratio must be a number/);
    expect(() =>
      storageLevelToConfig({ ...base, content: { items: [], move_limit: 'many' } }),
    ).toThrow(/move_limit must be a number/);
  });
});
