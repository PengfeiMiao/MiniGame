import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  adRescueRoomSort,
  createRoomSortState,
  hintRoomSort,
  pickRoomSort,
  roomSortBlockInfo,
  roomSortStateHash,
  solveRoomSort,
  undoRoomSort,
  validateRoomSortDef,
  visibleRoomSortActions,
  type RoomSortRoomDef,
  type RoomSortState,
} from '../src/roomSort';

const roomsJson = JSON.parse(
  readFileSync(new URL('../../levels/data/storage/rooms.json', import.meta.url), 'utf8'),
) as { houses: Array<{ id: string; roomIds: string[] }>; rooms: RoomSortRoomDef[] };
const sortRooms = roomsJson.rooms.filter((room) => room.kind === 'sort');
const room = (id: string): RoomSortRoomDef => {
  const found = roomsJson.rooms.find((r) => r.id === id);
  if (!found) throw new Error(`missing room ${id}`);
  return found;
};

function stateDigest(state: RoomSortState): string {
  return roomSortStateHash(state);
}

describe('roomSort core rules', () => {
  it('ships valid first-house room definitions (12 / 16 / 18 items)', () => {
    expect(roomsJson.houses[0]?.roomIds).toEqual(['room-01', 'room-02', 'room-03', 'room-04']);
    expect(sortRooms.map((r) => r.items.length)).toEqual([12, 16, 18]);
    for (const def of sortRooms) {
      expect(validateRoomSortDef(def)).toEqual([]);
    }
  });

  it('solver wins every sort room and the returned sequence is playable', () => {
    for (const def of sortRooms) {
      const solved = solveRoomSort(def, undefined, { maxVisited: 120000 });
      expect(solved, `${def.id} should be solvable`).not.toBeNull();
      let state = createRoomSortState(def);
      for (const action of solved!.solution) {
        const result = pickRoomSort(state, def, action);
        expect(result.events[0]?.type, `${def.id} action ${action}`).not.toBe('blocked');
        expect(result.state.status, `${def.id} after ${action}`).not.toBe('failed');
        state = result.state;
      }
      expect(state.status).toBe('won');
      expect(state.remaining).toEqual([]);
      expect(state.tray).toEqual([]);
    }
  });

  it('hint is solver-backed and following hints always finishes the room', () => {
    for (const def of sortRooms) {
      let state = createRoomSortState(def);
      let guard = 0;
      while (state.status === 'playing' && guard++ < 100) {
        const action = hintRoomSort(state, def);
        expect(action).not.toBeNull();
        expect(visibleRoomSortActions(state, def)).toContain(action);
        const result = pickRoomSort(state, def, action!);
        expect(result.state.status).not.toBe('failed');
        state = result.state;
      }
      expect(state.status).toBe('won');
    }
  });

  it('tray auto-return chains after a box seals and opens the next box', () => {
    const def = room('room-01');
    let state = createRoomSortState(def);
    // Snack is queued behind clothes: picking snack first puts it in the tray.
    state = pickRoomSort(state, def, 'r1_snack_a').state;
    expect(state.tray).toEqual(['r1_snack_a']);
    // Complete clothes: 4 items -> seal -> snack box slides in -> tray snack auto returns.
    for (const id of ['r1_socks', 'r1_hat', 'r1_scarf', 'r1_towel']) {
      const res = pickRoomSort(state, def, id);
      expect(res.state.status).not.toBe('failed');
      state = res.state;
    }
    expect(state.tray).toEqual([]);
    expect(state.active[0]?.cat).toBe('snack');
    expect(state.active[0]?.count).toBe(1);
  });

  it('covered items must be uncovered first (room-02 stacks)', () => {
    const def = room('room-02');
    const state = createRoomSortState(def);
    const blocked = roomSortBlockInfo(state, def, 'r2_wallet');
    expect(blocked).toEqual({ reason: 'covered', by: ['r2_brush'] });
    const res = pickRoomSort(state, def, 'r2_wallet');
    expect(res.events[0]?.type).toBe('blocked');
    expect(res.state).toBe(state);
    const brushed = pickRoomSort(state, def, 'r2_brush').state;
    expect(roomSortBlockInfo(brushed, def, 'r2_wallet')).toBeNull();
  });

  it('paired items are picked together as one action', () => {
    const def = room('room-03');
    let state = createRoomSortState(def);
    const res = pickRoomSort(state, def, 'r3_socks_a');
    expect(res.events.filter((e) => e.type === 'pick')).toHaveLength(2);
    expect(res.state.remaining).not.toContain('r3_socks_a');
    expect(res.state.remaining).not.toContain('r3_socks_b');
    expect(res.state.picks).toBe(1);
    const again = pickRoomSort(res.state, def, 'r3_socks_b');
    expect(again.events[0]?.type).toBe('invalid');
  });

  it('sealed items need their key item, which can pass through the tray', () => {
    const def = room('room-03');
    let state = createRoomSortState(def);
    expect(roomSortBlockInfo(state, def, 'r3_wallet')).toEqual({ reason: 'sealed', by: ['r3_key'] });
    state = pickRoomSort(state, def, 'r3_wallet').state;
    expect(state.remaining).toContain('r3_wallet');
    state = pickRoomSort(state, def, 'r3_key').state;
    expect(state.tray).toContain('r3_key');
    expect(roomSortBlockInfo(state, def, 'r3_wallet')).toBeNull();
  });

  it('tray full fails; ad rescue adds 2 slots, once; no undo while failed', () => {
    const def = room('room-02');
    let state = createRoomSortState(def);
    const picks = ['r2_cup', 'r2_bottle', 'r2_snack', 'r2_snack_b', 'r2_sunglasses'];
    for (const id of picks) {
      const res = pickRoomSort(state, def, id);
      state = res.state;
    }
    expect(state.status).toBe('failed');
    expect(state.tray).toHaveLength(5);
    expect(undoRoomSort(state).events[0]?.type).toBe('invalid');
    const rescued = adRescueRoomSort(state, def);
    expect(rescued.state.status).toBe('playing');
    expect(rescued.state.trayCapacity).toBe(7);
    expect(rescued.state.adUsed).toBe(true);
    expect(rescued.events[0]).toEqual({ type: 'adUnlocked', capacity: 7 });
    expect(adRescueRoomSort(rescued.state, def).events[0]?.type).toBe('invalid');
    // Can keep playing and picking after rescue.
    const next = pickRoomSort(rescued.state, def, 'r2_socks');
    expect(next.events[0]?.type).toBe('pick');
  });

  it('undo restores the exact previous state (randomized 300-step hash audit)', () => {
    let seed = 0x51a7c0de;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (const def of sortRooms) {
      let state = createRoomSortState(def);
      for (let i = 0; i < 100; i++) {
        if (state.status === 'failed') {
          state = adRescueRoomSort(state, def).state;
        }
        if (state.status !== 'playing') break;
        const actions = visibleRoomSortActions(state, def);
        if (actions.length === 0) break;
        const before = stateDigest(state);
        const action = actions[Math.floor(rnd() * actions.length)]!;
        const next = pickRoomSort(state, def, action).state;
        if (next.status === 'failed') {
          expect(undoRoomSort(next).events[0]?.type).toBe('invalid');
          break;
        }
        if (next.status === 'won') break;
        const undone = undoRoomSort(next);
        expect(undone.events[0]?.type).toBe('undo');
        expect(stateDigest(undone.state)).toBe(before);
        expect(undone.state.history.length).toBe(state.history.length);
        state = next;
      }
    }
  });

  it('random playouts keep item/box invariants and never throw (200 runs)', () => {
    let seed = 0x9e3779b9;
    const rnd = () => {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      return seed / 4294967296;
    };
    for (const def of sortRooms) {
      for (let run = 0; run < 70; run++) {
        let state = createRoomSortState(def);
        for (let step = 0; step < 60 && state.status === 'playing'; step++) {
          const actions = visibleRoomSortActions(state, def);
          if (actions.length === 0) break;
          const action = actions[Math.floor(rnd() * actions.length)]!;
          state = pickRoomSort(state, def, action).state;
          const seen = new Set([...state.remaining, ...state.tray]);
          // remaining and tray never overlap; tray items are real room items.
          for (const id of state.remaining) expect(state.tray).not.toContain(id);
          for (const id of state.tray) expect(def.items.some((item) => item.id === id)).toBe(true);
          expect(seen.size).toBe(state.remaining.length + state.tray.length);
          for (const slot of state.active) {
            if (slot) expect(slot.count).toBeLessThanOrEqual(slot.target);
          }
          expect(state.tray.length).toBeLessThanOrEqual(state.trayCapacity);
          if (state.status === 'won') {
            expect(state.remaining).toEqual([]);
            expect(state.tray).toEqual([]);
          }
        }
      }
    }
  });
});
