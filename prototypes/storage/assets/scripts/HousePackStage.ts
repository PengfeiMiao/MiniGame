import {
  _decorator,
  Component,
  EventTouch,
  Graphics,
  input,
  Input,
  MaskComponent,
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
import {
  ROOM_P1_FRAMES,
  ROOM_P1_FRAME_COUNT,
  ROOM_P1_ITEM_BOTTOM_FRAC,
  ROOM_P1_YAW_MAX,
  ROOM_P1_YAW_MIN,
  ROOM_P1_YAW_STEP,
} from './game/room-p1-data';
import { roomP1Occluders } from './game/room-p1-occluders';
import { roomPackOccluders } from './game/room-pack-occluders';
import { ROOM_PACK_SLOT_FRAMES } from './game/room-pack-data';

const ROOM_FRAME_W = 672;
const ROOM_FRAME_H = 760;
type PackSlotFrame = { yaw: number; slots: Array<{ x: number; surfaceY: number; size: number }> };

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
const ROOM_BASE_SCALE = 1.12;
const ROOM_BASE_POS_Y = 30;
const ROOM_VIEW_TOP = 300;
const ROOM_VIEW_BOTTOM = 942;
const OVERVIEW_VIEW = { cx: 360, cy: 553, w: 720, h: 614 };
const OVERVIEW_IMG_W = 720;
const OVERVIEW_IMG_H = 511;
const OVERVIEW_ANCHORS: Record<string, { x: number; y: number }> = {
  bedroom: { x: 0.4387, y: 0.3235 },
  study: { x: 0.7374, y: 0.5393 },
  living: { x: 0.5572, y: 0.7354 },
  storage: { x: 0.2065, y: 0.4608 },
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

interface TouchPoint {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
}
interface OverviewSpot {
  room: RoomSortRoomDef;
  node: Node;
  locked: boolean;
}
interface SpotHit {
  cx: number;
  cy: number;
  hw: number;
  hh: number;
  fn: () => void;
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
  private packFrames = new Map<string, Array<SpriteFrame | null>>();
  private packFramesLoading = new Set<string>();
  private overviewFrame: SpriteFrame | null = null;
  private p1LoFrames: Array<SpriteFrame | null> = new Array(ROOM_P1_FRAME_COUNT).fill(null);
  private p1LoLoading = false;
  private assetsReady = false;
  private loadToken = 0;
  private progress: PackProgress = { rooms: {} };

  private screen: PackScreen = 'loading';
  private modal: PackModal = 'none';
  private roomDef: RoomSortRoomDef | null = null;
  private state: RoomSortState | null = null;

  private tapRegions: TapRegion[] = [];
  private modalRegions: TapRegion[] = [];
  private touches = new Map<number, TouchPoint>();
  private gestureMoved = false;
  private singleMode: 'tap' | 'overview-pan' | 'room-rotate' | 'room-pan' = 'tap';
  private singleStartPanX = 0;
  private singleStartPanY = 0;
  private singleStartYaw = 0;
  private pinchStartDist = 1;
  private pinchStartZoom = 1;
  private pinchStartPanX = 0;
  private pinchStartPanY = 0;
  private pinchMidX = 0;
  private pinchMidY = 0;

  private overviewWorld: Node | null = null;
  private overviewZoom = 1;
  private overviewPanX = 0;
  private overviewPanY = 0;
  private overviewSpots: OverviewSpot[] = [];
  private overviewSpotHits: SpotHit[] = [];

  private roomYaw = 0;
  private roomYawTarget = 0;
  private roomYawFrameIndex = Math.floor(ROOM_P1_FRAME_COUNT / 2);
  private roomZoom = 1;
  private roomPanX = 0;
  private roomPanY = 0;
  private roomSupportsYaw = false;
  private roomYawStep = 2.5;
  private roomFrameCount = 25;
  private roomSlotFrameMultiplier = 1;
  private roomBgSpriteA: Sprite | null = null;
  private roomBgSpriteB: Sprite | null = null;
  private roomBgOpacityB: UIOpacity | null = null;
  private roomFrontMaskA: Node | null = null;
  private roomFrontMaskB: Node | null = null;
  private roomFrontGraphicsA: Graphics | null = null;
  private roomFrontGraphicsB: Graphics | null = null;
  private roomFrontSpriteA: Sprite | null = null;
  private roomFrontSpriteB: Sprite | null = null;
  private roomFrontOpacityA: UIOpacity | null = null;
  private roomFrontOpacityB: UIOpacity | null = null;
  private roomFrontBuiltA = -1;
  private roomFrontBuiltB = -1;

  private roomScene: Node | null = null;
  private itemsLayer: Node | null = null;
  private frontItemsLayer: Node | null = null;
  private hudLayer: Node | null = null;
  private hintRing: Node | null = null;
  private hintItemId: string | null = null;
  private toastNode: Node | null = null;
  private itemPositions = new Map<string, ItemPos>();
  private itemNodes = new Map<string, Node>();
  private itemSlotIndices = new Map<string, number>();
  private itemFrontRoots = new Map<string, { root: Node; g: Graphics; mask: MaskComponent; visual: Node }>();
  private frontItemMasksBuiltKey = -1;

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

  private touchId(event: EventTouch): number {
    const t = event.touch;
    return t ? t.getID() : 0;
  }

  private insideOverviewView(x: number, y: number): boolean {
    return x >= 0 && x <= 720 && y >= OVERVIEW_VIEW.cy - OVERVIEW_VIEW.h / 2 && y <= OVERVIEW_VIEW.cy + OVERVIEW_VIEW.h / 2;
  }

  private insideRoomView(x: number, y: number): boolean {
    return x >= 0 && x <= 720 && y >= ROOM_VIEW_TOP && y <= ROOM_VIEW_BOTTOM;
  }

  private onTouchStart(event: EventTouch): void {
    const p = this.touchDesign(event);
    const id = this.touchId(event);
    this.touches.set(id, { id, x: p.x, y: p.y, startX: p.x, startY: p.y });
    if (this.touches.size === 1) {
      this.gestureMoved = false;
      if (this.modal !== 'none') {
        this.singleMode = 'tap';
      } else if (this.screen === 'overview' && this.insideOverviewView(p.x, p.y)) {
        this.singleMode = 'overview-pan';
        this.singleStartPanX = this.overviewPanX;
        this.singleStartPanY = this.overviewPanY;
      } else if (this.screen === 'room' && this.insideRoomView(p.x, p.y)) {
        if (this.roomSupportsYaw) {
          this.singleMode = 'room-rotate';
          this.singleStartYaw = this.roomYawTarget;
        } else {
          this.singleMode = 'room-pan';
          this.singleStartPanX = this.roomPanX;
          this.singleStartPanY = this.roomPanY;
        }
      } else {
        this.singleMode = 'tap';
      }
    } else if (this.touches.size === 2) {
      const pts = Array.from(this.touches.values());
      this.pinchStartDist = Math.max(1, Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y));
      this.pinchMidX = (pts[0]!.x + pts[1]!.x) / 2;
      this.pinchMidY = (pts[0]!.y + pts[1]!.y) / 2;
      this.pinchStartZoom = this.screen === 'overview' ? this.overviewZoom : this.roomZoom;
      this.pinchStartPanX = this.screen === 'overview' ? this.overviewPanX : this.roomPanX;
      this.pinchStartPanY = this.screen === 'overview' ? this.overviewPanY : this.roomPanY;
      this.gestureMoved = true;
    }
  }

  private onTouchMove(event: EventTouch): void {
    const id = this.touchId(event);
    const cur = this.touches.get(id);
    if (!cur) return;
    const p = this.touchDesign(event);
    cur.x = p.x;
    cur.y = p.y;
    if (this.touches.size >= 2) {
      const pts = Array.from(this.touches.values());
      const dist = Math.max(1, Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y));
      const midX = (pts[0]!.x + pts[1]!.x) / 2;
      const midY = (pts[0]!.y + pts[1]!.y) / 2;
      const ratio = dist / this.pinchStartDist;
      if (this.screen === 'overview' && this.modal === 'none') {
        this.overviewZoom = Math.max(1, Math.min(3, this.pinchStartZoom * ratio));
        this.overviewPanX = this.singleStartPanX;
        this.overviewPanX = this.pinchStartPanX + (midX - this.pinchMidX);
        this.overviewPanY = this.pinchStartPanY - (midY - this.pinchMidY);
        this.clampOverviewPan();
        this.applyOverviewTransform();
      } else if (this.screen === 'room' && this.modal === 'none') {
        this.roomZoom = Math.max(1, Math.min(2.4, this.pinchStartZoom * ratio));
        this.roomPanX = this.pinchStartPanX + (midX - this.pinchMidX);
        this.roomPanY = this.pinchStartPanY - (midY - this.pinchMidY);
        this.clampRoomPan();
        this.applyRoomTransform();
      }
      return;
    }
    const t = this.touches.get(id)!;
    if (!this.gestureMoved) {
      if (Math.hypot(p.x - t.startX, p.y - t.startY) <= 10) return;
      this.gestureMoved = true;
    }
    if (this.singleMode === 'overview-pan') {
      this.overviewPanX = this.singleStartPanX + (p.x - t.startX);
      this.overviewPanY = this.singleStartPanY - (p.y - t.startY);
      this.clampOverviewPan();
      this.applyOverviewTransform();
    } else if (this.singleMode === 'room-rotate') {
      const delta = (p.x - t.startX) * 0.22;
      this.roomYawTarget = Math.max(ROOM_P1_YAW_MIN, Math.min(ROOM_P1_YAW_MAX, this.singleStartYaw - delta));
    } else if (this.singleMode === 'room-pan') {
      this.roomPanX = this.singleStartPanX + (p.x - t.startX);
      this.roomPanY = this.singleStartPanY - (p.y - t.startY);
      this.clampRoomPan();
      this.applyRoomTransform();
    }
  }

  private onTouchEnd(event: EventTouch): void {
    const id = this.touchId(event);
    const p = this.touchDesign(event);
    this.touches.delete(id);
    if (this.touches.size === 0) {
      const wasTap = !this.gestureMoved && (this.singleMode === 'tap' || this.singleMode === 'overview-pan' || this.singleMode === 'room-pan' || this.singleMode === 'room-rotate');
      const moved = this.gestureMoved;
      const mode = this.singleMode;
      this.gestureMoved = false;
      if (wasTap && !moved) this.handleTap(p.x, p.y);
      if (moved && mode === 'room-rotate') {
        const step = this.roomYawStep;
        const snapped = Math.round(this.roomYawTarget / step) * step;
        this.roomYawTarget = Math.max(ROOM_P1_YAW_MIN, Math.min(ROOM_P1_YAW_MAX, snapped));
      }
    }
  }

  private onTouchCancel(event: EventTouch): void {
    this.touches.delete(this.touchId(event));
    if (this.touches.size === 0) this.gestureMoved = false;
  }

  private clampOverviewPan(): void {
    const s = this.overviewZoom;
    const maxX = Math.max(0, (OVERVIEW_IMG_W * s - OVERVIEW_VIEW.w) / 2);
    const maxY = Math.max(0, (OVERVIEW_IMG_H * s - OVERVIEW_VIEW.h) / 2);
    this.overviewPanX = Math.max(-maxX, Math.min(maxX, this.overviewPanX));
    this.overviewPanY = Math.max(-maxY, Math.min(maxY, this.overviewPanY));
  }

  private applyOverviewTransform(): void {
    if (this.overviewWorld) {
      this.overviewWorld.setScale(this.overviewZoom, this.overviewZoom, 1);
      this.overviewWorld.setPosition(this.overviewPanX, this.overviewPanY, 0);
    }
    this.overviewSpotHits = [];
    for (const spot of this.overviewSpots) {
      const anchor = OVERVIEW_ANCHORS[spot.room.roomType ?? 'bedroom'] ?? OVERVIEW_ANCHORS.bedroom!;
      const ax = (anchor.x - 0.5) * OVERVIEW_IMG_W;
      const ay = (0.5 - anchor.y) * OVERVIEW_IMG_H;
      const lx = this.overviewPanX + ax * this.overviewZoom;
      const ly = this.overviewPanY + ay * this.overviewZoom;
      spot.node.setPosition(lx, ly, 0);
      const locked = spot.locked;
      const designX = OVERVIEW_VIEW.cx + lx;
      const designY = OVERVIEW_VIEW.cy - ly;
      const room = spot.room;
      this.overviewSpotHits.push({
        cx: designX,
        cy: designY,
        hw: 48,
        hh: 54,
        fn: () => {
          if (locked) {
            this.sfx.play('invalid', 0.5);
            this.showToast('先点亮前面的房间，再解锁这一间');
          } else {
            this.openRoomFromOverview(room);
          }
        },
      });
    }
  }

  private clampRoomPan(): void {
    const s = ROOM_BASE_SCALE * this.roomZoom;
    const maxX = Math.max(0, (s * 336 - 360) / 1);
    const maxY = Math.max(0, (s * 380 - 321) / 1);
    this.roomPanX = Math.max(-maxX, Math.min(maxX, this.roomPanX));
    this.roomPanY = Math.max(-maxY, Math.min(maxY, this.roomPanY));
  }

  private applyRoomTransform(): void {
    if (!this.roomScene) return;
    const s = ROOM_BASE_SCALE * this.roomZoom;
    this.roomScene.setScale(s, s, 1);
    this.roomScene.setPosition(this.roomPanX, ROOM_BASE_POS_Y + this.roomPanY, 0);
  }

  protected update(deltaTime: number): void {
    if (this.screen !== 'room' || !this.roomSupportsYaw || !this.roomDef) return;
    const dt = Math.min(Math.max(deltaTime, 0), 0.05);
    const k = 1 - Math.exp(-dt * 22);
    const dy = this.roomYawTarget - this.roomYaw;
    if (Math.abs(dy) > 0.02) {
      this.roomYaw += dy * k;
      this.applyRoomRotationFrame();
    } else if (this.roomYaw !== this.roomYawTarget) {
      this.roomYaw = this.roomYawTarget;
      this.applyRoomRotationFrame();
    }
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
    if (this.screen === 'overview' && this.modal === 'none') {
      for (let i = this.overviewSpotHits.length - 1; i >= 0; i--) {
        const r = this.overviewSpotHits[i]!;
        if (Math.abs(x - r.cx) <= r.hw && Math.abs(y - r.cy) <= r.hh) {
          r.fn();
          return;
        }
      }
    }
    for (let i = this.tapRegions.length - 1; i >= 0; i--) {
      const r = this.tapRegions[i]!;
      if (Math.abs(x - r.cx) <= r.hw && Math.abs(y - r.cy) <= r.hh) {
        r.fn();
        return;
      }
    }
    if (this.screen === 'room' && this.modal === 'none' && this.insideRoomView(x, y)) this.tryTapRoomItem(x, y);
  }

  private showToast(text: string, duration = 1.5): void {
    if (this.toastNode && this.toastNode.isValid) this.toastNode.destroy();
    const w = Math.min(640, Math.max(260, text.length * 21 + 60));
    const node = this.mk('Toast', this.toastLayer, w, 46, 360, 906);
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
    this.loadP1LoFrames();
    let pending = 1 + 1;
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
    resources.load('art/room/house-overview-p1/spriteFrame', SpriteFrame, (err, frame) => {
      if (!err && frame) this.overviewFrame = frame;
      finish();
    });
  }

  private loadP1LoFrames(): void {
    if (this.p1LoLoading) return;
    this.p1LoLoading = true;
    for (let i = 0; i < ROOM_P1_FRAME_COUNT; i++) {
      const nn = String(i).padStart(2, '0');
      resources.load(`art/room/room-p1-lo-${nn}/spriteFrame`, SpriteFrame, (err, frame) => {
        if (err || !frame) return;
        this.p1LoFrames[i] = frame;
        if (this.screen === 'room' && this.roomDef?.roomType === 'bedroom' && this.roomSupportsYaw) {
          this.applyRoomRotationFrame();
        }
      });
    }
  }

  private loadPackRoomFrames(type: string): void {
    if (this.packFrames.has(type) || this.packFramesLoading.has(type)) return;
    this.packFramesLoading.add(type);
    const frames: Array<SpriteFrame | null> = new Array(ROOM_P1_FRAME_COUNT).fill(null);
    this.packFrames.set(type, frames);
    for (let i = 0; i < ROOM_P1_FRAME_COUNT; i++) {
      const nn = String(i).padStart(2, '0');
      resources.load(`art/room/room-pack-${type}-${nn}/spriteFrame`, SpriteFrame, (err, frame) => {
        if (err || !frame) return;
        frames[i] = frame;
        if (this.screen === 'room' && this.roomDef?.roomType === type && this.roomSupportsYaw) {
          this.applyRoomRotationFrame();
        }
      });
    }
  }

  private roomFrameSpriteFor(room: RoomSortRoomDef, idx: number): SpriteFrame | null {
    if ((room.roomType ?? 'bedroom') === 'bedroom') {
      return this.p1LoFrames[idx] ?? this.p1LoFrames[Math.floor(ROOM_P1_FRAME_COUNT / 2)] ?? null;
    }
    const frames = this.packFrames.get(room.roomType ?? 'study');
    if (!frames) return null;
    if (frames[idx]) return frames[idx]!;
    for (let d = 1; d < ROOM_P1_FRAME_COUNT; d++) {
      if (idx - d >= 0 && frames[idx - d]) return frames[idx - d]!;
      if (idx + d < ROOM_P1_FRAME_COUNT && frames[idx + d]) return frames[idx + d]!;
    }
    return null;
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
    this.buildCircleIconButton(56, 154, 'back', () => this.showOverview());
    this.buildPlaque(`${house.name} · 总览`, `${doneCount} / ${rooms.length} 间已点亮 · 单层平层 1F`);
    this.buildFloorButton(664, 154);
    this.buildPill('总览模式', 24, 200, '#FF7A2F', '#E86A20', '#FFF9EF');
    this.buildPill(`整屋${allDone ? '已贯通' : '拼合中'} ${doneCount} / ${rooms.length}`, 720 - 24 - 138, 200, '#FFFCF5', '#E6D2B4', '#4A7160', 138);

    // house overview image (detailed Blender render) inside a clipped pan/zoom viewport
    this.overviewZoom = 1;
    this.overviewPanX = 0;
    this.overviewPanY = 0;
    this.overviewSpots = [];
    this.overviewSpotHits = [];
    const viewport = makeNode('OverviewViewport', this.screenLayer, OVERVIEW_VIEW.w, OVERVIEW_VIEW.h, OVERVIEW_VIEW.cx - 360, 640 - OVERVIEW_VIEW.cy);
    const vg = viewport.addComponent(Graphics);
    vg.fillColor = hexColor('#F7ECD9');
    vg.rect(-OVERVIEW_VIEW.w / 2, -OVERVIEW_VIEW.h / 2, OVERVIEW_VIEW.w, OVERVIEW_VIEW.h);
    vg.fill();
    const mask = viewport.addComponent(MaskComponent);
    mask.type = MaskComponent.Type.GRAPHICS_STENCIL;
    const world = makeNode('OverviewWorld', viewport, OVERVIEW_IMG_W, OVERVIEW_IMG_H, 0, 0);
    this.overviewWorld = world;
    const imgNode = makeNode('OverviewImage', world, OVERVIEW_IMG_W, OVERVIEW_IMG_H, 0, 0);
    const imgSprite = imgNode.addComponent(Sprite);
    imgSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    imgSprite.spriteFrame = this.overviewFrame;
    for (const r of rooms) {
      const status = this.statusOfRoom(r);
      const locked = status === 'locked';
      const spot = this.makeOverviewSpot(viewport, r, locked);
      this.overviewSpots.push({ room: r, node: spot, locked });
    }
    this.applyOverviewTransform();

    // bottom panel
    this.buildOverviewPanel(rooms, doneCount, allDone);
  }

  private makeOverviewSpot(parent: Node, room: RoomSortRoomDef, locked: boolean): Node {
    const spot = makeNode(`Spot_${room.id}`, parent, 96, 116, 0, 0);
    const g = spot.addComponent(Graphics);
    if (locked) {
      drawRoundRect(g, -36, -36 - 5, 72, 72, 36, '#D9C5AC');
      drawRoundRect(g, -36, -36, 72, 72, 36, '#FFF9EF', 238, '#CBB8A2', 255, 2.5);
      g.fillColor = hexColor('#8C7A6B');
      g.roundRect(-12, -12, 24, 19, 5);
      g.fill();
      g.lineWidth = 4;
      g.strokeColor = hexColor('#8C7A6B');
      g.circle(0, 8, 8);
      g.stroke();
      const wpx = room.title.length * 13 + 18;
      drawRoundRect(g, -wpx / 2, -68, wpx, 23, 11.5, '#FFF9EF', 235, '#D9C5AC', 255, 1.5);
      addLabel(spot, 'SpotLabel', room.title, 13, '#8C7A6B', wpx - 8, 18, 0, -57, { bold: true });
    } else {
      drawRoundRect(g, -36, -36 - 5, 72, 72, 36, '#C9A97A');
      drawRoundRect(g, -36, -36, 72, 72, 36, '#FFFCF5', 255, '#E6D2B4', 255, 3);
      g.lineWidth = 3.2;
      g.strokeColor = hexColor('#4A3020');
      g.circle(0, 0, 16);
      g.stroke();
      g.lineWidth = 2.2;
      g.strokeColor = hexColor('#4A3020');
      g.ellipse(0, 0, 16, 9.5);
      g.stroke();
      g.fillColor = hexColor('#FF7A2F');
      g.circle(0, 0, 6.4);
      g.fill();
      g.lineWidth = 1.8;
      g.strokeColor = hexColor('#C45512');
      g.circle(0, 0, 6.4);
      g.stroke();
      const wpx = room.title.length * 14 + 26;
      drawRoundRect(g, -wpx / 2, -68, wpx, 24, 12, '#FFFCF5', 245, '#E6D2B4', 255, 2);
      g.fillColor = this.isRoomDone(room.id) ? hexColor('#6DBE73') : hexColor('#FF7A2F');
      g.circle(-wpx / 2 + 12, -56, 4.2);
      g.fill();
      addLabel(spot, 'SpotLabel', room.title, 14, '#5A3B38', wpx - 10, 18, 4, -56, { bold: true });
    }
    return spot;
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
    const PANEL_CY = 1090;
    const panel = this.mk('OverviewPanel', this.screenLayer, 720, 380, 360, PANEL_CY);
    const g = panel.addComponent(Graphics);
    drawRoundRect(g, -360, -190 - 5, 720, 380, 34, '#C9A97A', 89);
    drawRoundRect(g, -360, -190, 720, 380, 34, '#FFF9EF', 255, '#EADBC4', 255, 3);
    g.fillColor = hexColor('#FFF9EF');
    g.rect(-360, -190, 720, 80);
    g.fill();

    addLabel(panel, 'OverviewTitle', '整屋总览', 25, '#4A3020', 112, 34, -236, 160, { bold: true, align: 'left' });
    const stateText = '已点亮 ' + doneCount + ' / ' + rooms.length + ' 间';
    const pillW = stateText.length * 14 + 26;
    drawRoundRect(g, -114, 147, pillW, 26, 13, '#EAF5EC', 255, '#B7DDBB', 255, 1.5);
    addLabel(panel, 'OverviewState', stateText, 14, '#3F7B4A', pillW - 8, 20, -114 + pillW / 2, 160, { bold: true });
    addLabel(panel, 'OverviewSize', '11.2 × 8.4m · 单层', 13.5, '#8C7A6B', 150, 22, 258, 160, { bold: true, align: 'right' });

    const card = makeNode('OverviewInfo', panel, 672, 106, 0, 87);
    const cg = card.addComponent(Graphics);
    drawRoundRect(cg, -336, -53, 672, 106, 24, '#FFF1D9', 255, '#F0C88D', 255, 2);
    drawRoundRect(cg, -334, 44, 668, 5, 2.5, '#FFFFFF', 75);
    addLabel(card, 'PuzzleLabel', '房屋拼合进度', 13, '#9A7B55', 170, 18, -230, 27, { bold: true, align: 'left' });
    addLabel(card, 'PuzzleCount', doneCount + ' / ' + rooms.length, 29, '#FF7A2F', 90, 34, -272, 1, { bold: true, align: 'left' });
    addLabel(card, 'PuzzleUnit', '间已点亮', 13, '#6B4C36', 72, 18, -185, -3, { bold: true, align: 'left' });
    for (let i = 0; i < rooms.length; i++) {
      drawRoundRect(cg, -312 + i * 30, -34, 24, 9, 4.5, this.isRoomDone(rooms[i]!.id) ? '#FF7A2F' : '#E7D2B2');
    }
    drawRoundRect(cg, -112, -32, 2, 62, 1, '#EAD0A4');
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i]!;
      const done = this.isRoomDone(r.id);
      const unlocked = this.roomUnlocked(r);
      const rt = r.roomType ?? 'bedroom';
      const sizeText = rt === 'bedroom' ? '4.6 × 4.2m' : rt === 'study' ? '3.2 × 3.4m' : rt === 'living' ? 'L 形大空间' : '3.2 × 4.0m';
      const state: 'done' | 'current' | 'locked' = done ? 'done' : unlocked ? 'current' : 'locked';
      const note = done ? '已点亮' : unlocked ? (rt === 'storage' ? '终极挑战' : '可整理') : rt === 'storage' ? '终极挑战' : '待解锁';
      const col = i % 2;
      const row = Math.floor(i / 2);
      const chip = makeNode('RoomChip_' + i, card, 198, 42, 4 + col * 210, 21 - row * 48);
      const chg = chip.addComponent(Graphics);
      const border = state === 'done' ? '#CFE6D2' : state === 'current' ? '#F0B58A' : '#E5D2BB';
      const fill = state === 'locked' ? '#FBF4E9' : '#FFFCF5';
      drawRoundRect(chg, -99, -21, 198, 42, 13, fill, 255, border, 255, 1.6);
      const dot = state === 'done' ? '#6DBE73' : state === 'current' ? '#FF7A2F' : '#C9B6A2';
      chg.fillColor = hexColor(dot, state === 'locked' ? 170 : 255);
      chg.circle(-84, 2, 4.6);
      chg.fill();
      addLabel(chip, 'ChipName_' + i, r.title, 14, state === 'locked' ? '#7B6553' : '#4A3020', 110, 18, 6, 9, { bold: true, align: 'left' });
      addLabel(chip, 'ChipSub_' + i, sizeText + ' · ' + note, 10.5, state === 'locked' ? '#9A8775' : '#8C7A6B', 172, 15, 6, -10, { bold: true, align: 'left', shrink: true });
    }

    const target = this.nextOpenRoom();
    const primaryText = allDone ? '下一屋 · 薄荷小屋' : target ? '继续整理 · ' + target.title : '查看整屋';
    this.buildActionButton(panel, 360, PANEL_CY, 'OverviewReplay', '回顾', -256, -14, 160, 72, false, () => {
      this.sfx.play('button', 0.7);
      this.showToast('已回到总览，点击房间眼睛图标可进入任意已点亮房间');
    }, 21);
    this.buildActionButton(panel, 360, PANEL_CY, 'OverviewPrimary', primaryText, 88, -14, 496, 72, true, () => {
      this.sfx.play('button', 0.7);
      if (allDone) {
        this.showToast('薄荷小屋将在后续版本开放');
      } else if (target) {
        this.openRoomFromOverview(target);
      }
    }, 23);
    addLabel(panel, 'OverviewHintText', '拖动平移 · 双指缩放查看整屋', 12.5, '#9A8775', 640, 18, 0, -120, { bold: true });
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
    this.itemFrontRoots.clear();
    this.itemSlotIndices.clear();
    this.frontItemMasksBuiltKey = -1;
    this.itemPositions.clear();
    this.roomYaw = 0;
    this.roomYawTarget = 0;
    this.roomYawFrameIndex = 12;
    this.roomZoom = 1;
    this.roomPanX = 0;
    this.roomPanY = 0;
    this.roomSupportsYaw = room.kind === 'sort';
    const isBedroom = (room.roomType ?? 'bedroom') === 'bedroom';
    this.roomYawStep = ROOM_P1_YAW_STEP;
    this.roomFrameCount = ROOM_P1_FRAME_COUNT;
    this.roomSlotFrameMultiplier = 1;
    this.roomYawFrameIndex = Math.floor(this.roomFrameCount / 2);
    if (!isBedroom) this.loadPackRoomFrames(room.roomType ?? 'study');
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
    this.buildCircleIconButton(56, 154, 'back', () => {
      this.sfx.play('button', 0.6);
      this.showOverview();
    });
    this.buildPlaque(`第 ${room.index + 1} 间 · ${room.title}`, `${house.name} · ${doneCount} / ${this.houseRooms().length} 已点亮`);
    this.buildFloorButton(664, 154, 'map', () => {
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
    const plaque = this.mk('Plaque', this.screenLayer, 460, 74, 360, 154);
    const g = plaque.addComponent(Graphics);
    drawRoundRect(g, -230, -37 - 6, 460, 74, 24, '#2B211A', 34);
    drawRoundRect(g, -230, -37 - 4, 460, 74, 24, '#C9A97A');
    drawRoundRect(g, -230, -37, 460, 74, 24, '#FFFCF5', 255, '#E6D2B4', 255, 2.5);
    drawRoundRect(g, -208, 20, 416, 4, 2, '#FFFFFF', 220);
    addLabel(plaque, 'PlaqueTitle', title, 26, PALETTE.ink, 430, 32, 0, 7, { bold: true, shrink: true });
    addLabel(plaque, 'PlaqueSub', subtitle, 13.5, '#8C7A6B', 430, 18, 0, -17, { bold: true, shrink: true });
  }

  private buildCircleIconButton(cx: number, cy: number, kind: 'back' | 'map' | 'floor', onTap: () => void): void {
    const node = this.mk(`Circle_${kind}`, this.screenLayer, 72, 72, cx, cy);
    const g = node.addComponent(Graphics);
    drawRoundRect(g, -36, -36 - 4, 72, 72, 36, '#D9B98A');
    drawRoundRect(g, -36, -36, 72, 72, 36, '#FFFCF5', 255, '#E6D2B4', 255, 2.5);
    if (kind === 'back') {
      g.lineWidth = 5;
      g.strokeColor = hexColor('#6B4C36');
      g.moveTo(6, 11);
      g.lineTo(-5, 0);
      g.lineTo(6, -11);
      g.stroke();
    } else if (kind === 'map') {
      const cells = [[-15, 5], [2, 5], [-15, -12], [2, -12]];
      cells.forEach(([dx, dy], i) => drawRoundRect(g, dx, dy, 12, 12, 4, i === 2 ? '#FF7A2F' : i === 3 ? '#D9C7AD' : '#6DBE73'));
      addLabel(node, 'MapLabel', '总览', 11, '#6B4C36', 64, 16, 0, -26, { bold: true });
    } else if (kind === 'floor') {
      addLabel(node, 'FloorTxt', '1F', 22, '#C45512', 62, 26, 0, 7, { bold: true });
      addLabel(node, 'FloorSub', '单层', 11, '#6B4C36', 62, 15, 0, -17, { bold: true });
    }
    this.addTap(cx, cy, 88, 88, onTap);
  }

  private buildFloorButton(cx: number, cy: number, kind: 'floor' | 'map' = 'floor', onTap?: () => void): void {
    if (kind === 'map' && onTap) {
      this.buildCircleIconButton(cx, cy, 'map', onTap);
      return;
    }
    const node = this.mk('FloorBtn', this.screenLayer, 72, 72, cx, cy);
    const g = node.addComponent(Graphics);
    drawRoundRect(g, -36, -36 - 4, 72, 72, 36, '#D9B98A');
    drawRoundRect(g, -36, -36, 72, 72, 36, '#FFFCF5', 255, '#E6D2B4', 255, 2.5);
    addLabel(node, 'FloorTxt', '1F', 24, '#C45512', 66, 28, 0, 8, { bold: true });
    addLabel(node, 'FloorSub', '单层', 12, '#6B4C36', 66, 16, 0, -17, { bold: true });
  }

  private buildRoomScene(room: RoomSortRoomDef): void {
    const scene = makeNode('RoomScene', this.screenLayer, DESIGN_W, DESIGN_H, this.roomPanX, ROOM_BASE_POS_Y + this.roomPanY);
    this.roomScene = scene;
    const bgA = this.mk('RoomBgA', scene, 672, 760, 360, 660);
    const spA = bgA.addComponent(Sprite);
    spA.sizeMode = Sprite.SizeMode.CUSTOM;
    this.roomBgSpriteA = spA;
    const bgB = this.mk('RoomBgB', scene, 672, 760, 360, 660);
    const spB = bgB.addComponent(Sprite);
    spB.sizeMode = Sprite.SizeMode.CUSTOM;
    this.roomBgSpriteB = spB;
    const opB = bgB.addComponent(UIOpacity);
    opB.opacity = 0;
    this.roomBgOpacityB = opB;
    this.itemsLayer = this.mk('RoomItems', scene, DESIGN_W, DESIGN_H, 360, 640);
    const frontA = this.buildRoomFrontLayer(scene, 'RoomFrontA');
    const frontB = this.buildRoomFrontLayer(scene, 'RoomFrontB');
    this.roomFrontMaskA = frontA.node;
    this.roomFrontGraphicsA = frontA.g;
    this.roomFrontSpriteA = frontA.sprite;
    this.roomFrontOpacityA = frontA.op;
    this.roomFrontMaskB = frontB.node;
    this.roomFrontGraphicsB = frontB.g;
    this.roomFrontSpriteB = frontB.sprite;
    this.roomFrontOpacityB = frontB.op;
    this.roomFrontBuiltA = -1;
    this.roomFrontBuiltB = -1;
    frontB.node.active = false;
    this.frontItemsLayer = makeNode('RoomFrontItems', scene, DESIGN_W, DESIGN_H, 0, 0);
    this.frontItemMasksBuiltKey = -1;
    this.applyRoomTransform();
    this.applyRoomRotationFrame();
  }

  /** Foreground occluder layer: redraws the current room frame clipped by furniture-in-front
   *  polygons above the item layer so overlapping items are hidden (never X-ray). */
  private buildRoomFrontLayer(
    scene: Node,
    name: string,
  ): { node: Node; g: Graphics; sprite: Sprite; op: UIOpacity } {
    const maskNode = this.mk(name, scene, ROOM_FRAME_W, ROOM_FRAME_H, 360, 660);
    const g = maskNode.addComponent(Graphics);
    g.lineWidth = 1;
    g.fillColor = hexColor('#FFFFFF', 255);
    const mask = maskNode.addComponent(MaskComponent);
    mask.type = MaskComponent.Type.GRAPHICS_STENCIL;
    const spriteNode = makeNode(`${name}Sprite`, maskNode, ROOM_FRAME_W, ROOM_FRAME_H, 0, 0);
    const sprite = spriteNode.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    const op = spriteNode.addComponent(UIOpacity);
    op.opacity = 255;
    return { node: maskNode, g, sprite, op };
  }

  private roomSlotFramesFor(room: RoomSortRoomDef): PackSlotFrame[] {
    const type = room.roomType ?? 'bedroom';
    if (type === 'bedroom') return ROOM_P1_FRAMES as unknown as PackSlotFrame[];
    return (ROOM_PACK_SLOT_FRAMES[type] as unknown as PackSlotFrame[] | undefined) ?? (ROOM_P1_FRAMES as unknown as PackSlotFrame[]);
  }

  private roomOccluderSlots(room: RoomSortRoomDef, frameIndex: number): Array<Array<Float32Array>> | null {
    const type = room.roomType ?? 'bedroom';
    if (type === 'bedroom') {
      const frames = roomP1Occluders();
      return frames[Math.max(0, Math.min(frames.length - 1, frameIndex))] ?? null;
    }
    const frames = roomPackOccluders(type);
    if (!frames) return null;
    return frames[Math.max(0, Math.min(frames.length - 1, frameIndex))] ?? null;
  }

  private flattenOccluderSlots(slots: Array<Array<Float32Array>> | null): Array<Float32Array> {
    const out: Array<Float32Array> = [];
    if (!slots) return out;
    for (const polys of slots) {
      for (const poly of polys) out.push(poly);
    }
    return out;
  }

  private roomOccluderPolys(room: RoomSortRoomDef, frameIndex: number): Array<Float32Array> | null {
    const slots = this.roomOccluderSlots(room, frameIndex);
    if (!slots) return null;
    return this.flattenOccluderSlots(slots);
  }

  private roomSlotOccluderPolys(room: RoomSortRoomDef, frameIndex: number, slotIndex: number): Array<Float32Array> {
    const slots = this.roomOccluderSlots(room, frameIndex);
    return slots?.[slotIndex] ?? [];
  }

  private syncFrontItemMasks(def: RoomSortRoomDef, i0: number, i1: number, t: number): void {
    const cross = i1 !== i0 && t > 0.002;
    const builtKey = cross ? i0 * 100 + i1 : i0 * 100 + 99;
    if (this.frontItemMasksBuiltKey === builtKey) return;
    this.frontItemMasksBuiltKey = builtKey;
    for (const [itemId, entry] of this.itemFrontRoots) {
      const slotIndex = this.itemSlotIndices.get(itemId) ?? 0;
      const groups: Array<Array<Float32Array>> = [];
      const p0 = this.roomSlotOccluderPolys(def, i0, slotIndex);
      if (p0.length > 0) groups.push(p0);
      if (cross) {
        const p1 = this.roomSlotOccluderPolys(def, i1, slotIndex);
        if (p1.length > 0) groups.push(p1);
      }
      if (groups.length > 0) {
        entry.mask.enabled = true;
        this.drawRoomFrontMask(entry.g, groups);
      } else {
        entry.mask.enabled = false;
        entry.g.clear();
      }
    }
  }

  private drawRoomFrontMask(g: Graphics, groups: Array<Array<Float32Array>>): void {
    g.clear();
    const ox = ROOM_FRAME_W / 2;
    const oy = ROOM_FRAME_H / 2;
    for (const polys of groups) {
      for (const poly of polys) {
        const n = poly.length / 2;
        if (n < 3) continue;
        g.moveTo(poly[0]! - ox, oy - poly[1]!);
        for (let i = 1; i < n; i++) g.lineTo(poly[i * 2]! - ox, oy - poly[i * 2 + 1]!);
        g.close();
        g.fill();
      }
    }
  }

  private syncRoomFront(def: RoomSortRoomDef, i0: number, i1: number, t: number): void {
    const frame0 = this.roomFrameSpriteFor(def, i0);
    const frame1 = i1 !== i0 ? this.roomFrameSpriteFor(def, i1) : null;
    const polys0 = this.roomOccluderPolys(def, i0);
    const polys1 = i1 !== i0 ? this.roomOccluderPolys(def, i1) : null;
    const cross = i1 !== i0 && t > 0.002 && Boolean(frame1 && polys1);
    const showA = Boolean(frame0 && polys0 && (!cross || polys1));
    // During A/B crossfade both foreground overlays use the UNION of the two frames' occluder
    // masks, and redraw img0 opaque + img1 at opacity t. That reproduces the exact background
    // composite ((1-t)*img0 + t*img1) above items everywhere either frame has foreground
    // furniture, so items behind the lamp/shelf can never bleed through at partial opacity
    // (the old (1-t)/t split left a 25% ghost in overlapping occluder regions).
    const maskGroups = cross ? [polys0!, polys1!] : [polys0 ?? []];
    const builtKey = cross ? i0 * 100 + i1 : i0 * 100 + 99;
    if (this.roomFrontMaskA && this.roomFrontSpriteA && this.roomFrontGraphicsA && this.roomFrontOpacityA) {
      this.roomFrontMaskA.active = showA;
      if (showA) {
        this.roomFrontSpriteA.spriteFrame = frame0;
        if (this.roomFrontBuiltA !== builtKey) {
          this.drawRoomFrontMask(this.roomFrontGraphicsA, maskGroups);
          this.roomFrontBuiltA = builtKey;
        }
        this.roomFrontOpacityA.opacity = 255;
      } else {
        this.roomFrontBuiltA = -1;
      }
    }
    if (this.roomFrontMaskB && this.roomFrontSpriteB && this.roomFrontGraphicsB && this.roomFrontOpacityB) {
      this.roomFrontMaskB.active = cross;
      if (cross) {
        this.roomFrontSpriteB.spriteFrame = frame1;
        if (this.roomFrontBuiltB !== builtKey) {
          this.drawRoomFrontMask(this.roomFrontGraphicsB, maskGroups);
          this.roomFrontBuiltB = builtKey;
        }
        this.roomFrontOpacityB.opacity = Math.round(t * 255);
      } else {
        this.roomFrontOpacityB.opacity = 0;
        this.roomFrontBuiltB = -1;
      }
    }
  }

  private computeItemPositions(room: RoomSortRoomDef, frameIndex: number): void {
    const frames = this.roomSlotFramesFor(room);
    const frame = frames[Math.max(0, Math.min(frames.length - 1, frameIndex))] ?? frames[Math.floor(frames.length / 2)];
    const baseSlots = frame?.slots ?? [];
    const fallbackSlot = { host: 'desk', x: 360, surfaceY: 640, size: 52 };
    room.items.forEach((item, index) => {
      const slot = baseSlots[item.slot ?? index % Math.max(1, baseSlots.length)] ?? fallbackSlot;
      const bf = ROOM_P1_ITEM_BOTTOM_FRAC[item.sprite] ?? 0.27;
      const size = slot.size < 40 ? 44 : 56;
      const x = slot.x + (item.dx ?? 0);
      const y = slot.surfaceY - slot.size * bf + (item.dy ?? 0);
      this.itemPositions.set(item.id, { x, y, size });
    });
  }

  private applyRoomRotationFrame(): void {
    const def = this.roomDef;
    if (!def || !this.roomBgSpriteA || !this.roomBgSpriteB) return;
    if (!this.roomSupportsYaw) return;
    const min = ROOM_P1_YAW_MIN;
    const step = this.roomYawStep;
    const count = this.roomFrameCount;
    const raw = Math.max(0, Math.min(count - 1, (this.roomYaw - min) / step));
    const i0 = Math.floor(raw);
    const i1 = Math.min(count - 1, i0 + 1);
    const t = raw - i0;
    const frame0 = this.roomFrameSpriteFor(def, i0);
    const frame1 = this.roomFrameSpriteFor(def, i1);
    this.roomBgSpriteA.spriteFrame = frame0;
    if (this.roomBgSpriteB && this.roomBgOpacityB) {
      if (i1 !== i0 && t > 0.002 && frame1) {
        this.roomBgSpriteB.spriteFrame = frame1;
        this.roomBgSpriteB.node.active = true;
        this.roomBgOpacityB.opacity = Math.round(t * 255);
      } else {
        this.roomBgSpriteB.node.active = false;
        this.roomBgOpacityB.opacity = 0;
      }
    }
    // Items interpolate between the two adjacent 2.5-degree slot frames of THIS room type.
    const slotFrames = this.roomSlotFramesFor(def);
    const p1Raw = (this.roomYaw - min) / ROOM_P1_YAW_STEP;
    const p1Max = slotFrames.length - 1;
    const j0 = Math.max(0, Math.min(p1Max, Math.floor(p1Raw)));
    const j1 = Math.max(0, Math.min(p1Max, j0 + 1));
    const tj = p1Raw - Math.floor(p1Raw);
    this.computeItemPositionsInterpolated(def, j0, j1, tj);
    for (const item of def.items) {
      const node = this.itemNodes.get(item.id);
      const pos = this.itemPositions.get(item.id);
      if (node && node.isValid && pos) {
        if (this.itemFrontRoots.has(item.id)) node.setPosition(pos.x - 360, 660 - pos.y, 0);
        else node.setPosition(pos.x - 360, 640 - pos.y, 0);
      }
    }
    if (this.hintRing && this.hintRing.isValid && this.hintItemId) {
      const pos = this.itemPositions.get(this.hintItemId);
      if (pos) {
        this.hintRing.setPosition(pos.x - 360, 640 - pos.y, 0);
      }
    }
    this.syncRoomFront(def, i0, i1, t);
    this.syncFrontItemMasks(def, i0, i1, t);
  }

  private computeItemPositionsInterpolated(room: RoomSortRoomDef, j0: number, j1: number, t: number): void {
    const frames = this.roomSlotFramesFor(room);
    const f0 = frames[j0] ?? frames[Math.floor(frames.length / 2)];
    const f1 = frames[j1] ?? f0;
    const slots0 = f0?.slots ?? [];
    const slots1 = f1?.slots ?? slots0;
    const fallbackSlot = { host: 'desk', x: 360, surfaceY: 640, size: 52 };
    room.items.forEach((item, index) => {
      const si = item.slot ?? index % Math.max(1, slots0.length);
      const s0 = slots0[si] ?? fallbackSlot;
      const s1 = slots1[si] ?? s0;
      const bf = ROOM_P1_ITEM_BOTTOM_FRAC[item.sprite] ?? 0.27;
      const size = s0.size < 40 ? 44 : 56;
      const x0 = s0.x;
      const y0 = s0.surfaceY - s0.size * bf;
      const x1 = s1.x;
      const y1 = s1.surfaceY - s1.size * bf;
      const x = x0 + (x1 - x0) * t + (item.dx ?? 0);
      const y = y0 + (y1 - y0) * t + (item.dy ?? 0);
      this.itemPositions.set(item.id, { x, y, size });
    });
  }

  private refreshRoomView(rebuildItems: boolean): void {
    if (!this.roomDef || !this.state) return;
    if (rebuildItems) this.rebuildItemNodes();
    this.renderRoomHud();
    this.updateHintRing();
  }

  private buildItemVisual(node: Node, item: RoomSortItem, pos: ItemPos): void {
    const g = node.addComponent(Graphics);
    drawSoftEllipse(g, 0, -pos.size * 0.36, pos.size * 0.40, pos.size * 0.14, '#2B211A', 36);
    drawSoftEllipse(g, 0, -pos.size * 0.30, pos.size * 0.38, pos.size * 0.13, '#FFFCF5', 105);
    this.addItemIcon(node, item.sprite, pos.size, 360, 640);
    const iconNode = node.getChildByName(`Icon_${item.sprite}`);
    if (iconNode) iconNode.setPosition(0, 0, 0);
  }

  private rebuildItemNodes(): void {
    const layer = this.itemsLayer;
    const frontLayer = this.frontItemsLayer;
    const def = this.roomDef;
    const state = this.state;
    if (!layer || !def || !state) return;
    // remove old nodes (keep hint ring separately on roomScene)
    for (const entry of this.itemFrontRoots.values()) {
      if (entry.root.isValid) entry.root.destroy();
    }
    this.itemFrontRoots.clear();
    for (const node of this.itemNodes.values()) {
      if (node.isValid) node.destroy();
    }
    this.itemNodes.clear();
    this.itemSlotIndices.clear();
    this.frontItemMasksBuiltKey = -1;
    const slotFrames = this.roomSlotFramesFor(def);
    const baseSlots = slotFrames[Math.floor(slotFrames.length / 2)]?.slots ?? [];
    const remaining = new Set(state.remaining);
    def.items.forEach((item, index) => {
      if (!remaining.has(item.id)) return;
      const pos = this.itemPositions.get(item.id);
      if (!pos) return;
      const si = item.slot ?? index % Math.max(1, baseSlots.length);
      const host = baseSlots[si]?.host ?? 'wardrobe';
      this.itemSlotIndices.set(item.id, si);
      if (host !== 'wardrobe' && frontLayer) {
        // Front-host items sit above the global back-item foreground mask, and are clipped
        // only by their OWN per-slot inverted stencil (e.g. the cup stays visible on the side
        // table while the table still hides shelf items behind it).
        const root = this.mk(`ItemMask_${item.id}`, frontLayer, ROOM_FRAME_W, ROOM_FRAME_H, 360, 660);
        const g = root.addComponent(Graphics);
        g.lineWidth = 1;
        g.fillColor = hexColor('#FFFFFF', 255);
        const mask = root.addComponent(MaskComponent);
        mask.type = MaskComponent.Type.GRAPHICS_STENCIL;
        mask.inverted = true;
        const visual = makeNode(`Item_${item.id}`, root, pos.size + 24, pos.size + 24, pos.x - 360, 660 - pos.y);
        this.buildItemVisual(visual, item, pos);
        this.itemNodes.set(item.id, visual);
        this.itemFrontRoots.set(item.id, { root, g, mask, visual });
      } else {
        const node = this.mk(`Item_${item.id}`, layer, pos.size + 24, pos.size + 24, pos.x, pos.y);
        this.buildItemVisual(node, item, pos);
        this.itemNodes.set(item.id, node);
      }
    });
    this.applyRoomRotationFrame();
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
      const cx = lane === 0 ? 155 : 435;
      const card = this.mk(`BoxCard_${lane}`, parent, 270, 96, cx, 252);
      const g = card.addComponent(Graphics);
      const slot = state.active[lane];
      drawRoundRect(g, -135, -48 - 4, 270, 96, 22, '#C9A97A');
      if (slot) {
        const cat = this.categoryOf(def, slot.cat);
        const color = cat?.color ?? '#F6C2A8';
        drawRoundRect(g, -135, -48, 270, 96, 22, '#FFFCF5', 255, '#E6D2B4', 255, 2.4);
        drawRoundRect(g, -125, -32, 64, 64, 17, color, 255, '#785436', 42, 2);
        const sample = cat?.sample ?? 'snack';
        const icon = this.addItemIcon(card, sample, 46, 360, 640);
        icon.setPosition(-93, 0, 0);
        addLabel(card, 'BoxName', `${cat?.name ?? ''}箱`, 22, '#4A3020', 84, 28, -6, 23, { bold: true, align: 'left' });
        addLabel(card, 'BoxCount', `${slot.count} / ${slot.target}`, 22, '#FF7A2F', 56, 28, 103, 23, { bold: true, align: 'right' });
        const sub = def.items
          .filter((it) => it.cat === slot.cat)
          .slice(0, 4)
          .map((it) => this.itemName(it.sprite))
          .join(' ');
        addLabel(card, 'BoxSub', sub, 11.5, '#8C7A6B', 162, 16, 36, 7, { bold: true, shrink: true, align: 'left' });
        const ratio = Math.max(0, Math.min(1, slot.count / Math.max(1, slot.target)));
        drawRoundRect(g, -49, -9, 168, 9, 4.5, '#F0E2CC');
        if (ratio > 0) drawRoundRect(g, -49, -9, 168 * ratio, 9, 4.5, lane === 0 ? '#F08A5C' : '#5FB59E');
        addLabel(card, 'BoxHint', `再放 ${slot.target - slot.count} 件装满`, 11.5, '#8C7A6B', 168, 16, 35, -27, {
          bold: true,
          align: 'left',
        });
      } else {
        drawRoundRect(g, -135, -48, 270, 96, 22, '#F4EADF', 255, '#DCC8B4', 255, 2.4);
        addLabel(card, 'BoxSealed', '本列已封箱', 22, '#8C7A6B', 230, 28, 0, 10, { bold: true });
        addLabel(card, 'BoxSealedSub', '等待新的箱子队列', 12, '#A39280', 230, 16, 0, -16, { bold: true });
      }
    }
    // queue card
    const q = this.mk('QueueCard', parent, 120, 96, 640, 252);
    const qg = q.addComponent(Graphics);
    drawRoundRect(qg, -60, -48, 120, 96, 18, '#FFFCF5', 225, '#D0B28C', 255, 2);
    addLabel(q, 'QueueTitle', '下一箱', 12, '#8C7A6B', 100, 16, 0, 33, { bold: true });
    const upcoming: Array<{ lane: number; box: { cat: string; target: number } }> = [];
    for (const lane of [0, 1] as const) {
      const laneDef = def.lanes[lane];
      for (let i = state.queuePos[lane] ?? 0; i < laneDef.boxes.length && upcoming.length < 2; i++) {
        upcoming.push({ lane, box: laneDef.boxes[i]! });
      }
    }
    if (upcoming.length === 0) {
      addLabel(q, 'QueueEmpty', '暂无', 15, '#B9A58F', 100, 22, 0, 2, { bold: true });
    } else {
      upcoming.forEach((entry, i) => {
        const y = 9 - i * 30;
        const color = this.categoryColor(def, entry.box.cat);
        drawRoundRect(qg, -50, y - 13, 30, 26, 9, color, 255, '#785436', 36, 1.4);
        const sample = this.categoryOf(def, entry.box.cat)?.sample ?? 'snack';
        const ic = this.addItemIcon(q, sample, 24, 360, 640);
        ic.setPosition(-35, y, 0);
        addLabel(q, `QueueItem_${i}`, `${this.categoryName(def, entry.box.cat)}×${entry.box.target}`, 11.5, '#6B4C36', 64, 18, 18, y, { bold: true });
      });
    }
  }

  private traySlotLayout(capacity: number): { w: number; gap: number; startX: number } {
    if (capacity <= 5) return { w: 100, gap: 10, startX: 90 };
    const gap = 7;
    const w = Math.min(76, Math.floor((640 - (capacity - 1) * gap) / capacity));
    const total = capacity * w + (capacity - 1) * gap;
    return { w, gap, startX: (DESIGN_W - total) / 2 };
  }

  private traySlotCenter(index: number, capacity: number): { x: number; y: number } {
    const lay = this.traySlotLayout(capacity);
    return { x: lay.startX + lay.w / 2 + index * (lay.w + lay.gap), y: 1032 };
  }

  private boxCardCenter(lane: number): { x: number; y: number } {
    return { x: lane === 0 ? 155 : 435, y: 252 };
  }

  private renderBottomPanel(parent: Node, def: RoomSortRoomDef, state: RoomSortState): void {
    const PANEL_CY = 1111;
    const panel = this.mk('BottomPanel', parent, 720, 338, 360, PANEL_CY);
    const g = panel.addComponent(Graphics);
    drawRoundRect(g, -360, -169 - 5, 720, 338, 30, '#C9A97A', 89);
    drawRoundRect(g, -360, -169, 720, 338, 30, '#FFF9EF', 255, '#EADBC4', 255, 3);
    g.fillColor = hexColor('#FFF9EF');
    g.rect(-360, -169, 720, 70);
    g.fill();

    const total = def.items.length;
    const placed = total - state.remaining.length - state.tray.length;
    const cap = state.trayCapacity;
    const warn = state.status === 'playing' && state.tray.length === cap - 1;
    addLabel(panel, 'TrayTitle', '暂存托盘', 21, '#4A3020', 112, 28, -236, 143, { bold: true, align: 'left' });
    const countText = warn ? `${state.tray.length} / ${cap} · 只剩 1 格` : `${state.tray.length} / ${cap}`;
    const pillW = countText.length * 13.5 + 24;
    drawRoundRect(g, -168, 130, pillW, 26, 13, warn ? '#FFE4D3' : '#FFEBD6', 255, warn ? '#F0A37A' : '#F3C99E', 255, 1.5);
    addLabel(panel, 'TrayCount', countText, 14, warn ? '#B94812' : '#C45512', pillW - 8, 20, -168 + pillW / 2, 143, { bold: true });
    addLabel(panel, 'PackedLabel', '已整理', 14.5, '#8C7A6B', 66, 22, 150, 143, { bold: true, align: 'right' });
    drawRoundRect(g, 195, 139, 72, 8, 4, '#E5D7C6');
    if (placed > 0) drawRoundRect(g, 195, 139, Math.max(8, (72 * placed) / total), 8, 4, '#7FB99B');
    addLabel(panel, 'PackedNum', `${placed} / ${total}`, 15, '#4A7160', 60, 22, 300, 143, { bold: true, align: 'right' });

    const lay = this.traySlotLayout(cap);
    const slotH = 88;
    for (let i = 0; i < cap; i++) {
      const c = this.traySlotCenter(i, cap);
      const slot = makeNode(`TraySlot_${i}`, panel, lay.w, slotH, c.x - 360, PANEL_CY - c.y);
      const sg = slot.addComponent(Graphics);
      const isWarnSlot = warn && i === state.tray.length;
      drawRoundRect(sg, -lay.w / 2, -slotH / 2, lay.w, slotH, 16, isWarnSlot ? '#FFF1E7' : state.tray[i] ? '#FFFDF8' : '#F6ECDF', 255, isWarnSlot ? '#F08A55' : state.tray[i] ? '#D9C2A7' : '#DCC8B4', 255, isWarnSlot ? 3 : 2);
      if (!isWarnSlot) {
        sg.lineWidth = 1.4;
        sg.strokeColor = hexColor('#E2D0BD');
        sg.roundRect(-lay.w / 2 + 5, -slotH / 2 + 5, lay.w - 10, slotH - 10, 12);
        sg.stroke();
      }
      const id = state.tray[i];
      if (id) {
        const item = def.items.find((it) => it.id === id);
        const iconSize = lay.w <= 90 ? 46 : 62;
        const icon = this.addItemIcon(slot, item?.sprite ?? 'snack', iconSize, 360, 640);
        icon.setPosition(0, 5, 0);
        const cat = this.categoryOf(def, item?.cat ?? '');
        const tagW = Math.min(lay.w - 4, 70);
        drawRoundRect(sg, -tagW / 2, -slotH / 2 - 5, tagW, 18, 9, cat?.color ?? '#FFE1A3', 255, '#6E4C30', 56, 1.1);
        addLabel(slot, 'TrayCat', `${cat?.name ?? ''}·等箱`, 11, '#5B4435', tagW - 4, 15, 0, -slotH / 2 + 4, { bold: true, shrink: true });
      } else if (isWarnSlot) {
        sg.fillColor = hexColor('#FF7A2F');
        sg.circle(0, 0, 14);
        sg.fill();
        addLabel(slot, 'WarnMark', '!', 19, '#FFF9EF', 24, 24, 0, 0, { bold: true });
      } else {
        sg.fillColor = hexColor('#EFE1D0');
        sg.circle(0, 0, 13);
        sg.fill();
        addLabel(slot, 'Plus', '+', 19, '#C3AE97', 24, 24, 0, 0, { bold: true });
      }
    }
    const note = warn
      ? '托盘只剩 1 格！再放错 1 件就会失败'
      : `托盘满 ${cap} 件且无法归位：看视频 +2 格，不看直接失败`;
    addLabel(panel, 'TrayNote', note, 12.5, warn ? '#B94812' : '#8C7A6B', 640, 20, 0, 19, { bold: true, shrink: true });

    const undoEnabled = state.status === 'playing' && state.history.length > 0;
    this.buildActionButton(panel, 360, PANEL_CY, 'UndoBtn', '撤销', -210, -27, 168, 64, false, () => this.onUndoTap(), 22, undoEnabled);
    this.buildActionButton(panel, 360, PANEL_CY, 'RestartBtn', '重开', -28, -27, 168, 64, false, () => this.onRestartTap(), 22, true);
    this.buildActionButton(panel, 360, PANEL_CY, 'HintBtn', '提示', 182, -27, 224, 64, true, () => this.onHintTap(), 22, state.status === 'playing');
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
      const rad = Math.min(28, h / 2);
      drawRoundRect(g, -w / 2, -h / 2 - 4, w, h, rad, enabled ? '#C45512' : '#D3C1A9');
      drawRoundRect(g, -w / 2, -h / 2, w, h, rad, enabled ? '#FF7A2F' : '#EDE2D2', 255, enabled ? '#E86A20' : '#D9C7AD', 255, 2.5);
      addLabel(node, `${name}Label`, text, fontSize, enabled ? '#FFF9EF' : '#B6A590', w - 24, 32, 0, 0, { bold: true, shrink: true });
    } else {
      const rad = Math.min(28, h / 2);
      drawRoundRect(g, -w / 2, -h / 2 - 4, w, h, rad, enabled ? '#D9B98A' : '#E3D2BC');
      drawRoundRect(g, -w / 2, -h / 2, w, h, rad, enabled ? '#FFFCF5' : '#FBF4EA', 255, enabled ? '#E6D2B4' : '#EADBC4', 255, 2.5);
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
    const scale = ROOM_BASE_SCALE * this.roomZoom;
    const preLocalX = (stageX - 360 - this.roomPanX) / scale;
    const preLocalY = (640 - stageY - (ROOM_BASE_POS_Y + this.roomPanY)) / scale;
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
    if (room.kind !== 'sort') return;
    // First room tutorial: gently highlight the first item that matches an active box.
    if (room.index !== 0) {
      this.showToast('拖动房间旋转 · 双指缩放查看房间', 1.8);
      return;
    }
    const def = this.roomDef;
    const state = this.state;
    if (!def || !state) return;
    const first = def.items.find((it) => it.cat === state.active[0]?.cat && state.remaining.includes(it.id));
    if (first) {
      this.hintItemId = first.id;
      this.updateHintRing();
      this.showToast('点发光物品入箱 · 拖动房间旋转 / 双指缩放', 2.4);
    }
  }

  // ------------------------------------------------------------------ modals

  private clearModal(): void {
    this.modal = 'none';
    this.modalRegions = [];
    this.clearNode(this.modalLayer);
  }

  private buildModalBase(name: string, w: number, h: number): Node {
    if (this.toastNode && this.toastNode.isValid) this.toastNode.destroy();
    this.toastNode = null;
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
    const allDone = this.houseRooms().every((r) => this.isRoomDone(r.id));
    const next = allDone ? null : this.nextOpenRoom();
    if (!allDone && next) {
      this.buildModalButton(card, 'CompleteNext', `继续下一间 · ${next.title}`, 0, -60, 470, 88, true, () => {
        this.sfx.play('button', 0.7);
        this.clearModal();
        this.openRoomFromOverview(next);
      }, 25);
      this.buildModalButton(card, 'CompleteViewHouse', '查看整屋进度', 0, -146, 420, 62, false, () => {
        this.sfx.play('button', 0.7);
        this.clearModal();
        this.showOverview();
      }, 20);
    } else {
      this.buildModalButton(card, 'CompleteViewHouse', '查看整屋进度', 0, -60, 470, 88, true, () => {
        this.sfx.play('button', 0.7);
        this.clearModal();
        this.showOverview();
      }, 26);
      this.buildModalButton(card, 'CompleteNext', '下一屋 · 薄荷小屋', 0, -146, 420, 62, false, () => {
        this.sfx.play('button', 0.7);
        this.clearModal();
        this.showOverview();
      }, 20);
    }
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
      roomFrames: Array.from(this.roomFrames.keys()),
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
