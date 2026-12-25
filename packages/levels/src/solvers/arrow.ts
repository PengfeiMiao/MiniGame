import type { GridCell } from '../types';

/**
 * Arrow (点击飞出 + 同向连锁) optimal solver.
 *
 * Own implementation for this project (no third-party arrow solver code was
 * available under a compatible license). BFS over remaining-arrow bitmasks;
 * one click is one move. Clicking a launchable arrow always removes it; when
 * `chain` is enabled, same-direction arrows behind it on the same row/column
 * auto-launch in order once their forward path is clear.
 */

export type ArrowDirection = 'up' | 'right' | 'down' | 'left';

export interface ArrowDefinition {
  id: string;
  /** Ordered tail → head. Consecutive cells are adjacent along `dir`. */
  cells: GridCell[];
  /** Required for length-1 arrows; must match the last segment otherwise. */
  dir?: ArrowDirection;
}

export interface ArrowPuzzle {
  width: number;
  height: number;
  blocked?: GridCell[];
  arrows: ArrowDefinition[];
  /** Enable same-direction chain (level 13+). Defaults to false. */
  chain?: boolean;
}

export interface ArrowClickStep {
  clickedArrowId: string;
  /** Clicked arrow followed by any auto-chained arrows, in launch order. */
  removedArrowIds: string[];
}

export type ArrowSolveResult =
  | {
      status: 'solved';
      minClicks: number;
      steps: ArrowClickStep[];
      /** First arrow to click for the in-game hint (null when board is empty). */
      hint: { arrowId: string } | null;
      visitedStates: number;
    }
  | { status: 'unsolvable'; visitedStates: number }
  | { status: 'limit_exceeded'; visitedStates: number; limit: number };

export interface ArrowSolveOptions {
  /** Safety cap on explored states (default 200_000). */
  maxStates?: number;
}

const DIRECTION_VECTORS: Record<ArrowDirection, GridCell> = {
  up: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

interface NormalizedArrow {
  id: string;
  cells: GridCell[];
  dir: ArrowDirection;
  head: GridCell;
  tail: GridCell;
  /** Bitmask for this arrow (BigInt bit at its index). */
  bit: bigint;
}

export function validateArrowPuzzle(puzzle: ArrowPuzzle): string[] {
  const errors: string[] = [];
  const { width, height } = puzzle;
  if (!Number.isInteger(width) || width < 1 || width > 100) {
    errors.push(`board.width must be an integer in 1..100, got ${width}`);
  }
  if (!Number.isInteger(height) || height < 1 || height > 100) {
    errors.push(`board.height must be an integer in 1..100, got ${height}`);
  }
  if (errors.length > 0) return errors;

  const occupied = new Set<string>();
  for (const cell of puzzle.blocked ?? []) {
    if (!Number.isInteger(cell.x) || !Number.isInteger(cell.y) || cell.x < 0 || cell.x >= width || cell.y < 0 || cell.y >= height) {
      errors.push(`blocked cell (${cell.x},${cell.y}) is out of bounds`);
      continue;
    }
    const key = cellKey(cell.x, cell.y);
    if (occupied.has(key)) errors.push(`blocked cell (${cell.x},${cell.y}) overlaps another blocked cell`);
    occupied.add(key);
  }

  const ids = new Set<string>();
  for (const arrow of puzzle.arrows) {
    if (!arrow.id) errors.push('arrow id must not be empty');
    if (ids.has(arrow.id)) errors.push(`duplicate arrow id "${arrow.id}"`);
    ids.add(arrow.id);
    if (arrow.cells.length < 1 || arrow.cells.length > 3) {
      errors.push(`arrow "${arrow.id}" must occupy 1..3 cells, got ${arrow.cells.length}`);
      continue;
    }
    for (const cell of arrow.cells) {
      if (!Number.isInteger(cell.x) || !Number.isInteger(cell.y) || cell.x < 0 || cell.x >= width || cell.y < 0 || cell.y >= height) {
        errors.push(`arrow "${arrow.id}" cell (${cell.x},${cell.y}) is out of bounds`);
      }
      const key = cellKey(cell.x, cell.y);
      if (occupied.has(key)) errors.push(`arrow "${arrow.id}" overlaps another object at (${cell.x},${cell.y})`);
      occupied.add(key);
    }
    if (arrow.cells.length === 1) {
      if (!arrow.dir) errors.push(`length-1 arrow "${arrow.id}" must declare dir`);
      continue;
    }
    const tail = arrow.cells[0]!;
    const head = arrow.cells[arrow.cells.length - 1]!;
    const dx = Math.sign(head.x - tail.x);
    const dy = Math.sign(head.y - tail.y);
    const derived = (Object.keys(DIRECTION_VECTORS) as ArrowDirection[]).find((direction) => {
      const vector = DIRECTION_VECTORS[direction];
      return vector.x === dx && vector.y === dy;
    });
    if (!derived) {
      errors.push(`arrow "${arrow.id}" cells must form a straight horizontal or vertical line`);
      continue;
    }
    if (arrow.dir && arrow.dir !== derived) {
      errors.push(`arrow "${arrow.id}" dir "${arrow.dir}" does not match its cell chain ("${derived}")`);
    }
    const vector = DIRECTION_VECTORS[derived];
    for (let i = 0; i < arrow.cells.length - 1; i++) {
      const a = arrow.cells[i]!;
      const b = arrow.cells[i + 1]!;
      if (b.x - a.x !== vector.x || b.y - a.y !== vector.y) {
        errors.push(`arrow "${arrow.id}" cells must be contiguous and ordered tail → head`);
        break;
      }
    }
  }
  return errors;
}

function normalizeArrows(puzzle: ArrowPuzzle): NormalizedArrow[] {
  return puzzle.arrows.map((arrow, index) => {
    const cells = arrow.cells.map((cell) => ({ ...cell }));
    const head = cells[cells.length - 1]!;
    const tail = cells[0]!;
    let dir: ArrowDirection;
    if (cells.length >= 2) {
      const prev = cells[cells.length - 2]!;
      const dx = Math.sign(head.x - prev.x);
      const dy = Math.sign(head.y - prev.y);
      dir = (Object.keys(DIRECTION_VECTORS) as ArrowDirection[]).find((direction) => {
        const vector = DIRECTION_VECTORS[direction];
        return vector.x === dx && vector.y === dy;
      })!;
    } else {
      dir = arrow.dir!;
    }
    return { id: arrow.id, cells, dir, head, tail, bit: 1n << BigInt(index) };
  });
}

interface GridContext {
  width: number;
  height: number;
  blocked: ReadonlySet<string>;
  /** Cell → arrow index for all arrow cells. */
  cellArrow: ReadonlyMap<string, number>;
}

function buildContext(puzzle: ArrowPuzzle, arrows: NormalizedArrow[]): GridContext {
  const blocked = new Set<string>();
  for (const cell of puzzle.blocked ?? []) blocked.add(cellKey(cell.x, cell.y));
  const cellArrow = new Map<string, number>();
  arrows.forEach((arrow, index) => {
    for (const cell of arrow.cells) cellArrow.set(cellKey(cell.x, cell.y), index);
  });
  return { width: puzzle.width, height: puzzle.height, blocked, cellArrow };
}

function pathIsClear(index: number, mask: bigint, arrows: NormalizedArrow[], context: GridContext): boolean {
  const arrow = arrows[index]!;
  const vector = DIRECTION_VECTORS[arrow.dir];
  let x = arrow.head.x + vector.x;
  let y = arrow.head.y + vector.y;
  while (x >= 0 && x < context.width && y >= 0 && y < context.height) {
    const key = cellKey(x, y);
    if (context.blocked.has(key)) return false;
    const other = context.cellArrow.get(key);
    if (other !== undefined) {
      const bit = arrows[other]!.bit;
      if ((mask & bit) !== 0n) return false;
    }
    x += vector.x;
    y += vector.y;
  }
  return true;
}

function isBehind(candidate: NormalizedArrow, reference: NormalizedArrow): boolean {
  if (candidate.dir !== reference.dir) return false;
  switch (reference.dir) {
    case 'right':
      return candidate.head.y === reference.tail.y && candidate.head.x < reference.tail.x;
    case 'left':
      return candidate.head.y === reference.tail.y && candidate.head.x > reference.tail.x;
    case 'down':
      return candidate.head.x === reference.tail.x && candidate.head.y < reference.tail.y;
    case 'up':
      return candidate.head.x === reference.tail.x && candidate.head.y > reference.tail.y;
  }
}

function behindDistance(candidate: NormalizedArrow, reference: NormalizedArrow): number {
  switch (reference.dir) {
    case 'right':
      return reference.tail.x - candidate.head.x;
    case 'left':
      return candidate.head.x - reference.tail.x;
    case 'down':
      return reference.tail.y - candidate.head.y;
    case 'up':
      return candidate.head.y - reference.tail.y;
  }
}

function resolveClick(
  clickedIndex: number,
  mask: bigint,
  arrows: NormalizedArrow[],
  context: GridContext,
  chain: boolean,
): { mask: bigint; removedIndices: number[] } {
  let nextMask = mask & ~arrows[clickedIndex]!.bit;
  const removedIndices = [clickedIndex];
  let reference = arrows[clickedIndex]!;

  if (chain) {
    for (;;) {
      let bestIndex = -1;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (let i = 0; i < arrows.length; i++) {
        const candidate = arrows[i]!;
        if ((nextMask & candidate.bit) === 0n) continue;
        if (!isBehind(candidate, reference)) continue;
        if (!pathIsClear(i, nextMask, arrows, context)) continue;
        const distance = behindDistance(candidate, reference);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestIndex = i;
        }
      }
      if (bestIndex < 0) break;
      nextMask &= ~arrows[bestIndex]!.bit;
      removedIndices.push(bestIndex);
      reference = arrows[bestIndex]!;
    }
  }
  return { mask: nextMask, removedIndices };
}

/**
 * BFS minimum-click solver. Clicking a launchable arrow costs 1 click and
 * removes it (plus chained arrows when `puzzle.chain` is true). Returns the
 * optimal click sequence, the first-step hint, and states visited.
 */
export function solveArrow(puzzle: ArrowPuzzle, options: ArrowSolveOptions = {}): ArrowSolveResult {
  const issues = validateArrowPuzzle(puzzle);
  if (issues.length > 0) throw new Error(`Invalid arrow puzzle: ${issues.join('; ')}`);

  const arrows = normalizeArrows(puzzle);
  const context = buildContext(puzzle, arrows);
  const totalMask = arrows.reduce((mask, arrow) => mask | arrow.bit, 0n);
  const chain = puzzle.chain ?? false;
  const limit = options.maxStates ?? 200_000;

  if (totalMask === 0n) {
    return { status: 'solved', minClicks: 0, steps: [], hint: null, visitedStates: 1 };
  }

  const visited = new Set<bigint>([totalMask]);
  const parent = new Map<bigint, { prev: bigint | null; step: ArrowClickStep | null }>();
  parent.set(totalMask, { prev: null, step: null });

  const queue: bigint[] = [totalMask];
  let head = 0;
  let visitedStates = 1;

  while (head < queue.length) {
    const mask = queue[head++]!;
    for (let i = 0; i < arrows.length; i++) {
      const arrow = arrows[i]!;
      if ((mask & arrow.bit) === 0n) continue;
      if (!pathIsClear(i, mask, arrows, context)) continue;
      const resolved = resolveClick(i, mask, arrows, context, chain);
      const nextMask = resolved.mask;
      if (visited.has(nextMask)) continue;
      visited.add(nextMask);
      visitedStates++;
      if (visitedStates > limit) {
        return { status: 'limit_exceeded', visitedStates, limit };
      }
      const step: ArrowClickStep = {
        clickedArrowId: arrow.id,
        removedArrowIds: resolved.removedIndices.map((index) => arrows[index]!.id),
      };
      parent.set(nextMask, { prev: mask, step });
      if (nextMask === 0n) {
        const steps: ArrowClickStep[] = [];
        let cursor: bigint | null = nextMask;
        while (cursor !== null) {
          const entry = parent.get(cursor);
          if (!entry || entry.step === null) break;
          steps.push(entry.step);
          cursor = entry.prev;
        }
        steps.reverse();
        return {
          status: 'solved',
          minClicks: steps.length,
          steps,
          hint: steps.length > 0 ? { arrowId: steps[0]!.clickedArrowId } : null,
          visitedStates,
        };
      }
      queue.push(nextMask);
    }
  }

  return { status: 'unsolvable', visitedStates };
}
