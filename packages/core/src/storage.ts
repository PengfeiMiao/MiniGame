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

export interface StorageSlideMove {
  itemId: string;
  from: GridCell;
  to: GridCell;
  cells: GridCell[];
  /** Anchor after each slide phase (including the start position): length = phases.length + 1. */
  ways: GridCell[];
}

export interface StorageSlidePhase {
  dx: number;
  dy: number;
  /** Maximum number of cells any item moved in this phase (drives the slide animation). */
  cells: number;
}

export interface StoragePlacementInput {
  itemId: string;
  x: number;
  y: number;
  rotation?: StorageRotation;
}

/** Seconds the center of mass may stay outside the gold balance band before items slide. */
export const STORAGE_IMBALANCE_SECONDS = 3;

export type StorageGameEvent =
  | { type: 'placed'; itemId: string; cells: GridCell[] }
  | { type: 'moved'; itemId: string; cells: GridCell[] }
  | { type: 'retrieved'; itemId: string }
  | { type: 'rotated'; itemId: string; rotation: StorageRotation }
  | { type: 'won' }
  | { type: 'failed'; reason: 'move_limit' }
  | { type: 'imbalance_started'; seconds: number }
  | { type: 'imbalance_cancelled' }
  | { type: 'items_slid'; dx: number; dy: number; phases: StorageSlidePhase[]; moved: StorageSlideMove[] };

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
  /** Remaining seconds on the imbalance countdown, or null when no countdown is running. */
  private imbalanceRemaining: number | null = null;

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
    this.refreshImbalance(events);
    return { ok: true, events };
  }

  retrieve(itemId: string): StorageActionResult {
    if (this.state.status !== 'playing') return { ok: false, reason: 'game_not_playing', events: [] };
    if (!this.state.placements[itemId]) return { ok: false, reason: 'not_placed', events: [] };
    this.pushHistory();
    delete this.state.placements[itemId];
    const events: StorageGameEvent[] = [{ type: 'retrieved', itemId }];
    this.refreshImbalance(events);
    return { ok: true, events };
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
    const events: StorageGameEvent[] = [{ type: 'rotated', itemId, rotation: nextRotation }];
    this.refreshImbalance(events);
    return { ok: true, events };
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
    this.refreshImbalance(events);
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
    // An undo restores an earlier layout; if it is still unbalanced the player gets a fresh
    // 5-second grace period instead of inheriting an already-expired countdown.
    this.imbalanceRemaining = null;
    this.refreshImbalance(null);
    return true;
  }

  restart(): void {
    this.state = { placements: {}, moves: 0, undoCount: 0, status: 'playing' };
    this.history = [];
    this.imbalanceRemaining = null;
  }

  /** Seconds left on the active imbalance countdown, or null when no countdown is active. */
  getImbalanceRemaining(): number | null {
    return this.imbalanceRemaining;
  }

  /**
   * Advance the imbalance countdown by `deltaSeconds`. When it reaches zero, all placed items
   * slide in the center-of-mass offset direction (diagonal is resolved as two sequential axis
   * slides, dominant axis first) until no item can move any further. Each block that moved
   * counts as one step; one history snapshot makes the whole slide undoable. A slide never fails
   * a level on its own — only reaching the challenge move limit does.
   */
  tick(deltaSeconds: number): StorageActionResult {
    if (this.state.status !== 'playing' || !this.balanceEnabled || this.imbalanceRemaining === null) {
      return { ok: false, reason: 'no_countdown', events: [] };
    }
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return { ok: true, events: [] };
    this.imbalanceRemaining -= deltaSeconds;
    if (this.imbalanceRemaining > 1e-9) return { ok: true, events: [] };
    this.imbalanceRemaining = null;
    const events: StorageGameEvent[] = [];
    if (Object.keys(this.state.placements).length === 0 || this.isBalanced()) {
      events.push({ type: 'imbalance_cancelled' });
      return { ok: true, events };
    }
    const plan = this.computeSlidePlan();
    if (plan.moved.length === 0) {
      // Nothing can actually slide (jammed against walls/obstacles): cancel silently.
      events.push({ type: 'imbalance_cancelled' });
      return { ok: true, events };
    }
    this.commitSlidePlan(plan, events);
    this.refreshImbalance(events);
    return { ok: true, events };
  }

  /**
   * Interrupt an in-flight slide animation at the nearest grid cells and optionally charge the
   * user's manual operation as one extra step. The pre-slide history snapshot stays intact so
   * undo can still revert the whole slide.
   */
  settleInterruptedSlide(placements: ReadonlyArray<StoragePlacementInput>, extraMoves = 0): StorageActionResult {
    if (this.state.status !== 'playing') return { ok: false, reason: 'game_not_playing', events: [] };
    const next = clonePlacements(this.state.placements);
    for (const input of placements) {
      const existing = next[input.itemId];
      const item = this.items.get(input.itemId);
      if (!existing || !item) return { ok: false, reason: 'not_placed', events: [] };
      const rotation = input.rotation ?? existing.rotation;
      if (!ROTATIONS.includes(rotation)) return { ok: false, reason: 'invalid_rotation', events: [] };
      const shape = shapeAtRotation(item, rotation);
      next[input.itemId] = {
        itemId: input.itemId,
        x: input.x,
        y: input.y,
        rotation,
        cells: shape.map((cell) => ({ x: input.x + cell.x, y: input.y + cell.y })),
      };
    }
    const error = this.checkAllPlacements(next);
    if (error) return { ok: false, reason: error, events: [] };
    this.state.placements = next;
    const events: StorageGameEvent[] = [];
    if (extraMoves > 0) {
      this.state.moves += extraMoves;
      if (this.config.moveLimit !== undefined && this.state.moves >= this.config.moveLimit) {
        this.state.status = 'failed';
        this.state.failureReason = 'move_limit';
        events.push({ type: 'failed', reason: 'move_limit' });
      }
    }
    this.refreshImbalance(events);
    return { ok: true, events };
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

  private refreshImbalance(events: StorageGameEvent[] | null): void {
    if (this.state.status !== 'playing' || !this.balanceEnabled) {
      if (this.imbalanceRemaining !== null) {
        this.imbalanceRemaining = null;
        if (events) events.push({ type: 'imbalance_cancelled' });
      }
      return;
    }
    const placedCount = Object.keys(this.state.placements).length;
    const unbalanced = placedCount > 0 && !this.isBalanced();
    // Only warn with a countdown when the items could actually slide in the tilt direction;
    // a completely jammed layout (e.g. an item already wedged in the corner) stays silent.
    const willSlide = unbalanced && this.computeSlidePlan().moved.length > 0;
    if (willSlide) {
      if (this.imbalanceRemaining === null) {
        this.imbalanceRemaining = STORAGE_IMBALANCE_SECONDS;
        if (events) events.push({ type: 'imbalance_started', seconds: STORAGE_IMBALANCE_SECONDS });
      }
    } else if (this.imbalanceRemaining !== null) {
      this.imbalanceRemaining = null;
      if (events) events.push({ type: 'imbalance_cancelled' });
    }
  }

  /**
   * Shift every movable placed item one cell in (sx, sy) at once. Items blocked by the wall,
   * an obstacle, or a stationary item (fixed-point cascade) stay put; candidates never collide
   * with each other because they translate by the same delta. Returns the moved item ids.
   */
  private slideOneCell(
    working: Record<string, StoragePlacementState>,
    sx: number,
    sy: number,
  ): string[] {
    const ids = Object.keys(working);
    const candidates = new Set<string>(ids);
    let changed = true;
    while (changed) {
      changed = false;
      const stationary = new Set<string>();
      for (const id of ids) {
        if (candidates.has(id)) continue;
        for (const cell of working[id]!.cells) stationary.add(cellKey(cell.x, cell.y));
      }
      for (const id of Array.from(candidates)) {
        const placement = working[id]!;
        let ok = true;
        for (const cell of placement.cells) {
          const nx = cell.x + sx;
          const ny = cell.y + sy;
          if (nx < 0 || nx >= this.config.board.width || ny < 0 || ny >= this.config.board.height) {
            ok = false;
            break;
          }
          const key = cellKey(nx, ny);
          if (this.blocked.has(key) || stationary.has(key)) {
            ok = false;
            break;
          }
        }
        if (!ok) {
          candidates.delete(id);
          changed = true;
        }
      }
    }
    const movedIds = Array.from(candidates);
    for (const id of movedIds) {
      const placement = working[id]!;
      working[id] = {
        itemId: placement.itemId,
        x: placement.x + sx,
        y: placement.y + sy,
        rotation: placement.rotation,
        cells: placement.cells.map((cell) => ({ x: cell.x + sx, y: cell.y + sy })),
      };
    }
    return movedIds;
  }

  /**
   * Slide all placed items along one axis until blocked (repeated simultaneous one-cell steps),
   * recording a phase + per-item waypoint only when at least one item moved.
   */
  private recordSlideAxisPhase(
    working: Record<string, StoragePlacementState>,
    ways: Map<string, GridCell[]>,
    ids: readonly string[],
    axis: 'x' | 'y',
    dx: number,
    dy: number,
    phases: StorageSlidePhase[],
  ): boolean {
    const sx = axis === 'x' ? dx : 0;
    const sy = axis === 'y' ? dy : 0;
    let maxCells = 0;
    let guard = this.config.board.width + this.config.board.height + 4;
    while (guard-- > 0) {
      if (this.slideOneCell(working, sx, sy).length === 0) break;
    }
    for (const id of ids) {
      const list = ways.get(id)!;
      const prev = list[list.length - 1]!;
      const cur = working[id]!;
      const dist = axis === 'x' ? Math.abs(cur.x - prev.x) : Math.abs(cur.y - prev.y);
      if (dist > maxCells) maxCells = dist;
    }
    if (maxCells <= 0) return false;
    for (const id of ids) {
      const cur = working[id]!;
      ways.get(id)!.push({ x: cur.x, y: cur.y });
    }
    phases.push({ dx: sx, dy: sy, cells: maxCells });
    return true;
  }

  /**
   * Pure slide planning: find where every placed item ends up when slid until no item can move
   * any further. Diagonal tilt is resolved as alternating axis slides (dominant offset axis
   * first) so both components reach their physical rest positions.
   */
  private computeSlidePlan(): {
    dx: number;
    dy: number;
    phases: StorageSlidePhase[];
    moved: StorageSlideMove[];
    working: Record<string, StoragePlacementState>;
  } {
    const cols = this.config.board.width;
    const rows = this.config.board.height;
    const com = this.getCenterOfMass();
    const offX = com.x - cols / 2;
    const offY = com.y - rows / 2;
    const eps = 1e-6;
    let dx = Math.abs(offX) > eps ? (offX > 0 ? 1 : -1) : 0;
    let dy = Math.abs(offY) > eps ? (offY > 0 ? 1 : -1) : 0;
    if (dx === 0 && dy === 0) dx = 1;

    const axes: Array<'x' | 'y'> = [];
    if (dx !== 0 && dy !== 0) {
      const normX = Math.abs(offX) / (this.toleranceRatio * cols);
      const normY = Math.abs(offY) / (this.toleranceRatio * rows);
      if (normX >= normY) axes.push('x', 'y');
      else axes.push('y', 'x');
    } else if (dx !== 0) {
      axes.push('x');
    } else {
      axes.push('y');
    }

    const original = clonePlacements(this.state.placements);
    const working = clonePlacements(this.state.placements);
    const ids = Object.keys(original);
    const ways = new Map<string, GridCell[]>();
    for (const id of ids) ways.set(id, [{ x: original[id]!.x, y: original[id]!.y }]);

    const phases: StorageSlidePhase[] = [];
    if (axes.length === 1) {
      this.recordSlideAxisPhase(working, ways, ids, axes[0]!, dx, dy, phases);
    } else {
      let guard = (cols + rows) * 2 + 4;
      while (guard-- > 0) {
        let movedAny = false;
        for (const axis of axes) {
          if (this.recordSlideAxisPhase(working, ways, ids, axis, dx, dy, phases)) movedAny = true;
        }
        if (!movedAny) break;
      }
    }

    const moved: StorageSlideMove[] = [];
    for (const id of ids) {
      const from = original[id]!;
      const final = working[id]!;
      if (final.x === from.x && final.y === from.y) continue;
      const list = ways.get(id)!;
      moved.push({
        itemId: id,
        from: { x: from.x, y: from.y },
        to: { x: final.x, y: final.y },
        cells: final.cells.map((cell) => ({ ...cell })),
        ways: list.map((point) => ({ ...point })),
      });
    }
    return { dx, dy, phases, moved, working };
  }

  /** Commit a slide plan in one history snapshot and count one step per moved block. */
  private commitSlidePlan(
    plan: { dx: number; dy: number; phases: StorageSlidePhase[]; moved: StorageSlideMove[]; working: Record<string, StoragePlacementState> },
    events: StorageGameEvent[],
  ): void {
    events.push({ type: 'items_slid', dx: plan.dx, dy: plan.dy, phases: plan.phases, moved: plan.moved });
    if (plan.moved.length === 0) return;
    this.pushHistory();
    for (const move of plan.moved) {
      const src = plan.working[move.itemId]!;
      this.state.placements[move.itemId] = {
        itemId: src.itemId,
        x: src.x,
        y: src.y,
        rotation: src.rotation,
        cells: src.cells.map((cell) => ({ ...cell })),
      };
    }
    this.state.moves += plan.moved.length;
    if (this.config.moveLimit !== undefined && this.state.moves >= this.config.moveLimit) {
      this.state.status = 'failed';
      this.state.failureReason = 'move_limit';
      events.push({ type: 'failed', reason: 'move_limit' });
    }
  }

  private checkAllPlacements(placements: Record<string, StoragePlacementState>): string | null {
    const occupied = new Set<string>();
    for (const placement of Object.values(placements)) {
      for (const cell of placement.cells) {
        if (cell.x < 0 || cell.x >= this.config.board.width || cell.y < 0 || cell.y >= this.config.board.height) {
          return 'out_of_bounds';
        }
        const key = cellKey(cell.x, cell.y);
        if (this.blocked.has(key)) return 'blocked_cell';
        if (occupied.has(key)) return 'overlap';
        occupied.add(key);
      }
    }
    return null;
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
