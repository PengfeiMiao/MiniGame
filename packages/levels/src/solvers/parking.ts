import type { GridCell } from '../types';

/**
 * Parking (Rush Hour) optimal solver.
 *
 * Adapted from Kingsley1116/unblock-me-solver (MIT, commit
 * 0349391a66367164db4accd006c908563caa6f9b): BFS over slide moves with
 * state hashing and parent reconstruction. Extended for this project:
 * variable 6×6–8×8 boards, blocked cells (cones/pillars), string vehicle ids,
 * and a target vehicle that exits through the right edge.
 * See THIRD_PARTY_NOTICES.md for the full MIT notice.
 */

export type ParkingOrientation = 'horizontal' | 'vertical';
export type ParkingDirection = 'left' | 'right' | 'up' | 'down';

export interface ParkingVehicle {
  id: string;
  row: number;
  col: number;
  size: number;
  orientation: ParkingOrientation;
  /** Exactly one vehicle must be the target; it must be horizontal. */
  isTarget?: boolean;
}

export interface ParkingBoard {
  width: number;
  height: number;
  blocked?: GridCell[];
}

export interface ParkingPuzzle {
  board: ParkingBoard;
  vehicles: ParkingVehicle[];
}

export interface ParkingMove {
  vehicleId: string;
  direction: ParkingDirection;
  distance: number;
}

export type ParkingSolveResult =
  | {
      status: 'solved';
      minSteps: number;
      moves: ParkingMove[];
      /** First move of the optimal solution (null when already at the exit). */
      hint: ParkingMove | null;
      visitedStates: number;
    }
  | { status: 'unsolvable'; visitedStates: number }
  | { status: 'limit_exceeded'; visitedStates: number; limit: number };

export interface ParkingSolveOptions {
  /** Safety cap on explored states (default 200_000). */
  maxStates?: number;
}

function cellKey(col: number, row: number): string {
  return `${col},${row}`;
}

function vehicleCells(vehicle: ParkingVehicle): GridCell[] {
  const cells: GridCell[] = [];
  for (let i = 0; i < vehicle.size; i++) {
    cells.push({
      x: vehicle.orientation === 'horizontal' ? vehicle.col + i : vehicle.col,
      y: vehicle.orientation === 'horizontal' ? vehicle.row : vehicle.row + i,
    });
  }
  return cells;
}

/** Returns a list of human-readable layout errors; empty means valid. */
export function validateParkingPuzzle(puzzle: ParkingPuzzle): string[] {
  const errors: string[] = [];
  const { width, height } = puzzle.board;
  if (!Number.isInteger(width) || width < 1 || width > 100) {
    errors.push(`board.width must be an integer in 1..100, got ${width}`);
  }
  if (!Number.isInteger(height) || height < 1 || height > 100) {
    errors.push(`board.height must be an integer in 1..100, got ${height}`);
  }
  if (errors.length > 0) return errors;

  const blocked = new Set<string>();
  for (const cell of puzzle.board.blocked ?? []) {
    if (!Number.isInteger(cell.x) || !Number.isInteger(cell.y) || cell.x < 0 || cell.x >= width || cell.y < 0 || cell.y >= height) {
      errors.push(`blocked cell (${cell.x},${cell.y}) is out of bounds`);
      continue;
    }
    const key = cellKey(cell.x, cell.y);
    if (blocked.has(key)) errors.push(`duplicate blocked cell (${cell.x},${cell.y})`);
    blocked.add(key);
  }

  const ids = new Set<string>();
  const occupied = new Map<string, string>();
  let targets = 0;
  for (const vehicle of puzzle.vehicles) {
    if (!vehicle.id) errors.push('vehicle id must not be empty');
    if (ids.has(vehicle.id)) errors.push(`duplicate vehicle id "${vehicle.id}"`);
    ids.add(vehicle.id);
    if (!Number.isInteger(vehicle.size) || vehicle.size < 1) {
      errors.push(`vehicle "${vehicle.id}" has invalid size ${vehicle.size}`);
      continue;
    }
    if (!Number.isInteger(vehicle.row) || !Number.isInteger(vehicle.col)) {
      errors.push(`vehicle "${vehicle.id}" must use integer coordinates`);
      continue;
    }
    if (vehicle.isTarget) {
      targets++;
      if (vehicle.orientation !== 'horizontal') {
        errors.push(`target vehicle "${vehicle.id}" must be horizontal to exit right`);
      }
    }
    for (const cell of vehicleCells(vehicle)) {
      if (cell.x < 0 || cell.x >= width || cell.y < 0 || cell.y >= height) {
        errors.push(`vehicle "${vehicle.id}" cell (${cell.x},${cell.y}) is out of bounds`);
        continue;
      }
      const key = cellKey(cell.x, cell.y);
      if (blocked.has(key)) errors.push(`vehicle "${vehicle.id}" overlaps blocked cell (${cell.x},${cell.y})`);
      const other = occupied.get(key);
      if (other) errors.push(`vehicle "${vehicle.id}" overlaps vehicle "${other}" at (${cell.x},${cell.y})`);
      occupied.set(key, vehicle.id);
    }
  }
  if (targets !== 1) errors.push(`expected exactly one target vehicle, found ${targets}`);
  return errors;
}

export function cloneParkingVehicles(vehicles: ParkingVehicle[]): ParkingVehicle[] {
  return vehicles.map((vehicle) => ({ ...vehicle }));
}

export function applyParkingMove(vehicles: ParkingVehicle[], move: ParkingMove): ParkingVehicle[] {
  return vehicles.map((vehicle) => {
    if (vehicle.id !== move.vehicleId) return { ...vehicle };
    const next = { ...vehicle };
    switch (move.direction) {
      case 'left':
        next.col -= move.distance;
        break;
      case 'right':
        next.col += move.distance;
        break;
      case 'up':
        next.row -= move.distance;
        break;
      case 'down':
        next.row += move.distance;
        break;
    }
    return next;
  });
}

export function isParkingGoal(vehicles: ParkingVehicle[], width: number): boolean {
  const target = vehicles.find((vehicle) => vehicle.isTarget);
  if (!target) return false;
  return target.col + target.size === width;
}

type MutableAxis = 'col' | 'row';

interface IndexedVehicle extends ParkingVehicle {
  /** Index in the position vector; same order as puzzle.vehicles. */
  axis: MutableAxis;
}

function flattenState(
  vehicles: IndexedVehicle[],
  positions: number[],
): { col: number; row: number; size: number; orientation: ParkingOrientation }[] {
  return vehicles.map((vehicle, index) => {
    const position = positions[index]!;
    return {
      col: vehicle.axis === 'col' ? position : vehicle.col,
      row: vehicle.axis === 'row' ? position : vehicle.row,
      size: vehicle.size,
      orientation: vehicle.orientation,
    };
  });
}

function generateMoves(
  width: number,
  height: number,
  blocked: ReadonlySet<string>,
  vehicles: IndexedVehicle[],
  positions: number[],
): ParkingMove[] {
  const flat = flattenState(vehicles, positions);
  const occupied = new Set<string>(blocked);
  for (const vehicle of flat) {
    for (let k = 0; k < vehicle.size; k++) {
      const col = vehicle.orientation === 'horizontal' ? vehicle.col + k : vehicle.col;
      const row = vehicle.orientation === 'horizontal' ? vehicle.row : vehicle.row + k;
      occupied.add(cellKey(col, row));
    }
  }

  const result: ParkingMove[] = [];
  for (let i = 0; i < vehicles.length; i++) {
    const vehicle = vehicles[i]!;
    const position = positions[i]!;
    const horizontal = vehicle.orientation === 'horizontal';
    const fixed = horizontal ? vehicle.row : vehicle.col;
    const limit = horizontal ? width : height;
    const maxPosition = limit - vehicle.size;

    // Negative direction: left (horizontal) or up (vertical).
    for (let step = 1; position - step >= 0; step++) {
      const cell = horizontal
        ? cellKey(position - step, fixed)
        : cellKey(fixed, position - step);
      if (occupied.has(cell)) break;
      result.push({
        vehicleId: vehicle.id,
        direction: horizontal ? 'left' : 'up',
        distance: step,
      });
    }

    // Positive direction: right (horizontal) or down (vertical).
    for (let step = 1; position + step <= maxPosition; step++) {
      const leading = position + vehicle.size - 1 + step;
      const cell = horizontal ? cellKey(leading, fixed) : cellKey(fixed, leading);
      if (occupied.has(cell)) break;
      result.push({
        vehicleId: vehicle.id,
        direction: horizontal ? 'right' : 'down',
        distance: step,
      });
    }
  }
  return result;
}

function applyMoveToPositions(positions: number[], vehicles: IndexedVehicle[], move: ParkingMove): number[] {
  const next = positions.slice();
  const index = vehicles.findIndex((vehicle) => vehicle.id === move.vehicleId);
  if (index < 0) return next;
  const delta = move.direction === 'right' || move.direction === 'down'
    ? move.distance
    : -move.distance;
  next[index] = next[index]! + delta;
  return next;
}

function reconstructPath(
  parent: ReadonlyMap<string, { prev: string | null; move: ParkingMove | null }>,
  finalKey: string,
): ParkingMove[] {
  const moves: ParkingMove[] = [];
  let cursor: string | null = finalKey;
  while (cursor !== null) {
    const entry = parent.get(cursor);
    if (!entry || entry.move === null) break;
    moves.push(entry.move);
    cursor = entry.prev;
  }
  moves.reverse();
  return moves;
}

/**
 * BFS shortest-move solver. A move is one drag of a single vehicle along its
 * axis (any distance, one step cost). Solved when the target vehicle's right
 * edge reaches the exit column (board width - 1); the exit drive animation
 * is presentation only and does not add a step.
 */
export function solveParking(puzzle: ParkingPuzzle, options: ParkingSolveOptions = {}): ParkingSolveResult {
  const issues = validateParkingPuzzle(puzzle);
  if (issues.length > 0) throw new Error(`Invalid parking puzzle: ${issues.join('; ')}`);

  const { width, height } = puzzle.board;
  const blocked = new Set((puzzle.board.blocked ?? []).map((cell) => cellKey(cell.x, cell.y)));
  const indexed: IndexedVehicle[] = puzzle.vehicles.map((vehicle) => ({
    ...vehicle,
    axis: vehicle.orientation === 'horizontal' ? 'col' : 'row',
  }));
  const targetIndex = indexed.findIndex((vehicle) => vehicle.isTarget);
  const target = indexed[targetIndex]!;
  const initialPositions = indexed.map((vehicle) =>
    vehicle.orientation === 'horizontal' ? vehicle.col : vehicle.row,
  );
  const limit = options.maxStates ?? 200_000;

  const keyOf = (positions: number[]): string => positions.join(',');
  const initialKey = keyOf(initialPositions);

  const visited = new Set<string>([initialKey]);
  const parent = new Map<string, { prev: string | null; move: ParkingMove | null }>();
  parent.set(initialKey, { prev: null, move: null });

  const queue: number[][] = [initialPositions];
  let head = 0;
  let visitedStates = 1;

  while (head < queue.length) {
    const positions = queue[head++]!;
    const stateKey = keyOf(positions);

    if (positions[targetIndex]! + target.size === width) {
      const moves = reconstructPath(parent, stateKey);
      return {
        status: 'solved',
        minSteps: moves.length,
        moves,
        hint: moves[0] ?? null,
        visitedStates,
      };
    }

    const moves = generateMoves(width, height, blocked, indexed, positions);
    for (const move of moves) {
      const nextPositions = applyMoveToPositions(positions, indexed, move);
      const nextKey = keyOf(nextPositions);
      if (visited.has(nextKey)) continue;
      visited.add(nextKey);
      visitedStates++;
      if (visitedStates > limit) {
        return { status: 'limit_exceeded', visitedStates, limit };
      }
      parent.set(nextKey, { prev: stateKey, move });
      queue.push(nextPositions);
    }
  }

  return { status: 'unsolvable', visitedStates };
}
