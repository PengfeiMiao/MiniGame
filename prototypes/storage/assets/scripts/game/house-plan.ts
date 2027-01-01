import { Graphics } from 'cc';
import { hexColor } from './theme';

/** First-house single-floor plan (design preview + runtime overview diagram). */
export type HouseRoomId = 'bedroom' | 'study' | 'living' | 'storage';

export interface PlanRoom {
  id: HouseRoomId;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  stroke: string;
  anchor: [number, number];
  points?: Array<[number, number]>;
}

export const HOUSE_PLAN = {
  width: 11.2,
  depth: 8.4,
  rooms: [
    { id: 'bedroom', title: '奶油卧室', x: 0, y: 0.2, w: 4.6, h: 4.2, fill: '#F8DDE3', stroke: '#D6A9B5', anchor: [2.25, 2.15] },
    { id: 'storage', title: '打包间', x: 0, y: 4.4, w: 3.2, h: 4.0, fill: '#F4E6D3', stroke: '#D2B896', anchor: [1.55, 6.35] },
    { id: 'study', title: '奶油书房', x: 6.6, y: 0.2, w: 3.2, h: 3.4, fill: '#EFE6FA', stroke: '#C5B2E0', anchor: [8.15, 1.75] },
    {
      id: 'living',
      title: '奶油客厅',
      x: 6.6,
      y: 0.2,
      w: 4.6,
      h: 8.2,
      fill: '#FBE3CF',
      stroke: '#E2B58C',
      anchor: [8.75, 6.15],
      points: [[6.6, 3.6], [9.8, 3.6], [9.8, 0.2], [11.2, 0.2], [11.2, 8.4], [6.6, 8.4]] as Array<[number, number]>,
    },
  ] as PlanRoom[],
  hallPolys: [
    { x: 4.6, y: 0.2, w: 2.0, h: 8.2, fill: '#F7F0E5' },
    { x: 3.2, y: 4.4, w: 1.4, h: 4.0, fill: '#F7F0E5' },
  ],
  isoWalls: [
    [0, 1.2, 0, 0.2, 0.82, 'outer'], [1.2, 3.2, 0, 0.2, 0.82, 'window'],
    [3.2, 5.0, 0, 0.2, 0.82, 'outer'], [5.0, 6.2, 0, 0.2, 0.82, 'window'],
    [6.2, 7.4, 0, 0.2, 0.82, 'outer'], [7.4, 8.8, 0, 0.2, 0.82, 'window'],
    [8.8, 11.2, 0, 0.2, 0.82, 'outer'],
    [0, 0.2, 0.2, 1.2, 0.82, 'outer'], [0, 0.2, 1.2, 2.8, 0.82, 'window'],
    [0, 0.2, 2.8, 8.4, 0.82, 'outer'],
    [0, 0.6, 8.2, 8.4, 0.16, 'low'], [0.6, 1.8, 8.2, 8.4, 0.16, 'lowwin'],
    [1.8, 3.8, 8.2, 8.4, 0.16, 'low'], [5.0, 7.4, 8.2, 8.4, 0.16, 'low'],
    [7.4, 9.4, 8.2, 8.4, 0.16, 'lowwin'], [9.4, 11.2, 8.2, 8.4, 0.16, 'low'],
    [11.0, 11.2, 0.2, 1.0, 0.16, 'low'], [11.0, 11.2, 1.0, 2.4, 0.16, 'lowwin'],
    [11.0, 11.2, 2.4, 4.4, 0.16, 'low'], [11.0, 11.2, 4.4, 6.4, 0.16, 'lowwin'],
    [11.0, 11.2, 6.4, 8.2, 0.16, 'low'],
    [4.53, 4.67, 0.2, 2.6, 0.24, 'partition'], [4.53, 4.67, 3.6, 4.4, 0.24, 'partition'],
    [0.2, 4.6, 4.33, 4.47, 0.24, 'partition'],
    [3.13, 3.27, 4.4, 5.4, 0.24, 'partition'], [3.13, 3.27, 6.4, 8.2, 0.24, 'partition'],
    [6.53, 6.67, 0.2, 1.4, 0.24, 'partition'], [6.53, 6.67, 2.4, 3.6, 0.24, 'partition'],
    [6.53, 6.67, 3.6, 4.8, 0.24, 'partition'], [6.53, 6.67, 6.2, 8.2, 0.24, 'partition'],
    [6.6, 9.8, 3.53, 3.67, 0.24, 'partition'],
    [9.73, 9.87, 0.2, 3.6, 0.24, 'partition'],
  ] as Array<[number, number, number, number, number, string]>,
  isoWindows: [
    { axis: 'n', x0: 1.32, x1: 3.08, y: 0.202, z0: 0.28, z1: 0.72 },
    { axis: 'n', x0: 5.1, x1: 6.1, y: 0.202, z0: 0.28, z1: 0.72 },
    { axis: 'n', x0: 7.52, x1: 8.68, y: 0.202, z0: 0.28, z1: 0.72 },
    { axis: 'w', y0: 1.32, y1: 2.68, x: 0.202, z0: 0.28, z1: 0.72 },
  ],
  rugs: [
    { cx: 2.25, cy: 3.3, rx: 1.0, ry: 0.55, fill: '#F9DCE4', stroke: '#E3B2C1' },
    { cx: 8.55, cy: 6.15, rx: 1.62, ry: 1.05, fill: '#FCE3D0', stroke: '#E3B48F' },
    { cx: 8.15, cy: 1.75, rx: 0.72, ry: 0.52, fill: '#F1E7FA', stroke: '#C9B4DE' },
  ],
  furniture: [
    { room: 'bedroom', x0: 0.8, x1: 3.3, y0: 0.75, y1: 2.55, z0: 0.02, z1: 0.34, top: '#F4B8C8', side: '#D88FA4', stroke: '#BC748A' },
    { room: 'bedroom', x0: 1.0, x1: 1.9, y0: 0.9, y1: 1.35, z0: 0.34, z1: 0.42, top: '#FFF6F7', side: '#EAD7DB', stroke: '#D9BDC3' },
    { room: 'bedroom', x0: 2.05, x1: 2.95, y0: 0.9, y1: 1.35, z0: 0.34, z1: 0.42, top: '#FFF6F7', side: '#EAD7DB', stroke: '#D9BDC3' },
    { room: 'bedroom', x0: 3.7, x1: 4.4, y0: 0.65, y1: 2.1, z0: 0.02, z1: 0.72, top: '#F2D3C1', side: '#D3A98E', stroke: '#B6876B' },
    { room: 'bedroom', x0: 0.35, x1: 1.95, y0: 3.55, y1: 4.25, z0: 0.02, z1: 0.9, top: '#F5DDD2', side: '#D2A991', stroke: '#B88A70' },
    { room: 'bedroom', x0: 3.25, x1: 3.75, y0: 1.35, y1: 1.85, z0: 0.02, z1: 0.42, top: '#F1D3DC', side: '#CFA5B1', stroke: '#B98596' },
    { room: 'storage', x0: 0.45, x1: 1.65, y0: 5.15, y1: 6.35, z0: 0.02, z1: 0.46, top: '#DFC09A', side: '#BA946B', stroke: '#9F7A51' },
    { room: 'storage', x0: 0.58, x1: 1.52, y0: 5.32, y1: 6.18, z0: 0.46, z1: 0.8, top: '#E7CCAA', side: '#C39F76', stroke: '#A8845B' },
    { room: 'storage', x0: 1.85, x1: 2.8, y0: 5.05, y1: 6.05, z0: 0.02, z1: 0.38, top: '#FF9F58', side: '#D97430', stroke: '#B95B1E' },
    { room: 'storage', x0: 1.75, x1: 2.85, y0: 6.55, y1: 7.7, z0: 0.02, z1: 0.5, top: '#E7CCAA', side: '#C39F76', stroke: '#A8845B' },
    { room: 'storage', x0: 0.4, x1: 1.6, y0: 7.15, y1: 8.0, z0: 0.02, z1: 0.36, top: '#C99A70', side: '#A57750', stroke: '#87603C' },
    { room: 'study', x0: 7.15, x1: 9.45, y0: 0.42, y1: 1.15, z0: 0.02, z1: 0.46, top: '#FFF7FA', side: '#E5D4EA', stroke: '#C7B1D6' },
    { room: 'study', x0: 7.35, x1: 8.1, y0: 0.52, y1: 0.95, z0: 0.46, z1: 0.62, top: '#F2B9CC', side: '#D68FA9', stroke: '#BA7B92' },
    { room: 'study', x0: 6.95, x1: 9.3, y0: 2.95, y1: 3.45, z0: 0.02, z1: 0.66, top: '#F2D3C1', side: '#D3A98E', stroke: '#B6876B' },
    { room: 'study', x0: 7.55, x1: 8.45, y0: 2.28, y1: 2.72, z0: 0.02, z1: 0.42, top: '#EBDDF5', side: '#C9B5DB', stroke: '#AC96C2' },
    { room: 'study', x0: 6.95, x1: 7.55, y0: 0.42, y1: 1.02, z0: 0.02, z1: 0.5, top: '#E8A3AE', side: '#C97784', stroke: '#AE5F6B' },
    { room: 'living', x0: 7.35, x1: 10.15, y0: 7.25, y1: 8.15, z0: 0.02, z1: 0.46, top: '#F6BE9A', side: '#D9916A', stroke: '#BF7B55' },
    { room: 'living', x0: 7.45, x1: 8.65, y0: 7.48, y1: 8.05, z0: 0.46, z1: 0.56, top: '#FFF2E4', side: '#E5CAAD', stroke: '#CCA988' },
    { room: 'living', x0: 8.85, x1: 10.05, y0: 7.48, y1: 8.05, z0: 0.46, z1: 0.56, top: '#FFF2E4', side: '#E5CAAD', stroke: '#CCA988' },
    { room: 'living', x0: 7.95, x1: 9.35, y0: 5.35, y1: 6.5, z0: 0.02, z1: 0.3, top: '#F2D3C1', side: '#D3A98E', stroke: '#B6876B' },
    { room: 'living', x0: 6.78, x1: 7.18, y0: 4.85, y1: 7.0, z0: 0.02, z1: 0.62, top: '#F5DDD2', side: '#D2A991', stroke: '#B88A70' },
    { room: 'living', x0: 10.15, x1: 10.85, y0: 0.55, y1: 1.25, z0: 0.02, z1: 0.7, top: '#F2D3C1', side: '#D3A98E', stroke: '#B6876B' },
    { room: 'living', x0: 10.15, x1: 10.85, y0: 1.52, y1: 2.25, z0: 0.02, z1: 0.42, top: '#C9DDB7', side: '#A1BD8E', stroke: '#85A173' },
    { room: 'living', x0: 10.92, x1: 11.02, y0: 0.6, y1: 1.0, z0: 0.42, z1: 0.78, top: '#9DC69A', side: '#79A477', stroke: '#638B61' },
  ] as Array<{ room: HouseRoomId; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; top: string; side: string; stroke: string }>,
};

export interface IsoPoint {
  x: number;
  y: number;
}

export function makeIsoProjector(scale = 36, ox = 360, oy = 350) {
  const zs = scale * 0.82;
  return {
    scale,
    p(x: number, y: number, z = 0): IsoPoint {
      return { x: ox + (x - y) * 0.8660254 * scale, y: oy + (x + y) * 0.5 * scale - z * zs };
    },
  };
}

function drawPoly(g: Graphics, pts: IsoPoint[], fill: string, stroke?: string, lineWidth = 1): void {
  if (pts.length === 0) return;
  g.fillColor = hexColor(fill);
  g.moveTo(pts[0]!.x - 360, 640 - pts[0]!.y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i]!.x - 360, 640 - pts[i]!.y);
  g.close();
  g.fill();
  if (stroke) {
    g.lineWidth = lineWidth;
    g.strokeColor = hexColor(stroke);
    g.moveTo(pts[0]!.x - 360, 640 - pts[0]!.y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i]!.x - 360, 640 - pts[i]!.y);
    g.close();
    g.stroke();
  }
}

function drawIsoBox(
  g: Graphics,
  proj: ReturnType<typeof makeIsoProjector>,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  top: string,
  side: string,
  stroke: string,
  lineWidth = 0.9,
): void {
  const p = (x: number, y: number, z: number) => proj.p(x, y, z);
  const t00 = p(x0, y0, z1), t10 = p(x1, y0, z1), t11 = p(x1, y1, z1), t01 = p(x0, y1, z1);
  const b10 = p(x1, y0, z0), b11 = p(x1, y1, z0), b01 = p(x0, y1, z0);
  drawPoly(g, [t10, t11, b11, b10], side, stroke, lineWidth);
  drawPoly(g, [t11, t01, b01, b11], side, stroke, lineWidth);
  drawPoly(g, [t00, t10, t11, t01], top, stroke, lineWidth);
}

export type RoomOverviewStatus = 'locked' | 'current' | 'done';

/** Draw the isometric first-house overview onto `g` (node at screen centre) and return eye anchor positions in design px. */
export function drawHouseOverview(
  g: Graphics,
  statusOf: (roomId: HouseRoomId) => RoomOverviewStatus,
): Record<HouseRoomId, IsoPoint> {
  const proj = makeIsoProjector(36, 360, 350);
  const roomById = new Map(HOUSE_PLAN.rooms.map((room) => [room.id, room] as const));
  // base slab
  drawIsoBox(g, proj, 0, 11.2, 0, 8.4, -0.14, 0, '#E7CFAE', '#B58F64', '#9C7650', 1.2);
  // floors
  for (const hp of HOUSE_PLAN.hallPolys) {
    drawPoly(g, [proj.p(hp.x, hp.y), proj.p(hp.x + hp.w, hp.y), proj.p(hp.x + hp.w, hp.y + hp.h), proj.p(hp.x, hp.y + hp.h)], hp.fill, '#E7D7C4', 0.8);
  }
  for (const room of HOUSE_PLAN.rooms) {
    const locked = statusOf(room.id) === 'locked';
    const pts = room.points ?? [[room.x, room.y], [room.x + room.w, room.y], [room.x + room.w, room.y + room.h], [room.x, room.y + room.h]] as Array<[number, number]>;
    drawPoly(g, pts.map(([x, y]) => proj.p(x, y)), locked ? '#ECE3D8' : room.fill, locked ? '#D9CDBF' : room.stroke, 0.8);
  }
  // rugs
  for (const rug of HOUSE_PLAN.rugs) {
    const pts: IsoPoint[] = [];
    for (let i = 0; i < 28; i++) {
      const a = (Math.PI * 2 * i) / 28;
      pts.push(proj.p(rug.cx + Math.cos(a) * rug.rx, rug.cy + Math.sin(a) * rug.ry));
    }
    drawPoly(g, pts, rug.fill, rug.stroke, 0.9);
  }
  // walls + furniture sorted by depth
  type DrawItem = { depth: number; draw: () => void };
  const objs: DrawItem[] = [];
  for (const w of HOUSE_PLAN.isoWalls) {
    const [x0, x1, y0, y1, h, kind] = w;
    let top = '#F6E1D6', side = '#D9B9A8', stroke = '#B89785';
    if (kind === 'low' || kind === 'lowwin') { top = '#F1DED0'; side = '#C7A58D'; stroke = '#AD896F'; }
    if (kind === 'partition') { top = '#F8E8DC'; side = '#D2B49E'; stroke = '#B29077'; }
    objs.push({ depth: (x0 + x1 + y0 + y1) / 2 + 0.02, draw: () => drawIsoBox(g, proj, x0, x1, y0, y1, 0, h, top, side, stroke, 0.8) });
  }
  for (const f of HOUSE_PLAN.furniture) {
    if (statusOf(f.room) === 'locked') continue;
    objs.push({
      depth: (f.x0 + f.x1 + f.y0 + f.y1) / 2 + 0.35,
      draw: () => drawIsoBox(g, proj, f.x0, f.x1, f.y0, f.y1, f.z0, f.z1, f.top, f.side, f.stroke, 0.9),
    });
  }
  objs.sort((a, b) => a.depth - b.depth).forEach((o) => o.draw());
  // window panes
  for (const w of HOUSE_PLAN.isoWindows) {
    const pts = w.axis === 'n'
      ? [proj.p(w.x0, w.y, w.z0), proj.p(w.x1, w.y, w.z0), proj.p(w.x1, w.y, w.z1), proj.p(w.x0, w.y, w.z1)]
      : [proj.p(w.x, w.y0, w.z0), proj.p(w.x, w.y1, w.z0), proj.p(w.x, w.y1, w.z1), proj.p(w.x, w.y0, w.z1)];
    drawPoly(g, pts, '#BFE3F5', '#FFFFFF', 1.6);
  }
  const anchors = {} as Record<HouseRoomId, IsoPoint>;
  for (const room of HOUSE_PLAN.rooms) {
    const a = room.anchor;
    anchors[room.id] = proj.p(a[0], a[1], 0.25);
  }
  void roomById;
  return anchors;
}
