import { Graphics } from 'cc';

import { drawRoundRect, hexColor, PALETTE } from './theme';

/**
 * Cozy single-room backdrop for the collection pre-phase.
 * Everything is drawn with Cocos Graphics primitives (rounded rects, ellipses, lines)
 * so it works on WeChat/Douyin without extra textures and can be rebuilt per level.
 * Coordinates use the same centered 720x1280 design space as StorageStage.
 */

export type RoomHostKey = 'wardrobe' | 'desk' | 'chair' | 'shelf' | 'bed';

export interface RoomHostSlot {
  host: RoomHostKey;
  x: number;
  y: number;
}

export interface RoomVisualStyle {
  variant: number;
  wallpaper: number;
  rug: number;
  curtain: number;
  blanket: number;
  woodTint: number;
}

export const ROOM_RUG = { x: 30, y: -205, rx: 205, ry: 92 } as const;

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

/** Furniture body centers & per-furniture item slots (slot = item icon centre). */
const HOSTS_BY_VARIANT: Record<RoomHostKey, { variant: number; slots: Array<{ x: number; y: number }> }[]> = {
  wardrobe: [
    { variant: 0, slots: [{ x: -218, y: 156 }, { x: -162, y: 156 }] },
    { variant: 1, slots: [{ x: 118, y: 156 }, { x: 172, y: 156 }] },
  ],
  shelf: [
    {
      variant: 0,
      slots: [
        { x: 119, y: 107 },
        { x: 171, y: 107 },
        { x: 119, y: 53 },
        { x: 171, y: 53 },
        { x: 119, y: -1 },
        { x: 171, y: -1 },
      ],
    },
    {
      variant: 1,
      slots: [
        { x: -216, y: 107 },
        { x: -164, y: 107 },
        { x: -216, y: 53 },
        { x: -164, y: 53 },
        { x: -216, y: -1 },
        { x: -164, y: -1 },
      ],
    },
  ],
  desk: [
    { variant: 0, slots: [{ x: -58, y: 27 }, { x: -15, y: 27 }, { x: 28, y: 27 }] },
    { variant: 1, slots: [{ x: -58, y: 27 }, { x: -15, y: 27 }, { x: 28, y: 27 }] },
  ],
  chair: [
    { variant: 0, slots: [{ x: 68, y: -10 }] },
    { variant: 1, slots: [{ x: 68, y: -10 }] },
  ],
  bed: [
    { variant: 0, slots: [{ x: 244, y: 13 }, { x: 290, y: 13 }] },
    { variant: 1, slots: [{ x: 244, y: 13 }, { x: 290, y: 13 }] },
  ],
};

export function roomHostSlots(variant: number): RoomHostSlot[] {
  const order: RoomHostKey[] = ['wardrobe', 'desk', 'chair', 'shelf', 'bed'];
  const out: RoomHostSlot[] = [];
  for (const host of order) {
    const variantData = HOSTS_BY_VARIANT[host].find((entry) => entry.variant === variant) ?? HOSTS_BY_VARIANT[host][0]!;
    for (const slot of variantData.slots) out.push({ host, x: slot.x, y: slot.y });
  }
  return out;
}

export function isOverRoomRug(x: number, y: number): boolean {
  const dx = (x - ROOM_RUG.x) / (ROOM_RUG.rx - 8);
  const dy = (y - ROOM_RUG.y) / (ROOM_RUG.ry - 8);
  return dx * dx + dy * dy <= 1;
}

export function roomRugSlot(index: number, total: number): { x: number; y: number } {
  const cols = Math.min(5, Math.max(1, total));
  const rows = Math.max(1, Math.ceil(total / cols));
  const col = index % cols;
  const row = Math.floor(index / cols);
  return {
    x: ROOM_RUG.x + (col - (cols - 1) / 2) * 62,
    y: ROOM_RUG.y + ((rows - 1) / 2 - row) * 44,
  };
}

export const ROOM_SUITCASE_POS = { x: -292, y: -170 } as const;

function drawStar(g: Graphics, x: number, y: number, r: number, color: string, alpha = 255): void {
  g.fillColor = hexColor(color, alpha);
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI / 2) * i;
    const dx = Math.cos(a) * r;
    const dy = Math.sin(a) * r;
    g.moveTo(x, y);
    g.lineTo(x + dx * 0.35 - dy * 0.35, y + dy * 0.35 + dx * 0.35);
    g.lineTo(x + dx, y + dy);
    g.lineTo(x + dx * 0.35 + dy * 0.35, y + dy * 0.35 - dx * 0.35);
    g.close();
  }
  g.fill();
}

export function drawRoomRug(g: Graphics, style: RoomVisualStyle): void {
  const { x, y, rx, ry } = ROOM_RUG;
  const palettes = [
    { outer: '#E7A15A', inner: '#F6CE8F', rim: '#FFE3AC', accent: '#FFF7E2' },
    { outer: '#E29386', inner: '#F7D0BF', rim: '#FFE7D8', accent: '#FFF7EE' },
    { outer: '#5E9C83', inner: '#D9EBD5', rim: '#F5F1D8', accent: '#FFF8E3' },
  ] as const;
  const pal = palettes[style.rug % palettes.length]!;
  // Soft contact shadow.
  g.fillColor = hexColor('#2B211A', 30);
  g.ellipse(x, y - 8, rx + 5, ry + 5);
  g.fill();
  // Outer + inner body.
  g.fillColor = hexColor(pal.outer, 255);
  g.ellipse(x, y, rx, ry);
  g.fill();
  g.lineWidth = 5;
  g.strokeColor = hexColor(PALETTE.brown, 190);
  g.ellipse(x, y, rx, ry);
  g.stroke();
  g.fillColor = hexColor(pal.inner, 255);
  g.ellipse(x, y, rx - 20, ry - 18);
  g.fill();
  // Stitched rim dots.
  for (let i = 0; i < 30; i++) {
    const a = (Math.PI * 2 * i) / 30;
    g.fillColor = hexColor(pal.rim, 235);
    g.circle(x + Math.cos(a) * (rx - 11), y + Math.sin(a) * (ry - 10), 2.6);
    g.fill();
  }
  // Soft centre diamond weave.
  g.lineWidth = 2.4;
  g.strokeColor = hexColor(pal.accent, 130);
  g.ellipse(x, y, rx - 44, ry - 36);
  g.stroke();
  for (const dx of [-118, 0, 118]) {
    const px = x + dx;
    const py = y;
    const r = 12;
    g.moveTo(px, py + r);
    g.lineTo(px + r * 1.5, py);
    g.lineTo(px, py - r);
    g.lineTo(px - r * 1.5, py);
    g.close();
  }
  g.fillColor = hexColor(pal.accent, 65);
  g.fill();
}

function drawDoor(g: Graphics): void {
  // Doorway on the back-left wall, suitcase sits on the floor in front of it.
  const x = -305;
  const bottom = -72;
  const w = 92;
  const h = 228;
  const top = bottom + h;
  drawRoundRect(g, x - w / 2 - 8, bottom, w + 16, h + 8, 8, '#8E7455', 255);
  drawRoundRect(g, x - w / 2, bottom, w, h, 5, '#C99C6B', 255, '#6B4C36', 255, 2.5);
  drawRoundRect(g, x - w / 2 + 12, bottom + h - 94, w - 24, 76, 8, '#B98756', 255, '#8E7455', 255, 2);
  drawRoundRect(g, x - w / 2 + 12, bottom + 18, w - 24, 98, 8, '#B98756', 255, '#8E7455', 255, 2);
  g.fillColor = hexColor('#FFC940', 255);
  g.circle(x + w / 2 - 18, bottom + 110, 6);
  g.fill();
  g.lineWidth = 2;
  g.strokeColor = hexColor('#6B4C36', 255);
  g.circle(x + w / 2 - 18, bottom + 110, 6);
  g.stroke();
  // Doormat on the floor.
  g.fillColor = hexColor('#E8C79A', 255);
  g.ellipse(x + 12, -112, 66, 20);
  g.fill();
  g.lineWidth = 3;
  g.strokeColor = hexColor('#C99C6B', 255);
  g.ellipse(x + 12, -112, 66, 20);
  g.stroke();
  g.fillColor = hexColor('#FFF4E1', 170);
  g.ellipse(x + 12, -112, 42, 11);
  g.fill();
  // tiny threshold sign.
  void top;
}

function drawWindow(g: Graphics, style: RoomVisualStyle): void {
  const x = 0;
  const y = 196;
  const w = 152;
  const h = 102;
  const curtainColors = ['#FFB07A', '#FFD27A', '#9FD8C4'] as const;
  const curtain = curtainColors[style.curtain % curtainColors.length]!;
  // Rod.
  drawRoundRect(g, x - w / 2 - 34, y + h / 2 + 10, w + 68, 8, 4, '#8E7455', 255);
  g.fillColor = hexColor('#FFC940', 255);
  g.circle(x - w / 2 - 36, y + h / 2 + 14, 6);
  g.circle(x + w / 2 + 36, y + h / 2 + 14, 6);
  g.fill();
  // Frame + glass.
  drawRoundRect(g, x - w / 2 - 7, y - h / 2 - 7, w + 14, h + 14, 12, '#8E7455', 255);
  drawRoundRect(g, x - w / 2, y - h / 2, w, h, 7, '#BEE5F2', 255);
  // Sky: soft sun + cloud.
  g.fillColor = hexColor('#FFE08A', 245);
  g.circle(x + 32, y + 18, 16);
  g.fill();
  g.fillColor = hexColor('#FFFFFF', 200);
  g.ellipse(x - 38, y + 17, 19, 9);
  g.ellipse(x - 22, y + 22, 14, 8);
  g.fill();
  // Hills.
  g.fillColor = hexColor('#9FD4B7', 200);
  g.ellipse(x - 38, y - h / 2 + 12, 44, 22);
  g.ellipse(x + 36, y - h / 2 + 10, 48, 24);
  g.fill();
  // Mullions.
  g.lineWidth = 5;
  g.strokeColor = hexColor('#FFFCF5', 245);
  g.moveTo(x, y - h / 2);
  g.lineTo(x, y + h / 2);
  g.moveTo(x - w / 2, y + 4);
  g.lineTo(x + w / 2, y + 4);
  g.stroke();
  // Curtains.
  drawRoundRect(g, x - w / 2 - 24, y - h / 2 - 6, 26, h + 20, 13, curtain, 255, '#C97B45', 160, 2);
  drawRoundRect(g, x + w / 2 - 2, y - h / 2 - 6, 26, h + 20, 13, curtain, 255, '#C97B45', 160, 2);
  g.lineWidth = 2;
  g.strokeColor = hexColor('#FFF7E2', 130);
  for (const dx of [-16, -10, 10, 16]) {
    const cx = x + dx * (w / 100);
    g.moveTo(cx, y + h / 2 + 6);
    g.lineTo(cx, y - h / 2);
  }
  g.stroke();
  // Sill.
  drawRoundRect(g, x - w / 2 - 16, y - h / 2 - 18, w + 32, 14, 7, '#C9A97A', 255, '#8E7455', 255, 2);
}

function drawWardrobe(g: Graphics, x: number, tint: number): void {
  const bottom = -70;
  const h = 200;
  const top = bottom + h;
  const w = 120;
  const wood = tint === 0 ? '#C9A97A' : '#D2B183';
  g.fillColor = hexColor('#2B211A', 26);
  g.ellipse(x, bottom - 1, w / 2 + 4, 9);
  g.fill();
  drawRoundRect(g, x - w / 2 - 6, top - 12, w + 12, 18, 6, '#8E7455', 255);
  drawRoundRect(g, x - w / 2, bottom, w, h, 10, wood, 255, '#6B4C36', 255, 3);
  drawRoundRect(g, x - w / 2 + 2, bottom + 8, w - 4, 12, 4, '#8E7455', 255);
  // Double doors.
  drawRoundRect(g, x - w / 2 + 9, bottom + 26, w / 2 - 12, h - 42, 7, '#D8BC91', 255, '#8E7455', 255, 2);
  drawRoundRect(g, x + 3, bottom + 26, w / 2 - 12, h - 42, 7, '#D8BC91', 255, '#8E7455', 255, 2);
  drawRoundRect(g, x - w / 2 + 17, bottom + 36, w / 2 - 28, h - 62, 5, '#FFF1D9', 48);
  drawRoundRect(g, x + 11, bottom + 36, w / 2 - 28, h - 62, 5, '#FFF1D9', 48);
  g.fillColor = hexColor('#FFC940', 255);
  g.circle(x - 6, bottom + 102, 4.5);
  g.circle(x + 6, bottom + 102, 4.5);
  g.fill();
  g.lineWidth = 1.5;
  g.strokeColor = hexColor('#6B4C36', 255);
  g.circle(x - 6, bottom + 102, 4.5);
  g.circle(x + 6, bottom + 102, 4.5);
  g.stroke();
  // Feet.
  drawRoundRect(g, x - w / 2 + 10, bottom - 7, 16, 10, 3, '#6B4C36', 255);
  drawRoundRect(g, x + w / 2 - 26, bottom - 7, 16, 10, 3, '#6B4C36', 255);
}

function drawShelf(g: Graphics, x: number, tint: number): void {
  const bottom = -70;
  const h = 200;
  const top = bottom + h;
  const w = 120;
  const body = tint === 0 ? '#D5B486' : '#DCC09A';
  g.fillColor = hexColor('#2B211A', 26);
  g.ellipse(x, bottom - 1, w / 2 + 4, 9);
  g.fill();
  drawRoundRect(g, x - w / 2, bottom, w, h, 10, body, 255, '#6B4C36', 255, 3);
  drawRoundRect(g, x - w / 2 + 8, bottom + 8, w - 16, h - 22, 5, '#A9784E', 255);
  // Three shelf boards at y = 80, 26, -28 (item slots sit on b+4).
  for (const boardY of [80, 26, -28]) {
    drawRoundRect(g, x - w / 2 + 5, boardY - 4, w - 10, 9, 4, '#8E7455', 255);
    drawRoundRect(g, x - w / 2 + 10, boardY + 1, w - 20, 2.5, 1.2, '#E4C89D', 170);
  }
  // Side posts.
  drawRoundRect(g, x - w / 2 + 2, bottom + 4, 7, h - 10, 3, '#8E7455', 255);
  drawRoundRect(g, x + w / 2 - 9, bottom + 4, 7, h - 10, 3, '#8E7455', 255);
  // Top ornament (small curled plant / box).
  g.fillColor = hexColor('#FFC940', 255);
  g.circle(x - w / 2 + 18, top + 10, 8);
  g.fill();
  g.fillColor = hexColor('#6FA98F', 255);
  g.ellipse(x + w / 2 - 22, top + 13, 11, 6);
  g.ellipse(x + w / 2 - 12, top + 16, 9, 5);
  g.fill();
}

function drawDesk(g: Graphics, tint: number): void {
  const x = -15;
  const bottom = -70;
  const top = 0;
  const w = 150;
  const wood = tint === 0 ? '#C9A97A' : '#D4B183';
  g.fillColor = hexColor('#2B211A', 26);
  g.ellipse(x, bottom - 1, w / 2 + 4, 8);
  g.fill();
  // Legs.
  drawRoundRect(g, x - w / 2 + 8, bottom, 13, 58, 4, '#8E7455', 255);
  drawRoundRect(g, x + w / 2 - 21, bottom, 13, 58, 4, '#8E7455', 255);
  // Drawer pedestal (right).
  drawRoundRect(g, x + 8, bottom + 9, 58, 45, 6, wood, 255, '#6B4C36', 255, 2.5);
  drawRoundRect(g, x + 14, bottom + 28, 46, 7, 3, '#FFC940', 255);
  g.fillColor = hexColor('#FFC940', 255);
  g.circle(x + 37, bottom + 21, 4.5);
  g.fill();
  // Desktop.
  drawRoundRect(g, x - w / 2 - 5, top - 4, w + 10, 15, 6, '#B98756', 255, '#6B4C36', 255, 2.5);
  drawRoundRect(g, x - w / 2 + 2, top + 1, w - 4, 4, 2, '#E4C89D', 150);
}

function drawChair(g: Graphics): void {
  const x = 68;
  const bottom = -70;
  const seatY = -35;
  g.fillColor = hexColor('#2B211A', 24);
  g.ellipse(x, bottom - 1, 25, 6);
  g.fill();
  // Backrest (slightly tilted side profile).
  drawRoundRect(g, x - 22, seatY + 5, 14, 44, 6, '#B98756', 255, '#6B4C36', 255, 2.5);
  // Legs.
  drawRoundRect(g, x - 17, bottom, 7, 36, 3, '#8E7455', 255);
  drawRoundRect(g, x + 11, bottom, 7, 36, 3, '#8E7455', 255);
  // Seat.
  drawRoundRect(g, x - 24, seatY - 6, 48, 14, 6, '#D5B486', 255, '#6B4C36', 255, 2.5);
  drawRoundRect(g, x - 18, seatY + 2, 36, 4, 2, '#FFE9C5', 120);
}

function drawBed(g: Graphics, style: RoomVisualStyle): void {
  const x = 270;
  const bottom = -70;
  const w = 118;
  const blanketColors = ['#FFB07A', '#F3A6A0', '#8ED3B8'] as const;
  const blanket = blanketColors[style.blanket % blanketColors.length]!;
  g.fillColor = hexColor('#2B211A', 26);
  g.ellipse(x, bottom - 1, w / 2 + 4, 9);
  g.fill();
  // Frame + legs.
  drawRoundRect(g, x - w / 2, bottom, w, 18, 5, '#8E7455', 255, '#6B4C36', 255, 2.5);
  drawRoundRect(g, x - w / 2 + 8, bottom - 6, 14, 10, 3, '#6B4C36', 255);
  drawRoundRect(g, x + w / 2 - 22, bottom - 6, 14, 10, 3, '#6B4C36', 255);
  // Headboard at the far right.
  drawRoundRect(g, x + w / 2 - 10, bottom + 8, 20, 64, 8, '#B98756', 255, '#6B4C36', 255, 2.5);
  // Mattress.
  drawRoundRect(g, x - w / 2 + 4, bottom + 15, w - 18, 38, 10, '#FFF6E8', 255, '#8E7455', 255, 2);
  // Blanket.
  drawRoundRect(g, x - w / 2 + 6, bottom + 19, 68, 34, 9, blanket, 255, '#C97B45', 170, 2);
  drawRoundRect(g, x - w / 2 + 10, bottom + 22, 60, 6, 3, '#FFF7E2', 120);
  // Pillow.
  drawRoundRect(g, x + w / 2 - 48, bottom + 30, 34, 20, 8, '#FFFFFF', 255, '#D9C7AD', 255, 1.8);
}

export function drawRoomBackground(g: Graphics, style: RoomVisualStyle): void {
  const variant = style.variant;
  const woodTint = style.woodTint;
  // Wall.
  g.fillColor = hexColor('#F8ECD8', 255);
  g.rect(-360, -86, 720, 726);
  g.fill();
  // Wallpaper pattern.
  if (style.wallpaper === 0) {
    g.fillColor = hexColor('#EFDDC1', 210);
    for (let row = 0; row < 10; row++) {
      for (let col = 0; col < 9; col++) {
        const px = -330 + col * 82 + (row % 2) * 41;
        const py = -40 + row * 58;
        if (py > 500) continue;
        g.circle(px, py, 4.2);
        g.fill();
      }
    }
  } else if (style.wallpaper === 1) {
    for (let row = 0; row < 10; row++) {
      for (let col = 0; col < 8; col++) {
        const px = -310 + col * 88 + (row % 2) * 44;
        const py = -28 + row * 62;
        if (py > 500) continue;
        drawStar(g, px, py, 7, '#EED9B8', 205);
      }
    }
  } else {
    g.lineWidth = 2;
    g.strokeColor = hexColor('#F0E1C8', 220);
    for (let x = -342; x <= 342; x += 44) {
      g.moveTo(x, -86);
      g.lineTo(x, 540);
    }
    g.stroke();
  }
  // Baseboard.
  drawRoundRect(g, -360, -100, 720, 20, 0, '#C9A97A', 255);
  drawRoundRect(g, -360, -84, 720, 5, 0, '#E4C89D', 205);
  // Wooden floor.
  g.fillColor = hexColor('#D8B07D', 255);
  g.rect(-360, -640, 720, 542);
  g.fill();
  g.fillColor = hexColor('#CFA571', 180);
  for (let i = 0; i < 14; i++) {
    const y = -118 - i * 42;
    g.rect(-360, y, 720, 2.5);
    g.fill();
  }
  g.fillColor = hexColor('#C79B66', 150);
  for (let row = 0; row < 13; row++) {
    const y = -104 - row * 42;
    for (let col = 0; col < 5; col++) {
      const x = -320 + col * 160 + (row % 2) * 80;
      g.rect(x, y - 34, 2, 32);
      g.fill();
    }
  }
  // Warm floor light patch from window.
  g.fillColor = hexColor('#FFF3CC', 42);
  g.ellipse(25, -160, 235, 88);
  g.fill();
  drawDoor(g);
  drawWindow(g, style);
  drawRoomRug(g, style);
  if (variant === 0) {
    drawWardrobe(g, -190, woodTint);
    drawShelf(g, 145, woodTint);
  } else {
    drawShelf(g, -190, woodTint);
    drawWardrobe(g, 145, woodTint);
  }
  drawDesk(g, woodTint);
  drawChair(g);
  drawBed(g, style);
}
