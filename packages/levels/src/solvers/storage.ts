import type { GridCell } from '../types';

/**
 * Storage (装箱时刻) placement solver — own implementation.
 *
 * Backtracking with MRV (minimum remaining values) over 90°-rotated shapes.
 * Unlike classic exact cover (dlxlib / dmarchuk polyomino solver), this game
 * allows empty cells, blocked cells, weights, and an optional balance
 * constraint for 3★; keeping it dependency-free also simplifies hint
 * extraction and level generation. Chosen after the W2 spike, see
 * docs/decisions/W2-开源复用决策.md.
 */

export interface StorageItem {
  id: string;
  /** Shape cells relative to its own top-left bounding box. */
  cells: GridCell[];
  /** Weight 1–5 for levels 7+; defaults to 1. */
  weight?: number;
}

export interface StoragePuzzle {
  board: {
    width: number;
    height: number;
    blocked?: GridCell[];
  };
  items: StorageItem[];
}

export type Rotation = 0 | 90 | 180 | 270;

export interface StoragePlacement {
  itemId: string;
  cells: GridCell[];
  rotation: Rotation;
}

export interface StorageSolution {
  placements: StoragePlacement[];
  centerOfMass: { x: number; y: number };
  /** True when center of mass is inside the requested balance band. */
  balanced: boolean;
  nodes: number;
}

export type StorageSolveResult =
  | { status: 'solved'; solution: StorageSolution }
  | { status: 'unsolvable'; nodes: number }
  | { status: 'limit_exceeded'; nodes: number; limit: number };

export interface StorageSolveOptions {
  /** Safety cap on search nodes (default 500_000). */
  maxNodes?: number;
  /**
   * Require center of mass within center ± toleranceRatio * board size on
   * both axes (e.g. 0.35 for ±35% box width). Omit to accept any placement.
   */
  balanceToleranceRatio?: number;
  /**
   * Already-placed items that stay fixed while solving the remaining items. Their weight and
   * centroid participate in the center-of-mass check so hints keep a balanced completion reachable.
   */
  fixedItems?: ReadonlyArray<{ cells: readonly GridCell[]; weight?: number }>;
}

function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

function normalizeCells(cells: GridCell[]): GridCell[] {
  const minX = Math.min(...cells.map((cell) => cell.x));
  const minY = Math.min(...cells.map((cell) => cell.y));
  return cells
    .map((cell) => ({ x: cell.x - minX, y: cell.y - minY }))
    .sort((a, b) => (a.y - b.y) || (a.x - b.x));
}

function rotateClockwise(cells: GridCell[]): GridCell[] {
  return cells.map((cell) => ({ x: -cell.y, y: cell.x }));
}

function orientationsOf(item: StorageItem): { rotation: Rotation; cells: GridCell[] }[] {
  const seen = new Set<string>();
  const result: { rotation: Rotation; cells: GridCell[] }[] = [];
  let working = normalizeCells(item.cells);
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

export function validateStoragePuzzle(puzzle: StoragePuzzle): string[] {
  const errors: string[] = [];
  const { width, height } = puzzle.board;
  if (!Number.isInteger(width) || width < 1 || width > 100) {
    errors.push(`board.width must be an integer in 1..100, got ${width}`);
  }
  if (!Number.isInteger(height) || height < 1 || height > 100) {
    errors.push(`board.height must be an integer in 1..100, got ${height}`);
  }
  if (errors.length > 0) return errors;

  const occupied = new Set<string>();
  for (const cell of puzzle.board.blocked ?? []) {
    if (!Number.isInteger(cell.x) || !Number.isInteger(cell.y) || cell.x < 0 || cell.x >= width || cell.y < 0 || cell.y >= height) {
      errors.push(`blocked cell (${cell.x},${cell.y}) is out of bounds`);
      continue;
    }
    const key = cellKey(cell.x, cell.y);
    if (occupied.has(key)) errors.push(`duplicate blocked cell (${cell.x},${cell.y})`);
    occupied.add(key);
  }

  const ids = new Set<string>();
  let totalCells = 0;
  for (const item of puzzle.items) {
    if (!item.id) errors.push('item id must not be empty');
    if (ids.has(item.id)) errors.push(`duplicate item id "${item.id}"`);
    ids.add(item.id);
    if (!Array.isArray(item.cells) || item.cells.length === 0) {
      errors.push(`item "${item.id}" must contain at least one cell`);
      continue;
    }
    totalCells += item.cells.length;
    const seenCells = new Set<string>();
    for (const cell of item.cells) {
      if (!Number.isInteger(cell.x) || !Number.isInteger(cell.y)) {
        errors.push(`item "${item.id}" cell (${cell.x},${cell.y}) must be integer coordinates`);
        continue;
      }
      const key = cellKey(cell.x, cell.y);
      if (seenCells.has(key)) errors.push(`item "${item.id}" has duplicate cell (${cell.x},${cell.y})`);
      seenCells.add(key);
    }
    if (item.weight !== undefined && (!Number.isFinite(item.weight) || item.weight <= 0)) {
      errors.push(`item "${item.id}" weight must be a positive number`);
    }
  }
  const freeCells = width * height - occupied.size;
  if (totalCells > freeCells) {
    errors.push(`items need ${totalCells} cells but board only has ${freeCells} free cells`);
  }
  return errors;
}

interface Candidate {
  rotation: Rotation;
  cells: GridCell[];
  mask: bigint;
}

function generateCandidates(item: StorageItem, width: number, height: number, blockedMask: bigint): Candidate[] {
  const candidates: Candidate[] = [];
  for (const orientation of orientationsOf(item)) {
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
        candidates.push({ rotation: orientation.rotation, cells, mask });
      }
    }
  }
  return candidates;
}

function centerOfMassOf(
  puzzle: StoragePuzzle,
  placed: ReadonlyArray<Candidate | null>,
  fixedItems: ReadonlyArray<{ cells: readonly GridCell[]; weight?: number }> = [],
): { x: number; y: number } {
  let totalWeight = 0;
  let sumX = 0;
  let sumY = 0;
  const add = (cells: readonly GridCell[], weight: number): void => {
    if (cells.length === 0) return;
    const cx = cells.reduce((sum, cell) => sum + cell.x + 0.5, 0) / cells.length;
    const cy = cells.reduce((sum, cell) => sum + cell.y + 0.5, 0) / cells.length;
    totalWeight += weight;
    sumX += weight * cx;
    sumY += weight * cy;
  };
  for (const fixed of fixedItems) add(fixed.cells, fixed.weight ?? 1);
  puzzle.items.forEach((item, index) => {
    const candidate = placed[index];
    if (!candidate) return;
    add(candidate.cells, item.weight ?? 1);
  });
  return totalWeight > 0 ? { x: sumX / totalWeight, y: sumY / totalWeight } : { x: 0, y: 0 };
}

function isBalanced(
  puzzle: StoragePuzzle,
  center: { x: number; y: number },
  toleranceRatio: number,
): boolean {
  const { width, height } = puzzle.board;
  const dx = Math.abs(center.x - width / 2);
  const dy = Math.abs(center.y - height / 2);
  return dx <= toleranceRatio * width + 1e-9 && dy <= toleranceRatio * height + 1e-9;
}

/**
 * Find one valid placement of all items. Empty cells are allowed. When
 * `balanceToleranceRatio` is provided, only placements whose weighted center
 * of mass lies inside the tolerance band are accepted (3★ check).
 */
export function solveStorage(puzzle: StoragePuzzle, options: StorageSolveOptions = {}): StorageSolveResult {
  const issues = validateStoragePuzzle(puzzle);
  if (issues.length > 0) throw new Error(`Invalid storage puzzle: ${issues.join('; ')}`);

  const { width, height } = puzzle.board;
  const limit = options.maxNodes ?? 500_000;
  const tolerance = options.balanceToleranceRatio;
  const fixedItems = options.fixedItems ?? [];

  let blockedMask = 0n;
  for (const cell of puzzle.board.blocked ?? []) {
    blockedMask |= 1n << BigInt(cell.y * width + cell.x);
  }
  const candidateLists = puzzle.items.map((item) => generateCandidates(item, width, height, blockedMask));
  // Search the most constrained items first to reduce branching.
  const order = puzzle.items
    .map((_, index) => index)
    .sort((a, b) => (candidateLists[a]!.length - candidateLists[b]!.length) || (puzzle.items[b]!.cells.length - puzzle.items[a]!.cells.length));

  const placed: (Candidate | null)[] = puzzle.items.map(() => null);
  let nodes = 0;
  let hitLimit = false;
  let solution: StorageSolution | null = null;

  function search(occupied: bigint, placedCount: number): void {
    if (solution || hitLimit) return;
    nodes++;
    if (nodes > limit) {
      hitLimit = true;
      return;
    }
    if (placedCount === puzzle.items.length) {
      const center = centerOfMassOf(puzzle, placed, fixedItems);
      if (tolerance === undefined || isBalanced(puzzle, center, tolerance)) {
        solution = {
          placements: puzzle.items.map((item, index) => {
            const candidate = placed[index]!;
            return {
              itemId: item.id,
              cells: candidate.cells.map((cell) => ({ ...cell })),
              rotation: candidate.rotation,
            };
          }),
          centerOfMass: center,
          balanced: tolerance === undefined ? isBalanced(puzzle, center, 0.35) : true,
          nodes,
        };
      }
      return;
    }

    // MRV: pick the unplaced item with the fewest currently legal candidates.
    let bestItem = -1;
    let bestCandidates: Candidate[] = [];
    for (const itemIndex of order) {
      if (placed[itemIndex]) continue;
      const legal = candidateLists[itemIndex]!.filter((candidate) => (candidate.mask & occupied) === 0n);
      if (legal.length === 0) return; // dead end
      if (bestItem < 0 || legal.length < bestCandidates.length) {
        bestItem = itemIndex;
        bestCandidates = legal;
        if (legal.length === 1) break;
      }
    }
    if (bestItem < 0) return;

    for (const candidate of bestCandidates) {
      if (solution || hitLimit) return;
      placed[bestItem] = candidate;
      search(occupied | candidate.mask, placedCount + 1);
      placed[bestItem] = null;
    }
  }

  search(0n, 0);
  const found = ((): StorageSolution | null => solution)();
  if (found) {
    return {
      status: 'solved',
      solution: {
        placements: found.placements,
        centerOfMass: found.centerOfMass,
        balanced: found.balanced,
        nodes,
      },
    };
  }
  if (hitLimit) return { status: 'limit_exceeded', nodes, limit };
  return { status: 'unsolvable', nodes };
}
