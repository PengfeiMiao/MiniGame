import {
  solveStorage,
  type GridCell,
  type LevelDefinition,
  type LevelValidationIssue,
  type StoragePuzzle,
  type Rotation,
} from '@minigame/levels';

/** Pure TypeScript rules/state machine for 装箱时刻 (storage), levels 1–24. */

export interface StorageLevelItem {
  id: string;
  cells: GridCell[];
  /** Weight 1–5 used by the level 7+ balance differentiator. */
  weight?: number;
  /** Optional art icon key (e.g. "camera", "cup") assigned by the level set. */
  sprite?: string;
}

export interface StorageBalanceConfig {
  enabled?: boolean;
  /** Center-of-mass tolerance as a ratio of board width/height (default 0.35). */
  toleranceRatio?: number;
}

export interface StorageLevelConfig {
  board: {
    width: number;
    height: number;
    blocked?: GridCell[];
  };
  items: StorageLevelItem[];
  allowRotation?: boolean;
  balance?: StorageBalanceConfig;
  /** Optional move cap for challenge levels (successful placements). */
  moveLimit?: number;
}

export type StorageRotation = Rotation;

export interface StoragePlacementState {
  itemId: string;
  /** Top-left anchor of the normalized rotated shape. */
  x: number;
  y: number;
  rotation: StorageRotation;
  cells: GridCell[];
}

export type StorageGameEvent =
  | { type: 'placed'; itemId: string; cells: GridCell[] }
  | { type: 'moved'; itemId: string; cells: GridCell[] }
  | { type: 'retrieved'; itemId: string }
  | { type: 'rotated'; itemId: string; rotation: StorageRotation }
  | { type: 'won' }
  | { type: 'failed'; reason: 'move_limit' };

export interface StorageActionResult {
  ok: boolean;
  reason?: string;
  events: StorageGameEvent[];
}

export type StorageGameStatus = 'playing' | 'won' | 'failed';

export interface StorageGameState {
  placements: Record<string, StoragePlacementState>;
  moves: number;
  undoCount: number;
  status: StorageGameStatus;
  failureReason?: 'move_limit';
}

export interface StorageHint {
  itemId: string;
  x: number;
  y: number;
  rotation: StorageRotation;
  cells: GridCell[];
}

interface Snapshot {
  placements: Record<string, StoragePlacementState>;
  moves: number;
  status: StorageGameStatus;
  failureReason?: 'move_limit';
}

interface NormalizedItem {
  id: string;
  item: StorageLevelItem;
  weight: number;
  normalizedCells: GridCell[];
}

const ROTATIONS: StorageRotation[] = [0, 90, 180, 270];

function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

function normalizeCells(cells: GridCell[]): GridCell[] {
  if (cells.length === 0) return [];
  const minX = Math.min(...cells.map((cell) => cell.x));
  const minY = Math.min(...cells.map((cell) => cell.y));
  return cells
    .map((cell) => ({ x: cell.x - minX, y: cell.y - minY }))
    .sort((a, b) => (a.y - b.y) || (a.x - b.x));
}

function rotateClockwise(cells: GridCell[]): GridCell[] {
  return normalizeCells(cells.map((cell) => ({ x: -cell.y, y: cell.x })));
}

function shapeAtRotation(item: NormalizedItem, rotation: StorageRotation): GridCell[] {
  let shape = item.normalizedCells;
  const steps = ROTATIONS.indexOf(rotation);
  for (let i = 0; i < steps; i++) shape = rotateClockwise(shape);
  return shape;
}

function clonePlacements(
  placements: Record<string, StoragePlacementState>,
): Record<string, StoragePlacementState> {
  const copy: Record<string, StoragePlacementState> = {};
  for (const [id, placement] of Object.entries(placements)) {
    copy[id] = {
      ...placement,
      cells: placement.cells.map((cell) => ({ ...cell })),
    };
  }
  return copy;
}

function cloneState(state: StorageGameState): StorageGameState {
  const copy: StorageGameState = {
    placements: clonePlacements(state.placements),
    moves: state.moves,
    undoCount: state.undoCount,
    status: state.status,
  };
  if (state.failureReason !== undefined) copy.failureReason = state.failureReason;
  return copy;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseStorageItem(raw: unknown, index: number): StorageLevelItem {
  if (!isRecord(raw)) throw new Error(`content.items[${index}] must be an object`);
  const id = raw['id'];
  if (typeof id !== 'string' || id.length === 0) {
    throw new Error(`content.items[${index}].id must be a non-empty string`);
  }
  const rawCells = raw['cells'];
  if (!Array.isArray(rawCells)) throw new Error(`content.items[${index}].cells must be an array`);
  const cells = rawCells.map((cell, cellIndex) => {
    if (!isRecord(cell) || typeof cell['x'] !== 'number' || typeof cell['y'] !== 'number') {
      throw new Error(`content.items[${index}].cells[${cellIndex}] must be { x: number, y: number }`);
    }
    return { x: cell['x'], y: cell['y'] };
  });
  const item: StorageLevelItem = { id, cells };
  if (typeof raw['weight'] === 'number') item.weight = raw['weight'];
  if (typeof raw['sprite'] === 'string') item.sprite = raw['sprite'];
  return item;
}

/**
 * Map a persisted storage level envelope (board + content) to the pure
 * StorageLevelConfig consumed by StorageGame.
 */
export function storageLevelToConfig(level: LevelDefinition): StorageLevelConfig {
  if (level.game !== 'storage') {
    throw new Error(`Expected a storage level, got ${level.game}`);
  }
  const content = level.content;
  const rawItems = content['items'];
  if (!Array.isArray(rawItems)) throw new Error(`${level.id}: content.items must be an array`);
  if (typeof content['allow_rotation'] !== 'boolean' && content['allow_rotation'] !== undefined) {
    throw new Error(`${level.id}: content.allow_rotation must be a boolean when present`);
  }
  const items = rawItems.map((raw, index) => parseStorageItem(raw, index));

  const board: StorageLevelConfig['board'] = {
    width: level.board.width,
    height: level.board.height,
  };
  if (level.board.blocked_cells !== undefined && level.board.blocked_cells.length > 0) {
    board.blocked = level.board.blocked_cells.map((cell) => ({ x: cell.x, y: cell.y }));
  }

  const config: StorageLevelConfig = {
    board,
    items,
    allowRotation: content['allow_rotation'] !== false,
  };

  const rawBalance = content['balance'];
  if (rawBalance !== undefined) {
    if (!isRecord(rawBalance)) throw new Error(`${level.id}: content.balance must be an object`);
    const enabled = rawBalance['enabled'];
    const tolerance = rawBalance['tolerance_ratio'];
    if (enabled !== undefined && typeof enabled !== 'boolean') {
      throw new Error(`${level.id}: content.balance.enabled must be a boolean`);
    }
    if (tolerance !== undefined && typeof tolerance !== 'number') {
      throw new Error(`${level.id}: content.balance.tolerance_ratio must be a number`);
    }
    config.balance = {
      ...(enabled !== undefined ? { enabled } : {}),
      ...(tolerance !== undefined ? { toleranceRatio: tolerance } : {}),
    };
  }

  const moveLimit = content['move_limit'];
  if (moveLimit !== undefined) {
    if (typeof moveLimit !== 'number') throw new Error(`${level.id}: content.move_limit must be a number`);
    config.moveLimit = moveLimit;
  }

  return config;
}

export function validateStorageLevelConfig(config: StorageLevelConfig): LevelValidationIssue[] {
  const issues: LevelValidationIssue[] = [];
  const { width, height } = config.board;
  if (!Number.isInteger(width) || width < 1 || width > 100) {
    issues.push({ path: 'board.width', message: 'must be an integer in 1..100' });
  }
  if (!Number.isInteger(height) || height < 1 || height > 100) {
    issues.push({ path: 'board.height', message: 'must be an integer in 1..100' });
  }
  if (issues.length > 0) return issues;

  const blocked = new Set<string>();
  for (const [index, cell] of (config.board.blocked ?? []).entries()) {
    const key = cellKey(cell.x, cell.y);
    if (!Number.isInteger(cell.x) || !Number.isInteger(cell.y) || cell.x < 0 || cell.x >= width || cell.y < 0 || cell.y >= height) {
      issues.push({ path: `board.blocked[${index}]`, message: 'cell is out of bounds' });
    } else if (blocked.has(key)) {
      issues.push({ path: `board.blocked[${index}]`, message: 'duplicate blocked cell' });
    }
    blocked.add(key);
  }

  const ids = new Set<string>();
  let totalCells = 0;
  config.items.forEach((item, index) => {
    if (!item.id) issues.push({ path: `items[${index}].id`, message: 'must be non-empty' });
    if (ids.has(item.id)) issues.push({ path: `items[${index}].id`, message: 'duplicate item id' });
    ids.add(item.id);
    if (item.cells.length < 1 || item.cells.length > 5) {
      issues.push({ path: `items[${index}].cells`, message: 'storage items must occupy 1..5 cells' });
    }
    totalCells += item.cells.length;
    const seen = new Set<string>();
    item.cells.forEach((cell, cellIndex) => {
      if (!Number.isInteger(cell.x) || !Number.isInteger(cell.y)) {
        issues.push({ path: `items[${index}].cells[${cellIndex}]`, message: 'coordinates must be integers' });
      }
      const key = cellKey(cell.x, cell.y);
      if (seen.has(key)) {
        issues.push({ path: `items[${index}].cells[${cellIndex}]`, message: 'duplicate cell' });
      }
      seen.add(key);
    });
    if (item.weight !== undefined && (!Number.isFinite(item.weight) || item.weight < 1 || item.weight > 5)) {
      issues.push({ path: `items[${index}].weight`, message: 'weight must be 1..5 when present' });
    }
  });

  if (config.items.length === 0) {
    issues.push({ path: 'items', message: 'must contain at least one item' });
  }
  if (totalCells > width * height - blocked.size) {
    issues.push({ path: 'items', message: 'items need more cells than the board has free' });
  }
  if (config.moveLimit !== undefined && (!Number.isInteger(config.moveLimit) || config.moveLimit < 1)) {
    issues.push({ path: 'moveLimit', message: 'must be a positive integer when present' });
  }
  const tolerance = config.balance?.toleranceRatio;
  if (tolerance !== undefined && (!Number.isFinite(tolerance) || tolerance <= 0 || tolerance >= 1)) {
    issues.push({ path: 'balance.toleranceRatio', message: 'must be between 0 and 1 when present' });
  }
  return issues;
}

export class StorageGame {
  private readonly config: StorageLevelConfig;
  private readonly items = new Map<string, NormalizedItem>();
  private readonly blocked = new Set<string>();
  private readonly toleranceRatio: number;
  private readonly balanceEnabled: boolean;
  private state: StorageGameState = {
    placements: {},
    moves: 0,
    undoCount: 0,
    status: 'playing',
  };
  private history: Snapshot[] = [];

  constructor(config: StorageLevelConfig) {
    const issues = validateStorageLevelConfig(config);
    if (issues.length > 0) {
      throw new Error(`Invalid storage level config: ${issues.map((issue) => `${issue.path}: ${issue.message}`).join('; ')}`);
    }
    this.config = config;
    for (const item of config.items) {
      this.items.set(item.id, {
        id: item.id,
        item,
        weight: item.weight ?? 1,
        normalizedCells: normalizeCells(item.cells),
      });
    }
    for (const cell of config.board.blocked ?? []) this.blocked.add(cellKey(cell.x, cell.y));
    this.balanceEnabled = config.balance?.enabled ?? false;
    this.toleranceRatio = config.balance?.toleranceRatio ?? 0.35;
  }

  getState(): StorageGameState {
    return cloneState(this.state);
  }

  getTrayItemIds(): string[] {
    return this.config.items
      .map((item) => item.id)
      .filter((id) => !this.state.placements[id]);
  }

  getPlacement(itemId: string): StoragePlacementState | null {
    const placement = this.state.placements[itemId];
    if (!placement) return null;
    return { ...placement, cells: placement.cells.map((cell) => ({ ...cell })) };
  }

  place(itemId: string, x: number, y: number, rotation: StorageRotation = 0): StorageActionResult {
    if (this.state.status !== 'playing') return { ok: false, reason: 'game_not_playing', events: [] };
    const item = this.items.get(itemId);
    if (!item) return { ok: false, reason: 'unknown_item', events: [] };
    if (this.state.placements[itemId]) return { ok: false, reason: 'already_placed', events: [] };
    if (!ROTATIONS.includes(rotation)) return { ok: false, reason: 'invalid_rotation', events: [] };
    if (this.config.allowRotation === false && rotation !== 0) {
      return { ok: false, reason: 'rotation_disabled', events: [] };
    }

    const shape = shapeAtRotation(item, rotation);
    const absoluteCells = shape.map((cell) => ({ x: x + cell.x, y: y + cell.y }));
    const placementError = this.checkCells(absoluteCells, null);
    if (placementError) return { ok: false, reason: placementError, events: [] };

    this.pushHistory();
    this.state.placements[itemId] = { itemId, x, y, rotation, cells: absoluteCells };
    this.state.moves++;
    const events: StorageGameEvent[] = [{ type: 'placed', itemId, cells: absoluteCells.map((cell) => ({ ...cell })) }];

    if (Object.keys(this.state.placements).length === this.config.items.length) {
      this.state.status = 'won';
      events.push({ type: 'won' });
    } else if (this.config.moveLimit !== undefined && this.state.moves >= this.config.moveLimit) {
      this.state.status = 'failed';
      this.state.failureReason = 'move_limit';
      events.push({ type: 'failed', reason: 'move_limit' });
    }
    return { ok: true, events };
  }

  retrieve(itemId: string): StorageActionResult {
    if (this.state.status !== 'playing') return { ok: false, reason: 'game_not_playing', events: [] };
    if (!this.state.placements[itemId]) return { ok: false, reason: 'not_placed', events: [] };
    this.pushHistory();
    delete this.state.placements[itemId];
    return { ok: true, events: [{ type: 'retrieved', itemId }] };
  }

  rotatePlaced(itemId: string): StorageActionResult {
    if (this.state.status !== 'playing') return { ok: false, reason: 'game_not_playing', events: [] };
    const existing = this.state.placements[itemId];
    const item = this.items.get(itemId);
    if (!existing || !item) return { ok: false, reason: 'not_placed', events: [] };
    if (this.config.allowRotation === false) return { ok: false, reason: 'rotation_disabled', events: [] };

    const nextRotation = ROTATIONS[(ROTATIONS.indexOf(existing.rotation) + 1) % ROTATIONS.length]!;
    const shape = shapeAtRotation(item, nextRotation);
    const absoluteCells = shape.map((cell) => ({ x: existing.x + cell.x, y: existing.y + cell.y }));
    const error = this.checkCells(absoluteCells, itemId);
    if (error) return { ok: false, reason: error, events: [] };

    this.pushHistory();
    this.state.placements[itemId] = { ...existing, rotation: nextRotation, cells: absoluteCells };
    return { ok: true, events: [{ type: 'rotated', itemId, rotation: nextRotation }] };
  }

  /**
   * Move an already placed item to another position/rotation in one operation.
   * Dropping it back at the exact same spot is a no-op (no move counted, no history entry).
   */
  move(itemId: string, x: number, y: number, rotation: StorageRotation = 0): StorageActionResult {
    if (this.state.status !== 'playing') return { ok: false, reason: 'game_not_playing', events: [] };
    const existing = this.state.placements[itemId];
    const item = this.items.get(itemId);
    if (!existing || !item) return { ok: false, reason: 'not_placed', events: [] };
    if (!ROTATIONS.includes(rotation)) return { ok: false, reason: 'invalid_rotation', events: [] };
    if (this.config.allowRotation === false && rotation !== existing.rotation) {
      return { ok: false, reason: 'rotation_disabled', events: [] };
    }
    const shape = shapeAtRotation(item, rotation);
    const absoluteCells = shape.map((cell) => ({ x: x + cell.x, y: y + cell.y }));
    const placementError = this.checkCells(absoluteCells, itemId);
    if (placementError) return { ok: false, reason: placementError, events: [] };
    if (existing.x === x && existing.y === y && existing.rotation === rotation) {
      return { ok: true, events: [] };
    }
    this.pushHistory();
    this.state.placements[itemId] = { itemId, x, y, rotation, cells: absoluteCells };
    this.state.moves++;
    const events: StorageGameEvent[] = [{ type: 'moved', itemId, cells: absoluteCells.map((cell) => ({ ...cell })) }];
    if (this.config.moveLimit !== undefined && this.state.moves >= this.config.moveLimit) {
      this.state.status = 'failed';
      this.state.failureReason = 'move_limit';
      events.push({ type: 'failed', reason: 'move_limit' });
    }
    return { ok: true, events };
  }

  canUndo(): boolean {
    return this.history.length > 0;
  }

  undo(): boolean {
    if (this.history.length === 0) return false;
    const snapshot = this.history.pop()!;
    const next: StorageGameState = {
      placements: clonePlacements(snapshot.placements),
      moves: snapshot.moves,
      undoCount: this.state.undoCount + 1,
      status: snapshot.status,
    };
    if (snapshot.failureReason !== undefined) next.failureReason = snapshot.failureReason;
    this.state = next;
    return true;
  }

  restart(): void {
    this.state = { placements: {}, moves: 0, undoCount: 0, status: 'playing' };
    this.history = [];
  }

  /** Solver-backed hint: first placement of a legal completion from the current state. */
  getHint(): StorageHint | null {
    if (this.state.status !== 'playing') return null;
    const occupied = new Set<string>(this.blocked);
    for (const placement of Object.values(this.state.placements)) {
      for (const cell of placement.cells) occupied.add(cellKey(cell.x, cell.y));
    }
    // Array.from: Cocos/Babel loose mode rewrites `[...set]` to `[].concat(set)`.
    const blocked: GridCell[] = Array.from(occupied).map((key) => {
      const [x, y] = key.split(',');
      return { x: Number(x), y: Number(y) };
    });
    const remainingItems = this.config.items.filter((item) => !this.state.placements[item.id]);
    const puzzle: StoragePuzzle = {
      board: {
        width: this.config.board.width,
        height: this.config.board.height,
        blocked,
      },
      items: remainingItems.map((item) => ({
        id: item.id,
        cells: item.cells.map((cell) => ({ ...cell })),
        ...(item.weight !== undefined ? { weight: item.weight } : {}),
      })),
    };
    // Prefer a balanced completion when the level has balance enabled so
    // following hints keeps 3★ reachable; fall back if the current partial
    // placement can no longer be balanced.
    const fixedItems = Object.values(this.state.placements).map((placement) => {
      const item = this.items.get(placement.itemId);
      return {
        cells: placement.cells.map((cell) => ({ ...cell })),
        ...(item?.weight !== undefined ? { weight: item.weight } : {}),
      };
    });
    const result = this.balanceEnabled
      ? (() => {
          const balanced = solveStorage(puzzle, {
            balanceToleranceRatio: this.toleranceRatio,
            fixedItems,
          });
          return balanced.status === 'solved' ? balanced : solveStorage(puzzle);
        })()
      : solveStorage(puzzle);
    if (result.status !== 'solved') return null;
    const step = result.solution.placements[0];
    if (!step) return null;
    return {
      itemId: step.itemId,
      x: Math.min(...step.cells.map((cell) => cell.x)),
      y: Math.min(...step.cells.map((cell) => cell.y)),
      rotation: step.rotation,
      cells: step.cells.map((cell) => ({ ...cell })),
    };
  }

  getCenterOfMass(): { x: number; y: number } {
    let totalWeight = 0;
    let sumX = 0;
    let sumY = 0;
    for (const placement of Object.values(this.state.placements)) {
      const item = this.items.get(placement.itemId);
      if (!item) continue;
      const cx = placement.cells.reduce((sum, cell) => sum + cell.x + 0.5, 0) / placement.cells.length;
      const cy = placement.cells.reduce((sum, cell) => sum + cell.y + 0.5, 0) / placement.cells.length;
      totalWeight += item.weight;
      sumX += item.weight * cx;
      sumY += item.weight * cy;
    }
    return totalWeight > 0 ? { x: sumX / totalWeight, y: sumY / totalWeight } : { x: 0, y: 0 };
  }

  isBalanced(): boolean {
    if (!this.balanceEnabled) return false;
    const center = this.getCenterOfMass();
    const dx = Math.abs(center.x - this.config.board.width / 2);
    const dy = Math.abs(center.y - this.config.board.height / 2);
    return (
      dx <= this.toleranceRatio * this.config.board.width + 1e-9 &&
      dy <= this.toleranceRatio * this.config.board.height + 1e-9
    );
  }

  /**
   * 1★ pass; 2★ no undo; 3★ no undo + balanced.
   * Balance only gates the third star on balance levels; levels without the balance rule
   * award 3★ for a clean (no-undo) clear.
   */
  getStars(): 0 | 1 | 2 | 3 {
    if (this.state.status !== 'won') return 0;
    if (this.state.undoCount > 0) return 1;
    if (!this.balanceEnabled) return 3;
    return this.isBalanced() ? 3 : 2;
  }

  private pushHistory(): void {
    const snapshot: Snapshot = {
      placements: clonePlacements(this.state.placements),
      moves: this.state.moves,
      status: this.state.status,
    };
    if (this.state.failureReason !== undefined) snapshot.failureReason = this.state.failureReason;
    this.history.push(snapshot);
  }

  private checkCells(cells: GridCell[], ignoreItemId: string | null): string | null {
    const occupied = new Set<string>(this.blocked);
    for (const [id, placement] of Object.entries(this.state.placements)) {
      if (id === ignoreItemId) continue;
      for (const cell of placement.cells) occupied.add(cellKey(cell.x, cell.y));
    }
    for (const cell of cells) {
      if (cell.x < 0 || cell.x >= this.config.board.width || cell.y < 0 || cell.y >= this.config.board.height) {
        return 'out_of_bounds';
      }
      if (this.blocked.has(cellKey(cell.x, cell.y))) return 'blocked_cell';
      if (occupied.has(cellKey(cell.x, cell.y))) return 'overlap';
    }
    return null;
  }
}
