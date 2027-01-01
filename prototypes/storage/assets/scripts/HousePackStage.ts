import {
  _decorator,
  Component,
  EventTouch,
  Graphics,
  input,
  Input,
  Label,
  Node,
  Rect,
  resources,
  Size,
  Sprite,
  SpriteFrame,
  sys,
  tween,
  UIOpacity,
  UITransform,
  Vec2,
  Vec3,
} from 'cc';

import {
  STORAGE_HOUSES,
  STORAGE_ROOMS,
  adRescueRoomSort,
  createRoomSortState,
  hintRoomSort,
  pickRoomSort,
  roomSortBlockInfo,
  undoRoomSort,
  type RoomSortBlockReason,
  type RoomSortCategory,
  type RoomSortEvent,
  type RoomSortHouseDef,
  type RoomSortItem,
  type RoomSortRoomDef,
  type RoomSortState,
} from './generated/game/index';
import {
  addLabel,
  drawRoundRect,
  drawSoftEllipse,
  hexColor,
  ITEM_COLORS,
  makeNode,
  PALETTE,
  SPRITE_GLYPH,
  SPRITE_NAME,
  spawnConfetti,
} from './game/theme';
import { StorageSfx } from './game/audio';
import { ROOM_P1_FRAMES, ROOM_P1_ITEM_BOTTOM_FRAC } from './game/room-p1-data';
import { drawHouseOverview, type HouseRoomId, type RoomOverviewStatus } from './game/house-plan';

const { ccclass } = _decorator;

const PACK_PROGRESS_KEY = 'storage.progress.v3';
const DESIGN_W = 720;
const DESIGN_H = 1280;
const ROOM_TYPE_TO_PLAN: Record<string, HouseRoomId> = {
  bedroom: 'bedroom',
  study: 'study',
  living: 'living',
  storage: 'storage',
};
const ROOM_ICON_PATH: Record<string, string> = {
  bedroom: 'art/room/room-pack-bedroom/spriteFrame',
  study: 'art/room/room-pack-study/spriteFrame',
  living: 'art/room/room-pack-living/spriteFrame',
  storage: 'art/room/room-pack-study/spriteFrame',
};

type PackScreen = 'loading' | 'overview' | 'room';
type PackModal = 'none' | 'tray' | 'failed' | 'complete' | 'suitcase';

interface PackRoomProgress {
  done: boolean;
  bestPicked?: number;
}

interface PackProgress {
  rooms: Record<string, PackRoomProgress>;
}

interface TapRegion {
  cx: number;
  cy: number;
  hw: number;
  hh: number;
  fn: () => void;
}

interface ItemPos {
  x: number;
  y: number;
  size: number;
}

interface ActiveTouch {
  id: number;
  x: number;
  y: number;
  moved: boolean;
}

function unionTap(x: number, y: number, w: number, h: number, fn: () => void): TapRegion {
  return { cx: x + w / 2, cy: y + h / 2, hw: w / 2, hh: h / 2, fn };
}

/** New main flow for the approved click-to-pack first house (overview / focus / room). */
@ccclass('HousePackStage')
export class HousePackStage extends Component {
  private canvasTransform!: UITransform;
  private root!: Node;
  private screenLayer!: Node;
  private fxLayer!: Node;
  private modalLayer!: Node;
  private toastLayer!: Node;

  private readonly sfx = new StorageSfx();
  private readonly houses: RoomSortHouseDef[] = STORAGE_HOUSES;
  private readonly rooms: RoomSortRoomDef[] = STORAGE_ROOMS;
  private iconFrames = new Map<string, SpriteFrame>();
  private roomFrames = new Map<string, SpriteFrame>();
  private assetsReady = false;
  private loadToken = 0;
  private progress: PackProgress = { rooms: {} };

  private screen: PackScreen = 'loading';
  private modal: PackModal = 'none';
  private roomDef: RoomSortRoomDef | null = null;
  private state: RoomSortState | null = null;

  private tapRegions: TapRegion[] = [];
  private modalRegions: TapRegion[] = [];
  private touch: ActiveTouch | null = null;

  private roomScene: Node | null = null;
  private itemsLayer: Node | null = null;
  private hudLayer: Node | null = null;
  private hintRing: Node | null = null;
  private hintItemId: string | null = null;
  private toastNode: Node | null = null;
  private itemPositions = new Map<string, ItemPos>();
  private itemNodes = new Map<string, Node>();
  private overviewAnchors: Partial<Record<HouseRoomId, { x: number; y: number }>> = {};

  protected onLoad(): void {
    this.canvasTransform = this.node.getComponent(UITransform) ?? this.node.addComponent(UITransform);
    this.sfx.attach(this.node);
    this.progress = this.loadProgress();
    // Hide any legacy scene labels / widgets left in main.scene under the new stage.
    for (const child of [...this.node.children]) {
      if (child.name !== 'Camera') child.destroy();
    }
    this.root = makeNode('HousePackRoot', this.node, DESIGN_W, DESIGN_H, 0, 0);
    this.screenLayer = makeNode('PackScreen', this.root, DESIGN_W, DESIGN_H, 0, 0);
    this.fxLayer = makeNode('PackFx', this.root, DESIGN_W, DESIGN_H, 0, 0);
    this.modalLayer = makeNode('PackModal', this.root, DESIGN_W, DESIGN_H, 0, 0);
    this.toastLayer = makeNode('PackToast', this.root, DESIGN_W, DESIGN_H, 0, 0);
    input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
    input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
    input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
    input.on(Input.EventType.TOUCH_CANCEL, this.onTouchCancel, this);
    const g = globalThis as unknown as { __housePackStage?: HousePackStage };
    g.__housePackStage = this;
    this.showLoading();
    this.loadAssets();
  }

  protected onDestroy(): void {
    input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
    input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
    input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
    input.off(Input.EventType.TOUCH_CANCEL, this.onTouchCancel, this);
  }

  // ------------------------------------------------------------------ helpers

  private mk(name: string, parent: Node, w: number, h: number, cx: number, cy: number): Node {
    return makeNode(name, parent, w, h, cx - 360, 640 - cy);
  }

  private clearNode(node: Node | null): void {
    if (!node) return;
    for (const child of [...node.children]) child.destroy();
  }

  private addTap(cx: number, cy: number, w: number, h: number, fn: () => void, modal = false): void {
    const region: TapRegion = { cx, cy, hw: w / 2, hh: h / 2, fn };
    if (modal) this.modalRegions.push(region);
    else this.tapRegions.push(region);
  }

  private touchDesign(event: EventTouch): { x: number; y: number } {
    const loc = event.getUILocation();
    const local = this.canvasTransform.convertToNodeSpaceAR(new Vec3(loc.x, loc.y, 0));
    return { x: local.x + 360, y: 640 - local.y };
  }

  private onTouchStart(event: EventTouch): void {
    const p = this.touchDesign(event);
    const touch = event.touch;
    this.touch = { id: touch ? touch.getID() : 0, x: p.x, y: p.y, moved: false };
  }

  private onTouchMove(event: EventTouch): void {
    const t = this.touch;
    if (!t) return;
    const p = this.touchDesign(event);
    if (Math.hypot(p.x - t.x, p.y - t.y) > 16) t.moved = true;
  }

  private onTouchEnd(event: EventTouch): void {
    const t = this.touch;
    this.touch = null;
    if (!t || t.moved) return;
    const p = this.touchDesign(event);
    this.handleTap(p.x, p.y);
  }

  private onTouchCancel(): void {
    this.touch = null;
  }

  private handleTap(x: number, y: number): void {
    for (let i = this.modalRegions.length - 1; i >= 0; i--) {
      const r = this.modalRegions[i]!;
      if (Math.abs(x - r.cx) <= r.hw && Math.abs(y - r.cy) <= r.hh) {
        r.fn();
        return;
      }
    }
    if (this.modalRegions.length > 0) return;
    for (let i = this.tapRegions.length - 1; i >= 0; i--) {
      const r = this.tapRegions[i]!;
      if (Math.abs(x - r.cx) <= r.hw && Math.abs(y - r.cy) <= r.hh) {
        r.fn();
        return;
      }
    }
    if (this.screen === 'room' && this.modal === 'none') this.tryTapRoomItem(x, y);
  }

  private showToast(text: string, duration = 1.5): void {
    if (this.toastNode && this.toastNode.isValid) this.toastNode.destroy();
    const w = Math.min(640, Math.max(260, text.length * 21 + 60));
    const node = this.mk('Toast', this.toastLayer, w, 46, 360, 824);
    const g = node.addComponent(Graphics);
    drawRoundRect(g, -w / 2, -23 - 4, w, 46, 23, '#2B211A', 51);
    drawRoundRect(g, -w / 2, -23, w, 46, 23, '#4A3020', 240, '#3B2517', 255, 2);
    addLabel(node, 'ToastLabel', text, 17, '#FFF9EF', w - 24, 28, 0, 0, { bold: true, shrink: true });
    this.toastNode = node;
    this.scheduleOnce(() => {
      if (node.isValid) node.destroy();
    }, duration);
  }

  private loadProgress(): PackProgress {
    try {
      const raw = sys.localStorage.getItem(PACK_PROGRESS_KEY);
      if (!raw) return { rooms: {} };
      const parsed = JSON.parse(raw) as Partial<PackProgress>;
      const rooms: Record<string, PackRoomProgress> = {};
      if (parsed.rooms && typeof parsed.rooms === 'object') {
        for (const [key, value] of Object.entries(parsed.rooms)) {
          if (value && typeof value === 'object' && (value as PackRoomProgress).done === true) {
            rooms[key] = { done: true };
          }
        }
      }
      return { rooms };
    } catch {
      return { rooms: {} };
    }
  }

  private saveProgress(): void {
    try {
      sys.localStorage.setItem(PACK_PROGRESS_KEY, JSON.stringify(this.progress));
    } catch {
      // Storage may be unavailable in private mode; keep in-memory progress.
    }
  }

  private isRoomDone(roomId: string): boolean {
    return this.progress.rooms[roomId]?.done === true;
  }

  private roomUnlocked(room: RoomSortRoomDef): boolean {
    if (room.index === 0) return true;
    const house = this.houses.find((h) => h.id === room.houseId);
    const ids = house?.roomIds ?? [];
    const prevId = ids[room.index - 1];
    return prevId ? this.isRoomDone(prevId) : true;
  }

  private nextOpenRoom(): RoomSortRoomDef | null {
    return this.houseRooms().find((r) => !this.isRoomDone(r.id)) ?? null;
  }

  private houseRooms(): RoomSortRoomDef[] {
    const house = this.houses[0]!;
    return house.roomIds
      .map((id) => this.rooms.find((r) => r.id === id))
      .filter((r): r is RoomSortRoomDef => Boolean(r));
  }

  private categoryOf(def: RoomSortRoomDef, catId: string): RoomSortCategory | undefined {
    return def.categories.find((c) => c.id === catId);
  }

  private categoryName(def: RoomSortRoomDef, catId: string): string {
    return this.categoryOf(def, catId)?.name ?? catId;
  }

  private categoryColor(def: RoomSortRoomDef, catId: string): string {
    return this.categoryOf(def, catId)?.color ?? '#F6C2A8';
  }

  private itemName(spriteKey: string): string {
    if (spriteKey === 'key') return '钥匙';
    return SPRITE_NAME[spriteKey] ?? '物品';
  }

  // ------------------------------------------------------------------ assets

  private loadAssets(): void {
    const token = ++this.loadToken;
    let pending = 1 + 3;
    const finish = (): void => {
      pending -= 1;
      if (pending > 0 || token !== this.loadToken) return;
      this.assetsReady = true;
      this.showOverview();
    };
    resources.load('art/atlases/storage_atlas_icons_01/spriteFrame', SpriteFrame, (err, base) => {
      if (!err && base) this.buildIconFrames(base);
      finish();
    });
    for (const type of ['bedroom', 'study', 'living']) {
      resources.load(ROOM_ICON_PATH[type]!, SpriteFrame, (err, frame) => {
        if (!err && frame) this.roomFrames.set(type, frame);
        finish();
      });
    }
  }

  private buildIconFrames(base: SpriteFrame): void {
    const keys = Object.keys(SPRITE_GLYPH);
    const cell = 112;
    const cols = 9;
    keys.forEach((key, index) => {
      for (let rot = 0; rot < 4; rot++) {
        const frameIndex = index * 4 + rot;
        const col = frameIndex % cols;
        const row = Math.floor(frameIndex / cols);
        const frame = new SpriteFrame();
        frame.texture = base.texture;
        frame.rect = new Rect(col * cell, row * cell, cell, cell);
        frame.originalSize = new Size(cell, cell);
        frame.offset = new Vec2(0, 0);
        frame.rotated = false;
        this.iconFrames.set(`${key}:${rot}`, frame);
      }
    });
  }

  private addItemIcon(parent: Node, spriteKey: string, size: number, cx: number, cy: number, shadow = false): Node {
    const node = this.mk(`Icon_${spriteKey}`, parent, size, size, cx, cy);
    if (shadow) {
      const sg = node.addComponent(Graphics);
      drawSoftEllipse(sg, 0, -size * 0.36, size * 0.40, size * 0.14, '#2B211A', 38);
      drawSoftEllipse(sg, 0, -size * 0.30, size * 0.38, size * 0.13, '#FFFCF5', 110);
    }
    const frame = this.iconFrames.get(`${spriteKey}:0`);
    if (frame) {
      const sp = node.addComponent(Sprite);
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      sp.spriteFrame = frame;
      return node;
    }
    if (spriteKey === 'key') {
      const g = node.addComponent(Graphics);
      g.fillColor = hexColor('#FFD45A');
      g.circle(-size * 0.12, size * 0.06, size * 0.20);
      g.fill();
      g.lineWidth = Math.max(3, size * 0.10);
      g.strokeColor = hexColor('#C4952F');
      g.circle(-size * 0.12, size * 0.06, size * 0.20);
      g.stroke();
      g.lineWidth = Math.max(4, size * 0.13);
      g.strokeColor = hexColor('#E7B94B');
      g.moveTo(size * 0.02, -size * 0.06);
      g.lineTo(size * 0.34, -size * 0.34);
      g.moveTo(size * 0.20, -size * 0.20);
      g.lineTo(size * 0.30, -size * 0.10);
      g.stroke();
      return node;
    }
    addLabel(node, 'Glyph', SPRITE_GLYPH[spriteKey] ?? '?', Math.round(size * 0.55), PALETTE.ink, size, size, 0, 0, {
      bold: true,
    });
    return node;
  }

  // ------------------------------------------------------------------ loading

  private showLoading(): void {
    this.screen = 'loading';
    this.clearNode(this.screenLayer);
    this.clearNode(this.modalLayer);
    this.clearNode(this.toastLayer);
    this.tapRegions = [];
    this.modalRegions = [];
    const bg = this.mk('PackBg', this.screenLayer, DESIGN_W, DESIGN_H, 360, 640);
    const g = bg.addComponent(Graphics);
    g.fillColor = hexColor('#F7ECD9');
    g.rect(-360, -640, DESIGN_W, DESIGN_H);
    g.fill();
    addLabel(this.screenLayer, 'PackLoading', '整理小屋加载中…', 30, PALETTE.ink, 520, 44, 0, 40, { bold: true });
    addLabel(this.screenLayer, 'PackLoadingSub', '点击物品 · 分类入箱 · 点亮房间', 18, PALETTE.brown, 520, 28, 0, -12, {
      bold: true,
    });
  }

  // ------------------------------------------------------------------ overview

  private statusOfRoom(room: RoomSortRoomDef): RoomOverviewStatus {
    if (this.isRoomDone(room.id)) return 'done';
    return this.roomUnlocked(room) ? 'current' : 'locked';
  }

  private showOverview(): void {
    if (!this.assetsReady) {
      this.showLoading();
      return;
    }
    this.screen = 'overview';
    this.modal = 'none';
    this.roomDef = null;
    this.state = null;
    this.clearModal();
    this.clearNode(this.screenLayer);
    this.clearNode(this.fxLayer);
    this.clearNode(this.toastLayer);
    this.tapRegions = [];
    this.hintRing = null;
    const house = this.houses[0]!;
    const rooms = this.houseRooms();
    const doneCount = rooms.filter((r) => this.isRoomDone(r.id)).length;
    const allDone = doneCount === rooms.length;

    const bg = this.mk('PackBg', this.screenLayer, DESIGN_W, DESIGN_H, 360, 640);
    const bgG = bg.addComponent(Graphics);
    bgG.fillColor = hexColor('#F7ECD9');
    bgG.rect(-360, -640, DESIGN_W, DESIGN_H);
    bgG.fill();
    bgG.fillColor = hexColor('#FFF1D6', 170);
    bgG.ellipse(0, 40, 310, 290);
    bgG.fill();

    // header
    this.buildCircleIconButton(360 - 299, 166, 'back', () => this.showOverview());
    this.buildPlaque(`${house.name} · 总览`, `${doneCount} / ${rooms.length} 间已点亮 · 单层平层 1F`);
    this.buildFloorButton(720 - 61, 166);
    this.buildPill('总览模式', 24, 218, '#FF7A2F', '#E86A20', '#FFF9EF');
    this.buildPill(`整屋${allDone ? '已贯通' : '拼合中'} ${doneCount} / ${rooms.length}`, 720 - 24 - 138, 220, '#FFFCF5', '#E6D2B4', '#4A7160', 138);

    // house art
    const artNode = this.mk('HouseArt', this.screenLayer, DESIGN_W, DESIGN_H, 360, 640);
    const artG = artNode.addComponent(Graphics);
    const statusMap: Record<HouseRoomId, RoomOverviewStatus> = {
      bedroom: 'locked',
      study: 'locked',
      living: 'locked',
      storage: 'locked',
    };
    for (const r of rooms) {
      const pid = ROOM_TYPE_TO_PLAN[r.roomType ?? 'bedroom'] ?? 'bedroom';
      statusMap[pid] = this.statusOfRoom(r);
    }
    this.overviewAnchors = drawHouseOverview(artG, (id) => statusMap[id]);

    // eye / lock hotspots
    for (const r of rooms) {
      const pid = ROOM_TYPE_TO_PLAN[r.roomType ?? 'bedroom'] ?? 'bedroom';
      const anchor = this.overviewAnchors[pid];
      if (!anchor) continue;
      const status = this.statusOfRoom(r);
      const cx = anchor.x;
      const cy = anchor.y - 8;
      const spot = this.mk(`Spot_${r.id}`, this.screenLayer, 96, 120, cx, cy);
      const g = spot.addComponent(Graphics);
      if (status === 'locked') {
        g.fillColor = hexColor('#FFF9EF', 235);
        g.circle(0, 0, 36);
        g.fill();
        g.lineWidth = 3;
        g.strokeColor = hexColor('#B8A48E');
        g.circle(0, 0, 36);
        g.stroke();
        // simple lock
        g.fillColor = hexColor('#8C7A6B');
        g.roundRect(-13, -13, 26, 21, 5);
        g.fill();
        g.lineWidth = 4;
        g.strokeColor = hexColor('#8C7A6B');
        g.circle(0, 8, 9);
        g.stroke();
        drawRoundRect(g, -46, -74, 92, 26, 13, '#FFF9EF', 240, '#D9C5AC', 255, 1.5);
        addLabel(spot, 'SpotLabel', r.title, 14, '#8C7A6B', 86, 20, 0, -61, { bold: true });
        this.addTap(cx, cy, 96, 100, () => {
          this.sfx.play('invalid', 0.5);
          this.showToast('先点亮前面的房间，再解锁这一间');
        });
      } else {
        drawRoundRect(g, -42, -42 - 5, 84, 84, 42, '#C9A97A');
        drawRoundRect(g, -42, -42, 84, 84, 42, '#FFFCF5', 255, '#E6D2B4', 255, 3);
        // eye / target icon
        g.lineWidth = 3.6;
        g.strokeColor = hexColor('#4A3020');
        g.circle(0, 0, 19);
        g.stroke();
        g.lineWidth = 2.6;
        g.strokeColor = hexColor('#4A3020');
        g.ellipse(0, 0, 19, 11);
        g.stroke();
        g.fillColor = hexColor('#FF7A2F');
        g.circle(0, 0, 7.2);
        g.fill();
        g.lineWidth = 2;
        g.strokeColor = hexColor('#C45512');
        g.circle(0, 0, 7.2);
        g.stroke();
        const wpx = r.title.length * 15 + 30;
        drawRoundRect(g, -wpx / 2, -74, wpx, 26, 13, '#FFFCF5', 245, '#E6D2B4', 255, 2);
        g.fillColor = status === 'done' ? hexColor('#6DBE73') : hexColor('#FF7A2F');
        g.circle(-wpx / 2 + 14, -61, 4.5);
        g.fill();
        addLabel(spot, 'SpotLabel', r.title, 15, '#5A3B38', wpx - 12, 20, 5, -61, { bold: true });
        this.addTap(cx, cy, 96, 112, () => this.openRoomFromOverview(r));
      }
    }

    // bottom panel
    this.buildOverviewPanel(rooms, doneCount, allDone);
  }

  private openRoomFromOverview(room: RoomSortRoomDef): void {
    if (!this.roomUnlocked(room)) {
      this.sfx.play('invalid', 0.5);
      this.showToast('先点亮前面的房间，再解锁这一间');
      return;
    }
    if (room.kind === 'suitcase') {
      this.sfx.play('button', 0.7);
      this.showSuitcaseModal(room);
      return;
    }
    this.sfx.play('button', 0.7);
    this.openRoom(room);
  }

  private buildOverviewPanel(rooms: RoomSortRoomDef[], doneCount: number, allDone: boolean): void {
    const panel = this.mk('OverviewPanel', this.screenLayer, 720, 410, 360, 1075);
    const g = panel.addComponent(Graphics);
    drawRoundRect(g, -360, -205, 720, 410, 34, '#FFF9EF', 255, '#EADBC4', 255, 3);
    g.fillColor = hexColor('#FFF9EF');
    g.rect(-360, -205, 720, 60);
    g.fill();
    addLabel(panel, 'OverviewTitle', '整屋总览', 25, '#4A3020', 160, 34, -230, 174, { bold: true, align: 'left' });
    const stateText = allDone ? '已贯通 · 4 / 4 间已点亮' : `拼合中 · ${doneCount} / 4 间已点亮`;
    drawRoundRect(g, -140, 158, 214, 30, 15, '#EAF5EC', 255, '#B7DDBB', 255, 1.5);
    addLabel(panel, 'OverviewState', stateText, 14, '#3F7B4A', 204, 22, -33, 173, { bold: true });
    addLabel(panel, 'OverviewSize', '11.2 × 8.4m 单层', 16, '#8C7A6B', 170, 24, 250, 174, { bold: true, align: 'right' });

    // info card
    const info = makeNode('OverviewInfo', panel, 668, 84, 0, 99);
    const ig = info.addComponent(Graphics);
    drawRoundRect(ig, -334, -42, 668, 84, 22, '#FFF1D9', 255, '#F0C88D', 255, 2);
    addLabel(info, 'OverviewBig', allDone ? '完整平层' : '房间拼合', 22, '#5A3B28', 128, 30, -232, 0, { bold: true });
    addLabel(info, 'OverviewDesc', '卧室 4.6×4.2 · 书房 3.2×3.4\n客厅 L 形 · 打包间 3.2×4.0', 13.5, '#7A5A3C', 240, 42, -36, 0, { bold: true, align: 'left' });
    // pips
    const pipX = 142;
    rooms.forEach((r, i) => {
      const x = pipX + i * 38;
      const done = this.isRoomDone(r.id);
      drawRoundRect(ig, x - 15, 6, 30, 22, 7, done ? '#6DBE73' : '#E7D2B2', 255, done ? '#4A9350' : '#D3BA98', 255, 1.5);
      if (done) {
        ig.lineWidth = 2.6;
        ig.strokeColor = hexColor('#FFFCF5');
        ig.moveTo(x - 6, 17);
        ig.lineTo(x - 1, 12);
        ig.lineTo(x + 7, 22);
        ig.stroke();
      }
      addLabel(info, `Pip_${i}`, r.title.slice(-2), 12, '#6B523D', 44, 16, x, -25, { bold: true });
    });

    // hint bar
    const hint = makeNode('OverviewHint', panel, 628, 48, 0, 24);
    const hg = hint.addComponent(Graphics);
    drawRoundRect(hg, -314, -24 - 4, 628, 48, 24, '#2B211A', 46);
    drawRoundRect(hg, -314, -24, 628, 48, 24, '#4A3020', 255, '#3B2517', 255, 2);
    hg.lineWidth = 2.8;
    hg.strokeColor = hexColor('#FFC36B');
    hg.circle(-270, 0, 12);
    hg.stroke();
    hg.fillColor = hexColor('#FFC36B');
    hg.circle(-270, 0, 4.2);
    hg.fill();
    addLabel(hint, 'OverviewHintLabel', '点击任意房间的眼睛图标 → 聚焦只看这一间', 17, '#FFF9EF', 560, 28, 20, 0, { bold: true });

    // actions
    const target = this.nextOpenRoom();
    const primaryText = allDone ? '下一屋 · 薄荷小屋' : target ? `继续整理 · ${target.title}` : '查看整屋';
    this.buildActionButton(panel, 360, 1075, 'OverviewReplay', '回顾', -238, -48, 220, 88, false, () => {
      this.sfx.play('button', 0.7);
      this.showToast('首屋 4 间已完成，可点击眼睛进入任意房间');
    }, 21);
    this.buildActionButton(panel, 360, 1075, 'OverviewPrimary', primaryText, 77, -48, 438, 88, true, () => {
      this.sfx.play('button', 0.7);
      if (allDone) {
        this.showToast('薄荷小屋将在后续版本开放');
      } else if (target) {
        this.openRoomFromOverview(target);
      }
    }, 24);
  }

  private showSuitcaseModal(room: RoomSortRoomDef): void {
    this.modal = 'suitcase';
    this.clearNode(this.modalLayer);
    this.modalRegions = [];
    const dim = this.mk('ModalDim', this.modalLayer, DESIGN_W, DESIGN_H, 360, 640);
    const dg = dim.addComponent(Graphics);
    dg.fillColor = hexColor('#2B211A', 140);
    dg.rect(-360, -640, DESIGN_W, DESIGN_H);
    dg.fill();
    const card = this.mk('SuitcaseCard', this.modalLayer, 570, 430, 360, 610);
    const g = card.addComponent(Graphics);
    drawRoundRect(g, -285, -215 - 10, 570, 430, 34, '#2B211A', 64);
    drawRoundRect(g, -285, -215, 570, 430, 34, '#FFF9EF', 255, '#E6D2B4', 255, 3);
    drawRoundRect(g, -86, 142, 172, 36, 18, '#FF7A2F', 255, '#E86A20', 255, 2);
    addLabel(card, 'SuitcaseRibbon', '第 4 间 · 终极挑战', 17, '#FFF9EF', 160, 24, 0, 160, { bold: true });
    addLabel(card, 'SuitcaseTitle', '打包间 · 旧行李箱挑战', 30, '#2B211A', 520, 42, 0, 100, { bold: true });
    addLabel(card, 'SuitcaseBody', '原单箱网格玩法（重心 / 失衡倒计时 / 步数上限）保留。\n原型阶段先完成前 3 间点击整理与整屋总览，\n旧行李箱挑战将在接入旧关卡后开放。', 18, '#6B4C36', 500, 100, 0, 30, { bold: true });
    const primary = makeNode('SuitcaseDone', card, 430, 84, 0, -56);
    const pg = primary.addComponent(Graphics);
    drawRoundRect(pg, -215, -42 - 6, 430, 84, 28, '#C45512');
    drawRoundRect(pg, -215, -42, 430, 84, 28, '#FF7A2F', 255, '#E86A20', 255, 2.5);
    addLabel(primary, 'SuitcaseDoneLabel', '完成演示本间（临时）', 23, '#FFF9EF', 380, 32, 0, 0, { bold: true });
    this.addTap(360, 666, 430, 88, () => {
      this.sfx.play('win', 0.8);
      this.progress.rooms[room.id] = { done: true };
      this.saveProgress();
      this.clearModal();
      this.showOverview();
    }, true);
    const secondary = makeNode('SuitcaseBack', card, 360, 64, 0, -146);
    const sg = secondary.addComponent(Graphics);
    drawRoundRect(sg, -180, -32, 360, 64, 24, '#FFFCF5', 255, '#E6D2B4', 255, 2);
    addLabel(secondary, 'SuitcaseBackLabel', '返回总览', 21, '#4A3020', 300, 28, 0, 0, { bold: true });
    this.addTap(360, 756, 360, 68, () => {
      this.sfx.play('button', 0.7);
      this.clearModal();
      this.showOverview();
    }, true);
  }

  // ------------------------------------------------------------------ room flow

  private openRoom(room: RoomSortRoomDef): void {
    if (!this.assetsReady) return;
    this.screen = 'room';
    this.modal = 'none';
    this.roomDef = room;
    this.state = createRoomSortState(room);
    this.hintItemId = null;
    this.hintRing = null;
    this.itemNodes.clear();
    this.itemPositions.clear();
    this.clearModal();
    this.clearNode(this.screenLayer);
    this.clearNode(this.fxLayer);
    this.clearNode(this.toastLayer);
    this.tapRegions = [];

    const bg = this.mk('PackBg', this.screenLayer, DESIGN_W, DESIGN_H, 360, 640);
    const bgG = bg.addComponent(Graphics);
    bgG.fillColor = hexColor('#F7ECD9');
    bgG.rect(-360, -640, DESIGN_W, DESIGN_H);
    bgG.fill();
    this.buildRoomHeader(room);
    this.buildRoomScene(room);
    this.hudLayer = this.mk('RoomHud', this.screenLayer, DESIGN_W, DESIGN_H, 360, 640);
    this.refreshRoomView(true);
    this.autoGuide(room);
  }

  private buildRoomHeader(room: RoomSortRoomDef): void {
    const house = this.houses[0]!;
    const doneCount = this.houseRooms().filter((r) => this.isRoomDone(r.id)).length;
    this.buildCircleIconButton(61, 166, 'back', () => {
      this.sfx.play('button', 0.6);
      this.showOverview();
    });
    this.buildPlaque(`第 ${room.index + 1} 间 · ${room.title}`, `${house.name} · ${doneCount} / ${this.houseRooms().length} 已点亮`);
    this.buildFloorButton(659, 166, 'map', () => {
      this.sfx.play('button', 0.6);
      this.showOverview();
    });
  }

  private buildPill(text: string, x: number, y: number, fill: string, stroke: string, color: string, width?: number): void {
    const w = width ?? Math.max(100, text.length * 16 + 28);
    const node = this.mk('Pill', this.screenLayer, w, 34, x + w / 2, y + 17);
    const g = node.addComponent(Graphics);
    drawRoundRect(g, -w / 2, -17 - 3, w, 34, 17, fill === '#FF7A2F' ? '#C45512' : '#D9B98A', 255);
    drawRoundRect(g, -w / 2, -17, w, 34, 17, fill, 255, stroke, 255, 2);
    addLabel(node, 'PillLabel', text, 15, color, w - 10, 22, 0, 0, { bold: true });
  }

  private buildPlaque(title: string, subtitle: string): void {
    const plaque = this.mk('Plaque', this.screenLayer, 496, 86, 360, 161);
    const g = plaque.addComponent(Graphics);
    drawRoundRect(g, -248, -43 - 8, 496, 86, 28, '#2B211A', 36);
    drawRoundRect(g, -248, -43 - 4, 496, 86, 28, '#C9A97A');
    drawRoundRect(g, -248, -43, 496, 86, 28, '#FFFCF5', 255, '#E6D2B4', 255, 2.5);
    drawRoundRect(g, -224, 23, 448, 5, 2.5, '#FFFFFF', 220);
    addLabel(plaque, 'PlaqueTitle', title, 30, PALETTE.ink, 460, 38, 0, 8, { bold: true, shrink: true });
    addLabel(plaque, 'PlaqueSub', subtitle, 15, '#8C7A6B', 460, 20, 0, -19, { bold: true, shrink: true });
  }

  private buildCircleIconButton(cx: number, cy: number, kind: 'back' | 'map' | 'floor', onTap: () => void): void {
    const node = this.mk(`Circle_${kind}`, this.screenLayer, 78, 78, cx, cy);
    const g = node.addComponent(Graphics);
    drawRoundRect(g, -39, -39 - 5, 78, 78, 39, '#D9B98A');
    drawRoundRect(g, -39, -39, 78, 78, 39, '#FFFCF5', 255, '#E6D2B4', 255, 2.5);
    if (kind === 'back') {
      g.lineWidth = 5;
      g.strokeColor = hexColor('#6B4C36');
      g.moveTo(7, 12);
      g.lineTo(-6, 0);
      g.lineTo(7, -12);
      g.stroke();
    } else if (kind === 'map') {
      const cells = [[-16, 4], [2, 4], [-16, -14], [2, -14]];
      cells.forEach(([dx, dy], i) => drawRoundRect(g, dx, dy, 13, 13, 4, i === 2 ? '#FF7A2F' : i === 3 ? '#D9C7AD' : '#6DBE73'));
      addLabel(node, 'MapLabel', '总览', 12, '#6B4C36', 70, 18, 0, -25, { bold: true });
    } else if (kind === 'floor') {
      addLabel(node, 'FloorTxt', '1F', 24, '#C45512', 66, 28, 0, 8, { bold: true });
      addLabel(node, 'FloorSub', '单层', 12, '#6B4C36', 66, 16, 0, -17, { bold: true });
    }
    this.addTap(cx, cy, 88, 88, onTap);
  }

  private buildFloorButton(cx: number, cy: number, kind: 'floor' | 'map' = 'floor', onTap?: () => void): void {
    if (kind === 'map' && onTap) {
      this.buildCircleIconButton(cx, cy, 'map', onTap);
      return;
    }
    const node = this.mk('FloorBtn', this.screenLayer, 78, 78, cx, cy);
    const g = node.addComponent(Graphics);
    drawRoundRect(g, -39, -39 - 5, 78, 78, 39, '#D9B98A');
    drawRoundRect(g, -39, -39, 78, 78, 39, '#FFFCF5', 255, '#E6D2B4', 255, 2.5);
    addLabel(node, 'FloorTxt', '1F', 24, '#C45512', 66, 28, 0, 8, { bold: true });
    addLabel(node, 'FloorSub', '单层', 12, '#6B4C36', 66, 16, 0, -17, { bold: true });
  }

  private buildRoomScene(room: RoomSortRoomDef): void {
    const scene = makeNode('RoomScene', this.screenLayer, DESIGN_W, DESIGN_H, 0, 58);
    scene.setScale(1.08, 1.08, 1);
    this.roomScene = scene;
    const bg = this.mk('RoomBg', scene, 672, 760, 360, 660);
    const sp = bg.addComponent(Sprite);
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    const frame = this.roomFrames.get(room.roomType ?? 'bedroom') ?? this.roomFrames.get('bedroom') ?? null;
    sp.spriteFrame = frame;
    this.itemsLayer = this.mk('RoomItems', scene, DESIGN_W, DESIGN_H, 360, 640);
    this.computeItemPositions(room);
  }

  private computeItemPositions(room: RoomSortRoomDef): void {
    const baseSlots = ROOM_P1_FRAMES[Math.floor(ROOM_P1_FRAMES.length / 2)]?.slots ?? [];
    const fallbackSlot = { host: 'desk', x: 360, surfaceY: 640, size: 52 };
    room.items.forEach((item, index) => {
      const slot = baseSlots[item.slot ?? index % Math.max(1, baseSlots.length)] ?? fallbackSlot;
      const bf = ROOM_P1_ITEM_BOTTOM_FRAC[item.sprite] ?? 0.27;
      const size = slot.size < 40 ? 44 : 56;
      const x = slot.x + (item.dx ?? 0);
      const y = slot.surfaceY - slot.size * bf + (item.dy ?? 0);
      this.itemPositions.set(item.id, { x, y, size });
    });
    void room;
  }

  private refreshRoomView(rebuildItems: boolean): void {
    if (!this.roomDef || !this.state) return;
    if (rebuildItems) this.rebuildItemNodes();
    this.renderRoomHud();
    this.updateHintRing();
  }

  private rebuildItemNodes(): void {
    const layer = this.itemsLayer;
    const def = this.roomDef;
    const state = this.state;
    if (!layer || !def || !state) return;
    // remove old nodes (keep hint ring separately on roomScene)
    for (const node of this.itemNodes.values()) {
      if (node.isValid) node.destroy();
    }
    this.itemNodes.clear();
    const remaining = new Set(state.remaining);
    for (const item of def.items) {
      if (!remaining.has(item.id)) continue;
      const pos = this.itemPositions.get(item.id);
      if (!pos) continue;
      const node = this.mk(`Item_${item.id}`, layer, pos.size + 24, pos.size + 24, pos.x, pos.y);
      const g = node.addComponent(Graphics);
      drawSoftEllipse(g, 0, -pos.size * 0.36, pos.size * 0.40, pos.size * 0.14, '#2B211A', 36);
      drawSoftEllipse(g, 0, -pos.size * 0.30, pos.size * 0.38, pos.size * 0.13, '#FFFCF5', 105);
      this.addItemIcon(node, item.sprite, pos.size, pos.x, pos.y);
      // icon node was positioned at design coords inside a node already at pos -> reset to relative 0
      const iconNode = node.getChildByName(`Icon_${item.sprite}`);
      if (iconNode) iconNode.setPosition(0, 0, 0);
      this.itemNodes.set(item.id, node);
    }
  }

  private updateHintRing(): void {
    if (this.hintRing && this.hintRing.isValid) this.hintRing.destroy();
    this.hintRing = null;
    const id = this.hintItemId;
    const def = this.roomDef;
    const state = this.state;
    if (!id || !def || !state || !state.remaining.includes(id) || state.status !== 'playing') return;
    const pos = this.itemPositions.get(id);
    const scene = this.roomScene;
    if (!pos || !scene) return;
    const ring = this.mk('HintRing', scene, 84, 84, pos.x, pos.y);
    const g = ring.addComponent(Graphics);
    g.lineWidth = 5;
    g.strokeColor = hexColor(PALETTE.gold, 255);
    g.circle(0, 0, 30);
    g.stroke();
    g.lineWidth = 2.5;
    g.strokeColor = hexColor(PALETTE.cream, 235);
    g.circle(0, 0, 25);
    g.stroke();
    tween(ring)
      .repeatForever(
        tween(ring)
          .to(0.42, { scale: new Vec3(1.14, 1.14, 1) }, { easing: 'sineInOut' })
          .to(0.42, { scale: new Vec3(1, 1, 1) }, { easing: 'sineInOut' }),
      )
      .start();
    this.hintRing = ring;
  }

  private renderRoomHud(): void {
    const hud = this.hudLayer;
    const def = this.roomDef;
    const state = this.state;
    if (!hud || !def || !state) return;
    this.clearNode(hud);
    this.renderBoxRow(hud, def, state);
    this.renderBottomPanel(hud, def, state);
  }

  private renderBoxRow(parent: Node, def: RoomSortRoomDef, state: RoomSortState): void {
    for (const lane of [0, 1] as const) {
      const cx = lane === 0 ? 155 : 437;
      const card = this.mk(`BoxCard_${lane}`, parent, 270, 124, cx, 278);
      const g = card.addComponent(Graphics);
      const slot = state.active[lane];
      drawRoundRect(g, -135, -62 - 6, 270, 124, 24, '#2B211A', 41);
      drawRoundRect(g, -135, -62 - 4, 270, 124, 24, '#D9B98A');
      if (slot) {
        const cat = this.categoryOf(def, slot.cat);
        const color = cat?.color ?? '#F6C2A8';
        drawRoundRect(g, -135, -62, 270, 124, 24, '#FFFCF5', 255, '#E6D2B4', 255, 2.5);
        drawRoundRect(g, -123, -41, 82, 82, 20, color, 255, '#785436', 51, 2);
        // sample icon
        const sample = cat?.sample ?? 'snack';
        const icon = this.addItemIcon(card, sample, 58, 360, 640);
        icon.setPosition(-82, 0, 0);
        addLabel(card, 'BoxName', `${cat?.name ?? ''}箱`, 23, '#4A3020', 110, 30, 22, 30, { bold: true, align: 'left' });
        addLabel(card, 'BoxCount', `${slot.count} / ${slot.target}`, 23, '#FF7A2F', 74, 30, 92, 30, { bold: true, align: 'right' });
        const sub = def.items
          .filter((it) => it.cat === slot.cat)
          .slice(0, 4)
          .map((it) => this.itemName(it.sprite))
          .join(' ');
        addLabel(card, 'BoxSub', sub, 12.5, '#8C7A6B', 154, 18, 22, 10, { bold: true, shrink: true, align: 'left' });
        const ratio = Math.max(0, Math.min(1, slot.count / Math.max(1, slot.target)));
        drawRoundRect(g, -24, -14, 154, 11, 6, '#F0E2CC');
        if (ratio > 0) drawRoundRect(g, -24, -14, 154 * ratio, 11, 6, lane === 0 ? '#F08A5C' : '#5FB59E');
        addLabel(card, 'BoxHint', `再放 ${slot.target - slot.count} 件装满`, 12.5, '#8C7A6B', 154, 18, 22, -36, {
          bold: true,
          align: 'left',
        });
      } else {
        drawRoundRect(g, -135, -62, 270, 124, 24, '#F4EADF', 255, '#DCC8B4', 255, 2.5);
        addLabel(card, 'BoxSealed', '本列已封箱', 23, '#8C7A6B', 230, 30, 0, 10, { bold: true });
        addLabel(card, 'BoxSealedSub', '等待新的箱子队列', 13, '#A39280', 230, 18, 0, -18, { bold: true });
      }
    }
    // queue card
    const q = this.mk('QueueCard', parent, 116, 124, 642, 278);
    const qg = q.addComponent(Graphics);
    drawRoundRect(qg, -58, -62, 116, 124, 20, '#FFFCF5', 225, '#D0B28C', 255, 2);
    addLabel(q, 'QueueTitle', '下一箱', 13, '#8C7A6B', 100, 18, 0, 44, { bold: true });
    const upcoming: Array<{ lane: number; box: { cat: string; target: number } }> = [];
    for (const lane of [0, 1] as const) {
      const laneDef = def.lanes[lane];
      for (let i = state.queuePos[lane] ?? 0; i < laneDef.boxes.length && upcoming.length < 2; i++) {
        const box = laneDef.boxes[i]!;
        upcoming.push({ lane, box });
      }
    }
    if (upcoming.length === 0) {
      addLabel(q, 'QueueEmpty', '暂无', 15, '#B9A58F', 100, 24, 0, 2, { bold: true });
    } else {
      upcoming.forEach((entry, i) => {
        const y = 14 - i * 44;
        const color = this.categoryColor(def, entry.box.cat);
        drawRoundRect(qg, -47, y - 17, 36, 34, 11, color, 255, '#785436', 36, 1.5);
        const sample = this.categoryOf(def, entry.box.cat)?.sample ?? 'snack';
        const ic = this.addItemIcon(q, sample, 30, 360, 640);
        ic.setPosition(-29, y, 0);
        addLabel(q, `QueueItem_${i}`, `${this.categoryName(def, entry.box.cat)}×${entry.box.target}`, 12.5, '#6B4C36', 66, 18, 22, y, { bold: true });
      });
    }

    void state;
  }

  private traySlotLayout(capacity: number): { w: number; gap: number; startX: number } {
    if (capacity <= 5) return { w: 110, gap: 12, startX: 61 };
    const gap = 8;
    const w = Math.min(92, Math.floor((640 - (capacity - 1) * gap) / capacity));
    const total = capacity * w + (capacity - 1) * gap;
    return { w, gap, startX: (DESIGN_W - total) / 2 };
  }

  private traySlotCenter(index: number, capacity: number): { x: number; y: number } {
    const lay = this.traySlotLayout(capacity);
    return { x: lay.startX + lay.w / 2 + index * (lay.w + lay.gap), y: 972 };
  }

  private boxCardCenter(lane: number): { x: number; y: number } {
    return { x: lane === 0 ? 155 : 437, y: 278 };
  }

  private renderBottomPanel(parent: Node, def: RoomSortRoomDef, state: RoomSortState): void {
    const panel = this.mk('BottomPanel', parent, 720, 420, 360, 1070);
    const g = panel.addComponent(Graphics);
    drawRoundRect(g, -360, -210 - 5, 720, 420, 34, '#C9A97A', 89);
    drawRoundRect(g, -360, -210, 720, 420, 34, '#FFF9EF', 255, '#EADBC4', 255, 3);
    g.fillColor = hexColor('#FFF9EF');
    g.rect(-360, -210, 720, 90);
    g.fill();

    const total = def.items.length;
    const placed = total - state.remaining.length - state.tray.length;
    const cap = state.trayCapacity;
    const warn = state.status === 'playing' && state.tray.length === cap - 1;
    addLabel(panel, 'TrayTitle', '暂存托盘', 24, '#4A3020', 120, 32, -232, 182, { bold: true, align: 'left' });
    const countText = warn ? `${state.tray.length} / ${cap} · 只剩 1 格` : `${state.tray.length} / ${cap}`;
    const pillW = countText.length * 15 + 26;
    drawRoundRect(g, -166, 166, pillW, 30, 15, warn ? '#FFE4D3' : '#FFEBD6', 255, warn ? '#F0A37A' : '#F3C99E', 255, 1.5);
    addLabel(panel, 'TrayCount', countText, 15, warn ? '#B94812' : '#C45512', pillW - 8, 22, -166 + pillW / 2, 181, { bold: true });
    addLabel(panel, 'PackedLabel', '已整理', 15.5, '#8C7A6B', 70, 24, 150, 182, { bold: true, align: 'right' });
    drawRoundRect(g, 195, 174, 72, 9, 4.5, '#E5D7C6');
    if (placed > 0) drawRoundRect(g, 195, 174, Math.max(8, (72 * placed) / total), 9, 4.5, '#7FB99B');
    addLabel(panel, 'PackedNum', `${placed} / ${total}`, 16, '#4A7160', 60, 24, 300, 182, { bold: true, align: 'right' });

    const lay = this.traySlotLayout(cap);
    const slotH = 108;
    for (let i = 0; i < cap; i++) {
      const c = this.traySlotCenter(i, cap);
      const slot = makeNode(`TraySlot_${i}`, panel, lay.w, slotH, c.x - 360, 1070 - c.y);
      const sg = slot.addComponent(Graphics);
      const isWarnSlot = warn && i === state.tray.length;
      drawRoundRect(sg, -lay.w / 2, -slotH / 2, lay.w, slotH, 18, isWarnSlot ? '#FFF1E7' : state.tray[i] ? '#FFFDF8' : '#F6ECDF', 255, isWarnSlot ? '#F08A55' : state.tray[i] ? '#D9C2A7' : '#DCC8B4', 255, isWarnSlot ? 3 : 2);
      if (!isWarnSlot) {
        sg.lineWidth = 1.5;
        sg.strokeColor = hexColor('#E2D0BD');
        sg.roundRect(-lay.w / 2 + 6, -slotH / 2 + 6, lay.w - 12, slotH - 12, 13);
        sg.stroke();
      }
      const id = state.tray[i];
      if (id) {
        const item = def.items.find((it) => it.id === id);
        const iconSize = lay.w <= 90 ? 52 : 72;
        const icon = this.addItemIcon(slot, item?.sprite ?? 'snack', iconSize, 360, 640);
        icon.setPosition(0, 6, 0);
        const cat = this.categoryOf(def, item?.cat ?? '');
        const tagW = Math.min(lay.w - 6, 76);
        drawRoundRect(sg, -tagW / 2, -slotH / 2 - 6, tagW, 20, 10, cat?.color ?? '#FFE1A3', 255, '#6E4C30', 56, 1.2);
        addLabel(slot, 'TrayCat', `${cat?.name ?? ''}·等箱`, 12, '#5B4435', tagW - 4, 16, 0, -slotH / 2 + 4, { bold: true, shrink: true });
      } else if (isWarnSlot) {
        sg.fillColor = hexColor('#FF7A2F');
        sg.circle(0, 0, 17);
        sg.fill();
        addLabel(slot, 'WarnMark', '!', 22, '#FFF9EF', 28, 28, 0, 0, { bold: true });
      } else {
        sg.fillColor = hexColor('#EFE1D0');
        sg.circle(0, 0, 15);
        sg.fill();
        addLabel(slot, 'Plus', '+', 22, '#C3AE97', 28, 28, 0, 0, { bold: true });
      }
    }
    const note = warn
      ? `托盘只剩 1 格！再放错 1 件就会失败`
      : `托盘满 ${cap} 件且无法归位时：看视频解锁 +2 格，不看直接失败`;
    addLabel(panel, 'TrayNote', note, 14.5, warn ? '#B94812' : '#8C7A6B', 660, 22, 0, 22, { bold: true, shrink: true });

    // action buttons
    const undoEnabled = state.status === 'playing' && state.history.length > 0;
    this.buildActionButton(panel, 360, 1070, 'UndoBtn', '撤销', -238, -48, 196, 88, false, () => this.onUndoTap(), 25, undoEnabled);
    this.buildActionButton(panel, 360, 1070, 'RestartBtn', '重开', -28, -48, 196, 88, false, () => this.onRestartTap(), 25, true);
    this.buildActionButton(panel, 360, 1070, 'HintBtn', '提示', 210, -48, 252, 88, true, () => this.onHintTap(), 25, state.status === 'playing');
  }

  private buildActionButton(
    parent: Node,
    parentCx: number,
    parentCy: number,
    name: string,
    text: string,
    lx: number,
    ly: number,
    w: number,
    h: number,
    primary: boolean,
    onTap: () => void,
    fontSize = 24,
    enabled = true,
    modal = false,
  ): void {
    const node = makeNode(name, parent, w, h, lx, ly);
    const g = node.addComponent(Graphics);
    if (primary) {
      drawRoundRect(g, -w / 2, -h / 2 - 5, w, h, 28, enabled ? '#C45512' : '#D3C1A9');
      drawRoundRect(g, -w / 2, -h / 2, w, h, 28, enabled ? '#FF7A2F' : '#EDE2D2', 255, enabled ? '#E86A20' : '#D9C7AD', 255, 2.5);
      addLabel(node, `${name}Label`, text, fontSize, enabled ? '#FFF9EF' : '#B6A590', w - 24, 32, 0, 0, { bold: true, shrink: true });
    } else {
      drawRoundRect(g, -w / 2, -h / 2 - 5, w, h, 28, enabled ? '#D9B98A' : '#E3D2BC');
      drawRoundRect(g, -w / 2, -h / 2, w, h, 28, enabled ? '#FFFCF5' : '#FBF4EA', 255, enabled ? '#E6D2B4' : '#EADBC4', 255, 2.5);
      addLabel(node, `${name}Label`, text, fontSize, enabled ? '#4A3020' : '#B9A58F', w - 24, 32, 0, 0, { bold: true, shrink: true });
    }
    if (enabled) {
      const stageCx = parentCx + lx;
      const stageCy = parentCy - ly;
      this.addTap(stageCx, stageCy, w, h, onTap, modal);
    }
  }

  // ------------------------------------------------------------------ room interaction

  private tryTapRoomItem(stageX: number, stageY: number): void {
    const scene = this.roomScene;
    const def = this.roomDef;
    const state = this.state;
    if (!scene || !def || !state || state.status !== 'playing') return;
    // RoomScene node: local position (0, 58), uniform scale 1.08 around stage centre.
    const preLocalX = (stageX - 360) / 1.08;
    const preLocalY = (640 - stageY - 58) / 1.08;
    const px = preLocalX + 360;
    const py = 640 - preLocalY;
    const remaining = new Set(state.remaining);
    let bestId: string | null = null;
    let bestDist = 56;
    for (const item of def.items) {
      if (!remaining.has(item.id)) continue;
      const pos = this.itemPositions.get(item.id);
      if (!pos) continue;
      const d = Math.hypot(pos.x - px, pos.y - py);
      if (d < bestDist) {
        bestDist = d;
        bestId = item.id;
      }
    }
    if (!bestId) return;
    this.pickItem(bestId);
  }

  private blockedText(def: RoomSortRoomDef, reason: RoomSortBlockReason, by: string[]): string {
    const nameOf = (id: string) => {
      const item = def.items.find((it) => it.id === id);
      return item ? this.itemName(item.sprite) : '物品';
    };
    if (reason === 'covered') return `先取走上面的「${nameOf(by[0] ?? '')}」`;
    if (reason === 'sealed') return `被封印了，先找到「${nameOf(by[0] ?? '')}」钥匙`;
    return '需要两件同时露出，才能一起取走';
  }

  private pickItem(itemId: string): void {
    const def = this.roomDef;
    const state = this.state;
    if (!def || !state) return;
    const result = pickRoomSort(state, def, itemId);
    const first = result.events[0];
    if (!first || first.type === 'invalid') return;
    if (first.type === 'blocked') {
      this.sfx.play('invalid', 0.65);
      this.shakeItem(itemId);
      this.showToast(this.blockedText(def, first.reason, first.by));
      return;
    }
    this.state = result.state;
    this.hintItemId = null;
    const positions = new Map(this.itemPositions);
    this.animateEvents(result.events, positions);
    this.refreshRoomView(true);
    if (this.state.status === 'failed') {
      this.sfx.play('invalid', 0.8);
      this.showTrayFullModal();
    } else if (this.state.status === 'won') {
      this.sfx.play('win', 0.9);
      this.handleRoomComplete();
    } else {
      this.sfx.play('pickup', 0.8);
    }
  }

  private animateEvents(events: RoomSortEvent[], positions: Map<string, ItemPos>): void {
    const def = this.roomDef;
    const state = this.state;
    if (!def || !state) return;
    for (const ev of events) {
      if (ev.type === 'toBox') {
        const from = ev.from === 'tray'
          ? this.traySlotCenter(ev.traySlot ?? 0, state.trayCapacity)
          : positions.get(ev.itemId) ?? { x: 360, y: 600 };
        const target = this.boxCardCenter(ev.lane);
        const item = def.items.find((it) => it.id === ev.itemId);
        this.spawnFly(item?.sprite ?? 'snack', from.x, from.y, target.x, target.y, 0.34);
        this.sfx.play(ev.complete ? 'lid' : 'place', ev.complete ? 0.8 : 0.65);
      } else if (ev.type === 'toTray') {
        const from = positions.get(ev.itemId) ?? { x: 360, y: 600 };
        const target = this.traySlotCenter(ev.slot, state.trayCapacity);
        const item = def.items.find((it) => it.id === ev.itemId);
        this.spawnFly(item?.sprite ?? 'snack', from.x, from.y, target.x, target.y, 0.30);
        this.sfx.play('place', 0.6);
      } else if (ev.type === 'seal') {
        this.showToast(`${this.categoryName(def, ev.cat)}箱已封箱！`, 1.0);
      } else if (ev.type === 'nextBox') {
        this.showToast(`下一箱：${this.categoryName(def, ev.cat)}箱 ×${ev.target}`, 1.1);
      } else if (ev.type === 'adUnlocked') {
        this.showToast(`暂存格 +2，现在可放 ${ev.capacity} 件`, 1.3);
      }
    }
  }

  private spawnFly(spriteKey: string, fromX: number, fromY: number, toX: number, toY: number, duration: number): void {
    const node = this.addItemIcon(this.fxLayer, spriteKey, 48, fromX, fromY);
    tween(node)
      .to(duration, { position: new Vec3(toX - 360, 640 - toY, 0), scale: new Vec3(0.45, 0.45, 1) }, { easing: 'quadIn' })
      .call(() => {
        if (node.isValid) node.destroy();
      })
      .start();
  }

  private shakeItem(itemId: string): void {
    const node = this.itemNodes.get(itemId);
    if (!node || !node.isValid) return;
    const x = node.position.x;
    const y = node.position.y;
    tween(node)
      .to(0.05, { position: new Vec3(x - 6, y, 0) })
      .to(0.06, { position: new Vec3(x + 6, y, 0) })
      .to(0.05, { position: new Vec3(x - 4, y, 0) })
      .to(0.05, { position: new Vec3(x, y, 0) })
      .start();
  }

  private onUndoTap(): void {
    const def = this.roomDef;
    const state = this.state;
    if (!def || !state) return;
    const res = undoRoomSort(state, def);
    if (res.events[0]?.type !== 'undo') return;
    this.state = res.state;
    this.hintItemId = null;
    this.sfx.play('button', 0.7);
    this.refreshRoomView(true);
  }

  private onRestartTap(): void {
    const def = this.roomDef;
    if (!def) return;
    this.sfx.play('button', 0.7);
    this.state = createRoomSortState(def);
    this.hintItemId = null;
    this.clearModal();
    this.refreshRoomView(true);
  }

  private onHintTap(): void {
    const def = this.roomDef;
    const state = this.state;
    if (!def || !state || state.status !== 'playing') return;
    const action = hintRoomSort(state, def);
    if (!action) {
      this.showToast('现在没有可用的提示');
      return;
    }
    const item = def.items.find((it) => it.id === action);
    this.hintItemId = action;
    this.updateHintRing();
    this.sfx.play('button', 0.7);
    const active = state.active.find((slot) => slot !== null && slot.cat === item?.cat && slot.count < slot.target);
    const targetText = active
      ? `→ ${this.categoryName(def, active.cat)}箱 ${active.count + 1} / ${active.target}`
      : '→ 先放进暂存托盘';
    this.showToast(`点击「${this.itemName(item?.sprite ?? 'snack')}」${targetText}`, 2.0);
  }

  private autoGuide(room: RoomSortRoomDef): void {
    // First room tutorial: gently highlight the first item that matches an active box.
    if (room.index !== 0 || room.kind !== 'sort') return;
    const def = this.roomDef;
    const state = this.state;
    if (!def || !state) return;
    const first = def.items.find((it) => it.cat === state.active[0]?.cat && state.remaining.includes(it.id));
    if (first) {
      this.hintItemId = first.id;
      this.updateHintRing();
      this.showToast('点击发光的物品 → 会自动飞进对应箱子', 2.2);
    }
  }

  // ------------------------------------------------------------------ modals

  private clearModal(): void {
    this.modal = 'none';
    this.modalRegions = [];
    this.clearNode(this.modalLayer);
  }

  private buildModalBase(name: string, w: number, h: number): Node {
    this.clearNode(this.modalLayer);
    this.modalRegions = [];
    const dim = this.mk(`${name}Dim`, this.modalLayer, DESIGN_W, DESIGN_H, 360, 640);
    const dg = dim.addComponent(Graphics);
    dg.fillColor = hexColor('#2B211A', 150);
    dg.rect(-360, -640, DESIGN_W, DESIGN_H);
    dg.fill();
    const card = this.mk(`${name}Card`, this.modalLayer, w, h, 360, 620);
    const g = card.addComponent(Graphics);
    drawRoundRect(g, -w / 2, -h / 2 - 10, w, h, 36, '#2B211A', 64);
    drawRoundRect(g, -w / 2, -h / 2, w, h, 36, '#FFF9EF', 255, '#E6D2B4', 255, 3);
    return card;
  }

  private showTrayFullModal(): void {
    this.modal = 'tray';
    const card = this.buildModalBase('TrayFull', 580, 430);
    const g = card.getComponent(Graphics)!;
    drawRoundRect(g, -92, 138, 184, 38, 19, '#FF7A2F', 255, '#E86A20', 255, 2);
    addLabel(card, 'TrayFullRibbon', '托盘满了！', 18, '#FFF9EF', 170, 26, 0, 157, { bold: true });
    addLabel(card, 'TrayFullTitle', `暂存托盘已放满 ${this.state?.trayCapacity ?? 5} 件`, 29, '#2B211A', 520, 42, 0, 88, { bold: true });
    addLabel(card, 'TrayFullBody', '看一段视频可立刻增加 2 个暂存格\n继续当前进度；不看则直接失败结算', 18, '#6B4C36', 500, 64, 0, 34, { bold: true });
    this.buildModalButton(card, 'AdUnlock', '看视频 · 暂存格 +2', 0, -52, 470, 88, true, () => this.onAdRescue(), 25);
    this.buildModalButton(card, 'DeclineAd', '不看，直接失败', 0, -138, 360, 62, false, () => {
      this.sfx.play('button', 0.7);
      this.showFailedModal();
    }, 21);

  }

  private onAdRescue(): void {
    const def = this.roomDef;
    const state = this.state;
    if (!def || !state) return;
    const res = adRescueRoomSort(state, def);
    if (res.events[0]?.type !== 'adUnlocked') return;
    this.state = res.state;
    this.clearModal();
    this.sfx.play('button', 0.7);
    this.showToast(`暂存格 +2，现在可放 ${res.state.trayCapacity} 件`, 1.5);
    this.refreshRoomView(true);
  }

  private showFailedModal(): void {
    this.modal = 'failed';
    const def = this.roomDef;
    const state = this.state;
    if (!def || !state) return;
    const card = this.buildModalBase('Failed', 560, 420);
    const g = card.getComponent(Graphics)!;
    drawRoundRect(g, -84, 136, 168, 36, 18, '#4A3020', 255);
    addLabel(card, 'FailedRibbon', '整理失败', 17, '#FFF9EF', 150, 24, 0, 154, { bold: true });
    addLabel(card, 'FailedTitle', '托盘满了，没能继续', 28, '#2B211A', 500, 40, 0, 88, { bold: true });
    const placed = def.items.length - state.remaining.length - state.tray.length;
    addLabel(card, 'FailedBody', `已归位 ${placed} / ${def.items.length} 件 · 本间尚未点亮`, 18, '#6B4C36', 480, 34, 0, 38, { bold: true });
    this.buildModalButton(card, 'FailedRestart', '重开本间', 0, -52, 440, 88, true, () => {
      this.clearModal();
      this.onRestartTap();
    }, 25);
    this.buildModalButton(card, 'FailedBack', '返回总览', 0, -138, 320, 62, false, () => {
      this.sfx.play('button', 0.7);
      this.clearModal();
      this.showOverview();
    }, 21);
  }

  private handleRoomComplete(): void {
    const def = this.roomDef;
    const state = this.state;
    if (!def || !state) return;
    this.progress.rooms[def.id] = { done: true };
    this.saveProgress();
    this.showCompleteModal(def);
  }

  private showCompleteModal(def: RoomSortRoomDef): void {
    this.modal = 'complete';
    const card = this.buildModalBase('Complete', 590, 560);
    const g = card.getComponent(Graphics)!;
    drawRoundRect(g, -102, 214, 204, 38, 19, '#FF7A2F', 255, '#E86A20', 255, 2);
    addLabel(card, 'CompleteRibbon', '房间整理完成', 18, '#FFF9EF', 190, 26, 0, 233, { bold: true });
    addLabel(card, 'CompleteTitle', `${def.title} · 点亮！`, 38, '#2B211A', 520, 52, 0, 164, { bold: true });
    addLabel(card, 'CompleteSub', `${def.items.length} 件物品全部归位，房间恢复整洁`, 19, '#6B4C36', 500, 28, 0, 120, { bold: true });
    // summary strip
    drawRoundRect(g, -220, 24, 440, 82, 24, '#FFF1D9', 255, '#F0C88D', 255, 2);
    addLabel(card, 'CompletePiecesLabel', '本间归位', 14, '#9A7B55', 120, 20, -140, 76, { bold: true });
    addLabel(card, 'CompletePieces', `${def.items.length} / ${def.items.length} 件`, 23, '#6B4C36', 140, 30, -140, 49, { bold: true });
    addLabel(card, 'CompletePuzzleLabel', '房屋拼图', 14, '#9A7B55', 120, 20, 42, 76, { bold: true });
    addLabel(card, 'CompletePuzzle', '+1 块', 23, '#6B4C36', 120, 30, 42, 49, { bold: true });
    for (let i = 0; i < 4; i++) {
      const done = i <= def.index;
      drawRoundRect(g, 126 + i * 22, 52, 17, 17, 5, done ? '#FF7A2F' : '#E7D2B2');
    }
    this.buildModalButton(card, 'CompleteViewHouse', '查看整屋进度', 0, -60, 470, 88, true, () => {
      this.sfx.play('button', 0.7);
      this.clearModal();
      this.showOverview();
    }, 26);
    const next = this.nextOpenRoom();
    this.buildModalButton(
      card,
      'CompleteNext',
      next ? `继续下一间 · ${next.title}` : '下一屋 · 薄荷小屋',
      0,
      -146,
      420,
      62,
      false,
      () => {
        this.sfx.play('button', 0.7);
        this.clearModal();
        if (next) this.openRoomFromOverview(next);
        else this.showOverview();
      },
      20,
    );
    spawnConfetti(this.modalLayer, 0, 80, ['#FFD45A', '#F6A1A8', '#7DCBAD', '#FFB56B', '#FFF1C9']);
  }

  private buildModalButton(
    parent: Node,
    name: string,
    text: string,
    cx: number,
    cy: number,
    w: number,
    h: number,
    primary: boolean,
    onTap: () => void,
    fontSize = 24,
  ): void {
    const node = makeNode(name, parent, w, h, cx, cy);
    const g = node.addComponent(Graphics);
    if (primary) {
      drawRoundRect(g, -w / 2, -h / 2 - 6, w, h, 28, '#C45512');
      drawRoundRect(g, -w / 2, -h / 2, w, h, 28, '#FF7A2F', 255, '#E86A20', 255, 2.5);
      addLabel(node, `${name}Label`, text, fontSize, '#FFF9EF', w - 24, 34, 0, 0, { bold: true, shrink: true });
    } else {
      drawRoundRect(g, -w / 2, -h / 2, w, h, 26, '#FFFCF5', 255, '#E6D2B4', 255, 2.5);
      addLabel(node, `${name}Label`, text, fontSize, '#5A3B28', w - 24, 30, 0, 0, { bold: true, shrink: true });
    }
    this.addTap(360 + cx, 620 - cy, w, h, onTap, true);
  }

  // ------------------------------------------------------------------ debug

  debugState(): Record<string, unknown> {
    const st = this.state;
    const def = this.roomDef;
    return {
      screen: this.screen,
      modal: this.modal,
      roomId: def?.id ?? null,
      roomTitle: def?.title ?? null,
      roomIndex: def?.index ?? null,
      status: st?.status ?? null,
      remaining: st?.remaining.length ?? 0,
      tray: st?.tray.length ?? 0,
      trayCapacity: st?.trayCapacity ?? 0,
      active: st?.active ?? null,
      picks: st?.picks ?? 0,
      canUndo: (st?.history.length ?? 0) > 0,
      hintItemId: this.hintItemId,
      progress: this.progress.rooms,
      assetsReady: this.assetsReady,
      iconFrames: this.iconFrames.size,
      roomFrames: [...this.roomFrames.keys()],
    };
  }

  debugOpenOverview(): void {
    this.showOverview();
  }

  debugOpenRoom(index: number): void {
    const rooms = this.houseRooms();
    const room = rooms[index];
    if (room) this.openRoom(room);
  }

  debugPick(itemId: string): void {
    this.pickItem(itemId);
  }

  debugCompleteAll(): void {
    for (const room of this.houseRooms()) this.progress.rooms[room.id] = { done: true };
    this.saveProgress();
    this.showOverview();
  }

  debugResetProgress(): void {
    this.progress = { rooms: {} };
    this.saveProgress();
    this.showOverview();
  }
}
