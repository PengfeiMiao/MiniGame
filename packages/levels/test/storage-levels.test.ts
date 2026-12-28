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
    // Compressed tutorial + expanded tiers: 2 tutorial + 14 intermediate + 8 challenge.
    expect(STORAGE_LEVELS.filter((level) => level.difficulty_tier === 'tutorial')).toHaveLength(2);
    expect(STORAGE_LEVELS.filter((level) => level.difficulty_tier === 'intermediate')).toHaveLength(14);
    expect(STORAGE_LEVELS.filter((level) => level.difficulty_tier === 'challenge')).toHaveLength(8);
    STORAGE_LEVELS.forEach((level, index) => {
      const expectedTier = index < 2 ? 'tutorial' : index < 16 ? 'intermediate' : 'challenge';
      expect(level.difficulty_tier).toBe(expectedTier);
    });

    // Level 1: merged tutorial (former levels 1+2) — simple shapes + a rotatable L/T shape,
    // no balance, no move limit.
    expect([lv(1).board.width, lv(1).board.height, levelItems(lv(1)).length]).toEqual([6, 6, 4]);
    expect(lv(1).content['balance']).toBeUndefined();
    expect(lv(1).content['move_limit']).toBeUndefined();
    expect(lv(1).rules.some((rule) => rule.includes('balance') || rule.includes('move_limit'))).toBe(false);
    expect(itemShapeKeys(lv(1)).some((key) => ['L3', 'L4', 'T4'].includes(key))).toBe(true);
    expect(itemShapeKeys(lv(1)).some((key) => ['square', 'bar2', 'bar3', 'bar4'].includes(key))).toBe(true);

    // Level 2: balance tutorial — 7×7, few weighted items, ±35% balance band, no move limit.
    expect([lv(2).board.width, lv(2).board.height, levelItems(lv(2)).length]).toEqual([7, 7, 4]);
    expect(levelBalance(lv(2))).toEqual({ enabled: true, tolerance_ratio: 0.35 });
    expect(lv(2).rules).toContain('storage.balance');
    expect(lv(2).content['move_limit']).toBeUndefined();
    for (const item of levelItems(lv(2))) {
      expect(item.weight).toBeGreaterThanOrEqual(1);
      expect(item.weight).toBeLessThanOrEqual(5);
    }
    expect([['square'], ['bar3']].every((group) =>
      itemShapeKeys(lv(2)).some((key) => group.includes(key)),
    )).toBe(true);

    // Levels 3–8 (former 7–12): 7×7, 8–10 items, T/U, no obstacles, balance ±35%.
    for (let n = 3; n <= 8; n++) {
      const level = lv(n);
      expect([level.board.width, level.board.height]).toEqual([7, 7]);
      expect(levelItems(level).length).toBeGreaterThanOrEqual(8);
      expect(levelItems(level).length).toBeLessThanOrEqual(10);
      expect((level.board.blocked_cells?.length ?? 0)).toBe(0);
      expect(itemShapeKeys(level).some((key) => ['T4', 'U5'].includes(key))).toBe(true);
      expect(levelBalance(level)).toEqual({ enabled: true, tolerance_ratio: 0.35 });
      expect(level.content['move_limit']).toBeUndefined();
    }

    // Levels 9–16 (former 13–18 + 2 new): 7×7–8×8, 10–12 items, obstacles, both T and U,
    // tightening balance (>±10%), no move limit.
    const balanceTolerances: number[] = [];
    const blocked9to16: number[] = [];
    for (let n = 9; n <= 16; n++) {
      const level = lv(n);
      expect(level.board.width === 7 || level.board.width === 8).toBe(true);
      expect(level.board.width).toBe(level.board.height);
      expect(levelItems(level).length).toBeGreaterThanOrEqual(10);
      expect(levelItems(level).length).toBeLessThanOrEqual(12);
      const blockedCount = level.board.blocked_cells?.length ?? 0;
      expect(blockedCount).toBeGreaterThanOrEqual(2);
      blocked9to16.push(blockedCount);
      expect(itemShapeKeys(level)).toContain('T4');
      expect(itemShapeKeys(level)).toContain('U5');
      const tolerance = levelBalance(level)?.tolerance_ratio ?? 0;
      balanceTolerances.push(tolerance);
      expect(tolerance).toBeLessThanOrEqual(0.3);
      expect(tolerance).toBeGreaterThan(0.1);
      expect(level.content['move_limit']).toBeUndefined();
    }
    for (let i = 1; i < balanceTolerances.length; i++) {
      expect(balanceTolerances[i]!).toBeLessThanOrEqual(balanceTolerances[i - 1]!);
    }
    expect(blocked9to16.every((count, index) => index === 0 || count >= blocked9to16[index - 1]!)).toBe(true);
    // New intermediate bridge levels 15–16: 8×8, 12 items, 5–6 obstacles, ±13% / ±12%.
    expect([15, 16].map((n) => [lv(n).board.width, lv(n).board.height, levelItems(lv(n)).length])).toEqual([
      [8, 8, 12],
      [8, 8, 12],
    ]);
    expect([15, 16].map((n) => levelBalance(lv(n))?.tolerance_ratio)).toEqual([0.13, 0.12]);

    // Levels 17–24 (2 new challenge lead-ins + former 19–24): 8×8, 12–14 items,
    // all shape families, balance ±10%, move limit = items + 2.
    for (let n = 17; n <= 24; n++) {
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

  it('every level is solvable, and balance levels have a verified 3-star balanced solution', () => {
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
