// Generate prototypes/storage/assets/scripts/game/room-p1-data.ts from the 49 Blender p1 yaw
// calibration JSONs (storage_room_p1_h00..h48_slots.json). Render them first with build_room.py:
//   blender -b -P art-source/blender/storage/build_room.py -- --style p1 --elevation 36 \
//     --bed-model double-bed --chair-model dining-chair --yaw <deg> --zoom 1 --scale 2 --samples 48 --tag hXX
// where yaw = -30 + i * 1.25 and tag = h00..h48.
//
// Usage: node art-source/blender/storage/gen_room_p1_data.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const dir = path.join(root, 'art-source/renders/storage/room');
const dst = path.join(root, 'prototypes/storage/assets/scripts/game/room-p1-data.ts');

const frames = [];
for (let i = 0; i <= 48; i++) {
  const nn = String(i).padStart(2, '0');
  const j = JSON.parse(fs.readFileSync(path.join(dir, `storage_room_p1_h${nn}_slots.json`), 'utf8'));
  const c = j.camera;
  const o = c.origin;
  const r1 = (v) => Math.round(v * 10) / 10;
  frames.push({
    yaw: c.yawDeg,
    origin: o.map(r1),
    xv: [r1(c.xAxis[0] - o[0]), r1(c.xAxis[1] - o[1])],
    yv: [r1(c.yAxis[0] - o[0]), r1(c.yAxis[1] - o[1])],
    zv: [r1(c.zAxis[0] - o[0]), r1(c.zAxis[1] - o[1])],
    slots: j.slots.map((s) => ({
      host: s.host,
      x: r1(s.surfaceScreen[0]),
      surfaceY: r1(s.surfaceScreen[1]),
      size: s.size,
    })),
  });
}
const out = `// AUTO-GENERATED from art-source/renders/storage/room/storage_room_p1_h00..h48_slots.json
// 49 yaw keyframes (-30°..+30°, 1.25° steps) for the Blender p1 cream-strawberry room (plan A).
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
export const ROOM_P1_YAW_STEP = 1.25;
export const ROOM_P1_ZOOM_MIN = 1;
export const ROOM_P1_ZOOM_MAX = 2.4;
export const ROOM_P1_FRAME_COUNT = ${frames.length};
export const ROOM_P1_IMAGE_W = 1200;
export const ROOM_P1_IMAGE_H = 1357;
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
console.log('written bytes', out.length, 'frames', frames.length);
