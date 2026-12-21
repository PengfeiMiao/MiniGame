import { describe, expect, it } from 'vitest';

import {
  assertPublishableLevel,
  validateLevel,
  validatePublishableLevel,
} from '../src/index';

function level(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema_version: 1,
    id: 'storage-001',
    game: 'storage',
    version: 1,
    theme: 'suitcase',
    difficulty_tier: 'tutorial',
    rules: ['storage.zone_compat'],
    board: {
      width: 6,
      height: 6,
      blocked_cells: [
        { x: 0, y: 0 },
        { x: 5, y: 5 },
      ],
    },
    goal: { type: 'place_all' },
    content: { items: [] },
    solver_meta: {
      status: 'verified',
      min_steps: 1,
      solution: [{ type: 'place', item: 'item-1' }],
      checked_at: '2026-12-21T08:00:00.000Z',
      checked_by: 'unit-test',
    },
    authoring: {
      expected_difficulty: 1,
      playtest_count: 0,
    },
    ...overrides,
  };
}

describe('validateLevel', () => {
  it('accepts a minimal publishable level', () => {
    const result = validateLevel(level());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.level.id).toBe('storage-001');
    }
  });

  it('rejects non-object input', () => {
    expect(validateLevel(null).ok).toBe(false);
    expect(validateLevel([]).ok).toBe(false);
  });

  it('rejects id/game mismatch and unsupported game', () => {
    const mismatch = validateLevel(level({ id: 'parking-001' }));
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) {
      expect(mismatch.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: 'id' })]),
      );
    }

    const badGame = validateLevel(level({ game: 'match3', id: 'match3-001' }));
    expect(badGame.ok).toBe(false);
    if (!badGame.ok) {
      expect(badGame.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: 'game' })]),
      );
    }
  });

  it('rejects duplicate or empty rules and unsupported difficulty tiers', () => {
    const result = validateLevel(
      level({
        rules: ['storage.zone_compat', 'storage.zone_compat'],
        difficulty_tier: 'hard',
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: 'rules[1]' }),
          expect.objectContaining({ path: 'difficulty_tier' }),
        ]),
      );
    }
  });

  it('validates blocked cells against board bounds and duplicates', () => {
    const result = validateLevel(
      level({
        board: {
          width: 6,
          height: 6,
          blocked_cells: [
            { x: 6, y: 0 },
            { x: 1, y: 1 },
            { x: 1, y: 1 },
            { x: 0, y: -1 },
          ],
        },
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const paths = result.errors.map((issue) => issue.path);
      expect(paths).toEqual(
        expect.arrayContaining([
          'board.blocked_cells[0].x',
          'board.blocked_cells[2]',
          'board.blocked_cells[3].y',
        ]),
      );
    }
  });

  it('requires solution and checked_at when solver status is verified', () => {
    const result = validateLevel(
      level({
        solver_meta: { status: 'verified' },
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: 'solver_meta.solution' }),
          expect.objectContaining({ path: 'solver_meta.checked_at' }),
        ]),
      );
    }
  });

  it('rejects invalid authoring values', () => {
    const result = validateLevel(
      level({
        authoring: { expected_difficulty: 6, playtest_count: -1 },
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: 'authoring.expected_difficulty' }),
          expect.objectContaining({ path: 'authoring.playtest_count' }),
        ]),
      );
    }
  });
});

describe('validatePublishableLevel', () => {
  it('rejects pending or failed solver levels before entering a build', () => {
    const pending = level({
      solver_meta: { status: 'pending' },
    });
    const pendingResult = validatePublishableLevel(pending);
    expect(pendingResult.ok).toBe(false);
    if (!pendingResult.ok) {
      expect(pendingResult.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: 'solver_meta.status' }),
          expect.objectContaining({ path: 'solver_meta.checked_at' }),
          expect.objectContaining({ path: 'solver_meta.solution' }),
        ]),
      );
    }

    const failed = level({
      solver_meta: {
        status: 'failed',
        checked_at: '2026-12-21T08:00:00.000Z',
      },
    });
    expect(validatePublishableLevel(failed).ok).toBe(false);
  });

  it('returns a typed level or throws with details', () => {
    const valid = assertPublishableLevel(level({ id: 'arrow-001', game: 'arrow' }));
    expect(valid.game).toBe('arrow');
    expect(() =>
      assertPublishableLevel(level({ solver_meta: { status: 'pending' } })),
    ).toThrow(/solver_meta/);
  });
});
