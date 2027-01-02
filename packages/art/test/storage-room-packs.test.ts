import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');
const roomDir = resolve(root, 'prototypes/storage/assets/resources/art/room');
const sourceDir = resolve(root, 'art-source/renders/storage/room');
const scriptDir = resolve(root, 'prototypes/storage/assets/scripts/game');
const roomsPath = resolve(root, 'packages/levels/data/storage/rooms.json');

interface RoomDef {
  id: string;
  kind: string;
  roomType?: string;
  items: Array<{ id: string; slot?: number }>;
}
interface PackSlotFrame {
  yaw: number;
  slots: Array<{ host: string; x: number; surfaceY: number; size: number }>;
}

const rooms = JSON.parse(readFileSync(roomsPath, 'utf8')) as { rooms: RoomDef[] };
const sortRooms = rooms.rooms.filter((room) => room.kind === 'sort');
const roomTypes = Array.from(new Set(sortRooms.map((room) => room.roomType ?? 'bedroom')));

function expectYawSequence(frames: Array<{ yaw: number }>): void {
  expect(frames).toHaveLength(25);
  for (let i = 0; i < 25; i++) {
    expect(frames[i]!.yaw).toBeCloseTo(-30 + i * 2.5, 6);
  }
}

describe('pack room rotation frames + slot calibration + foreground occluders', () => {
  it('every sort room item uses a calibrated slot index (< 14)', () => {
    for (const room of sortRooms) {
      for (const item of room.items) {
        expect(item.slot ?? 0, `${room.id}/${item.id}`).toBeGreaterThanOrEqual(0);
        expect(item.slot ?? 0, `${room.id}/${item.id}`).toBeLessThan(14);
      }
    }
  });

  it('bedroom keeps 25 p1 frames, 25 p1 slot keyframes and 25 occluder frames', () => {
    if (!roomTypes.includes('bedroom')) return;
    for (let i = 0; i < 25; i++) {
      const file = resolve(roomDir, `room-p1-lo-${String(i).padStart(2, '0')}.jpg`);
      expect(existsSync(file), file).toBe(true);
      expect(readFileSync(file).length).toBeGreaterThan(500);
    }
    const p1Data = readFileSync(resolve(scriptDir, 'room-p1-data.ts'), 'utf8');
    expect(p1Data).toContain('ROOM_P1_FRAME_COUNT = 25');
    expect(p1Data).toContain('ROOM_P1_YAW_STEP = 2.5');
    const p1Occ = readFileSync(resolve(scriptDir, 'room-p1-occluders.ts'), 'utf8');
    expect(p1Occ).toContain('ROOM_P1_OCCLUDER_FRAME_COUNT = 25');
  });

  it('every non-bedroom room type has its own 25 frames, calibrated slots and occluder polygons', () => {
    const packDataTs = readFileSync(resolve(scriptDir, 'room-pack-data.ts'), 'utf8');
    const packOccTs = readFileSync(resolve(scriptDir, 'room-pack-occluders.ts'), 'utf8');
    expect(packOccTs).toContain('ROOM_PACK_OCCLUDER_FRAME_COUNT = 25');
    for (const type of roomTypes) {
      if (type === 'bedroom') continue;
      // Runtime frames: 25 crops present, no gaps.
      for (let i = 0; i < 25; i++) {
        const file = resolve(roomDir, `room-pack-${type}-${String(i).padStart(2, '0')}.jpg`);
        expect(existsSync(file), file).toBe(true);
        expect(readFileSync(file).length, file).toBeGreaterThan(500);
      }
      // Slot keyframes: same 25 yaws, 14 slots each, camera pivot fixed, smooth adjacent motion.
      const slotJsonPath = resolve(sourceDir, `pack_slots_${type}.json`);
      expect(existsSync(slotJsonPath), slotJsonPath).toBe(true);
      const slotJson = JSON.parse(readFileSync(slotJsonPath, 'utf8')) as {
        pivot: [number, number];
        frames: PackSlotFrame[];
      };
      expect(slotJson.pivot).toEqual([360, 665.25]);
      expectYawSequence(slotJson.frames);
      for (let i = 0; i < slotJson.frames.length; i++) {
        const frame = slotJson.frames[i]!;
        expect(frame.slots).toHaveLength(14);
        for (const s of frame.slots) {
          expect(Number.isFinite(s.x)).toBe(true);
          expect(Number.isFinite(s.surfaceY)).toBe(true);
          expect(s.x).toBeGreaterThan(20);
          expect(s.x).toBeLessThan(700);
          expect(s.surfaceY).toBeGreaterThan(280);
          expect(s.surfaceY).toBeLessThan(1040);
        }
        if (i > 0) {
          const prev = slotJson.frames[i - 1]!.slots;
          for (let k = 0; k < frame.slots.length; k++) {
            const dx = Math.abs(frame.slots[k]!.x - prev[k]!.x);
            const dy = Math.abs(frame.slots[k]!.surfaceY - prev[k]!.surfaceY);
            expect(dx, `${type} frame ${i} slot ${k} dx`).toBeLessThan(30);
            expect(dy, `${type} frame ${i} slot ${k} dy`).toBeLessThan(30);
          }
        }
      }
      // Occluder polygons: one pass per yaw, non-empty, valid point lists.
      const occPath = resolve(sourceDir, `pack_occ_${type}/occ_polys.json`);
      expect(existsSync(occPath), occPath).toBe(true);
      const occ = JSON.parse(readFileSync(occPath, 'utf8')) as {
        frames: Array<{ index: number; slots: number[][][] }>;
      };
      expect(occ.frames).toHaveLength(25);
      for (let i = 0; i < occ.frames.length; i++) {
        const frame = occ.frames[i]!;
        expect(frame.index).toBe(i);
        expect(frame.slots, `${type} frame ${i} slot masks`).toHaveLength(14);
        const totalPolys = frame.slots.reduce((sum, polys) => sum + polys.length, 0);
        expect(totalPolys, `${type} frame ${i} occluder polygons`).toBeGreaterThan(0);
        for (const slotPolys of frame.slots) {
          for (const poly of slotPolys) {
            expect(poly.length % 2).toBe(0);
            expect(poly.length).toBeGreaterThanOrEqual(6);
            for (const v of poly) expect(Number.isFinite(v)).toBe(true);
          }
        }
      }
      // Runtime TS modules must cover this room type (adding a new type without data fails here).
      expect(packDataTs).toContain(`"${type}":`);
      expect(packOccTs).toMatch(new RegExp(`\\b${type}\\b`));
    }
  });
});
