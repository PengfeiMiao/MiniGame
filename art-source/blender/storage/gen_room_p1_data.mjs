// Generate prototypes/storage/assets/scripts/game/room-p1-data.ts from the 25-yaw slot
// projections written by render_p1_frames.py:
//   art-source/renders/storage/room/p1_slots.json
//
// Usage: node art-source/blender/storage/gen_room_p1_data.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const src = path.join(root, 'art-source/renders/storage/room/p1_slots.json');
const dst = path.join(root, 'prototypes/storage/assets/scripts/game/room-p1-data.ts');

const parsed = JSON.parse(fs.readFileSync(src, 'utf8'));
const frames = parsed.frames;
if (!Array.isArray(frames) || frames.length !== 25) {
  throw new Error(`p1: expected 25 slot frames, got ${frames?.length}`);
}
for (let i = 0; i < 25; i++) {
  const expected = -30 + i * 2.5;
  if (Math.abs(frames[i].yaw - expected) > 1e-6) {
    throw new Error(`p1: frame ${i} yaw ${frames[i].yaw} != ${expected}`);
  }
  if (!Array.isArray(frames[i].slots) || frames[i].slots.length !== 14) {
    throw new Error(`p1: frame ${i} must have 14 slots, got ${frames[i].slots?.length}`);
  }
  for (const s of frames[i].slots) {
    if (!Number.isFinite(s.x) || !Number.isFinite(s.surfaceY) || !Number.isFinite(s.size)) {
      throw new Error(`p1: frame ${i} has invalid slot ${JSON.stringify(s)}`);
    }
  }
}

const out = `// AUTO-GENERATED from art-source/renders/storage/room/p1_slots.json by gen_room_p1_data.mjs
// 25 yaw keyframes (-30°..+30°, 2.5° steps) for the Blender p1 cream-strawberry room.
// Corner cabinet: A · 奶油拱门开放柜 (cream_arch, W13 §11.12).
// Rotation uses 672x760 LO frames (preloaded; 25 frames at 2.5° step).
// Regenerate with: node art-source/blender/storage/gen_room_p1_data.mjs
export type RoomP1Host = 'wardrobe' | 'desk' | 'chair' | 'bed';

export interface RoomP1Slot {
  host: RoomP1Host;
  x: number;
  surfaceY: number;
  size: number;
}

export interface RoomP1Frame {
  yaw: number;
  origin: [number, number];
  xv: [number, number];
  yv: [number, number];
  zv: [number, number];
  slots: RoomP1Slot[];
}

export const ROOM_P1_YAW_MIN = -30;
export const ROOM_P1_YAW_MAX = 30;
export const ROOM_P1_YAW_STEP = 2.5;
export const ROOM_P1_ZOOM_MIN = 1;
export const ROOM_P1_ZOOM_MAX = 2.4;
export const ROOM_P1_FRAME_COUNT = 25;
export const ROOM_P1_IMAGE_W = 1200;
export const ROOM_P1_IMAGE_H = 1357;
export const ROOM_P1_LO_IMAGE_W = 672;
export const ROOM_P1_LO_IMAGE_H = 760;
export const ROOM_P1_DISPLAY_W = 672;
export const ROOM_P1_DISPLAY_H = 760;
export const ROOM_P1_FRAME_TOP = 280;
export const ROOM_P1_FRAME_LEFT = 24;
export const ROOM_P1_PIVOT_X = 360;
export const ROOM_P1_PIVOT_Y = 665.25;
export const ROOM_P1_RUG_GRID = { cx: 0.42, cy: 0.66, rx: 0.31, ry: 0.255 };
export const ROOM_P1_ITEM_BOTTOM_FRAC: Record<string, number> = {
  camera: 0.18, cup: 0.23, book: 0.35, shoe: 0.40, towel: 0.27, earphone: 0.32,
  sunglasses: 0.31, hairdryer: 0.27, bottle: 0.27, charger: 0.23, socks: 0.33,
  umbrella: 0.29, hat: 0.31, scarf: 0.30, razor: 0.14, brush: 0.17, wallet: 0.31, snack: 0.25,
};
export const ROOM_P1_FRAMES: RoomP1Frame[] = ${JSON.stringify(frames)};
`;
fs.writeFileSync(dst, out, 'utf8');
console.log(`[room-p1-data] frames=${frames.length} bytes=${out.length} -> ${path.relative(root, dst)}`);
