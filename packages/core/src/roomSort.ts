/**
 * Pure rules for the click-to-pack room mini-game (Tidelight-Post style).
 *
 * State is plain data. `pickRoomSort` returns a new state + ordered events for the view layer:
 *  - two active category boxes + per-lane queues
 *  - matched items fly into a box, unmatched items go to the shared tray
 *  - full boxes seal and pull the next box from their lane; tray matches then auto-return in chains
 *  - tray full => failed (view offers an incentivised ad rescue that adds tray capacity)
 *  - optional blockers (covered / sealed by key / pairs) reuse the same pure rules
 * No Cocos / platform dependencies so the solver and tests run in Node.
 */

export type RoomSortStatus = 'playing' | 'failed' | 'won';

export interface RoomSortCategory {
  id: string;
  name: string;
  /** Item sprite key shown on the box card as the category sample. */
  sample: string;
  /** Soft tile colour used by the preview / view. */
  color?: string;
}

export interface RoomSortItem {
  id: string;
  cat: string;
  /** Icon atlas key (socks, book, snack...). */
  sprite: string;
  /** Presentation hints only (validated by the view layer). */
  slot?: number;
  dx?: number;
  dy?: number;
  scale?: number;
  /** Must pick every listed item first (stacked / covered). */
  blockedBy?: string[];
  /** Items sharing a pairGroup must both be visible and are picked together. */
  pairGroup?: string;
  /** Sealed until the item with id === requiresKey has been picked. */
  requiresKey?: string;
}

export interface RoomSortBoxDef {
  cat: string;
  target: number;
}

export interface RoomSortLaneDef {
  boxes: RoomSortBoxDef[];
}

export interface RoomSortRoomDef {
  id: string;
  houseId: string;
  index: number;
  title: string;
  kind: 'sort' | 'suitcase';
  categories: RoomSortCategory[];
  items: RoomSortItem[];
  lanes: [RoomSortLaneDef, RoomSortLaneDef];
  trayCapacity?: number;
  /** Tray slots added after watching a rewarded video (default 2). */
  trayAdBonus?: number;
  /** Old suitcase level used by the 4th room (suite case challenge). */
  legacyLevelIndex?: number;
  /** Presentation hints for the room art. */
  theme?: string;
  roomType?: 'bedroom' | 'study' | 'living' | 'storage';
}

export interface RoomSortBoxSlot {
  cat: string;
  target: number;
  count: number;
  queueIndex: number;
}

export interface RoomSortSnapshot {
  remaining: string[];
  tray: string[];
  active: [RoomSortBoxSlot | null, RoomSortBoxSlot | null];
  queuePos: [number, number];
  trayCapacity: number;
  adUsed: boolean;
  status: RoomSortStatus;
  failureReason?: string;
  picks: number;
}

export interface RoomSortState extends RoomSortSnapshot {
  history: RoomSortSnapshot[];
}

export type RoomSortBlockReason = 'covered' | 'sealed' | 'pair';

export type RoomSortEvent =
  | { type: 'blocked'; itemId: string; reason: RoomSortBlockReason; by: string[] }
  | { type: 'invalid'; reason: string }
  | { type: 'pick'; itemId: string; cat: string; pair: boolean }
  | {
      type: 'toBox';
      itemId: string;
      cat: string;
      lane: number;
      count: number;
      target: number;
      complete: boolean;
      from: 'room' | 'tray';
      traySlot?: number;
    }
  | { type: 'toTray'; itemId: string; cat: string; slot: number }
  | { type: 'seal'; lane: number; cat: string; target: number }
  | { type: 'nextBox'; lane: number; cat: string; target: number; queueIndex: number }
  | { type: 'laneSealed'; lane: number }
  | { type: 'failed'; reason: 'tray_full' }
  | { type: 'win' }
  | { type: 'undo' }
  | { type: 'adUnlocked'; capacity: number };

export interface RoomSortPickResult {
  state: RoomSortState;
  events: RoomSortEvent[];
}

export interface RoomSortSolveResult {
  solution: string[];
  visited: number;
}

export interface RoomSortSolveOptions {
  /** Stop search after this many expanded states (default 120000). */
  maxVisited?: number;
}

const DEFAULT_TRAY_CAPACITY = 5;
const DEFAULT_TRAY_AD_BONUS = 2;
const MAX_HISTORY = 80;

function cloneSlot(slot: RoomSortBoxSlot | null): RoomSortBoxSlot | null {
  return slot ? { ...slot } : null;
}

function cloneActive(active: [RoomSortBoxSlot | null, RoomSortBoxSlot | null]): [RoomSortBoxSlot | null, RoomSortBoxSlot | null] {
  return [cloneSlot(active[0]), cloneSlot(active[1])];
}

function snapshotOf(state: RoomSortSnapshot): RoomSortSnapshot {
  return {
    remaining: [...state.remaining],
    tray: [...state.tray],
    active: cloneActive(state.active),
    queuePos: [state.queuePos[0], state.queuePos[1]],
    trayCapacity: state.trayCapacity,
    adUsed: state.adUsed,
    status: state.status,
    ...(state.failureReason !== undefined ? { failureReason: state.failureReason } : {}),
    picks: state.picks,
  };
}

function cloneState(state: RoomSortState): RoomSortState {
  return {
    ...snapshotOf(state),
    history: state.history.map((h) => snapshotOf(h)),
  };
}

export function roomSortCategoryMap(def: RoomSortRoomDef): Map<string, RoomSortCategory> {
  const map = new Map<string, RoomSortCategory>();
  for (const category of def.categories) map.set(category.id, category);
  return map;
}

export function roomSortItemMap(def: RoomSortRoomDef): Map<string, RoomSortItem> {
  const map = new Map<string, RoomSortItem>();
  for (const item of def.items) map.set(item.id, item);
  return map;
}

export function createRoomSortState(def: RoomSortRoomDef): RoomSortState {
  const active: [RoomSortBoxSlot | null, RoomSortBoxSlot | null] = [null, null];
  const queuePos: [number, number] = [0, 0];
  for (const lane of [0, 1] as const) {
    const boxes = def.lanes[lane]?.boxes ?? [];
    if (boxes.length > 0) {
      const first = boxes[0]!;
      active[lane] = { cat: first.cat, target: first.target, count: 0, queueIndex: 0 };
      queuePos[lane] = 1;
    }
  }
  return {
    remaining: def.items.map((item) => item.id),
    tray: [],
    active,
    queuePos,
    trayCapacity: def.trayCapacity ?? DEFAULT_TRAY_CAPACITY,
    adUsed: false,
    status: 'playing',
    picks: 0,
    history: [],
  };
}

/** Core fields hash (excludes undo history) used by tests and the solver memo. */
export function roomSortStateHash(state: RoomSortState): string {
  const active = state.active
    .map((slot) => (slot ? `${slot.cat}:${slot.count}:${slot.target}:${slot.queueIndex}` : '-'))
    .join('|');
  return [
    [...state.remaining].sort().join(','),
    state.tray.join(','),
    active,
    `${state.queuePos[0]},${state.queuePos[1]}`,
    state.trayCapacity,
    state.adUsed ? '1' : '0',
    state.status,
  ].join(';');
}

/**
 * Returns null when the item can be picked, otherwise the blocking reason + culprit ids.
 * A pair requires both members to be present and unblocked; either member can be clicked.
 */
export function roomSortBlockInfo(
  state: RoomSortState,
  def: RoomSortRoomDef,
  itemId: string,
): { reason: RoomSortBlockReason; by: string[] } | null {
  if (state.status !== 'playing') return null;
  const items = roomSortItemMap(def);
  const item = items.get(itemId);
  if (!item || !state.remaining.includes(itemId)) return null;
  const remaining = new Set(state.remaining);
  if (item.blockedBy && item.blockedBy.length > 0) {
    const by = item.blockedBy.filter((id) => remaining.has(id));
    if (by.length > 0) return { reason: 'covered', by };
  }
  if (item.requiresKey && remaining.has(item.requiresKey)) {
    return { reason: 'sealed', by: [item.requiresKey] };
  }
  if (item.pairGroup) {
    const mate = def.items.find((other) => other.pairGroup === item.pairGroup && other.id !== item.id);
    if (!mate || !remaining.has(mate.id)) return { reason: 'pair', by: mate ? [mate.id] : [] };
    if (mate.blockedBy && mate.blockedBy.some((id) => remaining.has(id))) {
      return { reason: 'pair', by: mate.blockedBy.filter((id) => remaining.has(id)) };
    }
    if (mate.requiresKey && remaining.has(mate.requiresKey)) {
      return { reason: 'pair', by: [mate.requiresKey] };
    }
  }
  return null;
}

function advanceLane(state: RoomSortState, def: RoomSortRoomDef, lane: number, events: RoomSortEvent[]): void {
  const box = state.active[lane];
  if (!box) return;
  const laneDef = def.lanes[lane];
  const nextPos = state.queuePos[lane] ?? 0;
  if (laneDef && nextPos < laneDef.boxes.length) {
    const next = laneDef.boxes[nextPos]!;
    state.active[lane] = { cat: next.cat, target: next.target, count: 0, queueIndex: nextPos };
    state.queuePos[lane] = nextPos + 1;
    events.push({ type: 'nextBox', lane, cat: next.cat, target: next.target, queueIndex: nextPos });
  } else {
    state.active[lane] = null;
    events.push({ type: 'laneSealed', lane });
  }
}

function routeItem(
  state: RoomSortState,
  def: RoomSortRoomDef,
  itemId: string,
  from: 'room' | 'tray',
  events: RoomSortEvent[],
  traySlot?: number,
): void {
  const items = roomSortItemMap(def);
  const item = items.get(itemId);
  if (!item) return;
  const lane = state.active.findIndex((slot) => slot !== null && slot.cat === item.cat && slot.count < slot.target);
  if (lane < 0) {
    const slot = state.tray.length;
    state.tray.push(itemId);
    events.push({ type: 'toTray', itemId, cat: item.cat, slot });
    return;
  }
  const box = state.active[lane]!;
  box.count += 1;
  const complete = box.count >= box.target;
  events.push({
    type: 'toBox',
    itemId,
    cat: item.cat,
    lane,
    count: box.count,
    target: box.target,
    complete,
    from,
    ...(traySlot !== undefined ? { traySlot } : {}),
  });
  if (complete) {
    events.push({ type: 'seal', lane, cat: box.cat, target: box.target });
    advanceLane(state, def, lane, events);
  }
}

/** After a pick / box refill, drain every tray item that now matches an active box. */
function resolveTray(state: RoomSortState, def: RoomSortRoomDef, events: RoomSortEvent[]): void {
  let guard = 0;
  while (guard++ < 1000) {
    const items = roomSortItemMap(def);
    let found = -1;
    for (let i = 0; i < state.tray.length; i++) {
      const item = items.get(state.tray[i]!);
      if (!item) continue;
      if (state.active.some((slot) => slot !== null && slot.cat === item.cat && slot.count < slot.target)) {
        found = i;
        break;
      }
    }
    if (found < 0) break;
    const [itemId] = state.tray.splice(found, 1);
    routeItem(state, def, itemId!, 'tray', events, found);
  }
}

function finalizeStatus(state: RoomSortState, events: RoomSortEvent[]): void {
  if (state.status !== 'playing') return;
  if (state.remaining.length === 0 && state.tray.length === 0) {
    state.status = 'won';
    events.push({ type: 'win' });
    return;
  }
  if (state.tray.length >= state.trayCapacity) {
    state.status = 'failed';
    state.failureReason = 'tray_full';
    events.push({ type: 'failed', reason: 'tray_full' });
  }
}

export function pickRoomSort(state: RoomSortState, def: RoomSortRoomDef, itemId: string): RoomSortPickResult {
  if (state.status !== 'playing') {
    return { state, events: [{ type: 'invalid', reason: state.status }] };
  }
  const items = roomSortItemMap(def);
  const item = items.get(itemId);
  if (!item || !state.remaining.includes(itemId)) {
    return { state, events: [{ type: 'invalid', reason: 'not_in_room' }] };
  }
  const blocked = roomSortBlockInfo(state, def, itemId);
  if (blocked) {
    return { state, events: [{ type: 'blocked', itemId, reason: blocked.reason, by: blocked.by }] };
  }
  const next = cloneState(state);
  next.history.push(snapshotOf(state));
  if (next.history.length > MAX_HISTORY) next.history.splice(0, next.history.length - MAX_HISTORY);
  const events: RoomSortEvent[] = [];
  const actionIds = [itemId];
  if (item.pairGroup) {
    const mate = def.items.find((other) => other.pairGroup === item.pairGroup && other.id !== item.id);
    if (mate && next.remaining.includes(mate.id)) actionIds.push(mate.id);
  }
  for (const id of actionIds) {
    const idx = next.remaining.indexOf(id);
    if (idx < 0) continue;
    next.remaining.splice(idx, 1);
    const entry = items.get(id)!;
    events.push({ type: 'pick', itemId: id, cat: entry.cat, pair: actionIds.length > 1 });
    routeItem(next, def, id, 'room', events);
    resolveTray(next, def, events);
  }
  next.picks += 1;
  finalizeStatus(next, events);
  return { state: next, events };
}

export function undoRoomSort(state: RoomSortState): RoomSortPickResult {
  if (state.status !== 'playing' || state.history.length === 0) {
    return { state, events: [{ type: 'invalid', reason: 'no_undo' }] };
  }
  const history = state.history.map((h) => snapshotOf(h));
  const prev = history.pop()!;
  return {
    state: { ...snapshotOf(prev), history },
    events: [{ type: 'undo' }],
  };
}

/** Rewarded-video rescue from the tray-full fail state: add tray slots and keep the current board. */
export function adRescueRoomSort(state: RoomSortState, def: RoomSortRoomDef): RoomSortPickResult {
  if (state.status !== 'failed' || state.adUsed) {
    return { state, events: [{ type: 'invalid', reason: 'no_rescue' }] };
  }
  const next = cloneState(state);
  next.trayCapacity += def.trayAdBonus ?? DEFAULT_TRAY_AD_BONUS;
  next.adUsed = true;
  next.status = 'playing';
  delete next.failureReason;
  next.history = [];
  return { state: next, events: [{ type: 'adUnlocked', capacity: next.trayCapacity }] };
}

/** Visible, unblocked actions. Paired items collapse to one action (canonical lowest id). */
export function visibleRoomSortActions(state: RoomSortState, def: RoomSortRoomDef): string[] {
  if (state.status !== 'playing') return [];
  const remaining = new Set(state.remaining);
  const seenPairs = new Set<string>();
  const out: string[] = [];
  for (const item of def.items) {
    if (!remaining.has(item.id)) continue;
    if (item.pairGroup) {
      if (seenPairs.has(item.pairGroup)) continue;
      seenPairs.add(item.pairGroup);
    }
    if (roomSortBlockInfo(state, def, item.id) !== null) continue;
    out.push(item.id);
  }
  return out;
}

function scoreAction(state: RoomSortState, def: RoomSortDefItems, itemId: string): number {
  const item = def.get(itemId);
  if (!item) return 0;
  const activeMatch = state.active.some((slot) => slot !== null && slot.cat === item.cat && slot.count < slot.target);
  let score = activeMatch ? 1000 : 0;
  // Prefer items that unblock others or carry keys / pair with another.
  const remaining = new Set(state.remaining);
  for (const other of def.values()) {
    if (!remaining.has(other.id) || other.id === itemId) continue;
    if (other.blockedBy?.includes(itemId)) score += 80;
    if (other.requiresKey === itemId) score += 70;
  }
  if (item.blockedBy && item.blockedBy.length > 0) score += 15;
  if (item.requiresKey) score += 10;
  // Avoid filling the tray when a non-matching item has no immediate benefit.
  if (!activeMatch) {
    score -= 20 * (state.tray.length + 1);
    if (state.tray.length + 1 >= state.trayCapacity) score -= 5000;
  }
  return score;
}

type RoomSortDefItems = Map<string, RoomSortItem>;

function cleanForSearch(state: RoomSortState): RoomSortState {
  return { ...snapshotOf(state), history: [] };
}

/**
 * Depth-first search with deterministic heuristics + failed-state memoization.
 * Returns an action sequence of item ids (pairs count as one action) or null.
 */
export function solveRoomSort(
  def: RoomSortRoomDef,
  initialState?: RoomSortState,
  options: RoomSortSolveOptions = {},
): RoomSortSolveResult | null {
  const maxVisited = options.maxVisited ?? 120000;
  const items = roomSortItemMap(def);
  const failed = new Set<string>();
  const path: string[] = [];
  let visited = 0;
  const start = cleanForSearch(initialState ?? createRoomSortState(def));
  if (start.status === 'failed' || start.status === 'won') {
    return start.status === 'won' ? { solution: [], visited: 0 } : null;
  }
  const dfs = (state: RoomSortState): boolean => {
    if (state.status === 'won') return true;
    if (state.status === 'failed') return false;
    if (visited >= maxVisited) return false;
    const key = roomSortStateHash(state);
    if (failed.has(key)) return false;
    visited += 1;
    const actions = visibleRoomSortActions(state, def);
    actions.sort((a, b) => scoreAction(state, items, b) - scoreAction(state, items, a) || a.localeCompare(b));
    for (const action of actions) {
      const result = pickRoomSort(state, def, action);
      if (result.events[0]?.type === 'blocked' || result.events[0]?.type === 'invalid') continue;
      if (result.state.status === 'failed') continue;
      path.push(action);
      if (dfs(cleanForSearch(result.state))) return true;
      path.pop();
    }
    failed.add(key);
    return false;
  };
  const ok = dfs(start);
  return ok ? { solution: [...path], visited } : null;
}

/** Next legal suggested action from the current state (solver-backed, never a hardcoded move). */
export function hintRoomSort(
  state: RoomSortState,
  def: RoomSortRoomDef,
  options: RoomSortSolveOptions = {},
): string | null {
  if (state.status !== 'playing') return null;
  const solved = solveRoomSort(def, state, options);
  return solved && solved.solution.length > 0 ? solved.solution[0]! : null;
}

/** Basic data sanity checks used by level validation / tests. */
export function validateRoomSortDef(def: RoomSortRoomDef): string[] {
  const errors: string[] = [];
  const cats = new Set(def.categories.map((c) => c.id));
  const ids = new Set<string>();
  const counts = new Map<string, number>();
  for (const item of def.items) {
    if (ids.has(item.id)) errors.push(`duplicate item id: ${item.id}`);
    ids.add(item.id);
    if (!cats.has(item.cat)) errors.push(`item ${item.id} has unknown category ${item.cat}`);
    counts.set(item.cat, (counts.get(item.cat) ?? 0) + 1);
  }
  for (const item of def.items) {
    for (const by of item.blockedBy ?? []) {
      if (!ids.has(by)) errors.push(`item ${item.id} blockedBy unknown item ${by}`);
    }
    if (item.requiresKey && !ids.has(item.requiresKey)) {
      errors.push(`item ${item.id} requires unknown key ${item.requiresKey}`);
    }
  }
  const laneCats: Record<string, number> = {};
  for (const lane of def.lanes) {
    for (const box of lane.boxes) {
      if (!cats.has(box.cat)) errors.push(`box has unknown category ${box.cat}`);
      if (!(box.target > 0)) errors.push(`box target must be > 0 (${box.cat})`);
      laneCats[box.cat] = (laneCats[box.cat] ?? 0) + box.target;
    }
  }
  for (const [cat, count] of counts) {
    if ((laneCats[cat] ?? 0) !== count) {
      errors.push(`category ${cat}: ${count} items but box targets total ${laneCats[cat] ?? 0}`);
    }
  }
  for (const [cat, target] of Object.entries(laneCats)) {
    if (!counts.has(cat)) errors.push(`box category ${cat} has no items`);
    if (target <= 0) errors.push(`category ${cat} has empty targets`);
  }
  return errors;
}
