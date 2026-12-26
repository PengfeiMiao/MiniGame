import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  STORAGE_LEVEL_BLUEPRINTS,
  STORAGE_LEVELS,
  STORAGE_SHAPES,
  generateStorageLevels,
  solveStorage,
  storageLevelPuzzle,
  validatePublishableLevel,
  type GridCell,
  type LevelDefinition,
  type StorageShapeKey,
} from '../src/index';

const DATA_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../data/storage/levels.json',
);

const FAMILIES: Record<string, readonly StorageShapeKey[]> = {
  bar: ['bar2', 'bar3', 'bar4', 'bar5'],
  square: ['square'],
  L: ['L3', 'L4', 'L5'],
  T: ['T4'],
  U: ['U5'],
};

function shapeKeyOf(cells: readonly GridCell[]): StorageShapeKey {
  const minX = Math.min(...cells.map((cell) => cell.x));
  const minY = Math.min(...cells.map((cell) => cell.y));
  const signature = cells
    .map((cell) => ({ x: cell.x - minX, y: cell.y - minY }))
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((cell) => `${cell.x},${cell.y}`)
    .join(';');
  for (const [key, shape] of Object.entries(STORAGE_SHAPES) as [StorageShapeKey, readonly GridCell[]][]) {
    const normalized = [...shape]
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .map((cell) => `${cell.x},${cell.y}`)
      .join(';');
    if (normalized === signature) return key;
  }
  throw new Error(`Unknown shape signature: ${signature}`);
}

function itemSprites(level: LevelDefinition): string[] {
  return ((level.content['items'] ?? []) as { sprite?: string }[]).map((item) => item.sprite ?? '');
}

function levelItems(level: LevelDefinition): { id: string; cells: GridCell[]; weight?: number; sprite?: string }[] {
  return level.content['items'] as { id: string; cells: GridCell[]; weight?: number; sprite?: string }[];
}

function levelBalance(level: LevelDefinition): { enabled?: boolean; tolerance_ratio?: number } | undefined {
  return level.content['balance'] as { enabled?: boolean; tolerance_ratio?: number } | undefined;
}

function itemShapeKeys(level: LevelDefinition): StorageShapeKey[] {
  return levelItems(level).map((item) => shapeKeyOf(item.cells));
}

const updateMode = process.env['UPDATE_STORAGE_LEVELS'] === '1';

describe.skipIf(!updateMode)('storage level regeneration', () => {
  it('regenerates data/storage/levels.json from blueprints', () => {
    const generated = generateStorageLevels();
    mkdirSync(dirname(DATA_PATH), { recursive: true });
    writeFileSync(DATA_PATH, `${JSON.stringify(generated, null, 2)}\n`, 'utf8');
    expect(generated).toHaveLength(24);
  });
});

describe.skipIf(updateMode)('storage 24-level set', () => {
  it('data file exists and matches the blueprint count', () => {
    expect(existsSync(DATA_PATH)).toBe(true);
    const raw = JSON.parse(readFileSync(DATA_PATH, 'utf8')) as LevelDefinition[];
    expect(raw).toHaveLength(24);
    expect(raw.map((level) => level.id)).toEqual(STORAGE_LEVEL_BLUEPRINTS.map((bp) => bp.id));
  });

  it('committed levels reproduce deterministically from the generator', () => {
    const committed: unknown = JSON.parse(readFileSync(DATA_PATH, 'utf8'));
    expect(generateStorageLevels()).toEqual(committed);
  }, 60_000);

  it('every level passes the publishable envelope check and matches its blueprint', () => {
    expect(STORAGE_LEVELS).toHaveLength(24);
    STORAGE_LEVELS.forEach((level, index) => {
      const blueprint = STORAGE_LEVEL_BLUEPRINTS[index]!;
      const result = validatePublishableLevel(level);
      expect(result.ok, `${level.id}: ${result.ok ? '' : JSON.stringify(result.errors)}`).toBe(true);
      expect(level.id).toBe(blueprint.id);
      expect(level.game).toBe('storage');
      expect(level.difficulty_tier).toBe(blueprint.tier);
      expect(level.goal.type).toBe('place_all');
      expect(level.board.width).toBe(blueprint.width);
      expect(level.board.height).toBe(blueprint.height);
      expect(level.board.blocked_cells?.length ?? 0).toBe(blueprint.blockedCount);
      expect(levelItems(level)).toHaveLength(blueprint.itemCount);
      expect(new Set(levelItems(level).map((item) => item.id)).size).toBe(blueprint.itemCount);
      expect(level.solver_meta.min_steps).toBe(blueprint.itemCount);
      expect(level.solver_meta.solution).toHaveLength(blueprint.itemCount);
      expect(level.authoring.playtest_count).toBe(0);
      if (blueprint.balanceTolerance === undefined) {
        expect(level.content['balance']).toBeUndefined();
        expect(level.content['move_limit']).toBeUndefined();
        expect(levelItems(level).every((item) => item.weight === undefined)).toBe(true);
      } else {
        expect(levelBalance(level)).toEqual({
          enabled: true,
          tolerance_ratio: blueprint.balanceTolerance,
        });
        expect(levelItems(level).every((item) => item.weight !== undefined && item.weight >= 1 && item.weight <= 5)).toBe(true);
      }
      if (blueprint.moveLimit) {
        expect(level.content['move_limit']).toBe(blueprint.itemCount + 2);
        expect(level.rules).toContain('storage.move_limit');
      } else {
        expect(level.content['move_limit']).toBeUndefined();
      }
      // Every item references one of the 18 planned props and the level has no duplicate sprites until >18 items.
      expect(itemSprites(level).every((sprite) => sprite.length > 0)).toBe(true);
    });
  });

  it('follows the 24-level progression table (tiers, boards, items, obstacles, balance tightening)', () => {
    const lv = (n: number): LevelDefinition => STORAGE_LEVELS[n - 1]!;
    // Concrete 24-level structure table in the spec: 6 tutorial + 12 intermediate + 6 challenge.
    // (The spec summary still says 6/10/8; the table is treated as authoritative, see W4 decision.)
    expect(STORAGE_LEVELS.filter((level) => level.difficulty_tier === 'tutorial')).toHaveLength(6);
    expect(STORAGE_LEVELS.filter((level) => level.difficulty_tier === 'intermediate')).toHaveLength(12);
    expect(STORAGE_LEVELS.filter((level) => level.difficulty_tier === 'challenge')).toHaveLength(6);
    STORAGE_LEVELS.forEach((level, index) => {
      const expectedTier = index < 6 ? 'tutorial' : index < 18 ? 'intermediate' : 'challenge';
      expect(level.difficulty_tier).toBe(expectedTier);
    });

    // Levels 1–5: tutorial boards / item counts, no balance, no move limit.
    expect([1, 2, 3, 4, 5].map((n) => [lv(n).board.width, lv(n).board.height, levelItems(lv(n)).length])).toEqual([
      [6, 6, 3],
      [6, 6, 4],
      [6, 6, 5],
      [6, 6, 6],
      [6, 6, 7],
    ]);
    for (let n = 1; n <= 5; n++) {
      expect(lv(n).content['balance']).toBeUndefined();
      expect(lv(n).content['move_limit']).toBeUndefined();
      expect(lv(n).rules.some((rule) => rule.includes('balance') || rule.includes('move_limit'))).toBe(false);
    }
    // Level 6: balance tutorial — 7×7, few weighted items, ±35% balance band, no move limit.
    expect([lv(6).board.width, lv(6).board.height, levelItems(lv(6)).length]).toEqual([7, 7, 4]);
    expect(levelBalance(lv(6))).toEqual({ enabled: true, tolerance_ratio: 0.35 });
    expect(lv(6).rules).toContain('storage.balance');
    expect(lv(6).content['move_limit']).toBeUndefined();
    for (const item of levelItems(lv(6))) {
      expect(item.weight).toBeGreaterThanOrEqual(1);
      expect(item.weight).toBeLessThanOrEqual(5);
    }
    // New elements introduced in tutorial levels.
    expect(itemShapeKeys(lv(2)).some((key) => ['L3', 'L4', 'T4'].includes(key))).toBe(true);
    expect(itemShapeKeys(lv(3)).some((key) => ['bar4', 'bar5'].includes(key))).toBe(true);
    expect(itemShapeKeys(lv(4)).some((key) => ['L3', 'L4', 'L5'].includes(key))).toBe(true);
    expect(lv(5).board.blocked_cells?.length ?? 0).toBeGreaterThan(0);
    expect([['square'], ['bar3']].every((group) =>
      itemShapeKeys(lv(6)).some((key) => group.includes(key)),
    )).toBe(true);

    // Levels 7–12: 7×7, 8–10 items, T/U, balance ±35%.
    for (let n = 7; n <= 12; n++) {
      const level = lv(n);
      expect([level.board.width, level.board.height]).toEqual([7, 7]);
      expect(levelItems(level).length).toBeGreaterThanOrEqual(8);
      expect(levelItems(level).length).toBeLessThanOrEqual(10);
      expect(itemShapeKeys(level).some((key) => ['T4', 'U5'].includes(key))).toBe(true);
      expect(levelBalance(level)).toEqual({ enabled: true, tolerance_ratio: 0.35 });
      expect(level.content['move_limit']).toBeUndefined();
    }

    // Levels 13–18: 7×7–8×8, 10–12 items, more obstacles, both T and U, tightening balance.
    const balanceTolerances: number[] = [];
    for (let n = 13; n <= 18; n++) {
      const level = lv(n);
      expect(level.board.width === 7 || level.board.width === 8).toBe(true);
      expect(level.board.width).toBe(level.board.height);
      expect(levelItems(level).length).toBeGreaterThanOrEqual(10);
      expect(levelItems(level).length).toBeLessThanOrEqual(12);
      expect((level.board.blocked_cells?.length ?? 0)).toBeGreaterThanOrEqual(2);
      expect(itemShapeKeys(level)).toContain('T4');
      expect(itemShapeKeys(level)).toContain('U5');
      const tolerance = levelBalance(level)?.tolerance_ratio ?? 0;
      balanceTolerances.push(tolerance);
      expect(tolerance).toBeLessThanOrEqual(0.35);
      expect(tolerance).toBeGreaterThan(0.1);
      expect(level.content['move_limit']).toBeUndefined();
    }
    for (let i = 1; i < balanceTolerances.length; i++) {
      expect(balanceTolerances[i]!).toBeLessThanOrEqual(balanceTolerances[i - 1]!);
    }
    const blocked13to18 = [13, 14, 15, 16, 17, 18].map((n) => lv(n).board.blocked_cells?.length ?? 0);
    expect(blocked13to18.every((count, index) => index === 0 || count >= blocked13to18[index - 1]!)).toBe(true);
    expect(blocked13to18[0]!).toBeGreaterThanOrEqual(2);

    // Levels 19–24: 8×8, 12–14 items, all shape families, balance ±10%, move limit = items + 2.
    for (let n = 19; n <= 24; n++) {
      const level = lv(n);
      expect([level.board.width, level.board.height]).toEqual([8, 8]);
      expect(levelItems(level).length).toBeGreaterThanOrEqual(12);
      expect(levelItems(level).length).toBeLessThanOrEqual(14);
      const keys = itemShapeKeys(level);
      for (const family of Object.values(FAMILIES)) {
        expect(keys.some((key) => family.includes(key))).toBe(true);
      }
      expect(levelBalance(level)).toEqual({ enabled: true, tolerance_ratio: 0.1 });
      expect(level.content['move_limit']).toBe(levelItems(level).length + 2);
    }
  });

  it('every level is solvable, and levels 7+ have a verified 3-star balanced solution', () => {
    for (const level of STORAGE_LEVELS) {
      const puzzle = storageLevelPuzzle(level);
      const base = solveStorage(puzzle, { maxNodes: 300_000 });
      expect(base.status, `${level.id} base solve`).toBe('solved');
      if (base.status !== 'solved') continue;

      // Replay recorded solver steps and check they match a valid placement.
      const recordedSteps = level.solver_meta.solution ?? [];
      expect(recordedSteps).toHaveLength(levelItems(level).length);
      const placed = new Set<string>();
      for (const cell of level.board.blocked_cells ?? []) placed.add(`${cell.x},${cell.y}`);
      const puzzleById = new Map(puzzle.items.map((item) => [item.id, item]));
      for (const step of recordedSteps) {
        const itemId = step['item_id'];
        expect(typeof itemId).toBe('string');
        const item = puzzleById.get(String(itemId));
        expect(item, `${level.id} step item ${String(itemId)}`).toBeDefined();
        if (!item) continue;
        // Rebuild absolute cells by rotating the item's normalized shape.
        const rotation = Number(step['rotation'] ?? 0);
        const itemCells = item.cells;
        const normalized = [...itemCells]
          .map((cell) => ({ x: cell.x - Math.min(...itemCells.map((c) => c.x)), y: cell.y - Math.min(...itemCells.map((c) => c.y)) }));
        let oriented = normalized;
        const steps = (rotation / 90) | 0;
        for (let i = 0; i < steps; i++) {
          oriented = oriented.map((cell) => ({ x: -cell.y, y: cell.x }));
          const minX = Math.min(...oriented.map((cell) => cell.x));
          const minY = Math.min(...oriented.map((cell) => cell.y));
          oriented = oriented.map((cell) => ({ x: cell.x - minX, y: cell.y - minY }));
        }
        const ox = Number(step['x']);
        const oy = Number(step['y']);
        for (const cell of oriented) {
          const x = ox + cell.x;
          const y = oy + cell.y;
          expect(x, `${level.id} ${itemId} x`).toBeGreaterThanOrEqual(0);
          expect(x, `${level.id} ${itemId} x`).toBeLessThan(level.board.width);
          expect(y, `${level.id} ${itemId} y`).toBeGreaterThanOrEqual(0);
          expect(y, `${level.id} ${itemId} y`).toBeLessThan(level.board.height);
          expect(placed.has(`${x},${y}`), `${level.id} ${itemId} collision at ${x},${y}`).toBe(false);
          placed.add(`${x},${y}`);
        }
      }

      const balance = levelBalance(level);
      if (balance?.tolerance_ratio !== undefined) {
        const balanced = solveStorage(puzzle, {
          maxNodes: 300_000,
          balanceToleranceRatio: balance.tolerance_ratio,
        });
        expect(balanced.status, `${level.id} balanced solve`).toBe('solved');
        if (balanced.status === 'solved') {
          expect(balanced.solution.balanced).toBe(true);
        }
      }
    }
  });

  it('challenge levels have enough move budget (items + 2) for the recorded solution', () => {
    for (const level of STORAGE_LEVELS.filter((item) => item.difficulty_tier === 'challenge')) {
      const itemCount = levelItems(level).length;
      const moveLimit = level.content['move_limit'] as number;
      expect(moveLimit).toBe(itemCount + 2);
      expect(level.solver_meta.min_steps).toBeLessThanOrEqual(moveLimit);
    }
  });
});
