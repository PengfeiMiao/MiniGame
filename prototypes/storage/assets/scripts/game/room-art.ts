import { Graphics } from 'cc';

import { hexColor, PALETTE } from './theme';

/**
 * Isometric cut-away room backdrop for the collection pre-phase (single room).
 * Everything is drawn with Cocos Graphics polygons (floors/walls/furniture boxes) so there
 * are no extra textures and every platform renders it identically.
 */

export type RoomHostKey = 'wardrobe' | 'desk' | 'chair' | 'bed';

export interface RoomHostSlot {
  host: RoomHostKey;
  x: number;
  y: number;
  /** Prop sprite size in px; wardrobe cubbies use smaller items so they fit inside the shelves. */
  size: number;
}

export interface RoomVisualStyle {
  variant: number;
  wallpaper: number;
  rug: number;
  curtain: number;
  blanket: number;
  woodTint: number;
}

interface P {
  x: number;
  y: number;
}

// Isometric room box calibration (720x1280 centered design space).
const O = { x: 0, y: 35 };
const HW = 330;
const HH = 155;
const WALL_H = 195;

function ip(x: number, y: number, z = 0): P {
  return { x: O.x + (x - y) * HW, y: O.y - (x + y) * HH + z * WALL_H };
}

const RUG_GRID = { cx: 0.42, cy: 0.66, rx: 0.31, ry: 0.255 } as const;

export const ROOM_RUG = (() => {
  const c = ip(RUG_GRID.cx, RUG_GRID.cy);
  return { x: c.x, y: c.y, rx: 132, ry: 62 };
})();

// Closed suitcase lying flat on the floor right next to the rug (grid footprint + slab height).
const SUITCASE = { x0: 0.74, x1: 0.99, y0: 0.43, y1: 0.63, z: 0.075 } as const;
export const ROOM_SUITCASE_POS = (() => {
  const c = ip((SUITCASE.x0 + SUITCASE.x1) / 2, (SUITCASE.y0 + SUITCASE.y1) / 2, SUITCASE.z);
  return { x: Math.round(c.x), y: Math.round(c.y) };
})();

function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function roomStyleFor(levelIndex: number): RoomVisualStyle {
  const rng = makeRng(0x524f4f4d ^ Math.imul(levelIndex + 1, 2654435761));
  return {
    variant: Math.floor(rng() * 2),
    wallpaper: Math.floor(rng() * 3),
    rug: Math.floor(rng() * 3),
    curtain: Math.floor(rng() * 3),
    blanket: Math.floor(rng() * 3),
    woodTint: Math.floor(rng() * 2),
  };
}

/** Item slots on furniture surfaces, projected from the isometric room grid. */
export function roomHostSlots(_variant: number): RoomHostSlot[] {
  const out: RoomHostSlot[] = [];
  const add = (host: RoomHostKey, x: number, y: number, z: number, size = 52): void => {
    const p = ip(x, y, z);
    out.push({ host, x: Math.round(p.x), y: Math.round(p.y + 4), size });
  };
  // Hollow corner open wardrobe: 2 columns x 4 shelf rows (8) resting ON the shelf-top boards
  // (shelf tops at 0.065/0.265/0.465/0.665; item size 40 so each fits inside its cubby).
  for (const shelfTop of [0.065, 0.265, 0.465, 0.665]) {
    add('wardrobe', 0.125, 0.123, shelfTop + 0.066, 40);
    add('wardrobe', 0.125, 0.257, shelfTop + 0.066, 40);
  }
  // Desk top (3), now flush to the wardrobe on the right along the left wall.
  add('desk', 0.105, 0.41, 0.33);
  add('desk', 0.105, 0.52, 0.33);
  add('desk', 0.105, 0.63, 0.33);
  // Chair seat (1), pulled up in front of the desk.
  add('chair', 0.36, 0.52, 0.26);
  // Bed top (2).
  add('bed', 0.6, 0.21, 0.22);
  add('bed', 0.76, 0.21, 0.22);
  return out;
}

export function roomRugOutlinePoints(scale = 1): P[] {
  const pts: P[] = [];
  const steps = 40;
  for (let i = 0; i < steps; i++) {
    const a = (Math.PI * 2 * i) / steps;
    const gx = RUG_GRID.cx + Math.cos(a) * RUG_GRID.rx * scale;
    const gy = RUG_GRID.cy + Math.sin(a) * RUG_GRID.ry * scale;
    pts.push(ip(gx, gy, 0.004));
  }
  return pts;
}

export function isOverRoomRug(x: number, y: number): boolean {
  const sum = (O.y - y) / HH;
  const diff = x / HW;
  const gx = (sum + diff) / 2;
  const gy = (sum - diff) / 2;
  const dx = (gx - RUG_GRID.cx) / (RUG_GRID.rx * 0.96);
  const dy = (gy - RUG_GRID.cy) / (RUG_GRID.ry * 0.96);
  return dx * dx + dy * dy <= 1;
}

export function roomRugSlot(index: number, total: number): { x: number; y: number } {
  const cols = Math.min(5, Math.max(1, total));
  const rows = Math.max(1, Math.ceil(total / cols));
  const col = index % cols;
  const row = Math.floor(index / cols);
  const u = cols === 1 ? 0 : (col - (cols - 1) / 2) / (cols === 2 ? 1 : cols === 3 ? 1.2 : cols === 4 ? 1.5 : 1.72);
  const v = rows === 1 ? 0 : (row - (rows - 1) / 2) / (rows === 2 ? 1.25 : 1.48);
  const p = ip(
    RUG_GRID.cx + u * RUG_GRID.rx * 0.72,
    RUG_GRID.cy + v * RUG_GRID.ry * 0.72,
    0.012,
  );
  return { x: p.x, y: p.y };
}

// ------------------------------------------------------------------ drawing helpers

function poly(g: Graphics, pts: readonly P[], fill: string, alpha = 255, stroke?: string, lineWidth = 0): void {
  if (pts.length === 0) return;
  g.fillColor = hexColor(fill, alpha);
  g.moveTo(pts[0]!.x, pts[0]!.y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i]!.x, pts[i]!.y);
  g.close();
  g.fill();
  if (stroke && lineWidth > 0) {
    g.lineWidth = lineWidth;
    g.strokeColor = hexColor(stroke, 255);
    g.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i]!.x, pts[i]!.y);
    g.close();
    g.stroke();
  }
}

function line(g: Graphics, a: P, b: P, color: string, width: number, alpha = 255): void {
  g.lineWidth = width;
  g.strokeColor = hexColor(color, alpha);
  g.moveTo(a.x, a.y);
  g.lineTo(b.x, b.y);
  g.stroke();
}

function isoQuad(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): P[] {
  return [ip(x0, y0, z0), ip(x1, y0, z0), ip(x1, y1, z0), ip(x0, y1, z0)].map((p) => p);
}

/** Isometric box: draws left-front face (y=y1), right-front face (x=x1), then top face. */
function isoBox(
  g: Graphics,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  colors: { top: string; left: string; right: string; outline?: string },
): void {
  const a = ip(x0, y1, z0);
  const b = ip(x1, y1, z0);
  const c = ip(x1, y1, z1);
  const d = ip(x0, y1, z1);
  poly(g, [a, b, c, d], colors.left, 255, colors.outline, 1.5);
  const e = ip(x1, y0, z0);
  const f = ip(x1, y1, z0);
  const h = ip(x1, y1, z1);
  const i = ip(x1, y0, z1);
  poly(g, [e, f, h, i], colors.right, 255, colors.outline, 1.5);
  poly(g, isoQuad(x0, y0, z1, x1, y1, z1), colors.top, 255, colors.outline, 1.5);
}

/** Draw a vertical rectangle on the left wall (x=0 plane). */
function wallPolyLeft(y0: number, z0: number, y1: number, z1: number): P[] {
  return [ip(0, y0, z0), ip(0, y1, z0), ip(0, y1, z1), ip(0, y0, z1)];
}

/** Draw a vertical rectangle on the right wall (y=0 plane). */
function wallPolyRight(x0: number, z0: number, x1: number, z1: number): P[] {
  return [ip(x0, 0, z0), ip(x1, 0, z0), ip(x1, 0, z1), ip(x0, 0, z1)];
}

function drawBackdrop(g: Graphics, style: RoomVisualStyle): void {
  // Soft cream room-page backdrop (outside the isometric room cutaway).
  g.fillColor = hexColor('#F7ECD9', 255);
  g.rect(-360, -640, 720, 1280);
  g.fill();
  g.fillColor = hexColor('#F1E0C5', 190);
  const spots: Array<[number, number, number]> = [
    [-318, 300, 5],
    [-260, 206, 4],
    [282, 258, 5],
    [318, 150, 4],
    [-300, 30, 4],
    [308, -20, 5],
    [-260, -210, 4],
    [246, -230, 5],
    [330, -320, 4],
    [-300, -350, 5],
  ];
  for (const [x, y, r] of spots) {
    g.circle(x, y, r);
    g.fill();
  }
  // Soft wallpaper motif faintly behind the cutaway.
  if (style.wallpaper === 1) {
    g.fillColor = hexColor('#EEDCC1', 150);
    for (let i = 0; i < 8; i++) {
      const x = -310 + (i % 4) * 200 + (i > 3 ? 90 : 0);
      const y = 330 - Math.floor(i / 4) * 250 - (i % 2) * 90;
      g.circle(x, y, 7);
      g.fill();
    }
  }
}

function drawFloorAndWalls(g: Graphics, style: RoomVisualStyle): void {
  // Outer wall shell thickness / top rim drawn first.
  const backTop = ip(0, 0, 1.03);
  const leftTop = ip(0, 1, 1.03);
  const rightTop = ip(1, 0, 1.03);
  // Left wall face.
  poly(g, [ip(0, 0, 0), ip(0, 1, 0), leftTop, backTop], '#F3E3C9');
  // Right wall face.
  poly(g, [ip(0, 0, 0), ip(1, 0, 0), rightTop, backTop], '#FBEFDB');
  // Wallpaper patterns (subtle lines following wall planes).
  const patternColor = style.wallpaper === 2 ? '#E3CFAF' : '#EBD8BC';
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    line(g, ip(0, t, 0.2), ip(0, t, 0.97), patternColor, 1.5, 190);
    line(g, ip(t, 0, 0.2), ip(t, 0, 0.97), patternColor, 1.5, 190);
  }
  if (style.wallpaper === 0) {
    for (let i = 1; i < 5; i++) {
      const z = 0.2 + i * 0.15;
      line(g, ip(0, 0, z), ip(0, 1, z), patternColor, 1.2, 150);
      line(g, ip(0, 0, z), ip(1, 0, z), patternColor, 1.2, 150);
    }
  }
  // Lower wainscot strip on both walls.
  poly(g, [ip(0, 0, 0), ip(0, 1, 0), ip(0, 1, 0.16), ip(0, 0, 0.16)], '#E9D4B1', 255, '#CBA97B', 1.5);
  poly(g, [ip(0, 0, 0), ip(1, 0, 0), ip(1, 0, 0.16), ip(0, 0, 0.16)], '#F0DEBF', 255, '#CBA97B', 1.5);
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    line(g, ip(0, t, 0.02), ip(0, t, 0.14), '#D9BF98', 1.2, 190);
    line(g, ip(t, 0, 0.02), ip(t, 0, 0.14), '#DDC4A0', 1.2, 190);
  }
  // Wall top caps (wood trim) + corner post.
  line(g, backTop, leftTop, '#A9784E', 10);
  line(g, backTop, rightTop, '#B98756', 10);
  line(g, backTop, leftTop, '#E4C89D', 2.5, 160);
  line(g, backTop, rightTop, '#E4C89D', 2.5, 160);
  line(g, backTop, ip(0, 0, 0), '#A9784E', 8);
  line(g, leftTop, ip(0, 1, 0), '#B98756', 7);
  line(g, rightTop, ip(1, 0, 0), '#C9A97A', 7);

  // Floor slab thickness on the two open front edges.
  const down = 16;
  const l0 = ip(0, 1, 0);
  const f0 = ip(1, 1, 0);
  const r0 = ip(1, 0, 0);
  poly(g, [l0, f0, { x: f0.x, y: f0.y - down }, { x: l0.x, y: l0.y - down }], '#C49A6C');
  poly(g, [r0, f0, { x: f0.x, y: f0.y - down }, { x: r0.x, y: r0.y - down }], '#B3875B');
  // Floor surface.
  poly(g, [ip(0, 0, 0), ip(1, 0, 0), ip(1, 1, 0), ip(0, 1, 0)], '#E7C99E', 255, '#C9A97A', 2);
  // Plank grid lines.
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    line(g, ip(t, 0, 0.001), ip(t, 1, 0.001), '#D6B58A', 1.5, 190);
    line(g, ip(0, t, 0.001), ip(1, t, 0.001), '#D6B58A', 1.5, 190);
  }
}

function drawDoorOnLeftWall(g: Graphics): void {
  // Door on the left wall near the front-left corner; suitcase waits on the mat in front.
  poly(g, wallPolyLeft(0.7, 0, 0.96, 0.78), '#8E7455', 255, '#6B4C36', 2);
  poly(g, wallPolyLeft(0.73, 0.01, 0.93, 0.74), '#C99C6B', 255, '#6B4C36', 2);
  poly(g, wallPolyLeft(0.755, 0.36, 0.905, 0.68), '#B98756', 255, '#8E7455', 1.5);
  poly(g, wallPolyLeft(0.755, 0.06, 0.905, 0.3), '#B98756', 255, '#8E7455', 1.5);
  const knob = ip(0, 0.755, 0.34);
  g.fillColor = hexColor('#FFC940', 255);
  g.circle(knob.x + 2, knob.y, 4.5);
  g.fill();
  g.lineWidth = 1.5;
  g.strokeColor = hexColor('#6B4C36', 255);
  g.circle(knob.x + 2, knob.y, 4.5);
  g.stroke();
  // Doormat in front of the door.
  poly(g, isoQuad(0.06, 0.75, 0.006, 0.35, 0.97, 0.006), '#E9B874', 255, '#C9863D', 2);
  poly(g, isoQuad(0.11, 0.79, 0.008, 0.3, 0.93, 0.008), '#F8DFB4', 190);
}

function drawWindowOnRightWall(g: Graphics, style: RoomVisualStyle): void {
  const curtainColors = ['#FFB07A', '#FFD27A', '#9FD8C4'] as const;
  const curtain = curtainColors[style.curtain % curtainColors.length]!;
  // Frame + sky glass.
  poly(g, wallPolyRight(0.48, 0.33, 0.86, 0.9), '#8E7455', 255, '#6B4C36', 2);
  poly(g, wallPolyRight(0.51, 0.37, 0.83, 0.86), '#BEE5F2', 255);
  // Sun + cloud + hills inside the glass plane.
  const sun = ip(0.72, 0, 0.72);
  g.fillColor = hexColor('#FFE08A', 250);
  g.circle(sun.x, sun.y, 14);
  g.fill();
  const cloud = ip(0.6, 0, 0.76);
  g.fillColor = hexColor('#FFFFFF', 205);
  g.ellipse(cloud.x, cloud.y, 15, 6.5);
  g.ellipse(cloud.x + 10, cloud.y + 4, 11, 5.5);
  g.fill();
  poly(g, wallPolyRight(0.51, 0.37, 0.66, 0.5), '#9FD4B7', 215);
  poly(g, wallPolyRight(0.66, 0.37, 0.83, 0.45), '#8DC6A7', 215);
  // Mullions.
  line(g, ip(0.67, 0, 0.37), ip(0.67, 0, 0.86), '#FFFCF5', 4, 240);
  line(g, ip(0.51, 0, 0.62), ip(0.83, 0, 0.62), '#FFFCF5', 4, 240);
  // Curtains on both sides of the window frame.
  poly(g, wallPolyRight(0.44, 0.29, 0.54, 0.92), curtain, 255, '#C97B45', 1.5);
  poly(g, wallPolyRight(0.8, 0.29, 0.9, 0.92), curtain, 255, '#C97B45', 1.5);
  line(g, ip(0.42, 0, 0.93), ip(0.92, 0, 0.93), '#8E7455', 4);
  const rodL = ip(0.41, 0, 0.93);
  const rodR = ip(0.93, 0, 0.93);
  g.fillColor = hexColor('#FFC940', 255);
  g.circle(rodL.x, rodL.y, 5);
  g.circle(rodR.x, rodR.y, 5);
  g.fill();
  // Sill.
  poly(g, wallPolyRight(0.46, 0.29, 0.88, 0.33), '#C9A97A', 255, '#8E7455', 1.5);
}

function drawRug(g: Graphics, style: RoomVisualStyle): void {
  const palettes = [
    { outer: '#E7A15A', inner: '#F6CE8F', rim: '#FFE3AC', accent: '#FFF7E2' },
    { outer: '#E29386', inner: '#F7D0BF', rim: '#FFE7D8', accent: '#FFF7EE' },
    { outer: '#5E9C83', inner: '#D9EBD5', rim: '#F5F1D8', accent: '#FFF8E3' },
  ] as const;
  const pal = palettes[style.rug % palettes.length]!;
  // Soft drop shadow on the floor.
  const shadow: P[] = [];
  for (let i = 0; i < 40; i++) {
    const a = (Math.PI * 2 * i) / 40;
    shadow.push(ip(RUG_GRID.cx + Math.cos(a) * RUG_GRID.rx, RUG_GRID.cy + Math.sin(a) * RUG_GRID.ry, 0.002));
  }
  poly(g, shadow.map((p) => ({ x: p.x, y: p.y - 7 })), '#2B211A', 25);
  poly(g, roomRugOutlinePoints(1), pal.outer, 255, PALETTE.brown, 0);
  // Brown outline.
  const outline = roomRugOutlinePoints(1);
  g.lineWidth = 4;
  g.strokeColor = hexColor(PALETTE.brown, 190);
  g.moveTo(outline[0]!.x, outline[0]!.y);
  for (let i = 1; i < outline.length; i++) g.lineTo(outline[i]!.x, outline[i]!.y);
  g.close();
  g.stroke();
  poly(g, roomRugOutlinePoints(0.86), pal.inner, 255);
  // Stitched rim dots.
  for (let i = 0; i < 28; i++) {
    const a = (Math.PI * 2 * i) / 28;
    const p = ip(
      RUG_GRID.cx + Math.cos(a) * RUG_GRID.rx * 0.93,
      RUG_GRID.cy + Math.sin(a) * RUG_GRID.ry * 0.93,
      0.006,
    );
    g.fillColor = hexColor(pal.rim, 235);
    g.circle(p.x, p.y, 2.4);
    g.fill();
  }
  // Inner diamond weave accent.
  const w = RUG_GRID;
  for (const [gx, gy] of [
    [w.cx - 0.14, w.cy],
    [w.cx, w.cy - 0.06],
    [w.cx + 0.14, w.cy],
    [w.cx, w.cy + 0.06],
  ] as const) {
    const p = ip(gx, gy, 0.008);
    g.fillColor = hexColor(pal.accent, 115);
    g.circle(p.x, p.y, 7);
    g.fill();
  }
}

/** Rounded rectangle in room grid coordinates, mapped onto the isometric floor at height z. */
function roundedGridRect(x0: number, y0: number, x1: number, y1: number, radius: number, z: number): P[] {
  const pts: P[] = [];
  const corners: Array<[number, number, number]> = [
    [x1 - radius, y0 + radius, -Math.PI / 2],
    [x1 - radius, y1 - radius, 0],
    [x0 + radius, y1 - radius, Math.PI / 2],
    [x0 + radius, y0 + radius, Math.PI],
  ];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= 4; i++) {
      const a = start + (Math.PI / 2) * (i / 4);
      pts.push(ip(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, z));
    }
  }
  return pts;
}

/** Closed suitcase lying flat on the floor beside the rug (matches the 3D room perspective). */
function drawFlatSuitcase(g: Graphics): void {
  const { x0, x1, y0, y1, z } = SUITCASE;
  // Contact shadow.
  const shadow = roundedGridRect(x0 - 0.01, y0 - 0.01, x1 + 0.01, y1 + 0.01, 0.035, 0).map((p) => ({
    x: p.x,
    y: p.y - 5,
  }));
  poly(g, shadow, '#2B211A', 26);
  // Slab thickness (lower copy at floor level, then the top face lifted by z).
  poly(g, roundedGridRect(x0, y0, x1, y1, 0.032, 0), '#B54E12', 255, '#8E3B0C', 1.5);
  poly(g, roundedGridRect(x0, y0, x1, y1, 0.032, z), '#FF7A2F', 255, '#C45512', 2);
  // Rounded corner highlight inset.
  poly(g, roundedGridRect(x0 + 0.018, y0 + 0.016, x1 - 0.018, y1 - 0.016, 0.024, z + 0.002), '#FF9550', 150);
  // Cream straps running across the case.
  for (const sx of [0.81, 0.93]) {
    poly(
      g,
      isoQuad(sx - 0.016, y0 + 0.008, z + 0.006, sx + 0.016, y1 - 0.008, z + 0.006),
      '#FFFCF5',
      238,
      '#E6C9A4',
      1.2,
    );
  }
  // Brass buckles on the straps.
  for (const sx of [0.81, 0.93]) {
    const b = ip(sx, (y0 + y1) / 2, z + 0.01);
    drawRoundRectFallback(g, b.x - 6, b.y - 4, 12, 8, 3, '#FFC940', 255, '#8A5A12', 1.5);
  }
  // Top handle near the front edge.
  const handle = ip((x0 + x1) / 2, y1 - 0.035, z + 0.012);
  drawRoundRectFallback(g, handle.x - 20, handle.y - 6, 40, 12, 6, '#6B4C36', 255, '#3F2C1E', 1.5);
  drawRoundRectFallback(g, handle.x - 13, handle.y - 2.5, 26, 5, 2.5, '#FF7A2F', 255);
  // Little cream luggage tag on the left strap.
  const tag = ip(0.87, y0 + 0.035, z + 0.012);
  g.fillColor = hexColor('#FFFCF5', 245);
  g.ellipse(tag.x, tag.y, 9, 5.5);
  g.fill();
  g.lineWidth = 1.4;
  g.strokeColor = hexColor('#C9A97A', 255);
  g.ellipse(tag.x, tag.y, 9, 5.5);
  g.stroke();
}

function drawRoundRectFallback(
  g: Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  fill: string,
  alpha = 255,
  stroke?: string,
  lineWidth = 0,
): void {
  g.roundRect(x, y, w, h, radius);
  g.fillColor = hexColor(fill, alpha);
  g.fill();
  if (stroke && lineWidth > 0) {
    g.lineWidth = lineWidth;
    g.strokeColor = hexColor(stroke, 255);
    g.roundRect(x, y, w, h, radius);
    g.stroke();
  }
}

function drawWardrobe(g: Graphics, woodTint: number): void {
  // Hollow open-front corner wardrobe (no doors): recessed back panel, real side walls,
  // 4 horizontal shelf boards with visible top surfaces, and a surrounding front frame.
  const wood = woodTint === 0 ? '#D9BA8C' : '#DEC29A';
  // Depth matches the desk exactly (x 0.02..0.20) and sits in the back-left corner.
  const x0 = 0.02;
  const x1 = 0.2;
  const y0 = 0.04;
  const y1 = 0.34;
  const zTop = 0.95;
  const baseZ = 0.05;
  const frameT = 0.02;
  const xBackInner = x0 + 0.03; // 0.05: recessed interior back panel
  const xFrontInner = x1 - frameT; // 0.18: shelf front edge, recessed behind the frame
  const y0i = y0 + frameT; // 0.06
  const y1i = y1 - frameT; // 0.32
  const yMid = (y0 + y1) / 2;
  const innerTop = zTop - 0.05; // 0.90
  const boardT = 0.028;
  const shelfTops = [0.065, 0.265, 0.465, 0.665];

  // Grounding contact shadow on the floor so the wardrobe never reads as floating.
  poly(g, isoQuad(x0 - 0.015, y0 - 0.01, 0.002, x1 + 0.02, y1 + 0.02, 0.002), '#2B211A', 34);
  // Base plinth / feet.
  isoBox(g, x0 - 0.005, y0 - 0.005, 0, x1 + 0.005, y1 + 0.005, baseZ, {
    top: '#B98756',
    left: '#9A744E',
    right: '#8E6747',
    outline: '#6B4C36',
  });
  // Outer left side panel (the solid side of the cabinet, y = y1).
  poly(
    g,
    [ip(x0, y1, baseZ), ip(x1, y1, baseZ), ip(x1, y1, zTop), ip(x0, y1, zTop)],
    woodTint === 0 ? '#C9A97A' : '#CFAC82',
    255,
    '#8E7455',
    1.4,
  );
  // Subtle side panel frame inset.
  poly(
    g,
    [ip(x0 + 0.025, y1 + 0.001, baseZ + 0.045), ip(x1 - 0.02, y1 + 0.001, baseZ + 0.045), ip(x1 - 0.02, y1 + 0.001, zTop - 0.04), ip(x0 + 0.025, y1 + 0.001, zTop - 0.04)],
    '#000000',
    0,
    '#B58F63',
    1.2,
  );

  // Recessed interior back panel (dark warm wood, clearly behind the items).
  poly(
    g,
    [ip(xBackInner, y0i, baseZ), ip(xBackInner, y0i, innerTop), ip(xBackInner, y1i, innerTop), ip(xBackInner, y1i, baseZ)],
    '#70513A',
    255,
    '#5A3F2C',
    1.4,
  );
  // Subtle horizontal plank seams on the back panel.
  for (let z = 0.145; z < innerTop - 0.03; z += 0.13) {
    line(g, ip(xBackInner + 0.001, y0i + 0.008, z), ip(xBackInner + 0.001, y1i - 0.008, z), '#5E4330', 1, 110);
  }
  // Inner side wall surface (y = y0i, catches light and shows the cavity depth).
  poly(
    g,
    [ip(xBackInner, y0i, baseZ), ip(xFrontInner, y0i, baseZ), ip(xFrontInner, y0i, innerTop), ip(xBackInner, y0i, innerTop)],
    '#9C7654',
    255,
    '#6E5038',
    1,
  );
  // Inner cavity floor and ceiling shadow strips.
  poly(g, isoQuad(xBackInner, y0i, baseZ, xFrontInner, y1i, baseZ), '#8E6A49', 255, '#6B4C36', 0.8);
  poly(g, isoQuad(xBackInner, y0i, innerTop, xFrontInner, y1i, innerTop), '#5F4431', 255, '#533B2B', 0.8);

  // Vertical centre divider board splitting each shelf row into two cubbies.
  isoBox(g, xBackInner + 0.002, yMid - 0.006, baseZ, xFrontInner, yMid + 0.006, innerTop, {
    top: '#D9BA8C',
    left: '#A9784E',
    right: '#8E6747',
    outline: '#6B4C36',
  });

  // Four horizontal shelf boards with real thickness and lit top surfaces for the items.
  for (const zTopBoard of shelfTops) {
    const zBot = zTopBoard - boardT;
    // Visible left-side thickness edge (y = y1i).
    poly(
      g,
      [ip(xBackInner + 0.002, y1i, zBot), ip(xFrontInner, y1i, zBot), ip(xFrontInner, y1i, zTopBoard), ip(xBackInner + 0.002, y1i, zTopBoard)],
      '#B98756',
      255,
      '#8E7455',
      0.9,
    );
    // Front thickness edge (x = xFrontInner).
    poly(
      g,
      [ip(xFrontInner, y0i, zBot), ip(xFrontInner, y1i, zBot), ip(xFrontInner, y1i, zTopBoard), ip(xFrontInner, y0i, zTopBoard)],
      '#A9784E',
      255,
      '#7A5638',
      1,
    );
    // Lit horizontal top surface where the item rests.
    poly(g, isoQuad(xBackInner + 0.002, y0i, zTopBoard, xFrontInner, y1i, zTopBoard), '#EAD0A4', 255, '#B58F63', 0.8);
    // Front lip highlight.
    line(g, ip(xFrontInner, y0i, zTopBoard), ip(xFrontInner, y1i, zTopBoard), '#FFF1D2', 1.8, 200);
    // Back wall contact shadow under the board.
    line(g, ip(xBackInner + 0.003, y0i + 0.004, zBot - 0.004), ip(xBackInner + 0.003, y1i - 0.004, zBot - 0.004), '#4A3424', 2.2, 70);
  }

  // Outer top panel and overhanging cornice.
  poly(g, isoQuad(x0, y0, zTop, x1, y1, zTop), wood, 255, '#8E7455', 1.2);
  isoBox(g, x0 - 0.008, y0 - 0.008, zTop, x1 + 0.008, y1 + 0.008, zTop + 0.03, {
    top: '#E4C89D',
    left: '#D2B183',
    right: '#C49A6C',
    outline: '#8E7455',
  });

  // Front frame around the open cavity: two posts + top/bottom rails (real box thickness).
  const frameColors = { top: '#E4C89D', left: '#D2B183', right: '#B98756', outline: '#8E7455' } as const;
  isoBox(g, xFrontInner, y0, baseZ, x1, y0 + frameT, zTop, frameColors);
  isoBox(g, xFrontInner, y1 - frameT, baseZ, x1, y1, zTop, frameColors);
  isoBox(g, xFrontInner, y0 + frameT, innerTop, x1, y1 - frameT, zTop, frameColors);
  isoBox(g, xFrontInner, y0 + frameT, baseZ, x1, y1 - frameT, shelfTops[0]!, frameColors);

  // Small brass accent knobs on the outer front post.
  for (const z of [0.36, 0.7]) {
    const k = ip(x1 + 0.006, y1 + 0.005, z);
    g.fillColor = hexColor('#FFC940', 255);
    g.circle(k.x, k.y, 3);
    g.fill();
    g.lineWidth = 1;
    g.strokeColor = hexColor('#6B4C36', 255);
    g.circle(k.x, k.y, 3);
    g.stroke();
  }
}

function drawShelf(g: Graphics, woodTint: number): void {
  const wood = woodTint === 0 ? '#D8B487' : '#DDC09A';
  isoBox(g, 0.14, 0.03, 0, 0.42, 0.18, 0.58, {
    top: wood,
    left: '#C9A97A',
    right: '#B58558',
    outline: '#8E7455',
  });
  // Open cubbies on the room-facing left/front face (y=0.181).
  for (const [z0, z1] of [[0.04, 0.1], [0.24, 0.38], [0.38, 0.52]] as const) {
    // Only the three item cubbies + lower plinth need dark interiors.
    if (z0 === 0.04) continue;
    poly(
      g,
      [ip(0.17, 0.182, z0), ip(0.39, 0.182, z0), ip(0.39, 0.182, z1), ip(0.17, 0.182, z1)],
      '#8F6A4A',
      255,
      '#7A5638',
      1.2,
    );
  }
  poly(
    g,
    [ip(0.17, 0.182, 0.1), ip(0.39, 0.182, 0.1), ip(0.39, 0.182, 0.24), ip(0.17, 0.182, 0.24)],
    '#946F4D',
    255,
    '#7A5638',
    1.2,
  );
  // Shelf boards.
  for (const z of [0.24, 0.38, 0.52]) {
    line(g, ip(0.14, 0.185, z), ip(0.42, 0.185, z), '#8E7455', 4);
  }
}

function drawBed(g: Graphics, style: RoomVisualStyle): void {
  const blanketColors = ['#FFB07A', '#F3A6A0', '#8ED3B8'] as const;
  const blanket = blanketColors[style.blanket % blanketColors.length]!;
  // Base frame.
  isoBox(g, 0.44, 0.07, 0, 0.86, 0.36, 0.1, {
    top: '#B98756',
    left: '#8E7455',
    right: '#7A5638',
    outline: '#6B4C36',
  });
  // Mattress.
  isoBox(g, 0.45, 0.08, 0.1, 0.85, 0.35, 0.19, {
    top: '#FFF6E8',
    left: '#EADBC4',
    right: '#DCC7A8',
    outline: '#C9A97A',
  });
  // Blanket top overlay.
  poly(g, isoQuad(0.57, 0.085, 0.196, 0.845, 0.345, 0.196), blanket, 255, '#C97B45', 1.5);
  poly(g, isoQuad(0.57, 0.085, 0.198, 0.6, 0.345, 0.198), '#FFF7E2', 115);
  // Pillow.
  isoBox(g, 0.48, 0.12, 0.19, 0.56, 0.31, 0.235, {
    top: '#FFFFFF',
    left: '#F2EADB',
    right: '#E4D7C3',
    outline: '#D9C7AD',
  });
  // Headboard at the right end.
  isoBox(g, 0.86, 0.05, 0, 0.885, 0.37, 0.44, {
    top: '#D9BA8C',
    left: '#B98756',
    right: '#A9784E',
    outline: '#6B4C36',
  });
}

function drawDesk(g: Graphics, woodTint: number): void {
  const wood = woodTint === 0 ? '#C99C6B' : '#D2A878';
  // Desk pushed right along the left wall so its far end butts against the wardrobe (y 0.35..0.69).
  for (const [x, y] of [[0.03, 0.36], [0.19, 0.36], [0.03, 0.68], [0.19, 0.68]] as const) {
    line(g, ip(x, y, 0), ip(x, y, 0.26), '#8E7455', 7);
  }
  // Drawer box under the top front-left side.
  isoBox(g, 0.04, 0.52, 0.11, 0.19, 0.68, 0.26, {
    top: '#C9A97A',
    left: '#B98756',
    right: '#A9784E',
    outline: '#8E7455',
  });
  const knob = ip(0.19, 0.6, 0.18);
  g.fillColor = hexColor('#FFC940', 255);
  g.circle(knob.x, knob.y, 3.5);
  g.fill();
  g.lineWidth = 1.2;
  g.strokeColor = hexColor('#6B4C36', 255);
  g.circle(knob.x, knob.y, 3.5);
  g.stroke();
  // Desktop (same 0.18 depth as the wardrobe).
  isoBox(g, 0.02, 0.35, 0.26, 0.2, 0.69, 0.3, {
    top: wood,
    left: '#B98756',
    right: '#A9784E',
    outline: '#6B4C36',
  });
}

function drawChair(g: Graphics): void {
  // Seat, pulled up in front of the moved desk.
  isoBox(g, 0.3, 0.46, 0.14, 0.42, 0.58, 0.21, {
    top: '#D5B486',
    left: '#B98756',
    right: '#A9784E',
    outline: '#6B4C36',
  });
  // Backrest (rear side of the seat, toward the desk).
  isoBox(g, 0.3, 0.46, 0.21, 0.42, 0.49, 0.42, {
    top: '#D9BA8C',
    left: '#C9A97A',
    right: '#B58558',
    outline: '#6B4C36',
  });
  // Four legs.
  for (const [x, y] of [[0.31, 0.47], [0.41, 0.47], [0.31, 0.57], [0.41, 0.57]] as const) {
    line(g, ip(x, y, 0), ip(x, y, 0.14), '#8E7455', 5);
  }
}

export function drawRoomBackground(g: Graphics, style: RoomVisualStyle): void {
  drawBackdrop(g, style);
  drawFloorAndWalls(g, style);
  drawDoorOnLeftWall(g);
  drawWindowOnRightWall(g, style);
  drawRug(g, style);
  // Furniture ordered far → near (smaller x+y first).
  drawWardrobe(g, style.woodTint);
  drawBed(g, style);
  drawDesk(g, style.woodTint);
  drawChair(g);
  // Closed suitcase lying flat beside the rug, closest to the viewer.
  drawFlatSuitcase(g);
}
