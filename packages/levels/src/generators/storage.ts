import {
  solveStorage,
  type Rotation,
  type StoragePlacement,
  type StoragePuzzle,
} from '../solvers/storage';
import type { DifficultyTier, GridCell, LevelDefinition, SolverStep } from '../types';
import { validatePublishableLevel } from '../validate';

/**
 * Storage (装箱时刻) 24-level generator — own implementation.
 *
 * Each level is built from a blueprint (board size, item count, shape pool,
 * blocked cells, balance tolerance, move limit), then verified with the
 * storage solver before it is accepted:
 *   1. a randomized greedy packing constructs a legal target placement;
 *   2. weight levels 7+ keep retrying weights until the target placement's
 *      weighted center of mass sits inside the balance band (3★ reachable);
 *   3. the solver must prove the puzzle solvable, and for levels 7+ must also
 *      find a balanced solution within the node budget;
 *   4. the final level envelope is checked with validatePublishableLevel().
 *
 * Generation is deterministic: each blueprint seeds its own PRNG, so
 * regenerating with the same code reproduces `data/storage/levels.json`.
 */

export const STORAGE_SHAPES = {
  mono: [{ x: 0, y: 0 }],
  bar2: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
  bar3: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }],
  bar4: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }],
  bar5: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }, { x: 4, y: 0 }],
  square: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
  L3: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
  L4: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }],
  L5: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }],
  T4: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }],
  U5: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
  S4: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
} as const satisfies Record<string, GridCell[]>;

export type StorageShapeKey = keyof typeof STORAGE_SHAPES;

export const STORAGE_SHAPE_KEYS = Object.keys(STORAGE_SHAPES) as StorageShapeKey[];

/** Item icon keys used by later runtime art; cycled deterministically per level. */
export const STORAGE_ITEM_SPRITES = [
  'camera',
  'cup',
  'book',
  'shoe',
  'towel',
  'earphone',
  'sunglasses',
  'hairdryer',
  'bottle',
  'charger',
  'socks',
  'umbrella',
  'hat',
  'scarf',
  'razor',
  'brush',
  'wallet',
  'snack',
] as const;

export interface StorageLevelBlueprint {
  id: string;
  level: number;
  /** Optional fixed RNG seed so renumbered levels keep their original puzzle content. */
  seed?: number;
  tier: DifficultyTier;
  width: number;
  height: number;
  itemCount: number;
  blockedCount: number;
  allowedShapes: readonly StorageShapeKey[];
  /** One random shape from each group is always included. */
  requiredGroups: readonly (readonly StorageShapeKey[])[];
  /** Optional hand-picked sprites (same order as picked shapes) whose silhouettes match shapes. */
  itemSprites?: readonly string[];
  /** When set, weights 1–5 are assigned and balance is enabled with this tolerance. */
  balanceTolerance?: number;
  /** When true, `move_limit = itemCount + 2` (challenge levels). */
  moveLimit?: boolean;
  minFillRatio: number;
  maxFillRatio: number;
  expectedDifficulty: number;
  notes: string;
}

const ALL_SHAPES: readonly StorageShapeKey[] = STORAGE_SHAPE_KEYS;
const BALANCE_GROUP: readonly StorageShapeKey[] = ['T4', 'U5'];
const TU_BOTH: readonly (readonly StorageShapeKey[])[] = [['T4'], ['U5']];
const CHALLENGE_GROUPS: readonly (readonly StorageShapeKey[])[] = [
  ['T4'],
  ['U5'],
  ['bar3', 'bar4', 'bar5'],
  ['square'],
  ['L3', 'L4', 'L5'],
];

export const STORAGE_LEVEL_BLUEPRINTS: readonly StorageLevelBlueprint[] = [
  {
    id: 'storage-001',
    level: 1,
    seed: 101,
    tier: 'tutorial',
    width: 6,
    height: 6,
    itemCount: 4,
    blockedCount: 0,
    allowedShapes: ['mono', 'bar2', 'bar3', 'bar4', 'square', 'L3', 'L4', 'T4'],
    requiredGroups: [['L3', 'L4', 'T4'], ['square'], ['bar3', 'bar4']],
    itemSprites: ['razor', 'camera', 'shoe', 'hairdryer'],
    minFillRatio: 0.16,
    maxFillRatio: 0.44,
    expectedDifficulty: 1,
    notes: '引导关：合并原第 1–2 关——先点按旋转方块，再拖拽放入；物品少、空位多。',
  },
  {
        id: 'storage-002',
    level: 2,
    seed: 6,
    tier: 'tutorial',
    width: 7,
    height: 7,
    itemCount: 4,
    blockedCount: 0,
    allowedShapes: ['mono', 'bar2', 'bar3', 'square', 'L3'],
    requiredGroups: [['square'], ['bar3']],
    itemSprites: ['wallet', 'shoe', 'charger', 'sunglasses'],
    balanceTolerance: 0.35,
    minFillRatio: 0.16,
    maxFillRatio: 0.34,
    expectedDifficulty: 1,
    notes: '引导关（重心）：7×7、4 件带重量物品，重量标签 / 重心点 / 金色虚线平衡区（±35%）与平衡仪；把重物放中间即可平衡拿三星。',
  },
  {
        id: 'storage-003',
    level: 3,
    seed: 7,
    tier: 'intermediate',
    width: 7,
    height: 7,
    itemCount: 8,
    blockedCount: 0,
    allowedShapes: ALL_SHAPES,
    requiredGroups: [BALANCE_GROUP],
    balanceTolerance: 0.35,
    minFillRatio: 0.42,
    maxFillRatio: 0.62,
    expectedDifficulty: 2,
    notes: '差异点首次出现：物品带重量 1–5，平衡区 ±35%。',
  },
  {
        id: 'storage-004',
    level: 4,
    seed: 8,
    tier: 'intermediate',
    width: 7,
    height: 7,
    itemCount: 9,
    blockedCount: 0,
    allowedShapes: ALL_SHAPES,
    requiredGroups: [BALANCE_GROUP],
    balanceTolerance: 0.35,
    minFillRatio: 0.45,
    maxFillRatio: 0.64,
    expectedDifficulty: 2,
    notes: 'T/U 形与重量平衡；平衡区 ±35%。',
  },
  {
        id: 'storage-005',
    level: 5,
    seed: 9,
    tier: 'intermediate',
    width: 7,
    height: 7,
    itemCount: 9,
    blockedCount: 0,
    allowedShapes: ALL_SHAPES,
    requiredGroups: TU_BOTH,
    balanceTolerance: 0.35,
    minFillRatio: 0.48,
    maxFillRatio: 0.66,
    expectedDifficulty: 3,
    notes: 'T 形与 U 形同时出现；空间变紧，平衡区 ±35%。',
  },
  {
        id: 'storage-006',
    level: 6,
    seed: 10,
    tier: 'intermediate',
    width: 7,
    height: 7,
    itemCount: 10,
    blockedCount: 0,
    allowedShapes: ALL_SHAPES,
    requiredGroups: [BALANCE_GROUP],
    balanceTolerance: 0.35,
    minFillRatio: 0.5,
    maxFillRatio: 0.68,
    expectedDifficulty: 3,
    notes: '物品数增至 10，T/U 形与重量平衡；平衡区 ±35%。',
  },
  {
        id: 'storage-007',
    level: 7,
    seed: 11,
    tier: 'intermediate',
    width: 7,
    height: 7,
    itemCount: 10,
    blockedCount: 0,
    allowedShapes: ALL_SHAPES,
    requiredGroups: TU_BOTH,
    balanceTolerance: 0.35,
    minFillRatio: 0.52,
    maxFillRatio: 0.7,
    expectedDifficulty: 3,
    notes: 'T+U 组合与 10 件物品，空间继续收紧；平衡区 ±35%。',
  },
  {
        id: 'storage-008',
    level: 8,
    seed: 12,
    tier: 'intermediate',
    width: 7,
    height: 7,
    itemCount: 10,
    blockedCount: 0,
    allowedShapes: ALL_SHAPES,
    requiredGroups: TU_BOTH,
    balanceTolerance: 0.35,
    minFillRatio: 0.54,
    maxFillRatio: 0.72,
    expectedDifficulty: 3,
    notes: '进阶段收尾：10 件物品，T+U，平衡区 ±35%。',
  },
  {
        id: 'storage-009',
    level: 9,
    seed: 13,
    tier: 'intermediate',
    width: 7,
    height: 7,
    itemCount: 10,
    blockedCount: 2,
    allowedShapes: ALL_SHAPES,
    requiredGroups: TU_BOTH,
    balanceTolerance: 0.3,
    minFillRatio: 0.52,
    maxFillRatio: 0.78,
    expectedDifficulty: 3,
    notes: '障碍格增至 2 个，平衡区收紧至 ±30%。',
  },
  {
        id: 'storage-010',
    level: 10,
    seed: 14,
    tier: 'intermediate',
    width: 7,
    height: 7,
    itemCount: 10,
    blockedCount: 3,
    allowedShapes: ALL_SHAPES,
    requiredGroups: TU_BOTH,
    balanceTolerance: 0.28,
    minFillRatio: 0.52,
    maxFillRatio: 0.8,
    expectedDifficulty: 3,
    notes: '障碍格 3 个，平衡区收紧至 ±28%。',
  },
  {
        id: 'storage-011',
    level: 11,
    seed: 15,
    tier: 'intermediate',
    width: 8,
    height: 8,
    itemCount: 11,
    blockedCount: 3,
    allowedShapes: ALL_SHAPES,
    requiredGroups: TU_BOTH,
    balanceTolerance: 0.25,
    minFillRatio: 0.48,
    maxFillRatio: 0.74,
    expectedDifficulty: 3,
    notes: '8×8 棋盘首次出现，11 件物品，障碍 3 个，平衡区 ±25%。',
  },
  {
        id: 'storage-012',
    level: 12,
    seed: 16,
    tier: 'intermediate',
    width: 8,
    height: 8,
    itemCount: 11,
    blockedCount: 4,
    allowedShapes: ALL_SHAPES,
    requiredGroups: TU_BOTH,
    balanceTolerance: 0.22,
    minFillRatio: 0.5,
    maxFillRatio: 0.76,
    expectedDifficulty: 4,
    notes: '障碍格 4 个，平衡区收紧至 ±22%。',
  },
  {
        id: 'storage-013',
    level: 13,
    seed: 17,
    tier: 'intermediate',
    width: 8,
    height: 8,
    itemCount: 12,
    blockedCount: 4,
    allowedShapes: ALL_SHAPES,
    requiredGroups: TU_BOTH,
    balanceTolerance: 0.18,
    minFillRatio: 0.5,
    maxFillRatio: 0.78,
    expectedDifficulty: 4,
    notes: '物品数增至 12，障碍 4 个，平衡区 ±18%。',
  },
  {
        id: 'storage-014',
    level: 14,
    seed: 18,
    tier: 'intermediate',
    width: 8,
    height: 8,
    itemCount: 12,
    blockedCount: 5,
    allowedShapes: ALL_SHAPES,
    requiredGroups: TU_BOTH,
    balanceTolerance: 0.15,
    minFillRatio: 0.52,
    maxFillRatio: 0.8,
    expectedDifficulty: 4,
    notes: '进阶段收尾：8×8、12 件、障碍 5 个，平衡区 ±15%。',
  },
  {
    id: 'storage-015',
    level: 15,
    seed: 115,
    tier: 'intermediate',
    width: 8,
    height: 8,
    itemCount: 12,
    blockedCount: 5,
    allowedShapes: ALL_SHAPES,
    requiredGroups: TU_BOTH,
    itemSprites: ['razor', 'earphone', 'shoe', 'sunglasses', 'bottle', 'towel', 'scarf', 'hairdryer', 'charger', 'wallet', 'umbrella', 'brush'],
    balanceTolerance: 0.13,
    minFillRatio: 0.54,
    maxFillRatio: 0.82,
    expectedDifficulty: 4,
    notes: '进阶段加关：8×8、12 件物品、障碍 5 个，平衡区收紧至 ±13%。',
  },
  {
    id: 'storage-016',
    level: 16,
    seed: 116,
    tier: 'intermediate',
    width: 8,
    height: 8,
    itemCount: 12,
    blockedCount: 6,
    allowedShapes: ALL_SHAPES,
    requiredGroups: TU_BOTH,
    itemSprites: ['razor', 'earphone', 'bottle', 'shoe', 'towel', 'charger', 'sunglasses', 'hairdryer', 'socks', 'brush', 'book', 'cup'],
    balanceTolerance: 0.12,
    minFillRatio: 0.56,
    maxFillRatio: 0.84,
    expectedDifficulty: 4,
    notes: '进阶段加关：8×8、12 件物品、障碍 6 个，平衡区 ±12%，衔接挑战段。',
  },
  {
    id: 'storage-017',
    level: 17,
    seed: 117,
    tier: 'challenge',
    width: 8,
    height: 8,
    itemCount: 12,
    blockedCount: 1,
    allowedShapes: ALL_SHAPES,
    requiredGroups: CHALLENGE_GROUPS,
    itemSprites: ['razor', 'earphone', 'towel', 'book', 'umbrella', 'brush', 'sunglasses', 'cup', 'charger', 'shoe', 'hairdryer', 'socks'],
    balanceTolerance: 0.1,
    moveLimit: true,
    minFillRatio: 0.46,
    maxFillRatio: 0.72,
    expectedDifficulty: 4,
    notes: '挑战段加关：8×8、12 件物品、障碍 1 个，平衡区 ±10%，操作上限 14。',
  },
  {
    id: 'storage-018',
    level: 18,
    seed: 118,
    tier: 'challenge',
    width: 8,
    height: 8,
    itemCount: 12,
    blockedCount: 2,
    allowedShapes: ALL_SHAPES,
    requiredGroups: CHALLENGE_GROUPS,
    itemSprites: ['razor', 'earphone', 'towel', 'book', 'brush', 'shoe', 'sunglasses', 'cup', 'hairdryer', 'umbrella', 'wallet', 'bottle'],
    balanceTolerance: 0.1,
    moveLimit: true,
    minFillRatio: 0.5,
    maxFillRatio: 0.78,
    expectedDifficulty: 4,
    notes: '挑战段加关：8×8、12 件物品、障碍 2 个，平衡区 ±10%，操作上限 14。',
  },
  {
        id: 'storage-019',
    level: 19,
    tier: 'challenge',
    width: 8,
    height: 8,
    itemCount: 12,
    blockedCount: 2,
    allowedShapes: ALL_SHAPES,
    requiredGroups: CHALLENGE_GROUPS,
    balanceTolerance: 0.1,
    moveLimit: true,
    minFillRatio: 0.52,
    maxFillRatio: 0.8,
    expectedDifficulty: 4,
    notes: '挑战段：平衡区 ±10%，全部形状族，操作上限 = 物品数 + 2。',
  },
  {
        id: 'storage-020',
    level: 20,
    tier: 'challenge',
    width: 8,
    height: 8,
    itemCount: 12,
    blockedCount: 2,
    allowedShapes: ALL_SHAPES,
    requiredGroups: CHALLENGE_GROUPS,
    balanceTolerance: 0.1,
    moveLimit: true,
    minFillRatio: 0.54,
    maxFillRatio: 0.82,
    expectedDifficulty: 4,
    notes: '挑战段：平衡区 ±10%，操作上限 14；空间更紧。',
  },
  {
        id: 'storage-021',
    level: 21,
    tier: 'challenge',
    width: 8,
    height: 8,
    itemCount: 13,
    blockedCount: 2,
    allowedShapes: ALL_SHAPES,
    requiredGroups: CHALLENGE_GROUPS,
    balanceTolerance: 0.1,
    moveLimit: true,
    minFillRatio: 0.52,
    maxFillRatio: 0.8,
    expectedDifficulty: 4,
    notes: '挑战段：13 件物品，平衡区 ±10%，操作上限 15。',
  },
  {
        id: 'storage-022',
    level: 22,
    tier: 'challenge',
    width: 8,
    height: 8,
    itemCount: 13,
    blockedCount: 3,
    allowedShapes: ALL_SHAPES,
    requiredGroups: CHALLENGE_GROUPS,
    // Hand-picked so every tray footprint reads as the item's own silhouette:
    // T4 razor/hairdryer, U5 earphone/sunglasses, L5 umbrella, bar5 shoe,
    // square camera/scarf, L3 brush, mono bottle/cup, bar4 towel/wallet.
    itemSprites: [
      'razor',
      'earphone',
      'shoe',
      'camera',
      'brush',
      'scarf',
      'bottle',
      'towel',
      'wallet',
      'hairdryer',
      'umbrella',
      'cup',
      'sunglasses',
    ],
    balanceTolerance: 0.1,
    moveLimit: true,
    minFillRatio: 0.54,
    maxFillRatio: 0.82,
    expectedDifficulty: 5,
    notes: '挑战段：13 件、障碍 3 个，平衡区 ±10%，操作上限 15。',
  },
  {
        id: 'storage-023',
    level: 23,
    tier: 'challenge',
    width: 8,
    height: 8,
    itemCount: 14,
    blockedCount: 3,
    allowedShapes: ALL_SHAPES,
    requiredGroups: CHALLENGE_GROUPS,
    // Hand-picked silhouette matches: T4 razor, U5 earphone, bar4 towel/wallet,
    // square book, L4 umbrella/hairdryer, L3 brush, mono bottle/cup,
    // bar2 charger/sunglasses, bar5 shoe, S4 socks.
    itemSprites: [
      'razor',
      'earphone',
      'towel',
      'book',
      'umbrella',
      'brush',
      'wallet',
      'bottle',
      'charger',
      'cup',
      'shoe',
      'socks',
      'sunglasses',
      'hairdryer',
    ],
    balanceTolerance: 0.1,
    moveLimit: true,
    minFillRatio: 0.52,
    maxFillRatio: 0.82,
    expectedDifficulty: 5,
    notes: '挑战段：14 件物品，平衡区 ±10%，操作上限 16。',
  },
  {
        id: 'storage-024',
    level: 24,
    tier: 'challenge',
    width: 8,
    height: 8,
    itemCount: 14,
    blockedCount: 4,
    allowedShapes: ALL_SHAPES,
    requiredGroups: CHALLENGE_GROUPS,
    // Hand-picked silhouette matches: T4 razor/hairdryer, U5 earphone, bar3 sunglasses/book,
    // square wallet, L4 umbrella/shoe, bar2 charger/socks, mono bottle/cup, bar5 towel, L3 brush.
    itemSprites: [
      'razor',
      'earphone',
      'sunglasses',
      'wallet',
      'umbrella',
      'hairdryer',
      'charger',
      'bottle',
      'towel',
      'shoe',
      'cup',
      'socks',
      'book',
      'brush',
    ],
    balanceTolerance: 0.1,
    moveLimit: true,
    minFillRatio: 0.54,
    maxFillRatio: 0.84,
    expectedDifficulty: 5,
    notes: '最终关：14 件、障碍 4 个，全部形状族，平衡区 ±10%，操作上限 16。',
  },
];;;

const MAX_ATTEMPTS = 600;
const SOLVER_NODE_LIMIT = 300_000;
const CHECKED_AT = '2026-12-26T00:00:00.000Z';
const CHECKED_BY = 'storage-solver@0.1.0';

type Rng = () => number;

function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizeCells(cells: readonly GridCell[]): GridCell[] {
  const minX = Math.min(...cells.map((cell) => cell.x));
  const minY = Math.min(...cells.map((cell) => cell.y));
  return cells
    .map((cell) => ({ x: cell.x - minX, y: cell.y - minY }))
    .sort((a, b) => a.y - b.y || a.x - b.x);
}

function rotateClockwise(cells: readonly GridCell[]): GridCell[] {
  return cells.map((cell) => ({ x: -cell.y, y: cell.x }));
}

interface Orientation {
  rotation: Rotation;
  cells: GridCell[];
}

function orientationsOf(cells: readonly GridCell[]): Orientation[] {
  const seen = new Set<string>();
  const result: Orientation[] = [];
  let working = normalizeCells(cells);
  const rotations: Rotation[] = [0, 90, 180, 270];
  for (const rotation of rotations) {
    const normalized = normalizeCells(working);
    const signature = normalized.map((cell) => `${cell.x},${cell.y}`).join(';');
    if (!seen.has(signature)) {
      seen.add(signature);
      result.push({ rotation, cells: normalized });
    }
    working = rotateClockwise(normalized);
  }
  return result;
}

interface Candidate {
  rotation: Rotation;
  cells: GridCell[];
  mask: bigint;
}

function enumerateCandidates(
  shapeCells: readonly GridCell[],
  width: number,
  height: number,
  blockedMask: bigint,
): Candidate[] {
  const result: Candidate[] = [];
  for (const orientation of orientationsOf(shapeCells)) {
    const spanX = Math.max(...orientation.cells.map((cell) => cell.x)) + 1;
    const spanY = Math.max(...orientation.cells.map((cell) => cell.y)) + 1;
    for (let row = 0; row <= height - spanY; row++) {
      for (let col = 0; col <= width - spanX; col++) {
        let mask = 0n;
        const cells: GridCell[] = [];
        for (const cell of orientation.cells) {
          const x = col + cell.x;
          const y = row + cell.y;
          mask |= 1n << BigInt(y * width + x);
          cells.push({ x, y });
        }
        if ((mask & blockedMask) !== 0n) continue;
        result.push({ rotation: orientation.rotation, cells, mask });
      }
    }
  }
  return result;
}

function pickBlockedCells(
  blueprint: StorageLevelBlueprint,
  rng: Rng,
): GridCell[] {
  const total = blueprint.width * blueprint.height;
  const chosen = new Set<number>();
  while (chosen.size < blueprint.blockedCount) {
    chosen.add(Math.floor(rng() * total));
  }
  return [...chosen]
    .map((index) => ({
      x: index % blueprint.width,
      y: Math.floor(index / blueprint.width),
    }))
    .sort((a, b) => a.y - b.y || a.x - b.x);
}

function pickShapes(blueprint: StorageLevelBlueprint, rng: Rng): StorageShapeKey[] | null {
  const freeCells = blueprint.width * blueprint.height - blueprint.blockedCount;
  for (let tries = 0; tries < 200; tries++) {
    const chosen: StorageShapeKey[] = [];
    for (const group of blueprint.requiredGroups) {
      chosen.push(group[Math.floor(rng() * group.length)]!);
    }
    if (chosen.length > blueprint.itemCount) return null;
    const counts = new Map<StorageShapeKey, number>();
    for (const key of chosen) counts.set(key, (counts.get(key) ?? 0) + 1);
    while (chosen.length < blueprint.itemCount) {
      // Prefer variety: avoid picking any shape more than twice when alternatives exist.
      let pick = blueprint.allowedShapes[Math.floor(rng() * blueprint.allowedShapes.length)]!;
      for (let retry = 0; retry < 8 && (counts.get(pick) ?? 0) >= 2; retry++) {
        pick = blueprint.allowedShapes[Math.floor(rng() * blueprint.allowedShapes.length)]!;
      }
      chosen.push(pick);
      counts.set(pick, (counts.get(pick) ?? 0) + 1);
    }
    const area = chosen.reduce((sum, key) => sum + STORAGE_SHAPES[key].length, 0);
    const ratio = area / freeCells;
    if (ratio >= blueprint.minFillRatio && ratio <= blueprint.maxFillRatio) return chosen;
  }
  return null;
}

interface PackedItem {
  rotation: Rotation;
  cells: GridCell[];
}

function constructPacking(
  width: number,
  height: number,
  blocked: readonly GridCell[],
  shapes: readonly StorageShapeKey[],
  rng: Rng,
): PackedItem[] | null {
  let blockedMask = 0n;
  for (const cell of blocked) blockedMask |= 1n << BigInt(cell.y * width + cell.x);
  const candidateLists = shapes.map((key) =>
    enumerateCandidates(STORAGE_SHAPES[key], width, height, blockedMask),
  );
  const tie = shapes.map(() => rng());
  const order = shapes
    .map((_, index) => index)
    .sort(
      (a, b) =>
        candidateLists[a]!.length - candidateLists[b]!.length ||
        STORAGE_SHAPES[shapes[b]!].length - STORAGE_SHAPES[shapes[a]!].length ||
        tie[a]! - tie[b]!,
    );
  let occupied = blockedMask;
  const placed: (PackedItem | null)[] = shapes.map(() => null);
  for (const index of order) {
    const legal = candidateLists[index]!.filter((candidate) => (candidate.mask & occupied) === 0n);
    if (legal.length === 0) return null;
    const chosen = legal[Math.floor(rng() * legal.length)]!;
    placed[index] = {
      rotation: chosen.rotation,
      cells: chosen.cells.map((cell) => ({ ...cell })),
    };
    occupied |= chosen.mask;
  }
  return placed as PackedItem[];
}

function centerOfMass(
  packing: readonly PackedItem[],
  weights: readonly number[],
): { x: number; y: number } {
  let totalWeight = 0;
  let sumX = 0;
  let sumY = 0;
  packing.forEach((item, index) => {
    const weight = weights[index]!;
    const cx = item.cells.reduce((sum, cell) => sum + cell.x + 0.5, 0) / item.cells.length;
    const cy = item.cells.reduce((sum, cell) => sum + cell.y + 0.5, 0) / item.cells.length;
    totalWeight += weight;
    sumX += weight * cx;
    sumY += weight * cy;
  });
  return { x: sumX / totalWeight, y: sumY / totalWeight };
}

function isWithinBalance(
  center: { x: number; y: number },
  width: number,
  height: number,
  tolerance: number,
): boolean {
  return (
    Math.abs(center.x - width / 2) <= tolerance * width + 1e-9 &&
    Math.abs(center.y - height / 2) <= tolerance * height + 1e-9
  );
}

function assignBalancedWeights(
  packing: readonly PackedItem[],
  width: number,
  height: number,
  tolerance: number,
  rng: Rng,
): number[] | undefined {
  for (let tries = 0; tries < 120; tries++) {
    const weights = packing.map(() => 1 + Math.floor(rng() * 5));
    if (isWithinBalance(centerOfMass(packing, weights), width, height, tolerance)) {
      return weights;
    }
  }
  return undefined;
}

function placementToStep(placement: StoragePlacement): SolverStep {
  return {
    type: 'place',
    item_id: placement.itemId,
    x: Math.min(...placement.cells.map((cell) => cell.x)),
    y: Math.min(...placement.cells.map((cell) => cell.y)),
    rotation: placement.rotation,
  };
}

function shuffle<T>(values: readonly T[], rng: Rng): T[] {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

function buildLevel(
  blueprint: StorageLevelBlueprint,
  blocked: GridCell[],
  shapes: readonly StorageShapeKey[],
  weights: readonly number[] | undefined,
  solution: readonly StoragePlacement[],
): LevelDefinition {
  const seedLevel = blueprint.seed ?? blueprint.level;
  const sprites = blueprint.itemSprites ?? shuffle(STORAGE_ITEM_SPRITES, createRng(0x9e3779b9 ^ (seedLevel * 7919)));
  if (sprites.length < shapes.length) {
    throw new Error(`${blueprint.id}: itemSprites needs at least ${shapes.length} entries`);
  }
  const items = shapes.map((shape, index) => {
    const id = `item-${index + 1}`;
    const weight = weights?.[index];
    return {
      id,
      cells: STORAGE_SHAPES[shape].map((cell) => ({ x: cell.x, y: cell.y })),
      ...(weight !== undefined ? { weight } : {}),
      sprite: sprites[index % sprites.length]!,
    };
  });
  const rules = ['storage.drag_place', 'storage.rotate'];
  if (blocked.length > 0) rules.push('storage.blocked_cells');
  if (blueprint.balanceTolerance !== undefined) rules.push('storage.balance');
  if (blueprint.moveLimit) rules.push('storage.move_limit');

  const content: Record<string, unknown> = {
    items,
    allow_rotation: true,
  };
  if (blueprint.balanceTolerance !== undefined) {
    content['balance'] = {
      enabled: true,
      tolerance_ratio: blueprint.balanceTolerance,
    };
  }
  if (blueprint.moveLimit) {
    content['move_limit'] = blueprint.itemCount + 2;
  }

  const level: LevelDefinition = {
    schema_version: 1,
    id: blueprint.id,
    game: 'storage',
    version: 1,
    theme: 'suitcase',
    difficulty_tier: blueprint.tier,
    rules,
    board: {
      width: blueprint.width,
      height: blueprint.height,
      ...(blocked.length > 0
        ? { blocked_cells: blocked.map((cell) => ({ x: cell.x, y: cell.y })) }
        : {}),
    },
    goal: { type: 'place_all' },
    content,
    solver_meta: {
      status: 'verified',
      min_steps: blueprint.itemCount,
      reference_steps: blueprint.itemCount,
      solution: solution.map(placementToStep),
      checked_at: CHECKED_AT,
      checked_by: CHECKED_BY,
    },
    authoring: {
      expected_difficulty: blueprint.expectedDifficulty,
      playtest_count: 0,
      notes: blueprint.notes,
    },
  };
  return level;
}

function generateLevel(blueprint: StorageLevelBlueprint): LevelDefinition {
  // Keep shapes/targets deterministic yet independent per level and blueprint edits.
  const rng = createRng((0x53544f52 ^ Math.imul(blueprint.seed ?? blueprint.level, 2654435761)) >>> 0);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const blocked = pickBlockedCells(blueprint, rng);
    const shapes = pickShapes(blueprint, rng);
    if (!shapes) continue;
    const packing = constructPacking(blueprint.width, blueprint.height, blocked, shapes, rng);
    if (!packing) continue;

    const weights =
      blueprint.balanceTolerance !== undefined
        ? assignBalancedWeights(packing, blueprint.width, blueprint.height, blueprint.balanceTolerance, rng)
        : undefined;
    if (blueprint.balanceTolerance !== undefined && weights === undefined) continue;

    const puzzle: StoragePuzzle = {
      board: {
        width: blueprint.width,
        height: blueprint.height,
        ...(blocked.length > 0 ? { blocked } : {}),
      },
      items: shapes.map((key, index) => ({
        id: `item-${index + 1}`,
        cells: STORAGE_SHAPES[key].map((cell) => ({ x: cell.x, y: cell.y })),
        ...(weights !== undefined ? { weight: weights[index]! } : {}),
      })),
    };

    const baseResult = solveStorage(puzzle, { maxNodes: SOLVER_NODE_LIMIT });
    if (baseResult.status !== 'solved') continue;

    let solutionPlacements: readonly StoragePlacement[] = baseResult.solution.placements;
    if (blueprint.balanceTolerance !== undefined) {
      const balancedResult = solveStorage(puzzle, {
        maxNodes: SOLVER_NODE_LIMIT,
        balanceToleranceRatio: blueprint.balanceTolerance,
      });
      if (balancedResult.status !== 'solved') continue;
      solutionPlacements = balancedResult.solution.placements;
    }

    const level = buildLevel(blueprint, blocked, shapes, weights, solutionPlacements);
    const validation = validatePublishableLevel(level);
    if (!validation.ok) {
      throw new Error(
        `Generated invalid level ${blueprint.id}: ${validation.errors
          .map((issue) => `${issue.path} ${issue.message}`)
          .join('; ')}`,
      );
    }
    return level;
  }
  throw new Error(`Failed to generate ${blueprint.id} after ${MAX_ATTEMPTS} attempts`);
}

/** Generate all 24 storage levels deterministically (runtime ~ seconds). */
export function generateStorageLevels(): LevelDefinition[] {
  return STORAGE_LEVEL_BLUEPRINTS.map((blueprint) => generateLevel(blueprint));
}

/** Convert a storage level envelope back to the solver puzzle (used by tests/tools). */
export function storageLevelPuzzle(level: LevelDefinition): StoragePuzzle {
  if (level.game !== 'storage') throw new Error(`Expected storage level, got ${level.game}`);
  const content = level.content as { items?: unknown };
  if (!Array.isArray(content.items)) throw new Error(`${level.id}: content.items must be an array`);
  const items = content.items.map((raw, index) => {
    const item = raw as { id?: unknown; cells?: unknown; weight?: unknown };
    if (typeof item.id !== 'string' || !Array.isArray(item.cells)) {
      throw new Error(`${level.id}: content.items[${index}] is malformed`);
    }
    const cells = (item.cells as readonly { x: number; y: number }[]).map((cell) => ({
      x: cell.x,
      y: cell.y,
    }));
    return {
      id: item.id,
      cells,
      ...(typeof item.weight === 'number' ? { weight: item.weight } : {}),
    };
  });
  return {
    board: {
      width: level.board.width,
      height: level.board.height,
      ...(level.board.blocked_cells !== undefined
        ? { blocked: level.board.blocked_cells.map((cell) => ({ x: cell.x, y: cell.y })) }
        : {}),
    },
    items,
  };
}
