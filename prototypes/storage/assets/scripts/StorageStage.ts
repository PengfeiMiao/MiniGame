import {
  _decorator,
  assetManager,
  Component,
  EventMouse,
  EventTouch,
  Graphics,
  input,
  Input,
  Label,
  MaskComponent,
  Node,
  Rect,
  resources,
  Size,
  Sprite,
  SpriteFrame,
  Touch,
  Tween,
  tween,
  UIOpacity,
  UITransform,
  Vec2,
  Vec3,
} from 'cc';

import {
  STORAGE_LEVELS,
  StorageGame,
  isoGridToScreen,
  isoBoardPoint,
  isoPickCell,
  storageLevelToConfig,
  type GridCell,
  type IsoCamera,
  type IsoShapeLayout,
  type LevelDefinition,
  type Rotation as StorageRotation,
  type StorageGameEvent,
  type StorageLevelConfig,
  type StorageLevelItem,
  type StoragePlacementInput,
  type StoragePlacementState,
  type StorageSlideMove,
} from './generated/game/index';
import { createDefaultPlatformAdapter, type PlatformAdapter } from './generated/platform/index';
import {
  AnalyticsReporter,
  storeIngressAttribution,
} from './generated/analytics/index';
import {
  GameButton,
  ITEM_COLORS,
  PALETTE,
  SAFE_BOTTOM,
  SAFE_TOP,
  SPRITE_GLYPH,
  SPRITE_NAME,
  TEXT,
  TIER_LABEL,
  addLabel,
  drawRoundRect,
  drawSoftEllipse,
  drawTierTab,
  hexColor,
  makeNode,
  setLabelColor,
  shade,
  spawnConfetti,
} from './game/theme';
import { StorageSfx } from './game/audio';
import {
  drawBalanceMarker,
  drawBalanceZone,
  drawBlockedCell,
  drawCellFill,
  drawCellOutline,
  drawFootprint,
  drawHighlightCells,
  footprintCentroid,
  footprintSize,
  weightBadgeAnchor,
} from './game/iso-graphics';
import {
  ROOM_P1_DISPLAY_H,
  ROOM_P1_DISPLAY_W,
  ROOM_P1_FRAME_COUNT,
  ROOM_P1_FRAMES,
  ROOM_P1_FRAME_TOP,
  ROOM_P1_IMAGE_H,
  ROOM_P1_IMAGE_W,
  ROOM_P1_LO_IMAGE_H,
  ROOM_P1_LO_IMAGE_W,
  ROOM_P1_ITEM_BOTTOM_FRAC,
  ROOM_P1_PIVOT_X,
  ROOM_P1_PIVOT_Y,
  ROOM_P1_RUG_GRID,
  ROOM_P1_YAW_MAX,
  ROOM_P1_YAW_MIN,
  ROOM_P1_YAW_STEP,
  ROOM_P1_ZOOM_MAX,
  ROOM_P1_ZOOM_MIN,
  type RoomP1Frame,
} from './game/room-p1-data';
import { roomP1Occluders } from './game/room-p1-occluders';

const { ccclass } = _decorator;

type WxWheelListener = (res: { deltaX?: number; deltaY?: number; deltaZ?: number; x?: number; y?: number }) => void;
interface WxWheelApi {
  onWheel?: (listener: WxWheelListener) => void;
  offWheel?: (listener: WxWheelListener) => void;
}

// Z suitcase board render (560x520 @2x) calibration. The projected 7x7 dot grid
// and lining corners are stored in
// art-source/renders/storage/suitcase-studies/storage_suitcase_study_z@2x.json:
//   dot[r][c] = 2x pixel centre of logical cell (col=c, row=r)
//   column +1 -> (-26.01, +22.53) px, row +1 -> (+26.01, +22.53) px, centre dot (3,3) = (280, 256.8).
// The Z model uses a square 2.90-unit lining centred on the 7x7 board (2.73 units),
// leaving an even 0.085-unit clearance on all four edges (margin in the JSON).
const Z_FRAME_W = 560;
const Z_FRAME_H = 520;
// Enlarged Z suitcase (+13.6%) for a bigger main playfield; visible height, camera and shadows
// scale with it so dots, footprints and item models stay aligned.
const Z_SCALE = 1.34;
const Z_LAYOUT_SCALE = Z_SCALE / 1.18;
const Z_DOT_STEP_X = 26.01;
const Z_DOT_STEP_Y = 22.53;
const Z_CENTER_DOT = { x: 280, y: 256.8 };
const Z_VISIBLE_HALF_H = Math.round(242 * Z_LAYOUT_SCALE);
// Exact opaque top/bottom extents of the rendered suitcase relative to boardCenterY
// (source alpha bounds: x 52..507, y 55..463 in the 560x520 frame; dot offset 3.2px).
const Z_TOP_EXTENT = 208.2 * Z_SCALE;
const Z_BOTTOM_EXTENT = 199.8 * Z_SCALE;
// The Z lining is a 2.90-unit square; the logical board fills it up to a 0.01-unit gap so the
// occupiable area equals the lining floor (red-line range). On the near (bottom-left / bottom-right)
// sides the foreground rim overlay covers the outer strip of edge footprints, like real 3D depth.
const Z_LINING_UNITS = 2.90;
const Z_BOARD_MARGIN_UNITS = 0.01;
const Z_CELL_UNITS = 0.39;
const Z_BOARD_FIT = (Z_LINING_UNITS - 2 * Z_BOARD_MARGIN_UNITS) / (7 * Z_CELL_UNITS);
const Z_DOT_OFFSET_X = (Z_FRAME_W / 2 - Z_CENTER_DOT.x) * Z_SCALE;
const Z_DOT_OFFSET_Y = (Z_FRAME_H / 2 - Z_CENTER_DOT.y) * Z_SCALE;

const SCATTER_WIDTH = 656;
const SCATTER_HEIGHT = 250;
// Keep the box and the desk tray close together as one compact vertical group (instead of
// pinning the box to the top and the tray to the bottom, which left a huge gap on tall phones).
const BOX_TRAY_GAP = 12;
const TRAY_TOP_SLACK = 10;
// Center-of-mass marker breathing opacity: resets to 1 whenever the center is recalculated,
// then loops 1 → min → 1 over 4s (2s fade each way, smooth cosine curve).
// Tuning notes: 0.5 was too subtle on device; 0 made the marker vanish at the trough and read
// as a blink every cycle. 0.25 keeps a ghost of the medallion visible while fading clearly.
const COM_MARKER_MIN_ALPHA = 0.25;
const COM_MARKER_PULSE_PERIOD = 4;
// Mini luggage-tag weight chip (cream capsule, orange outline, dark-orange digit): much smaller
// than the old solid orange disc so it leaves the item model and footprint visible.
const PLACED_WEIGHT_RADIUS = 12;
// Choice A (奶油小吊牌): the cream fill and orange outline are both translucent while the
// digit stays fully opaque, so the footprint/model underneath remains readable.
const WEIGHT_TAG_FILL_ALPHA = 178; // ~70%
const WEIGHT_TAG_STROKE_ALPHA = 196; // ~77%
const WEIGHT_TAG_TEXT = '#B5450A';
const PROGRESS_KEY = 'storage.progress.v2';
const ROTATIONS: StorageRotation[] = [0, 90, 180, 270];
const DRAG_THRESHOLD = 12;
// Blender room view controller (design-space center in stage-local coords: left 566 / top 832,
// 138x198 panel -> local center (275, -291)).
const ROOM_CTRL_CENTER_X = 275;
const ROOM_CTRL_CENTER_Y = -291;
const ROOM_CTRL_HALF_W = 69;
const ROOM_CTRL_HALF_H = 99;
const ROOM_YAW_PER_PX = 0.18;
const ROOM_VIEW_PIVOT_LOCAL_X = ROOM_P1_PIVOT_X - 360;
const ROOM_VIEW_PIVOT_LOCAL_Y = 640 - ROOM_P1_PIVOT_Y;
const ROOM_FRAME_LOCAL_CENTER_Y = 640 - (ROOM_P1_FRAME_TOP + ROOM_P1_DISPLAY_H / 2);
// Two-tier room frames: 25 preloaded 672x760 LO frames (≈1.95 MiB each as RGBA) drive rotation,
// while a single 1200x1357 HI frame (≈6.2 MiB) is swapped in once the view settles at a keyframe.
// This avoids decoding/uploading 6.2 MiB textures mid-drag (the cause of multi-hundred-ms stalls).
const ROOM_LO_FRAMES_PRELOAD = ROOM_P1_FRAME_COUNT;
const ROOM_LO_MAX_INFLIGHT = 6;

const TIER_STYLE: Record<string, { tab: string; border: string; lip: string; next: string }> = {
  tutorial: { tab: '#8EDFA4', border: '#CBE9D3', lip: '#66BB6A', next: '#66BB6A' },
  intermediate: { tab: '#8AD8F8', border: '#C9E8F6', lip: '#4FC3F7', next: '#4FC3F7' },
  challenge: { tab: '#FFB07A', border: '#F8D6BE', lip: '#FF7A2F', next: '#FF7A2F' },
};

/**
 * Camera that maps any cols x rows board onto the Z suitcase's 7x7 dot area.
 * Mirrored (negative tw/th) so logical (0,0) sits at the render's top cell and
 * cells line up with the baked dots when cols = rows = 7; smaller/larger boards
 * keep the same overall diamond footprint with scaled cells.
 */
function suitcaseBoardCamera(cols: number, rows: number, centerX: number, centerY: number): IsoCamera {
  const baseTw = -2 * Z_DOT_STEP_X * Z_SCALE * Z_BOARD_FIT;
  const tw = (baseTw * 7) / Math.max(cols, rows);
  const th = (tw * Math.sqrt(3)) / 2;
  const meanX = ((cols - rows) * tw) / 4;
  const meanY = ((cols + rows - 2) * th) / 4;
  return { cx: centerX - meanX, cy: centerY - meanY, tw, th, zs: 1.5 };
}

/**
 * Tray layout using the SAME mirrored camera orientation as the Z board (negative tw/th).
 * Keeps the waiting-list footprint preview identical to how the shape will occupy the box at
 * the same rotation, so rotating in the tray rotates in the same screen direction as on the board.
 */
function isoMirrorLayout(
  cells: readonly GridCell[],
  tw: number,
  centerX: number,
  centerY: number,
): IsoShapeLayout {
  if (cells.length === 0) {
    return {
      cam: { cx: centerX, cy: centerY, tw: -tw, th: -tw * 0.8660254, zs: 1.5 },
      cells: [],
      bounds: { left: 0, right: 0, bottom: 0, top: 0, width: 0, height: 0 },
    };
  }
  const th = tw * Math.sqrt(3) / 2;
  const raw = cells.map((cell) => ({
    x: (cell.x - cell.y) * (-tw / 2),
    y: (cell.x + cell.y) * (-th / 2),
  }));
  const halfW = tw / 2;
  const halfH = th / 2;
  const left = Math.min(...raw.map((p) => p.x)) - halfW;
  const right = Math.max(...raw.map((p) => p.x)) + halfW;
  const bottom = Math.min(...raw.map((p) => p.y)) - halfH;
  const top = Math.max(...raw.map((p) => p.y)) + halfH;
  const dx = centerX - (left + right) / 2;
  const dy = centerY - (bottom + top) / 2;
  return {
    cam: { cx: dx, cy: dy, tw: -tw, th: -th, zs: 1.5 },
    cells: raw.map((p) => ({ x: p.x + dx, y: p.y + dy })),
    bounds: { left: left + dx, right: right + dx, bottom: bottom + dy, top: top + dy, width: right - left, height: top - bottom },
  };
}

type Screen = 'boot' | 'loading' | 'room' | 'home' | 'playing' | 'result';

interface Progress {
  unlocked: number;
  stars: Record<string, number>;
}

interface RoomItemState {
  itemId: string;
  spriteKey: string;
  initial: { x: number; y: number };
  size: number;
  node: Node | null;
  collected: boolean;
  slotIndex: number;
}

interface RoomDragState {
  itemId: string;
  offsetX: number;
  offsetY: number;
  startX: number;
  startY: number;
}

interface RoomRequiredGroup {
  spriteKey: string;
  need: number;
}

interface TraySlot {
  x: number;
  y: number;
  tw: number;
  bounds: { left: number; right: number; bottom: number; top: number; width: number; height: number };
  layout: IsoShapeLayout;
  cells: GridCell[];
}

interface DragState {
  itemId: string;
  from: 'tray' | 'board';
  rotation: StorageRotation;
  startX: number;
  startY: number;
  moved: boolean;
  grabCell: { x: number; y: number };
  ghostNode: Node | null;
  highlightNode: Node | null;
  anchor: { x: number; y: number } | null;
  valid: boolean;
}

interface TrayRowItem {
  id: string;
  w: number;
  h: number;
}

interface SlideAnimNode {
  node: Node;
  baseX: number;
  baseY: number;
}

interface SlideAnimItem {
  itemId: string;
  /** Safe grid path: [from, to] straight when clear, or the piecewise axis route around obstacles. */
  path: GridCell[];
  segmentLengths: number[];
  totalLength: number;
  nodes: SlideAnimNode[];
}

interface SlideAnimState {
  items: SlideAnimItem[];
  moved: StorageSlideMove[];
  elapsed: number;
  duration: number;
  maxLength: number;
}

function normalizeCells(cells: readonly GridCell[]): GridCell[] {
  if (cells.length === 0) return [];
  const minX = Math.min(...cells.map((cell) => cell.x));
  const minY = Math.min(...cells.map((cell) => cell.y));
  return cells
    .map((cell) => ({ x: cell.x - minX, y: cell.y - minY }))
    .sort((a, b) => a.y - b.y || a.x - b.x);
}

function rotateOnce(cells: readonly GridCell[]): GridCell[] {
  return normalizeCells(cells.map((cell) => ({ x: -cell.y, y: cell.x })));
}

function shapeAtRotation(cells: readonly GridCell[], rotation: StorageRotation): GridCell[] {
  let shape = normalizeCells(cells);
  const steps = ROTATIONS.indexOf(rotation);
  for (let i = 0; i < steps; i++) shape = rotateOnce(shape);
  return shape;
}

function nextRotation(rotation: StorageRotation): StorageRotation {
  return ROTATIONS[(ROTATIONS.indexOf(rotation) + 1) % ROTATIONS.length]!;
}

function hasMultipleOrientations(cells: readonly GridCell[]): boolean {
  const seen = new Set<string>();
  for (const rotation of ROTATIONS) {
    const signature = shapeAtRotation(cells, rotation)
      .map((cell) => `${cell.x},${cell.y}`)
      .join(';');
    seen.add(signature);
  }
  return seen.size > 1;
}

function valuesOf<T>(record: Record<string, T> | undefined): T[] {
  return record ? Object.keys(record).map((key) => record[key]!) : [];
}

function entriesOf<T>(record: Record<string, T> | undefined): [string, T][] {
  return record ? Object.keys(record).map((key) => [key, record[key]!] as [string, T]) : [];
}

function clearLayer(layer: Node | null): void {
  if (!layer) return;
  for (const child of [...layer.children]) child.destroy();
}

function starText(stars: number): string {
  return '★'.repeat(stars) + '☆'.repeat(Math.max(0, 3 - stars));
}

function roomRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffledRoom<T>(values: readonly T[], rng: () => number): T[] {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

@ccclass('StorageStage')
export class StorageStage extends Component {
  private adapter: PlatformAdapter | null = null;
  private analytics: AnalyticsReporter | null = null;
  private unsubscribers: Array<() => void> = [];
  private canvasTransform!: UITransform;
  private canvasW = 720;
  private canvasH = 1280;

  // Assembled layout metrics (recomputed from the real canvas size).
  private topSafe = 520;
  private bottomSafe = -540;
  private hudY = 472;
  private hudBottom = 422;
  private actionY = -488;
  private scatterBottom = -434;
  private scatterTop = -184;
  private trayBottom = -434;
  private trayTop = -184;

  private boardCenterX = 0;
  private boardCenterY = 144;

  private bgNode: Node | null = null;
  private bgFrame: SpriteFrame | null = null;
  private suitcaseFrame: SpriteFrame | null = null;
  private suitcaseFrontFrame: SpriteFrame | null = null;
  private iconFrames: Map<string, SpriteFrame> = new Map();

  private loadingLayer!: Node;
  private roomLayer!: Node;
  private homeLayer!: Node;
  private gameLayer!: Node;
  private dragLayer!: Node;
  private resultLayer!: Node;
  private toastLayer!: Node;

  private screen: Screen = 'boot';
  private progress: Progress = { unlocked: 1, stars: {} };

  private homeButtons: GameButton[] = [];
  private roomButtons: GameButton[] = [];
  private gameButtons: GameButton[] = [];
  private resultButtons: GameButton[] = [];
  private pressedButton: GameButton | null = null;
  private toastNode: Node | null = null;

  // New room hub + collection pre-phase (Blender p1 room frames + view controls).
  // Two-tier frame cache (LO preloaded for rotation + one HI frame for the settled view).
  private roomLoFrames: Array<SpriteFrame | null> = new Array(ROOM_P1_FRAME_COUNT).fill(null);
  private roomLoBase: Array<SpriteFrame | null> = new Array(ROOM_P1_FRAME_COUNT).fill(null);
  private roomLoLoading = 0;
  private roomLoLoaded = 0;
  private roomLoLoadsStarted = 0;
  private roomLoReleases = 0;
  private roomLoQueued: number[] = [];
  private roomFrameLoadStarted = false;
  private roomFrameToken = 0;
  private roomHiFrame: SpriteFrame | null = null;
  private roomHiBase: SpriteFrame | null = null;
  private roomHiFrameIndex = -1;
  private roomHiLoadingIndex = -1;
  private roomHiRequestSeq = 0;
  private roomHiLoadsStarted = 0;
  private roomHiReleases = 0;
  private roomDisplayFrameIndexA = -1;
  private roomDisplayFrameIndexB = -1;
  private roomDisplayT = 0;
  private roomDisplayIsHi = false;
  private roomView: Node | null = null;
  private roomBackdrop: Node | null = null;
  private roomBgSpriteA: Sprite | null = null;
  private roomBgSpriteB: Sprite | null = null;
  private roomBgOpacityB: UIOpacity | null = null;
  // Furniture foreground occluders (stencil polygons + re-drawn room frame above item layer).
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
  private roomYaw = 0;
  private roomZoom = 1;
  private roomYawTarget = 0;
  private roomZoomTarget = 1;
  private roomRugLocalOutline: Array<{ x: number; y: number }> = [];
  private roomRugCenterLocal = { x: 0, y: 0 };
  private roomHintItemId: string | null = null;
  private roomControllerNode: Node | null = null;
  private roomYawValueLabel: Label | null = null;
  private roomZoomValueLabel: Label | null = null;
  private roomYawKnob: Node | null = null;
  private roomZoomKnob: Node | null = null;
  private roomControllerTouch: 'yaw' | 'zoom' | 'reset' | null = null;
  private roomTouches: Map<number, { x: number; y: number }> = new Map();
  private roomTouchMode: 'none' | 'item' | 'rotate' | 'pinch' | 'controller' | 'button' = 'none';
  private roomPinchStartDist = 1;
  private roomPinchStartZoom = 1;
  private roomRotateStartX = 0;
  private roomRotateStartYaw = 0;
  private roomPrimaryTouchId: number | null = null;
  private roomItems: Map<string, RoomItemState> = new Map();
  private roomCollected: string[] = [];
  private roomRequired: RoomRequiredGroup[] = [];
  private roomItemsLayer: Node | null = null;
  private roomChecklistLayer: Node | null = null;
  private roomRugGlow: Node | null = null;
  private roomHintNode: Node | null = null;
  private roomSuitcaseNode: Node | null = null;
  private roomDrag: RoomDragState | null = null;
  private roomUndoButton: GameButton | null = null;
  private roomRestartButton: GameButton | null = null;
  private roomHintButton: GameButton | null = null;
  private roomRunToken = 0;
  private roomNextBanner: Node | null = null;
  private loadingRunToken = 0;
  private domWheelAttached = false;
  private wxWheelAttached = false;
  private lastWheelHandledAt = -1;

  // Level runtime.
  private levelIndex = 0;
  private level: LevelDefinition | null = null;
  private config: StorageLevelConfig | null = null;
  private game: StorageGame | null = null;
  private attempt = 0;
  private attempts: Record<string, number> = {};
  private levelStartedAt = 0;
  private hintsUsed = 0;
  private trayRotations: Record<string, StorageRotation> = {};
  private traySlots: Record<string, TraySlot> = {};
  private boardCam: IsoCamera | null = null;

  // Game layer node references.
  private suitcaseNode: Node | null = null;
  private boardBaseGraphics: Graphics | null = null;
  private boardItemsRoot: Node | null = null;
  private boardPropsRoot: Node | null = null;
  private placedFootprintNodes: Map<string, Node> = new Map();
  private placedBadgeNodes: Map<string, Node> = new Map();
  /** Cached weight-chip anchors for placed items: once anchored, a chip stays put until its own item moves/rotates or leaves. */
  private placedBadgeAnchors: Map<string, { sig: string; x: number; y: number }> = new Map();
  private hintNode: Node | null = null;
  private hintGraphics: Graphics | null = null;
  private balanceMarkerNode: Node | null = null;
  private balanceMarkerGraphics: Graphics | null = null;
  private balanceMarkerAlpha = 1;
  private balanceMarkerX = 0;
  private balanceMarkerY = 0;
  private balanceMarkerBalanced = true;
  private balanceMarkerDrawn = false;
  private balanceMarkerSignature = '';
  private balanceMarkerPulseTime = 0;
  private balanceMarkerPulsing = false;
  private trayRoot: Node | null = null;
  private placedNodes: Map<string, Node> = new Map();
  private trayNodes: Map<string, Node> = new Map();
  private titleLabel: Label | null = null;
  private subtitleLabel: Label | null = null;
  private balanceBadgeNode: Node | null = null;
  private balanceBadgeLabel: Label | null = null;
  private balanceStateLabel: Label | null = null;
  private balanceBadgeGraphics: Graphics | null = null;
  private undoButton: GameButton | null = null;
  private restartButton: GameButton | null = null;
  private hintButton: GameButton | null = null;
  private suitcaseShadowNode: Node | null = null;
  private suitcaseFrontNode: Node | null = null;
  private badgeRoot: Node | null = null;

  private readonly sfx = new StorageSfx();
  private pointerActive = false;
  private pointer = { x: 0, y: 0 };
  private drag: DragState | null = null;
  private boardPivot: Node | null = null;
  private boardGroup: Node | null = null;
  private lastBalanceOut = false;
  private lastToastText = '';
  private balanceBubbleNorm = 0;
  private tutorialRoot: Node | null = null;
  private tutorialActive = false;
  private tutorialKind: 'none' | 'rotate' | 'drag' | 'balance' = 'none';
  private tutorialFocusItemId: string | null = null;
  private tutorialTargetCells: GridCell[] | null = null;
  private tutorialSwayNode: Node | null = null;
  private balanceHelpRoot: Node | null = null;
  private balanceHelpCard: Node | null = null;
  private balanceHelpRings: Node | null = null;
  private balanceHelpMinButton: GameButton | null = null;
  private balanceHelpPillButton: GameButton | null = null;
  private balanceHelpExpanded = true;
  private imbalanceCountdownNode: Node | null = null;
  private imbalanceCountdownLabel: Label | null = null;
  private imbalanceCountdownTenths = -1;
  private imbalanceCountdownSecond = -1;
  private slideAnimation: SlideAnimState | null = null;

  start(): void {
    this.canvasTransform = this.node.getComponent(UITransform) ?? this.node.addComponent(UITransform);
    this.refreshCanvasSize();
    this.destroyLegacySceneLabels();

    this.sfx.attach(this.node);
    this.createLayers();
    this.loadBackground();
    this.loadAtlas();
    this.loadRoomFrames();
    this.registerInput();

    void this.bootstrapPlatform();
  }

  protected onDestroy(): void {
    input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
    input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
    input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
    input.off(Input.EventType.TOUCH_CANCEL, this.onTouchCancel, this);
    input.off(Input.EventType.MOUSE_WHEEL, this.onMouseWheel, this);
    this.detachDomWheelListener();
    this.detachWxWheelListener();
    for (const unsubscribe of this.unsubscribers) unsubscribe();
    this.unsubscribers = [];
    this.releaseAllRoomFrames();
    if (this.analytics) this.analytics.endSession();
  }

  protected update(deltaTime: number): void {
    if (this.screen === 'room') {
      this.updateRoomViewSmoothing(deltaTime);
      return;
    }
    if (this.screen !== 'playing' || !this.game) return;
    this.updateBalanceMarkerPulse(deltaTime);
    if (this.slideAnimation) {
      this.advanceSlideAnimation(deltaTime);
      this.updateImbalanceCountdownUi(null);
      return;
    }
    const remaining = this.game.getImbalanceRemaining();
    if (remaining !== null) {
      // Clamp long frames (background resume) so the countdown never jumps straight to a slide.
      const dt = Math.min(Math.max(deltaTime, 0), 0.25);
      const result = this.game.tick(dt);
      const slideEvent = result.events.find((event) => event.type === 'items_slid');
      if (slideEvent && slideEvent.type === 'items_slid') {
        this.startSlideAnimation(slideEvent.moved);
        this.updateImbalanceCountdownUi(null);
        return;
      }
    }
    this.updateImbalanceCountdownUi(this.game.getImbalanceRemaining());
  }

  // ---------------------------------------------------------------- bootstrap

  private async bootstrapPlatform(): Promise<void> {
    const adapter = createDefaultPlatformAdapter();
    await adapter.init();
    this.adapter = adapter;
    storeIngressAttribution(adapter, adapter.getLaunchOptions());
    this.analytics = new AnalyticsReporter({
      platform: adapter.platform,
      buildChannel: 'dev',
      appVersion: '0.1.0',
      levelVersion: '1',
      backend: adapter,
    });
    this.analytics.startSession();
    this.unsubscribers.push(
      adapter.onHide(() => {
        this.analytics?.endSession();
      }),
    );
    this.unsubscribers.push(
      adapter.onShow(() => {
        this.analytics?.startSession();
      }),
    );
    this.progress = this.loadProgress();
    const debugGlobal = globalThis as unknown as { __storageStage?: StorageStage };
    debugGlobal.__storageStage = this;
    this.showLoading();
  }

  private loadProgress(): Progress {
    const fallback: Progress = { unlocked: 1, stars: {} };
    if (!this.adapter) return fallback;
    try {
      const raw = this.adapter.getStorageItem(PROGRESS_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<Progress>;
      const unlocked =
        typeof parsed.unlocked === 'number' && Number.isFinite(parsed.unlocked)
          ? Math.max(1, Math.min(STORAGE_LEVELS.length, Math.floor(parsed.unlocked)))
          : 1;
      const stars: Record<string, number> = {};
      if (parsed.stars && typeof parsed.stars === 'object') {
        for (const [key, value] of entriesOf(parsed.stars)) {
          if (typeof value === 'number' && value >= 0 && value <= 3) stars[key] = Math.floor(value);
        }
      }
      return { unlocked, stars };
    } catch {
      return fallback;
    }
  }

  private saveProgress(): void {
    if (!this.adapter) return;
    try {
      this.adapter.setStorageItem(PROGRESS_KEY, JSON.stringify(this.progress));
    } catch {
      // Storage failures should never break gameplay.
    }
  }

  private refreshCanvasSize(): void {
    const size = this.canvasTransform?.contentSize;
    this.canvasW = size && size.width > 0 ? size.width : 720;
    this.canvasH = size && size.height > 0 ? size.height : 1280;
    this.topSafe = this.canvasH / 2 - SAFE_TOP;
    this.bottomSafe = -this.canvasH / 2 + SAFE_BOTTOM;
    this.hudY = this.topSafe - 48;
    this.hudBottom = this.hudY - 50;
    this.actionY = this.bottomSafe + 52;
    // Bottom-up P1 game layout: action bar -> desk scatter area -> board. Box + tray form one
    // compact group with a fixed 12px gap, centered in the free vertical band between HUD and
    // action bar so tall phones pull the box down and the tray up instead of leaving a big void.
    const availableTop = this.hudBottom - 14;
    const actionTop = this.actionY + 44;
    const pairGap = BOX_TRAY_GAP - TRAY_TOP_SLACK; // scatterTop = boxBottom - pairGap
    const pairHeight = Z_TOP_EXTENT + Z_BOTTOM_EXTENT + pairGap + SCATTER_HEIGHT;
    const extra = Math.max(0, availableTop - actionTop - pairHeight);
    const pairTop = availableTop - extra / 2;
    this.boardCenterY = pairTop - Z_TOP_EXTENT;
    const boxBottom = this.boardCenterY - Z_BOTTOM_EXTENT;
    this.scatterTop = boxBottom - pairGap;
    this.scatterBottom = this.scatterTop - SCATTER_HEIGHT;
    this.trayBottom = this.scatterBottom;
    this.trayTop = this.scatterTop;
    this.boardCenterX = 0;
  }

  private destroyLegacySceneLabels(): void {
    for (const name of ['Title', 'Subtitle', 'Foot']) {
      const node = this.node.getChildByName(name);
      if (node) node.destroy();
    }
  }

  private createLayers(): void {
    this.loadingLayer = makeNode('LoadingLayer', this.node, this.canvasW, this.canvasH, 0, 0);
    this.roomLayer = makeNode('RoomLayer', this.node, this.canvasW, this.canvasH, 0, 0);
    this.gameLayer = makeNode('GameLayer', this.node, this.canvasW, this.canvasH, 0, 0);
    this.dragLayer = makeNode('DragLayer', this.node, this.canvasW, this.canvasH, 0, 0);
    this.homeLayer = makeNode('HomeLayer', this.node, this.canvasW, this.canvasH, 0, 0);
    this.resultLayer = makeNode('ResultLayer', this.node, this.canvasW, this.canvasH, 0, 0);
    this.toastLayer = makeNode('ToastLayer', this.node, this.canvasW, this.canvasH, 0, 0);
    this.loadingLayer.active = false;
    this.roomLayer.active = false;
    this.gameLayer.active = false;
    this.homeLayer.active = false;
    this.resultLayer.active = false;
  }

  private loadBackground(): void {
    resources.load('art/bg/storage_bg_desk@1.5x/spriteFrame', SpriteFrame, (err, frame) => {
      if (err) {
        console.error('[StorageStage] background load failed', err);
        return;
      }
      this.bgFrame = frame;
      this.applyBackground();
    });
  }

  private applyBackground(): void {
    if (!this.bgFrame) return;
    if (!this.bgNode) {
      this.bgNode = makeNode('DeskBackground', this.node, this.canvasW, this.canvasH, 0, 0);
      this.bgNode.setSiblingIndex(0);
      const sprite = this.bgNode.addComponent(Sprite);
      sprite.sizeMode = Sprite.SizeMode.CUSTOM;
      sprite.spriteFrame = this.bgFrame;
    }
    const scale = Math.max(this.canvasW / 720, this.canvasH / 1280);
    const transform = this.bgNode.getComponent(UITransform)!;
    transform.setContentSize(720 * scale, 1280 * scale);
    this.bgNode.setPosition(0, 0, 0);
  }

  private loadAtlas(): void {
    // Selected board art: Z · 圆润橙边轻旅箱 (Blender render, 560x520 @2x).
    resources.load('art/board/storage_board_z@2x/spriteFrame', SpriteFrame, (err, frame) => {
      if (err || !frame) {
        console.error('[StorageStage] board load failed', err);
        return;
      }
      // Cocos auto-trims transparent borders on image assets; rebuild a full-canvas frame so the
      // render is never stretched to its trimmed bounding box (keeps dot/camera calibration exact).
      this.suitcaseFrame = this.fullFrameFrom(frame, Z_FRAME_W, Z_FRAME_H);
      if (this.screen === 'playing' && this.gameLayer.active && !this.suitcaseNode) {
        this.createSuitcaseNode();
      }
      if (this.screen === 'loading') this.showLoading();
      else if (this.screen === 'room' && this.roomCollected.length === 0) this.buildRoomLayer();
    });
    // Near-rim foreground layer: composited above footprints/items so bottom-edge placements
    // are partially occluded by the walls and rim (3D depth).
    resources.load('art/board/storage_board_z_front@2x/spriteFrame', SpriteFrame, (err, frame) => {
      if (err || !frame) return;
      this.suitcaseFrontFrame = this.fullFrameFrom(frame, Z_FRAME_W, Z_FRAME_H);
      if (this.screen === 'playing' && this.gameLayer.active) this.createSuitcaseFrontNode();
    });
    // Item prop icon atlas; falls back to glyph badges when absent.
    resources.load('art/atlases/storage_atlas_icons_01/spriteFrame', SpriteFrame, (err, base) => {
      if (err || !base) return;
      this.loadIconAtlas(base);
    });
  }

  private loadIconAtlas(base: SpriteFrame): void {
    // Icon atlas: 18 item props x 4 true 3D yaw orientations (0/90/180/270 deg around the
    // prop's vertical centre axis), laid out as a 9-column x 8-row grid of 160px cells in a
    // 1440x1280 texture. Frame index = keyIndex * 4 + rotIndex.
    const keys = Object.keys(SPRITE_GLYPH);
    const cell = 112;
    const cols = 9;
    keys.forEach((key, index) => {
      for (let rot = 0; rot < 4; rot++) {
        const frameIndex = index * 4 + rot;
        const col = frameIndex % cols;
        const row = Math.floor(frameIndex / cols);
        this.iconFrames.set(`${key}:${rot}`, this.sliceFrame(base, col * cell, row * cell, cell, cell));
      }
    });
    if (this.screen === 'playing') this.renderGame();
    else if (this.screen === 'loading') this.showLoading();
    else if (this.screen === 'room' && this.roomChecklistLayer && this.roomCollected.length === 0) this.buildRoomLayer();
  }

  private loadRoomFrames(): void {
    // Preload all 25 low-resolution (672x760) yaw frames once per room session; they are tiny
    // JPEGs and make drag rotation free of on-demand decode/upload stalls.
    if (this.roomFrameLoadStarted) return;
    this.roomFrameLoadStarted = true;
    const token = this.roomFrameToken;
    const center = Math.floor(ROOM_P1_FRAME_COUNT / 2);
    this.roomLoQueued = Array.from({ length: ROOM_LO_FRAMES_PRELOAD }, (_, i) => i).sort(
      (a, b) => Math.abs(a - center) - Math.abs(b - center),
    );
    this.pumpRoomLoLoads(token);
  }

  private roomLoPath(index: number): string {
    const nn = String(index).padStart(2, '0');
    return `art/room/room-p1-lo-${nn}/spriteFrame`;
  }

  private roomHiPath(index: number): string {
    const nn = String(index).padStart(2, '0');
    return `art/room/room-p1-hi-${nn}/spriteFrame`;
  }

  private isRoomFrameTextureInUse(frame: SpriteFrame): boolean {
    if (this.roomHiBase && this.roomHiBase.texture === frame.texture) return true;
    return this.roomLoBase.some((base) => base && base.texture === frame.texture);
  }

  private pumpRoomLoLoads(token: number): void {
    while (this.roomLoLoading < ROOM_LO_MAX_INFLIGHT && this.roomLoQueued.length > 0) {
      const i = this.roomLoQueued.shift()!;
      if (token !== this.roomFrameToken) return;
      if (this.roomLoFrames[i]) continue;
      this.roomLoLoading++;
      this.roomLoLoadsStarted++;
      resources.load(this.roomLoPath(i), SpriteFrame, (err, frame) => {
        if (token !== this.roomFrameToken) {
          if (frame && !this.isRoomFrameTextureInUse(frame)) assetManager.releaseAsset(frame);
          return;
        }
        this.roomLoLoading = Math.max(0, this.roomLoLoading - 1);
        if (err || !frame) {
          console.error('[StorageStage] room lo frame load failed', i, err);
          this.pumpRoomLoLoads(token);
          return;
        }
        if (this.roomLoFrames[i]) {
          if (this.roomLoBase[i]?.texture !== frame.texture) assetManager.releaseAsset(frame);
          this.pumpRoomLoLoads(token);
          return;
        }
        this.roomLoBase[i] = frame;
        this.roomLoFrames[i] = this.fullFrameFrom(frame, ROOM_P1_LO_IMAGE_W, ROOM_P1_LO_IMAGE_H);
        this.roomLoLoaded++;
        this.pumpRoomLoLoads(token);
        if (this.screen === 'room' && this.roomView) this.refreshRoomViewContent();
      });
    }
  }

  /** Index of the nearest loaded LO frame, or -1 when none are decoded yet. */
  private nearestLoadedRoomFrameIndex(index: number): number {
    if (this.roomLoFrames[index]) return index;
    for (let d = 1; d < ROOM_P1_FRAME_COUNT; d++) {
      const a = index - d;
      const b = index + d;
      if (a >= 0 && this.roomLoFrames[a]) return a;
      if (b < ROOM_P1_FRAME_COUNT && this.roomLoFrames[b]) return b;
    }
    return -1;
  }

  /** Load the single high-resolution frame for the settled keyframe (replaces any previous HI frame). */
  private requestRoomHiFrame(index: number): void {
    if (index < 0 || index >= ROOM_P1_FRAME_COUNT) return;
    if (this.roomHiFrameIndex === index && this.roomHiFrame) return;
    if (this.roomHiLoadingIndex === index) return;
    this.releaseRoomHiEntry();
    const token = this.roomFrameToken;
    const seq = ++this.roomHiRequestSeq;
    this.roomHiLoadingIndex = index;
    this.roomHiLoadsStarted++;
    resources.load(this.roomHiPath(index), SpriteFrame, (err, frame) => {
      if (token !== this.roomFrameToken || seq !== this.roomHiRequestSeq) {
        if (frame && !this.isRoomFrameTextureInUse(frame)) assetManager.releaseAsset(frame);
        return;
      }
      this.roomHiLoadingIndex = -1;
      if (err || !frame) {
        console.error('[StorageStage] room hi frame load failed', index, err);
        return;
      }
      this.roomHiBase = frame;
      this.roomHiFrame = this.fullFrameFrom(frame, ROOM_P1_IMAGE_W, ROOM_P1_IMAGE_H);
      this.roomHiFrameIndex = index;
      if (this.screen === 'room' && this.roomView) this.refreshRoomViewContent();
    });
  }

  private releaseRoomLoEntry(index: number): void {
    const wrapper = this.roomLoFrames[index];
    const base = this.roomLoBase[index];
    if (!wrapper && !base) return;
    if (wrapper) {
      if (this.roomBgSpriteA?.spriteFrame === wrapper) this.roomBgSpriteA.spriteFrame = null;
      if (this.roomBgSpriteB?.spriteFrame === wrapper) this.roomBgSpriteB.spriteFrame = null;
      if (this.roomFrontSpriteA?.spriteFrame === wrapper) this.roomFrontSpriteA.spriteFrame = null;
      if (this.roomFrontSpriteB?.spriteFrame === wrapper) this.roomFrontSpriteB.spriteFrame = null;
    }
    this.roomLoFrames[index] = null;
    this.roomLoBase[index] = null;
    if (wrapper) {
      wrapper.destroy();
      this.roomLoLoaded = Math.max(0, this.roomLoLoaded - 1);
      this.roomLoReleases++;
    }
    if (base) assetManager.releaseAsset(base);
  }

  private releaseRoomHiEntry(): void {
    this.roomHiRequestSeq++;
    this.roomHiLoadingIndex = -1;
    const wrapper = this.roomHiFrame;
    const base = this.roomHiBase;
    this.roomHiFrame = null;
    this.roomHiBase = null;
    this.roomHiFrameIndex = -1;
    if (wrapper) {
      if (this.roomBgSpriteA?.spriteFrame === wrapper) this.roomBgSpriteA.spriteFrame = null;
      if (this.roomBgSpriteB?.spriteFrame === wrapper) this.roomBgSpriteB.spriteFrame = null;
      if (this.roomFrontSpriteA?.spriteFrame === wrapper) this.roomFrontSpriteA.spriteFrame = null;
      if (this.roomFrontSpriteB?.spriteFrame === wrapper) this.roomFrontSpriteB.spriteFrame = null;
      wrapper.destroy();
      this.roomHiReleases++;
    }
    if (base) assetManager.releaseAsset(base);
  }

  /** Release every decoded room frame (leaving a room / switching to the suitcase board). */
  private releaseAllRoomFrames(): void {
    this.roomFrameToken++;
    this.roomFrameLoadStarted = false;
    this.roomLoQueued = [];
    this.roomLoLoading = 0;
    if (this.roomBgSpriteA) this.roomBgSpriteA.spriteFrame = null;
    if (this.roomBgSpriteB) this.roomBgSpriteB.spriteFrame = null;
    if (this.roomFrontSpriteA) this.roomFrontSpriteA.spriteFrame = null;
    if (this.roomFrontSpriteB) this.roomFrontSpriteB.spriteFrame = null;
    for (let i = 0; i < ROOM_P1_FRAME_COUNT; i++) {
      if (this.roomLoFrames[i] || this.roomLoBase[i]) this.releaseRoomLoEntry(i);
    }
    this.releaseRoomHiEntry();
    this.roomLoLoaded = 0;
    this.roomFrontBuiltA = -1;
    this.roomFrontBuiltB = -1;
    this.roomDisplayFrameIndexA = -1;
    this.roomDisplayFrameIndexB = -1;
    this.roomDisplayT = 0;
    this.roomDisplayIsHi = false;
  }

  /** Yaw-orientation sprite frame for a prop (rotation in degrees; 90-degree steps). */
  private propFrame(spriteKey: string, rotationDeg: number): SpriteFrame | undefined {
    const rot = ((Math.round(rotationDeg / 90) % 4) + 4) % 4;
    return this.iconFrames.get(`${spriteKey}:${rot}`);
  }

  /** Full-texture SpriteFrame with an explicit rect, bypassing Cocos' auto-trimmed frame rect. */
  private fullFrameFrom(base: SpriteFrame, w: number, h: number): SpriteFrame {
    const frame = new SpriteFrame();
    frame.texture = base.texture;
    frame.rect = new Rect(0, 0, w, h);
    frame.originalSize = new Size(w, h);
    frame.offset = new Vec2(0, 0);
    frame.rotated = false;
    return frame;
  }

  private sliceFrame(base: SpriteFrame, x: number, y: number, w: number, h: number): SpriteFrame {
    const frame = new SpriteFrame();
    frame.texture = base.texture;
    frame.rect = new Rect(x, y, w, h);
    frame.originalSize = new Size(w, h);
    frame.offset = new Vec2(0, 0);
    frame.rotated = false;
    return frame;
  }

  // -------------------------------------------------------------------- input

  private registerInput(): void {
    input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
    input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
    input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
    input.on(Input.EventType.TOUCH_CANCEL, this.onTouchCancel, this);
    // Desktop / IDE-simulator wheel zoom: listen on both Cocos' input hub and (when available)
    // a capture-phase DOM wheel listener; whichever the simulator delivers first wins, and the
    // shared timestamp guard prevents double-zooming the same physical wheel notch.
    input.on(Input.EventType.MOUSE_WHEEL, this.onMouseWheel, this);
    this.domWheelAttached = this.attachDomWheelListener();
    this.wxWheelAttached = this.attachWxWheelListener();
  }

  private wxWheelApi(): WxWheelApi | null {
    const g = globalThis as unknown as { wx?: WxWheelApi };
    return g.wx && typeof g.wx.onWheel === 'function' ? g.wx : null;
  }

  /** WeChat DevTools simulator / PC WeChat: wheel is delivered through wx.onWheel(). */
  private attachWxWheelListener(): boolean {
    const api = this.wxWheelApi();
    if (!api?.onWheel) return false;
    try {
      api.onWheel(this.onWxWheel);
      return true;
    } catch {
      return false;
    }
  }

  private detachWxWheelListener(): void {
    if (!this.wxWheelAttached) return;
    const api = this.wxWheelApi();
    try {
      api?.offWheel?.(this.onWxWheel);
    } catch {
      // ignore
    }
    this.wxWheelAttached = false;
  }

  private onWxWheel = (res: { deltaX?: number; deltaY?: number; deltaZ?: number }): void => {
    if (this.screen !== 'room' || !this.roomView) return;
    const dy = Number(res?.deltaY ?? 0);
    if (!dy) return;
    if (this.consumeWheelHandled()) return;
    // WeChat wheel deltas only reliably carry direction (magnitude may be px/line/page).
    // Scroll up (negative deltaY) zooms in; use a fixed step per event.
    this.applyWheelZoom(dy < 0 ? 0.10 : -0.10);
  };

  private attachDomWheelListener(): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    if (typeof window.addEventListener !== 'function') return false;
    try {
      window.addEventListener('wheel', this.onDomWheel, { passive: false, capture: true });
      window.addEventListener('mousewheel', this.onDomWheel, { passive: false, capture: true });
      return true;
    } catch {
      return false;
    }
  }

  private detachDomWheelListener(): void {
    if (!this.domWheelAttached) return;
    try {
      window.removeEventListener('wheel', this.onDomWheel, true);
      window.removeEventListener('mousewheel', this.onDomWheel, true);
    } catch {
      // ignore
    }
    this.domWheelAttached = false;
  }

  /** DOM wheel path (web preview, Creator simulator, devtools simulator webviews). */
  private onDomWheel = (event: Event): void => {
    if (this.screen !== 'room' || !this.roomView) return;
    const we = event as WheelEvent & { wheelDelta?: number };
    const rawDelta = typeof we.deltaY === 'number' && we.deltaY !== 0
      ? we.deltaY
      : (typeof we.wheelDelta === 'number' ? -we.wheelDelta / 5 : 0);
    if (!rawDelta) return;
    if (this.consumeWheelHandled()) return;
    event.preventDefault();
    event.stopPropagation();
    const unit = we.deltaMode === 1 ? 33 : we.deltaMode === 2 ? 400 : 1;
    const dy = Math.max(-600, Math.min(600, rawDelta * unit));
    // Wheel up (negative deltaY) zooms in, matching pinch-out; ≈10% per 100px notch.
    this.applyWheelZoom(-dy * 0.001);
  };

  /** Cocos input path (native/mobile/mini-game simulator runtime). */
  private onMouseWheel(event: EventMouse): void {
    if (this.screen !== 'room' || !this.roomView) return;
    const scrollY = event.getScrollY();
    if (!scrollY) return;
    if (this.consumeWheelHandled()) return;
    const clampedScroll = Math.max(-600, Math.min(600, scrollY));
    this.applyWheelZoom(clampedScroll * 0.0002);
  }

  private consumeWheelHandled(): boolean {
    const now = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
    if (now - this.lastWheelHandledAt < 8) return true;
    this.lastWheelHandledAt = now;
    return false;
  }

  private applyWheelZoom(logFactor: number): void {
    const clamped = Math.max(-0.55, Math.min(0.55, logFactor));
    this.setRoomZoom(this.roomZoomTarget * Math.exp(clamped));
  }

  private toLocal(event: EventTouch): { x: number; y: number } {
    const location = event.getUILocation();
    const local = this.canvasTransform.convertToNodeSpaceAR(new Vec3(location.x, location.y, 0));
    return { x: local.x, y: local.y };
  }

  private currentButtons(): GameButton[] {
    if (this.screen === 'home') return this.homeButtons;
    if (this.screen === 'room') return this.roomButtons;
    if (this.screen === 'result') return this.resultButtons;
    if (this.screen === 'playing') return this.gameButtons;
    return [];
  }

  private hitButton(buttons: readonly GameButton[], x: number, y: number): GameButton | null {
    for (let i = buttons.length - 1; i >= 0; i--) {
      const button = buttons[i]!;
      if (button.enabled && button.contains(x, y)) return button;
    }
    return null;
  }

  private onTouchStart(event: EventTouch): void {
    if (this.screen === 'room') {
      this.onRoomTouchStart(event);
      return;
    }
    if (this.pointerActive) return;
    const point = this.toLocal(event);
    // Touching a block while the imbalance slide is still travelling stops it at the nearest
    // grid cells (and charges +1 move for operating the block).
    if (this.slideAnimation && this.interruptSlideForTouch(point.x, point.y)) return;
    this.pointerActive = true;
    this.pointer = point;

    const button = this.hitButton(this.currentButtons(), point.x, point.y);
    if (button) {
      this.pressedButton = button;
      button.setPressed(true);
      return;
    }
    if (this.screen === 'room') {
      this.roomDrag = this.beginRoomDrag(point.x, point.y);
      return;
    }
    if (this.screen !== 'playing') return;
    if (!this.game || this.game.getState().status !== 'playing') return;

    const drag = this.beginDrag(point.x, point.y);
    this.drag = drag;
  }

  private onTouchMove(event: EventTouch): void {
    if (this.screen === 'room') {
      this.onRoomTouchMove(event);
      return;
    }
    if (!this.pointerActive) return;
    const point = this.toLocal(event);
    this.pointer = point;

    if (this.pressedButton) {
      const pressed = this.pressedButton;
      const inside = pressed.contains(point.x, point.y);
      pressed.setPressed(inside);
      return;
    }
    if (this.screen === 'room') {
      if (this.roomDrag) this.updateRoomDrag(point.x, point.y);
      return;
    }
    const drag = this.drag;
    if (!drag) return;
    if (!drag.moved) {
      const dx = point.x - drag.startX;
      const dy = point.y - drag.startY;
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      // Merged tutorial: the first step must be a tap-rotate; dragging is ignored until it is done.
      if (this.tutorialKind === 'rotate') {
        this.drag = null;
        this.sfx.play('invalid', 0.5);
        this.showToast(TEXT.tutorialRotateFirst);
        return;
      }
      drag.moved = true;
      this.activateDragGhost(drag);
    }
    this.updateDrag(drag, point.x, point.y);
  }

  private onTouchEnd(event: EventTouch): void {
    if (this.screen === 'room') {
      this.onRoomTouchEnd(event);
      return;
    }
    if (!this.pointerActive) return;
    this.pointerActive = false;
    const point = this.toLocal(event);
    this.pointer = point;

    const pressed = this.pressedButton;
    if (pressed) {
      this.pressedButton = null;
      pressed.setPressed(false);
      if (pressed.contains(point.x, point.y) && pressed.enabled) {
        this.sfx.play('button', 0.7);
        pressed.onTap();
      }
      return;
    }

    if (this.screen === 'room') {
      const roomDrag = this.roomDrag;
      this.roomDrag = null;
      if (roomDrag) this.finishRoomDrag(roomDrag, point.x, point.y);
      return;
    }
    const drag = this.drag;
    if (!drag) return;
    this.drag = null;
    if (!drag.moved) {
      this.handleItemTap(drag);
      return;
    }
    this.handleDrop(drag, point.x, point.y);
  }

  private onTouchCancel(event: EventTouch): void {
    if (this.screen === 'room') {
      this.onRoomTouchCancel(event);
      return;
    }
    void event;
    if (!this.pointerActive) return;
    this.pointerActive = false;
    if (this.pressedButton) {
      this.pressedButton.setPressed(false);
      this.pressedButton = null;
    }
    if (this.drag) {
      this.cancelDrag(this.drag);
      this.drag = null;
    }
    if (this.roomDrag) {
      this.cancelRoomDrag();
      this.roomDrag = null;
    }
  }

  // ------------------------------------------------------------- drag & drop

  private itemById(itemId: string): { item: StorageLevelItem; index: number } | null {
    if (!this.config) return null;
    const index = this.config.items.findIndex((item) => item.id === itemId);
    if (index < 0) return null;
    return { item: this.config.items[index]!, index };
  }

  private traySlotFor(itemId: string): TraySlot | null {
    return this.traySlots[itemId] ?? null;
  }

  private trayRotationOf(itemId: string): StorageRotation {
    return this.trayRotations[itemId] ?? 0;
  }

  /** Convert canvas-local pointer coordinates into untilted board-local coordinates. */
  private toBoardLocal(x: number, y: number): { x: number; y: number } {
    const pivot = this.boardPivot;
    if (!pivot || Math.abs(pivot.angle) < 1e-4) return { x, y };
    const rad = (pivot.angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = x - this.boardCenterX;
    const dy = y - this.boardCenterY;
    return {
      x: dx * cos + dy * sin + this.boardCenterX,
      y: -dx * sin + dy * cos + this.boardCenterY,
    };
  }

  private isTutorialGating(): boolean {
    return this.tutorialKind === 'rotate' || this.tutorialKind === 'drag';
  }

  private tutorialGateToast(): string {
    return this.tutorialKind === 'rotate' ? TEXT.tutorialRotateFirst : TEXT.tutorialDragTarget;
  }

  private beginDrag(x: number, y: number): DragState | null {
    if (!this.game || !this.config || !this.boardCam) return null;
    const state = this.game.getState();

    // Tray items first (they sit visually above the board edge).
    for (const itemId of [...this.game.getTrayItemIds()].reverse()) {
      const slot = this.traySlotFor(itemId);
      if (!slot) continue;
      const pad = 8;
      if (
        x >= slot.x + slot.bounds.left - pad &&
        x <= slot.x + slot.bounds.right + pad &&
        y >= slot.y + slot.bounds.bottom - pad &&
        y <= slot.y + slot.bounds.top + pad
      ) {
        // Tutorial lock: only the highlighted item may be touched; all other items are ignored
        // until the rotate → drag sequence is complete.
        if (this.isTutorialGating() && itemId !== this.tutorialFocusItemId) {
          this.sfx.play('invalid', 0.45);
          this.showToast(this.tutorialGateToast());
          this.shakeTrayItem(itemId);
          return null;
        }
        const rotation = this.trayRotationOf(itemId);
        const cells = shapeAtRotation(this.itemById(itemId)!.item.cells, rotation);
        const layout = isoMirrorLayout(cells, slot.tw, 0, 0);
        const grab = this.nearestShapeCell(layout, cells, x - slot.x, y - slot.y);
        return {
          itemId,
          from: 'tray',
          rotation,
          startX: x,
          startY: y,
          moved: false,
          grabCell: grab,
          ghostNode: null,
          highlightNode: null,
          anchor: null,
          valid: false,
        };
      }
    }

    // Placed items: pick in board-local logic coordinates (visual tilt is compensated).
    const boardPoint = this.toBoardLocal(x, y);
    const picked = isoPickCell(this.boardCam, boardPoint.x, boardPoint.y);
    for (const placement of valuesOf(state.placements)) {
      const hit = placement.cells.some((cell) => cell.x === picked.col && cell.y === picked.row);
      if (!hit) continue;
      if (this.isTutorialGating()) {
        this.sfx.play('invalid', 0.45);
        this.showToast(this.tutorialGateToast());
        this.shakePlacedItem(placement.itemId);
        return null;
      }
      return {
        itemId: placement.itemId,
        from: 'board',
        rotation: placement.rotation,
        startX: x,
        startY: y,
        moved: false,
        grabCell: { x: picked.col - placement.x, y: picked.row - placement.y },
        ghostNode: null,
        highlightNode: null,
        anchor: null,
        valid: false,
      };
    }
    return null;
  }

  private nearestShapeCell(
    layout: IsoShapeLayout,
    cells: readonly GridCell[],
    localX: number,
    localY: number,
  ): { x: number; y: number } {
    let best = cells[0]!;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < cells.length; i++) {
      const screen = layout.cells[i]!;
      const distance = Math.hypot(screen.x - localX, screen.y - localY);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = cells[i]!;
      }
    }
    return { x: best.x, y: best.y };
  }

  private activateDragGhost(drag: DragState): void {
    // Keep the drag guide alive while the highlighted item itself is being dragged to the
    // target cells; only a completed placement (afterAction) clears the merged tutorial.
    const keepTutorial = this.tutorialKind === 'drag' && drag.itemId === this.tutorialFocusItemId;
    if (!keepTutorial) this.clearTutorial();
    // Level 2+: starting a drag auto-collapses the balance help card into the floating pill.
    if (this.tutorialKind === 'balance' && this.balanceHelpExpanded) {
      this.setBalanceHelpExpanded(false);
    }
    // Hide the source node while dragging; the ghost is drawn in the top drag layer.
    if (drag.from === 'tray') {
      const node = this.trayNodes.get(drag.itemId);
      if (node) node.active = false;
    } else {
      const node = this.placedNodes.get(drag.itemId);
      if (node) node.active = false;
      const footprint = this.placedFootprintNodes.get(drag.itemId);
      if (footprint) footprint.active = false;
      const badge = this.placedBadgeNodes.get(drag.itemId);
      if (badge) badge.active = false;
    }
    this.sfx.play('pickup', 0.75);
    const dragParent = this.boardGroup ?? this.dragLayer;
    drag.highlightNode = makeNode('DragHighlight', dragParent, 0, 0, 0, 0);
    drag.highlightNode.addComponent(Graphics);
    drag.ghostNode = makeNode('DragGhost', dragParent, 0, 0, 0, 0);
    drag.ghostNode.addComponent(Graphics);
    const ghostIcon = makeNode('GhostIcon', drag.ghostNode, 64, 64, 0, 0);
    const ghostSprite = ghostIcon.addComponent(Sprite);
    ghostSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    ghostIcon.active = false;
    // Ghost starts tucked behind the near-rim overlay; updateDrag lifts it above the rim when
    // the footprint leaves the board boundary.
    this.arrangeBoardOverlays(false);
    // Pickup feedback: scale-in the ghost.
    drag.ghostNode.setScale(1.08, 1.08, 1);
    tween(drag.ghostNode).to(0.08, { scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();
    this.clearHint();
  }

  private canPlaceAt(itemId: string, x: number, y: number, rotation: StorageRotation): { ok: boolean; cells: GridCell[] } {
    if (!this.game || !this.config) return { ok: false, cells: [] };
    const entry = this.itemById(itemId);
    if (!entry) return { ok: false, cells: [] };
    const cells = shapeAtRotation(entry.item.cells, rotation).map((cell) => ({
      x: x + cell.x,
      y: y + cell.y,
    }));
    const { width, height, blocked } = this.config.board;
    const blockedSet = new Set<string>((blocked ?? []).map((cell) => `${cell.x},${cell.y}`));
    for (const cell of cells) {
      if (cell.x < 0 || cell.x >= width || cell.y < 0 || cell.y >= height) return { ok: false, cells };
      if (blockedSet.has(`${cell.x},${cell.y}`)) return { ok: false, cells };
    }
    const occupied = new Set<string>();
    for (const placement of valuesOf(this.game.getState().placements)) {
      if (placement.itemId === itemId) continue;
      for (const cell of placement.cells) occupied.add(`${cell.x},${cell.y}`);
    }
    for (const cell of cells) {
      if (occupied.has(`${cell.x},${cell.y}`)) return { ok: false, cells };
    }
    return { ok: true, cells };
  }

  private updateDrag(drag: DragState, x: number, y: number): void {
    if (!this.boardCam || !drag.ghostNode || !drag.highlightNode) return;
    const entry = this.itemById(drag.itemId);
    if (!entry) return;
    const ghostGraphics = drag.ghostNode.getComponent(Graphics)!;
    const highlightGraphics = drag.highlightNode.getComponent(Graphics)!;
    ghostGraphics.clear();
    highlightGraphics.clear();

    const boardPoint = this.toBoardLocal(x, y);
    const picked = isoPickCell(this.boardCam, boardPoint.x, boardPoint.y);
    const anchor = { x: picked.col - drag.grabCell.x, y: picked.row - drag.grabCell.y };
    drag.anchor = anchor;
    const cells = shapeAtRotation(entry.item.cells, drag.rotation).map((cell) => ({
      x: anchor.x + cell.x,
      y: anchor.y + cell.y,
    }));
    const color = ITEM_COLORS[entry.index % ITEM_COLORS.length]!;
    const cam = this.boardCam;
    const boardWidth = this.config!.board.width;
    const boardHeight = this.config!.board.height;
    const isOutside = (cell: GridCell): boolean =>
      cell.x < 0 || cell.x >= boardWidth || cell.y < 0 || cell.y >= boardHeight;
    const outsideCount = cells.filter(isOutside).length;
    const outsideBoard = outsideCount > 0;
    const completelyOutside = cells.length > 0 && outsideCount === cells.length;
    const drawGhostFootprint = (fillAlpha: number, footprintColor: string): void => {
      const fp = drawFootprint(ghostGraphics, cam, cells, footprintColor, {
        fillAlpha,
        creamWidth: 3.8,
        haloWidth: 6.5,
        inset: 0.94,
      });
      const centroid = footprintCentroid(cam, cells);
      const iconSize = Math.max(46, Math.min(129, Math.min(fp.width, fp.height) * 0.78));
      this.setGhostIcon(drag.ghostNode!, entry.item.sprite ?? '', iconSize, centroid.x, centroid.y, drag.rotation);
    };

    if (drag.from === 'tray') {
      const check = this.canPlaceAt(drag.itemId, anchor.x, anchor.y, drag.rotation);
      drag.valid = check.ok;
      // Completely outside the box = neutral "put back on the desk" gesture: footprint keeps the
      // normal item colour, no red warning highlight. Partially outside or overlapping inside =
      // bright warning red on the whole footprint so it never reads as a legal colour.
      const warnRed = !check.ok && !completelyOutside;
      if (!completelyOutside) {
        const markColor = check.ok ? '#4FD08A' : warnRed ? '#FF2D2D' : '#FF6B6B';
        for (const cell of cells) {
          drawCellFill(highlightGraphics, cam, cell.x, cell.y, markColor, check.ok ? 80 : 100);
          drawCellOutline(highlightGraphics, cam, cell.x, cell.y, markColor, 255, 4.5);
        }
      }
      drawGhostFootprint(completelyOutside ? 195 : warnRed ? 205 : check.ok ? 205 : 150, warnRed ? '#FF2D2D' : color);
      // Inside the board an overlapping ghost still tucks behind the rim; once any cell leaves
      // the board boundary, the whole ghost + footprint is lifted above the rim (no clipping).
      this.arrangeBoardOverlays(outsideBoard);
    } else {
      // Board item: same preview rules as tray drag — completely outside the box returns to the
      // waiting list (no dedicated drop zone); inside the board it moves when legal, otherwise
      // snaps back to its original spot.
      const check = this.canPlaceAt(drag.itemId, anchor.x, anchor.y, drag.rotation);
      drag.valid = check.ok || completelyOutside;
      const warnRed = !check.ok && !completelyOutside;
      if (!completelyOutside) {
        const markColor = check.ok ? '#4FD08A' : '#FF2D2D';
        for (const cell of cells) {
          drawCellFill(highlightGraphics, cam, cell.x, cell.y, markColor, check.ok ? 80 : 100);
          drawCellOutline(highlightGraphics, cam, cell.x, cell.y, markColor, 255, 4.5);
        }
      }
      drawGhostFootprint(completelyOutside ? 195 : 205, warnRed ? '#FF2D2D' : color);
      this.arrangeBoardOverlays(outsideBoard);
    }
  }

  private setGhostIcon(ghostNode: Node, spriteKey: string, size: number, x: number, y: number, rotation: StorageRotation): void {
    const icon = ghostNode.getChildByName('GhostIcon');
    if (!icon) return;
    const frame = spriteKey ? this.propFrame(spriteKey, rotation) : undefined;
    const sprite = icon.getComponent(Sprite);
    if (!frame || !sprite || size <= 0) {
      icon.active = false;
      return;
    }
    icon.active = true;
    sprite.spriteFrame = frame;
    icon.setPosition(x, y, 0);
    const transform = icon.getComponent(UITransform);
    if (transform) transform.setContentSize(size, size);
    // True 3D turntable orientation comes from the rendered yaw frame; never rotate the sprite flat.
    icon.angle = 0;
  }

  private handleDrop(drag: DragState, x: number, y: number): void {
    if (!this.game || !this.boardCam) {
      this.cancelDrag(drag);
      return;
    }
    const entry = this.itemById(drag.itemId);
    if (!entry) {
      this.cancelDrag(drag);
      return;
    }
    if (drag.from === 'tray') {
      // Drop exactly where the ghost was last shown: touch-end coordinates can drift a few
      // pixels on phones and flip isoPickCell to a neighbouring cell, which used to reject a
      // placement that looked valid on screen.
      let anchor = drag.anchor;
      if (!anchor) {
        const boardPoint = this.toBoardLocal(x, y);
        const picked = isoPickCell(this.boardCam, boardPoint.x, boardPoint.y);
        anchor = { x: picked.col - drag.grabCell.x, y: picked.row - drag.grabCell.y };
      }
      // Released with the whole item outside the box: treat as putting it back on the desk —
      // normal place sound, no error toast, no penalty, item returns to its tray slot.
      const boardWidth = this.config?.board.width ?? 0;
      const boardHeight = this.config?.board.height ?? 0;
      const droppedCells = shapeAtRotation(entry.item.cells, drag.rotation).map((cell) => ({
        x: anchor!.x + cell.x,
        y: anchor!.y + cell.y,
      }));
      // Merged tutorial drag phase: the highlighted item must land exactly on the highlighted
      // cells; any other release is rejected (returns to tray) and keeps the guide alive.
      const tutorialTarget =
        this.tutorialKind === 'drag' && drag.itemId === this.tutorialFocusItemId
          ? this.tutorialTargetCells
          : null;
      if (tutorialTarget) {
        const targetKeys = new Set(tutorialTarget.map((cell) => `${cell.x},${cell.y}`));
        const matchesTarget =
          droppedCells.length === tutorialTarget.length &&
          droppedCells.every((cell) => targetKeys.has(`${cell.x},${cell.y}`));
        if (!matchesTarget) {
          this.destroyDragGhost(drag);
          this.sfx.play('invalid');
          this.renderGame();
          this.shakeTrayItem(drag.itemId);
          this.showToast(TEXT.tutorialDragTarget);
          return;
        }
      }
      const completelyOutside =
        droppedCells.length > 0 &&
        droppedCells.every((cell) => cell.x < 0 || cell.x >= boardWidth || cell.y < 0 || cell.y >= boardHeight);
      if (completelyOutside) {
        this.destroyDragGhost(drag);
        this.sfx.play('place', 0.7);
        this.renderGame();
        this.bounceTrayItem(drag.itemId);
        return;
      }
      const result = this.game.place(drag.itemId, anchor.x, anchor.y, drag.rotation);
      this.destroyDragGhost(drag);
      if (result.ok) {
        this.sfx.play('place');
        this.afterAction(result.events, drag.itemId);
      } else {
        this.sfx.play('invalid');
        this.renderGame();
        this.shakeTrayItem(drag.itemId);
        this.showToast(TEXT.toastFitFail);
      }
      return;
    }
    // Board item: desk area or completely outside the box → back to the waiting list;
    // inside the board → move to the target cells (invalid target snaps back to original spot).
    let anchor = drag.anchor;
    if (!anchor) {
      const boardPoint = this.toBoardLocal(x, y);
      const picked = isoPickCell(this.boardCam, boardPoint.x, boardPoint.y);
      anchor = { x: picked.col - drag.grabCell.x, y: picked.row - drag.grabCell.y };
    }
    const boardWidth = this.config?.board.width ?? 0;
    const boardHeight = this.config?.board.height ?? 0;
    const droppedCells = shapeAtRotation(entry.item.cells, drag.rotation).map((cell) => ({
      x: anchor!.x + cell.x,
      y: anchor!.y + cell.y,
    }));
    const completelyOutside =
      droppedCells.length > 0 &&
      droppedCells.every((cell) => cell.x < 0 || cell.x >= boardWidth || cell.y < 0 || cell.y >= boardHeight);
    if (completelyOutside) {
      const result = this.game.retrieve(drag.itemId);
      this.destroyDragGhost(drag);
      if (result.ok) {
        this.sfx.play('place', 0.6);
        this.afterAction(result.events, drag.itemId);
        this.bounceTrayItem(drag.itemId);
      } else {
        this.renderGame();
      }
      return;
    }
    const result = this.game.move(drag.itemId, anchor.x, anchor.y, drag.rotation);
    this.destroyDragGhost(drag);
    if (result.ok) {
      if (result.events.length > 0) {
        this.sfx.play('place');
        this.afterAction(result.events, drag.itemId);
        this.bouncePlacedItem(drag.itemId);
      } else {
        // Dropped back on its own cells: no move counted, no sound needed.
        this.renderGame();
      }
    } else {
      this.sfx.play('invalid');
      this.renderGame();
      this.shakePlacedItem(drag.itemId);
      this.showToast(TEXT.toastFitFail);
    }
  }

  private destroyDragGhost(drag: DragState): void {
    if (drag.ghostNode) drag.ghostNode.destroy();
    if (drag.highlightNode) drag.highlightNode.destroy();
    drag.ghostNode = null;
    drag.highlightNode = null;
  }

  private cancelDrag(drag: DragState): void {
    this.destroyDragGhost(drag);
    this.renderGame();
  }

  private handleItemTap(drag: DragState): void {
    if (!this.game || this.game.getState().status !== 'playing') return;
    if (this.tutorialKind === 'drag') {
      this.showToast(TEXT.tutorialDragTarget);
      this.bounceTrayItem(drag.itemId);
      return;
    }
    if (this.tutorialKind === 'rotate' && drag.itemId !== this.tutorialFocusItemId) {
      this.showToast(TEXT.tutorialRotateFirst);
      return;
    }
    if (drag.from === 'tray') {
      const rotation = nextRotation(this.trayRotationOf(drag.itemId));
      const wasRotateCue = this.tutorialKind === 'rotate';
      this.trayRotations[drag.itemId] = rotation;
      this.clearTutorial();
      this.sfx.play('rotate');
      this.redrawTrayItem(drag.itemId);
      this.bounceTrayItem(drag.itemId);
      // Merged tutorial: the first rotation clears the rotate cue and reveals the drag guide
      // for the very item the player just rotated, at its current orientation.
      if (wasRotateCue) this.setupLevel1DragGuide(drag.itemId);
      return;
    }
    const result = this.game.rotatePlaced(drag.itemId);
    if (result.ok) {
      this.sfx.play('rotate');
      this.afterAction(result.events, drag.itemId);
      this.bouncePlacedItem(drag.itemId);
    } else {
      this.sfx.play('invalid');
      this.shakePlacedItem(drag.itemId);
      this.showToast(TEXT.toastRotateFail);
    }
  }

  // ------------------------------------------------------------- game actions

  private afterAction(
    events: readonly { type: string; itemId?: string }[],
    focusItemId?: string,
  ): void {
    if (!this.game) return;
    this.clearTutorial();
    this.clearHint();
    const state = this.game.getState();
    this.renderGame();
    if (focusItemId) {
      if (
        (events.some((event) => event.type === 'placed') || events.some((event) => event.type === 'moved')) &&
        state.status !== 'failed'
      ) {
        this.bouncePlacedItem(focusItemId);
      } else if (events.some((event) => event.type === 'retrieved')) {
        this.bounceTrayItem(focusItemId);
      }
    }
    if (state.status === 'won') {
      this.showWinCheck();
      this.sfx.play('lid');
      this.scheduleOnce(() => this.showWinResult(), 0.28);
    } else if (state.status === 'failed') {
      this.scheduleOnce(() => this.showFailResult(), 0.24);
    }
  }

  private onUndoTap(): void {
    if (!this.game || this.game.getState().status !== 'playing') return;
    if (!this.game.undo()) return;
    this.clearTutorial();
    this.clearHint();
    this.renderGame();
    this.showToast('已撤销上一步');
  }

  private onRestartTap(): void {
    if (!this.game) return;
    this.clearHint();
    this.enterLevel(this.levelIndex);
  }

  private returnToRoom(): void {
    if (this.screen === 'playing' && this.level && this.config) {
      const placed = Object.keys(this.game?.getState().placements ?? {}).length;
      const total = this.config.items.length || 1;
      this.analytics?.track('level_exit', {
        level_id: this.level.id,
        attempt: this.attempt,
        duration_ms: Date.now() - this.levelStartedAt,
        progress: Math.max(0, Math.min(1, placed / total)),
      });
    }
    this.openLevelRoom(this.levelIndex);
  }

  private onHintTap(): void {
    if (!this.game || !this.boardCam || !this.config || !this.level) return;
    if (this.game.getState().status !== 'playing') return;
    if (this.isTutorialGating()) {
      this.showToast(this.tutorialGateToast());
      return;
    }
    this.clearTutorial();
    const hint = this.game.getHint();
    this.hintsUsed++;
    this.analytics?.track('hint_request', {
      level_id: this.level.id,
      attempt: this.attempt,
      hint_type: 'free',
    });
    if (!hint) {
      this.showToast(TEXT.toastHintNone);
      return;
    }
    this.clearHint();
    // Rotate the tray item to the hinted orientation so the player can place it directly.
    if (this.game.getTrayItemIds().includes(hint.itemId)) {
      this.trayRotations[hint.itemId] = hint.rotation;
      this.redrawTrayItem(hint.itemId);
    }
    if (this.hintGraphics) drawHighlightCells(this.hintGraphics, this.boardCam, hint.cells, '#FFC940', 130);
    this.pulseHint();
    this.bounceTrayItem(hint.itemId);
    const entry = this.itemById(hint.itemId);
    const spriteKey = entry?.item.sprite ?? '';
    const name = SPRITE_NAME[spriteKey] ?? '物品';
    this.showToast(TEXT.toastHint(name));
  }

  private clearHint(): void {
    if (this.hintGraphics) this.hintGraphics.clear();
    if (this.hintNode) {
      const opacity = this.hintNode.getComponent(UIOpacity);
      if (opacity) {
        Tween.stopAllByTarget(opacity);
        opacity.opacity = 255;
      }
    }
  }

  private pulseHint(): void {
    if (!this.hintNode) return;
    const opacity = this.hintNode.getComponent(UIOpacity) ?? this.hintNode.addComponent(UIOpacity);
    Tween.stopAllByTarget(opacity);
    opacity.opacity = 255;
    tween(opacity)
      .repeatForever(
        tween(opacity)
          .to(0.45, { opacity: 120 }, { easing: 'sineInOut' })
          .to(0.45, { opacity: 255 }, { easing: 'sineInOut' }),
      )
      .start();
  }

  // ------------------------------------------------------------------ screens

  private showHome(): void {
    this.refreshCanvasSize();
    this.screen = 'home';
    this.releaseAllRoomFrames();
    this.clearTutorial();
    this.clearBalanceHelp();
    this.tutorialKind = 'none';
    this.tutorialActive = false;
    this.clearHint();
    this.roomDrag = null;
    this.roomButtons = [];
    this.loadingLayer.active = false;
    this.roomLayer.active = false;
    this.gameLayer.active = false;
    this.resultLayer.active = false;
    this.homeLayer.active = true;
    this.homeButtons = [];
    clearLayer(this.homeLayer);
    clearLayer(this.dragLayer);
    clearLayer(this.toastLayer);
    this.toastNode = null;

    const top = this.canvasH / 2;

    // Title block (P1): chunky orange title with ink outline/shadow, brown subtitle.
    addLabel(this.homeLayer, 'HomeTitle', TEXT.title, 48, PALETTE.orange, 420, 68, 0, top - 157, {
      bold: true,
      outline: PALETTE.ink,
      outlineWidth: 4.5,
      shadow: PALETTE.ink,
      shadowX: 0,
      shadowY: -4,
    });
    addLabel(this.homeLayer, 'HomeSubtitle', TEXT.subtitle, 26, PALETTE.brown, 620, 40, 0, top - 217, {
      bold: true,
    });

    // Luggage-tag progress strip (slightly tilted).
    const cleared = valuesOf(this.progress.stars).filter((value) => value > 0).length;
    const totalStars = valuesOf(this.progress.stars).reduce((sum, value) => sum + value, 0);
    const tagW = 392;
    const tagH = 54;
    const tag = makeNode('HomeTag', this.homeLayer, tagW, tagH, 0, top - 284);
    tag.angle = -1.5;
    const tagG = tag.addComponent(Graphics);
    drawRoundRect(tagG, -tagW / 2, -tagH / 2 - 9, tagW, tagH, 16, PALETTE.ink, 22);
    drawRoundRect(tagG, -tagW / 2, -tagH / 2 - 6, tagW, tagH, 16, PALETTE.lip, 255);
    drawRoundRect(tagG, -tagW / 2, -tagH / 2, tagW, tagH, 16, PALETTE.cream, 255, PALETTE.wallDark, 255, 2);
    tagG.fillColor = hexColor('#EAD7BC', 255);
    tagG.circle(-tagW / 2 + 26, 0, 9);
    tagG.fill();
    tagG.lineWidth = 3;
    tagG.strokeColor = hexColor(PALETTE.lip, 255);
    tagG.circle(-tagW / 2 + 26, 0, 9);
    tagG.stroke();
    let cursor = -tagW / 2 + 46;
    addLabel(tag, 'TagCleared', TEXT.cleared, 20, PALETTE.brown, 62, 28, cursor + 31, 0, { bold: true });
    cursor += 62;
    addLabel(tag, 'TagClearedNum', `${cleared}/${STORAGE_LEVELS.length}`, 24, PALETTE.orange, 64, 30, cursor + 32, 0, {
      bold: true,
    });
    cursor += 64 + 14;
    addLabel(tag, 'TagCollected', TEXT.collected, 20, PALETTE.brown, 62, 28, cursor + 31, 0, { bold: true });
    cursor += 62;
    addLabel(tag, 'TagStar', '★', 22, PALETTE.gold, 26, 28, cursor + 13, 0, {
      bold: true,
      outline: PALETTE.goldDark,
      outlineWidth: 1.5,
    });
    cursor += 26;
    addLabel(tag, 'TagStarNum', `${totalStars}/${STORAGE_LEVELS.length * 3}`, 24, PALETTE.orange, 76, 30, cursor + 38, 0, {
      bold: true,
    });

    // Translucent grid panel holding the 24 level cards (4 x 6).
    const panelW = 642;
    const panelH = 750;
    const panel = makeNode('LevelPanel', this.homeLayer, panelW, panelH, 0, top - 720);
    const panelG = panel.addComponent(Graphics);
    drawRoundRect(panelG, -panelW / 2, -panelH / 2, panelW, panelH, 34, PALETTE.cream, 128, PALETTE.lip, 115, 2);
    drawRoundRect(panelG, -panelW / 2 + 22, panelH / 2 - 13, panelW - 44, 7, 3.5, '#FFFFFF', 150);

    const cols = 4;
    const card = 140;
    const cardH = 102;
    const gapX = 14;
    const rowStep = 120;
    let nextIndex = Math.min(STORAGE_LEVELS.length - 1, Math.max(0, this.progress.unlocked - 1));
    for (let i = 0; i < STORAGE_LEVELS.length; i++) {
      if (i < this.progress.unlocked && !this.progress.stars[STORAGE_LEVELS[i]!.id]) {
        nextIndex = i;
        break;
      }
    }

    STORAGE_LEVELS.forEach((level, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = -231 + col * (card + gapX);
      const y = top - 418 - row * rowStep;
      const unlocked = index < this.progress.unlocked;
      const stars = this.progress.stars[level.id] ?? 0;
      const tier = level.difficulty_tier;
      const style = TIER_STYLE[tier] ?? TIER_STYLE.tutorial!;
      const isNext = unlocked && index === nextIndex;

      const button = new GameButton({
        parent: this.homeLayer,
        name: `LevelCard_${index + 1}`,
        text: `${index + 1}`,
        x,
        y,
        w: card,
        h: cardH,
        fontSize: unlocked ? 44 : 36,
        labelY: unlocked ? 6 : 4,
        radius: 22,
        labelColor: unlocked ? PALETTE.ink : '#B7A48D',
        onTap: () => {
          if (unlocked) {
            this.openLevelRoom(index);
          } else {
            this.showToast(TEXT.toastLocked);
          }
        },
        customDraw: (g, w, h) => {
          if (unlocked) {
            // P1 card: soft shadow, tier-coloured lip, cream body, gloss and embedded tier tab.
            drawRoundRect(g, -w / 2, -h / 2 - 15, w, h, 22, PALETTE.ink, 20);
            drawRoundRect(g, -w / 2, -h / 2 - 7, w, h, 22, style.lip, 255);
            drawRoundRect(g, -w / 2, -h / 2, w, h, 22, PALETTE.cream, 255, style.border, 255, 3);
            drawRoundRect(g, -w / 2 + 9, -h / 2 + 6, w - 18, 28, 12, '#FFF4E1', 210);
            drawRoundRect(g, -w / 2 + 14, h / 2 - 15, w - 28, 6, 3, '#FFFFFF', 235);
            drawTierTab(g, w, h, style.tab, 58, 30);
            if (isNext) {
              g.lineWidth = 4;
              g.strokeColor = hexColor(PALETTE.orange, 255);
              g.roundRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10, 26);
              g.stroke();
            }
          } else {
            drawRoundRect(g, -w / 2, -h / 2 - 5, w, h, 22, PALETTE.lipSoft, 255);
            drawRoundRect(g, -w / 2, -h / 2, w, h, 22, '#EADBC5', 255, '#C9B69A', 255, 2.5);
          }
        },
      });

      if (unlocked) {
        addLabel(button.node, 'TierTag', TIER_LABEL[tier] ?? '', 14, PALETTE.ink, 44, 22, card / 2 - 2 - 29, cardH / 2 - 2 - 15, {
          bold: true,
        });
      }
      for (let s = 0; s < 3; s++) {
        const filled = unlocked && s < stars;
        addLabel(
          button.node,
          `Star_${s}`,
          '★',
          20,
          unlocked ? (filled ? PALETTE.gold : '#E8DAC4') : '#D1C0A8',
          26,
          26,
          (s - 1) * 20,
          -30,
          filled ? { bold: true, outline: PALETTE.goldDark, outlineWidth: 1.2 } : { bold: true },
        );
      }
      if (isNext) button.node.angle = -1.5;
      this.homeButtons.push(button);
    });

    // Footer hint pill.
    const footW = 372;
    const footH = 42;
    const footY = Math.max(top - 1142, this.bottomSafe + 30);
    const foot = makeNode('HomeFooter', this.homeLayer, footW, footH, 0, footY);
    const footG = foot.addComponent(Graphics);
    drawRoundRect(footG, -footW / 2, -footH / 2, footW, footH, 21, PALETTE.cream, 228, PALETTE.wallDark, 255, 2);
    addLabel(foot, 'HomeFooterLabel', TEXT.homeHint, 21, PALETTE.inkSoft, footW - 24, 34, 0, 0, {
      bold: true,
      shrink: true,
    });

    // Back to the current level's room hub (level overview is no longer the default screen).
    const back = new GameButton({
      parent: this.homeLayer,
      name: 'HomeBackToRoom',
      text: '',
      x: -278,
      y: top - 157,
      w: 88,
      h: 88,
      fontSize: 20,
      radius: 44,
      labelColor: PALETTE.ink,
      customDraw: (g) => {
        g.fillColor = hexColor(PALETTE.ink, 22);
        g.circle(0, -8, 38);
        g.fill();
        g.fillColor = hexColor(PALETTE.lip, 255);
        g.circle(0, -5, 39);
        g.fill();
        g.fillColor = hexColor(PALETTE.cream, 255);
        g.circle(0, 0, 38);
        g.fill();
        g.lineWidth = 2.5;
        g.strokeColor = hexColor(PALETTE.wallDark, 255);
        g.circle(0, 0, 38);
        g.stroke();
        g.lineWidth = 5;
        g.strokeColor = hexColor(PALETTE.ink, 255);
        g.moveTo(5, 10);
        g.lineTo(-5, 0);
        g.lineTo(5, -10);
        g.stroke();
      },
      onTap: () => this.openLevelRoom(this.levelIndex),
    });
    back.label.node.active = false;
    this.homeButtons.push(back);
  }

  // ---------------------------------------------------- loading & room hub

  /** Next unfinished unlocked level (or the furthest unlocked) for startup / loading finish. */
  private defaultRoomLevelIndex(): number {
    const unlocked = Math.max(1, Math.min(STORAGE_LEVELS.length, Math.floor(this.progress.unlocked)));
    for (let i = 0; i < unlocked; i++) {
      if (!this.progress.stars[STORAGE_LEVELS[i]!.id]) return i;
    }
    return unlocked - 1;
  }

  /** Cozy packing-themed loading screen with flying luggage items + progress bar. */
  private showLoading(): void {
    this.refreshCanvasSize();
    this.loadingRunToken++;
    const token = this.loadingRunToken;
    this.screen = 'loading';
    this.roomDrag = null;
    this.loadingLayer.active = true;
    this.roomLayer.active = false;
    this.gameLayer.active = false;
    this.homeLayer.active = false;
    this.resultLayer.active = false;
    clearLayer(this.loadingLayer);
    clearLayer(this.dragLayer);
    clearLayer(this.toastLayer);
    this.toastNode = null;
    const W = this.canvasW;
    const H = this.canvasH;
    const top = H / 2;

    const bg = makeNode('LoadingBackdrop', this.loadingLayer, W, H, 0, 0);
    const g = bg.addComponent(Graphics);
    g.fillColor = hexColor('#F8ECD8', 255);
    g.rect(-W / 2, -H / 2, W, H);
    g.fill();
    // Warm sun + soft wall blobs.
    g.fillColor = hexColor('#FFD45A', 230);
    g.circle(252, top - 155, 142);
    g.fill();
    g.fillColor = hexColor('#F2DDBD', 120);
    g.circle(-278, top - 120, 96);
    g.circle(-240, top - 280, 54);
    g.fill();
    // Wooden floor band at the bottom.
    g.fillColor = hexColor('#D8B07D', 255);
    g.rect(-W / 2, -H / 2, W, 392);
    g.fill();
    drawRoundRect(g, -W / 2, -H / 2 + 376, W, 22, 0, '#C9A97A', 255);
    g.fillColor = hexColor('#C79B66', 190);
    for (let i = 0; i < 6; i++) g.rect(-W / 2, -H / 2 + 46 + i * 56, W, 2.5);
    for (let i = 0; i < 5; i++) g.rect(-330 + i * 150, -H / 2 + 110, 2, 250);

    // Title block.
    const title = addLabel(this.loadingLayer, 'LoadingTitle', TEXT.title, 62, PALETTE.orange, 520, 80, 0, 438, {
      bold: true,
      outline: PALETTE.ink,
      outlineWidth: 6,
      shadow: PALETTE.ink,
      shadowX: 0,
      shadowY: -6,
    });
    title.node.setScale(0.82, 0.82, 1);
    tween(title.node).to(0.28, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
    addLabel(this.loadingLayer, 'LoadingSub', TEXT.subtitle, 26, PALETTE.brown, 520, 38, 0, 378, { bold: true });
    // Small golden stars around the title.
    const starG = makeNode('LoadingStars', this.loadingLayer, W, H, 0, 0).addComponent(Graphics);
    for (const [sx, sy, sr] of [[-238, 474, 15], [252, 456, 12], [-196, 420, 9], [214, 406, 9]] as const) {
      starG.fillColor = hexColor(PALETTE.gold, 255);
      starG.moveTo(sx, sy + sr);
      starG.lineTo(sx + sr * 0.32, sy + sr * 0.32);
      starG.lineTo(sx + sr, sy);
      starG.lineTo(sx + sr * 0.32, sy - sr * 0.32);
      starG.lineTo(sx, sy - sr);
      starG.lineTo(sx - sr * 0.32, sy - sr * 0.32);
      starG.lineTo(sx - sr, sy);
      starG.lineTo(sx - sr * 0.32, sy + sr * 0.32);
      starG.close();
      starG.fill();
    }

    // Rug mat under the suitcase illustration.
    g.fillColor = hexColor('#2B211A', 32);
    g.ellipse(0, -36, 228, 52);
    g.fill();
    g.fillColor = hexColor('#E7A15A', 255);
    g.ellipse(0, -22, 222, 50);
    g.fill();
    g.lineWidth = 4;
    g.strokeColor = hexColor('#C9863D', 230);
    g.ellipse(0, -22, 222, 50);
    g.stroke();
    g.fillColor = hexColor('#F6CE8F', 255);
    g.ellipse(0, -22, 188, 38);
    g.fill();

    // Suitcase center piece (uses the same Z suitcase art as the game page; vector fallback).
    const hold = makeNode('LoadingSuitcase', this.loadingLayer, 340, 320, 0, 128);
    const hg = hold.addComponent(Graphics);
    if (this.suitcaseFrame) {
      this.addLoadingSuitcaseSprite(hold);
    } else {
      drawRoundRect(hg, -126, -108 - 12, 252, 190, 48, '#8E7455', 255);
      drawRoundRect(hg, -126, -108, 252, 190, 48, PALETTE.orange, 255, PALETTE.orangeDark, 255, 4);
      drawRoundRect(hg, -92, 26, 44, 112, 16, '#FFFCF5', 235);
      drawRoundRect(hg, 48, 26, 44, 112, 16, '#FFFCF5', 235);
      drawRoundRect(hg, -38, -58, 76, 58, 16, '#FFC940', 255, '#9A6B10', 255, 4);
      hg.fillColor = hexColor(PALETTE.gold, 255);
      hg.circle(-118, 20, 14);
      hg.circle(118, 20, 14);
      hg.fill();
    }
    hold.setScale(0.94, 0.94, 1);
    tween(hold)
      .repeatForever(
        tween(hold)
          .to(0.9, { position: new Vec3(0, 138, 0) }, { easing: 'sineInOut' })
          .to(0.9, { position: new Vec3(0, 118, 0) }, { easing: 'sineInOut' }),
      )
      .start();

    // Flying luggage items being packed into the case.
    const flySprites = ['shoe', 'towel', 'camera', 'earphone', 'sunglasses', 'hairdryer'];
    const starts = [
      { x: -238, y: 258 },
      { x: 228, y: 262 },
      { x: -274, y: 96 },
      { x: 276, y: 104 },
      { x: -196, y: -62 },
      { x: 198, y: -76 },
    ];
    flySprites.forEach((spriteKey, i) => {
      const start = starts[i]!;
      const fly = makeNode(`LoadingFly_${i}`, this.loadingLayer, 84, 84, start.x, start.y);
      const fg = fly.addComponent(Graphics);
      drawSoftEllipse(fg, 0, -28, 27, 9, '#2B211A', 30);
      drawSoftEllipse(fg, 0, -23, 27, 10, '#FFFCF5', 120);
      this.createPropSprite(fly, 0, 0, 62, ITEM_COLORS[i % ITEM_COLORS.length]!, spriteKey, 0);
      const target = { x: 0, y: 128 };
      tween(fly)
        .repeatForever(
          tween(fly)
            .delay(i * 0.13)
            .to(0.55, { position: new Vec3(target.x, target.y, 0), scale: new Vec3(0.24, 0.24, 1) }, { easing: 'quadIn' })
            .call(() => {
              if (!fly.isValid) return;
              fly.setPosition(start.x, start.y, 0);
              fly.setScale(1, 1, 1);
            })
            .delay(0.35),
        )
        .start();
    });

    // Loading label + progress bar.
    addLabel(this.loadingLayer, 'LoadingLabel', '正在整理行李，请稍候…', 22, PALETTE.brown, 520, 34, 0, -304, {
      bold: true,
    });
    const barW = 420;
    const barH = 18;
    const barNode = makeNode('LoadingBar', this.loadingLayer, barW, barH + 10, 0, -354);
    const barG = barNode.addComponent(Graphics);
    drawRoundRect(barG, -barW / 2, -barH / 2 - 7, barW, barH, 9, PALETTE.ink, 30);
    drawRoundRect(barG, -barW / 2, -barH / 2, barW, barH, 9, '#EADBC4', 255, PALETTE.wallDark, 255, 2);
    const fill = makeNode('LoadingBarFill', barNode, barW - 8, barH - 6, 0, 0);
    const fillG = fill.addComponent(Graphics);
    drawRoundRect(fillG, -(barW - 8) / 2, -(barH - 6) / 2, barW - 8, barH - 6, 6.5, PALETTE.orange, 255);
    fill.setScale(0.03, 1, 1);
    tween(fill).to(1.55, { scale: new Vec3(1, 1, 1) }, { easing: 'sineInOut' }).start();
    addLabel(this.loadingLayer, 'LoadingTip', '首次加载请耐心等待', 16, PALETTE.inkSoft, 360, 24, 0, -404, { bold: true });

    this.scheduleOnce(() => {
      if (this.screen === 'loading' && this.loadingRunToken === token) {
        this.openLevelRoom(this.defaultRoomLevelIndex());
      }
    }, 1.9);
  }

  private addLoadingSuitcaseSprite(holder: Node): void {
    if (!this.suitcaseFrame || holder.getChildByName('BoardSprite')) return;
    const sp = makeNode('BoardSprite', holder, 316, 294, 0, 4);
    const sprite = sp.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame = this.suitcaseFrame;
  }

  /** Open the room hub for a level: furniture scene + required-item checklist collection phase. */
  private openLevelRoom(index: number): void {
    const level = STORAGE_LEVELS[index];
    if (!level) return;
    this.refreshCanvasSize();
    this.levelIndex = index;
    this.level = level;
    this.config = storageLevelToConfig(level);
    this.game = new StorageGame(this.config);
    this.attempt = (this.attempts[level.id] ?? 0) + 1;
    this.attempts[level.id] = this.attempt;
    this.hintsUsed = 0;
    this.trayRotations = {};
    this.levelStartedAt = Date.now();
    this.screen = 'room';
    this.drag = null;
    this.roomDrag = null;
    this.pointerActive = false;
    this.pressedButton = null;
    this.clearTutorial();
    this.tutorialKind = 'none';
    this.tutorialActive = false;
    this.clearBalanceHelp();
    this.clearHint();
    this.loadingLayer.active = false;
    this.gameLayer.active = false;
    this.homeLayer.active = false;
    this.resultLayer.active = false;
    this.roomLayer.active = true;
    clearLayer(this.dragLayer);
    clearLayer(this.toastLayer);
    this.toastNode = null;
    this.roomRunToken++;
    this.buildRoomLayer();
    this.analytics?.track('level_start', { level_id: level.id, attempt: this.attempt });
  }

  // ------------------------------------------------------- room view controls

  private roomFramePair(): { i0: number; i1: number; f0: RoomP1Frame; f1: RoomP1Frame; t: number } {
    const raw = (this.roomYaw - ROOM_P1_YAW_MIN) / ROOM_P1_YAW_STEP;
    const clamped = Math.max(0, Math.min(ROOM_P1_FRAME_COUNT - 1, raw));
    const i0 = Math.floor(clamped);
    const i1 = Math.min(ROOM_P1_FRAME_COUNT - 1, i0 + 1);
    return { i0, i1, f0: ROOM_P1_FRAMES[i0]!, f1: ROOM_P1_FRAMES[i1]!, t: clamped - i0 };
  }

  private projectRoomLogical(f0: RoomP1Frame, f1: RoomP1Frame, t: number, x: number, y: number, z: number): { x: number; y: number } {
    const l = (a: number, b: number): number => a + (b - a) * t;
    const ox = l(f0.origin[0], f1.origin[0]);
    const oy = l(f0.origin[1], f1.origin[1]);
    const xvx = l(f0.xv[0], f1.xv[0]);
    const xvy = l(f0.xv[1], f1.xv[1]);
    const yvx = l(f0.yv[0], f1.yv[0]);
    const yvy = l(f0.yv[1], f1.yv[1]);
    const zvx = l(f0.zv[0], f1.zv[0]);
    const zvy = l(f0.zv[1], f1.zv[1]);
    return { x: ox + x * xvx + y * yvx + z * zvx, y: oy + x * xvy + y * yvy + z * zvy };
  }

  private roomItemSlotLocal(item: RoomItemState, pair = this.roomFramePair()): { x: number; y: number } {
    if (item.slotIndex < 0) return item.initial;
    const s0 = pair.f0.slots[item.slotIndex];
    if (!s0) return item.initial;
    const s1 = pair.f1.slots[item.slotIndex] ?? s0;
    const x = s0.x + (s1.x - s0.x) * pair.t;
    const surfaceY = s0.surfaceY + (s1.surfaceY - s0.surfaceY) * pair.t;
    const size = s0.size + (s1.size - s0.size) * pair.t;
    const bf = ROOM_P1_ITEM_BOTTOM_FRAC[item.spriteKey] ?? 0.27;
    return { x: x - 360, y: 640 - (surfaceY - size * bf) };
  }

  private roomRugSlotLocal(index: number, total: number, pair = this.roomFramePair()): { x: number; y: number } {
    const cols = Math.min(5, Math.max(1, total));
    const rows = Math.max(1, Math.ceil(total / cols));
    const col = index % cols;
    const row = Math.floor(index / cols);
    const u = cols === 1 ? 0 : (col - (cols - 1) / 2) / (cols === 2 ? 1 : cols === 3 ? 1.2 : cols === 4 ? 1.5 : 1.72);
    const v = rows === 1 ? 0 : (row - (rows - 1) / 2) / (rows === 2 ? 1.25 : 1.48);
    const gx = ROOM_P1_RUG_GRID.cx + u * ROOM_P1_RUG_GRID.rx * 0.72;
    const gy = ROOM_P1_RUG_GRID.cy + v * ROOM_P1_RUG_GRID.ry * 0.72;
    const p = this.projectRoomLogical(pair.f0, pair.f1, pair.t, gx, gy, 0.012);
    return { x: p.x - 360, y: 640 - p.y };
  }

  private currentRoomRugSlotLocal(index: number, total: number): { x: number; y: number } {
    return this.roomRugSlotLocal(index, total);
  }

  private pointInPolygon(px: number, py: number, pts: ReadonlyArray<{ x: number; y: number }>): boolean {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i]!;
      const b = pts[j]!;
      const intersect = a.y > py !== b.y > py && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  private isOverRoomRugViewLocal(x: number, y: number): boolean {
    return this.roomRugLocalOutline.length >= 3 && this.pointInPolygon(x, y, this.roomRugLocalOutline);
  }

  private roomStageToView(x: number, y: number): { x: number; y: number } {
    if (!this.roomView) return { x, y };
    const pos = this.roomView.position;
    const z = this.roomZoom || 1;
    return { x: (x - pos.x) / z, y: (y - pos.y) / z };
  }

  private applyRoomView(): void {
    if (!this.roomView) return;
    const z = this.roomZoom;
    this.roomView.setScale(z, z, 1);
    this.roomView.setPosition(ROOM_VIEW_PIVOT_LOCAL_X * (1 - z), ROOM_VIEW_PIVOT_LOCAL_Y * (1 - z), 0);
    this.refreshRoomViewContent();
    this.updateRoomControllerUi();
  }

  private updateRoomViewSmoothing(deltaTime: number): void {
    const dt = Math.min(Math.max(deltaTime, 0), 0.05);
    if (dt <= 0) return;
    const k = 1 - Math.exp(-dt * 24);
    let changed = false;
    const dy = this.roomYawTarget - this.roomYaw;
    if (Math.abs(dy) > 0.008) {
      this.roomYaw += dy * k;
      changed = true;
    } else if (this.roomYaw !== this.roomYawTarget) {
      this.roomYaw = this.roomYawTarget;
      changed = true;
    }
    const dz = this.roomZoomTarget - this.roomZoom;
    if (Math.abs(dz) > 0.0004) {
      this.roomZoom += dz * k;
      changed = true;
    } else if (this.roomZoom !== this.roomZoomTarget) {
      this.roomZoom = this.roomZoomTarget;
      changed = true;
    }
    if (changed) this.applyRoomView();
  }

  private refreshRoomViewContent(): void {
    if (!this.roomView) return;
    const pair = this.roomFramePair();
    const settled =
      this.roomTouchMode === 'none' &&
      Math.abs(this.roomYaw - this.roomYawTarget) < 0.001 &&
      pair.t <= 0.002;
    let idxA = -1;
    let idxB = -1;
    let frameA: SpriteFrame | null = null;
    let frameB: SpriteFrame | null = null;
    let displayT = 0;
    let isHi = false;
    if (settled) {
      const settledIndex = pair.i0;
      this.requestRoomHiFrame(settledIndex);
      if (this.roomHiFrameIndex === settledIndex && this.roomHiFrame) {
        idxA = settledIndex;
        idxB = settledIndex;
        frameA = this.roomHiFrame;
        frameB = null;
        displayT = 0;
        isHi = true;
      }
    }
    if (!isHi) {
      // Rotation / settling uses the preloaded LO frames; items and rug interpolate between the
      // exact frames that are actually on screen, so they can never drift from the furniture.
      idxA = this.nearestLoadedRoomFrameIndex(pair.i0);
      idxB = this.nearestLoadedRoomFrameIndex(pair.i1);
      frameA = idxA >= 0 ? this.roomLoFrames[idxA]! : null;
      frameB = idxB >= 0 ? this.roomLoFrames[idxB]! : null;
      displayT = idxA === idxB ? 0 : pair.t;
    }
    this.roomDisplayFrameIndexA = idxA;
    this.roomDisplayFrameIndexB = idxB;
    this.roomDisplayT = displayT;
    this.roomDisplayIsHi = isHi;
    if (this.roomBgSpriteA) {
      this.roomBgSpriteA.spriteFrame = frameA;
      this.roomBgSpriteA.node.active = Boolean(frameA);
    }
    if (this.roomBgSpriteB && this.roomBgOpacityB) {
      if (displayT > 0.002 && idxB !== idxA && frameB) {
        this.roomBgSpriteB.spriteFrame = frameB;
        this.roomBgSpriteB.node.active = true;
        this.roomBgOpacityB.opacity = Math.round(displayT * 255);
      } else {
        this.roomBgSpriteB.node.active = false;
        this.roomBgOpacityB.opacity = 0;
      }
    }
    const displayPair = {
      i0: idxA,
      i1: idxB,
      f0: idxA >= 0 ? ROOM_P1_FRAMES[idxA]! : pair.f0,
      f1: idxB >= 0 ? ROOM_P1_FRAMES[idxB]! : idxA >= 0 ? ROOM_P1_FRAMES[idxA]! : pair.f0,
      t: displayT,
    };
    for (const item of Array.from(this.roomItems.values())) {
      if (item.collected || !item.node) continue;
      const pos = this.roomItemSlotLocal(item, displayPair);
      item.initial = pos;
      if (!(this.roomDrag && this.roomDrag.itemId === item.itemId)) {
        item.node.setPosition(pos.x, pos.y, 0);
      }
    }
    this.roomCollected.forEach((id, index) => {
      const item = this.roomItems.get(id);
      if (!item?.node) return;
      const target = this.roomRugSlotLocal(index, this.roomItems.size, displayPair);
      item.node.setPosition(target.x, target.y, 0);
      item.node.setScale(0.88, 0.88, 1);
    });
    const rugGrid = ROOM_P1_RUG_GRID;
    const outline: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < 40; i++) {
      const angle = (Math.PI * 2 * i) / 40;
      const p = this.projectRoomLogical(
        displayPair.f0,
        displayPair.f1,
        displayPair.t,
        rugGrid.cx + Math.cos(angle) * rugGrid.rx,
        rugGrid.cy + Math.sin(angle) * rugGrid.ry,
        0.02,
      );
      outline.push({ x: p.x - 360, y: 640 - p.y });
    }
    this.roomRugLocalOutline = outline;
    const centerP = this.projectRoomLogical(displayPair.f0, displayPair.f1, displayPair.t, rugGrid.cx, rugGrid.cy, 0.02);
    this.roomRugCenterLocal = { x: centerP.x - 360, y: 640 - centerP.y };
    const glowG = this.roomRugGlow?.getComponent(Graphics);
    if (glowG && outline.length >= 3) {
      glowG.clear();
      const center = this.roomRugCenterLocal;
      const scaled = outline.map((pt) => ({
        x: center.x + (pt.x - center.x) * 1.03,
        y: center.y + (pt.y - center.y) * 1.03,
      }));
      glowG.fillColor = hexColor('#FFE9A8', 52);
      glowG.moveTo(scaled[0]!.x, scaled[0]!.y);
      for (let i = 1; i < scaled.length; i++) glowG.lineTo(scaled[i]!.x, scaled[i]!.y);
      glowG.close();
      glowG.fill();
      glowG.lineWidth = 6;
      glowG.strokeColor = hexColor('#FFD45A', 255);
      glowG.moveTo(scaled[0]!.x, scaled[0]!.y);
      for (let i = 1; i < scaled.length; i++) glowG.lineTo(scaled[i]!.x, scaled[i]!.y);
      glowG.close();
      glowG.stroke();
    }
    if (this.roomHintNode && this.roomHintItemId) {
      const item = this.roomItems.get(this.roomHintItemId);
      if (item?.node) this.roomHintNode.setPosition(item.node.position.x, item.node.position.y, 0);
    }
    this.syncRoomFront();
  }

  /** Draw the per-yaw occlusion polygons into a stencil mask Graphics (frame-local coordinates). */
  private drawRoomFrontMask(g: Graphics, frameIndex: number): void {
    const frames = roomP1Occluders();
    // Occluder data was extracted for the original 49 yaw frames (1.25° step); map the 25
    // two-tier frames (2.5° step) onto their even occluder index.
    const occIndex = Math.max(0, Math.min(frames.length - 1, frameIndex * 2));
    const polys = frames[occIndex] ?? [];
    g.clear();
    const ox = ROOM_P1_DISPLAY_W / 2;
    const oy = ROOM_P1_DISPLAY_H / 2;
    for (const poly of polys) {
      const n = poly.length / 2;
      if (n < 3) continue;
      g.moveTo(poly[0]! - ox, oy - poly[1]!);
      for (let i = 1; i < n; i++) g.lineTo(poly[i * 2]! - ox, oy - poly[i * 2 + 1]!);
      g.close();
      g.fill();
    }
  }

  /**
   * Keep the furniture foreground layer in sync with the current frame pair / crossfade weight.
   * Hidden while dragging an item so the held item never slides under the foreground mask.
   */
  private syncRoomFront(): void {
    // The foreground mask re-draws whichever frame the background is currently showing
    // (HI settled frame or LO crossfade pair) so occlusion polygons always match the furniture.
    const idxA = this.roomDisplayFrameIndexA;
    const idxB = this.roomDisplayFrameIndexB;
    const frameA = idxA >= 0
      ? (this.roomDisplayIsHi && this.roomHiFrameIndex === idxA && this.roomHiFrame
          ? this.roomHiFrame
          : this.roomLoFrames[idxA] ?? null)
      : null;
    const frameB = idxB >= 0 ? this.roomLoFrames[idxB] ?? null : null;
    const showA = !this.roomDrag && Boolean(frameA);
    const showB = !this.roomDrag && showA && this.roomDisplayT > 0.002 && idxB !== idxA && Boolean(frameB);
    if (this.roomFrontMaskA && this.roomFrontSpriteA && this.roomFrontGraphicsA) {
      this.roomFrontMaskA.active = showA;
      if (showA) {
        this.roomFrontSpriteA.spriteFrame = frameA;
        if (this.roomFrontBuiltA !== idxA) {
          this.drawRoomFrontMask(this.roomFrontGraphicsA, idxA);
          this.roomFrontBuiltA = idxA;
        }
        if (this.roomFrontOpacityA) this.roomFrontOpacityA.opacity = 255;
      } else {
        this.roomFrontBuiltA = -1;
      }
    }
    if (this.roomFrontMaskB && this.roomFrontSpriteB && this.roomFrontGraphicsB && this.roomFrontOpacityB) {
      this.roomFrontMaskB.active = showB;
      if (showB) {
        this.roomFrontSpriteB.spriteFrame = frameB;
        if (this.roomFrontBuiltB !== idxB) {
          this.drawRoomFrontMask(this.roomFrontGraphicsB, idxB);
          this.roomFrontBuiltB = idxB;
        }
        this.roomFrontOpacityB.opacity = Math.round(this.roomDisplayT * 255);
      } else {
        this.roomFrontOpacityB.opacity = 0;
        this.roomFrontBuiltB = -1;
      }
    }
  }

  private setRoomYaw(yaw: number, immediate = false): void {
    const clamped = Math.max(ROOM_P1_YAW_MIN, Math.min(ROOM_P1_YAW_MAX, yaw));
    if (Math.abs(clamped - this.roomYawTarget) < 0.001 && !immediate) return;
    this.roomYawTarget = clamped;
    if (immediate) {
      this.roomYaw = clamped;
      this.applyRoomView();
    } else {
      this.updateRoomControllerUi();
    }
  }

  private setRoomZoom(zoom: number, immediate = false): void {
    const clamped = Math.max(ROOM_P1_ZOOM_MIN, Math.min(ROOM_P1_ZOOM_MAX, zoom));
    if (Math.abs(clamped - this.roomZoomTarget) < 0.001 && !immediate) return;
    this.roomZoomTarget = clamped;
    if (immediate) {
      this.roomZoom = clamped;
      this.applyRoomView();
    } else {
      this.updateRoomControllerUi();
    }
  }

  /** After a yaw gesture ends, ease to the nearest rendered keyframe so the room rests crisp (no crossfade ghost). */
  private snapRoomYawTarget(): void {
    const stepped = Math.round(this.roomYawTarget / ROOM_P1_YAW_STEP) * ROOM_P1_YAW_STEP;
    const clamped = Math.max(ROOM_P1_YAW_MIN, Math.min(ROOM_P1_YAW_MAX, stepped));
    if (Math.abs(clamped - this.roomYawTarget) < 0.001) return;
    this.roomYawTarget = clamped;
    this.updateRoomControllerUi();
  }

  private buildRoomController(): void {
    if (!this.roomLayer) return;
    const ctrl = makeNode('RoomViewController', this.roomLayer, ROOM_CTRL_HALF_W * 2, ROOM_CTRL_HALF_H * 2, ROOM_CTRL_CENTER_X, ROOM_CTRL_CENTER_Y);
    this.roomControllerNode = ctrl;
    const g = ctrl.addComponent(Graphics);
    drawRoundRect(g, -69, -99 - 5, 138, 198, 22, '#C9A97A', 255);
    drawRoundRect(g, -69, -99, 138, 198, 22, PALETTE.cream, 255, '#E6D2B4', 255, 2.5);
    drawRoundRect(g, -53, 86, 106, 5, 2.5, '#FFFFFF', 150);
    g.fillColor = hexColor('#FFF4E1', 255);
    g.circle(52, 80, 12);
    g.fill();
    g.lineWidth = 1.5;
    g.strokeColor = hexColor('#E6D2B4', 255);
    g.circle(52, 80, 12);
    g.stroke();
    addLabel(ctrl, 'RoomViewTitle', '视角', 17, PALETTE.ink, 60, 24, -44, 80, { bold: true, align: 'left' });
    addLabel(ctrl, 'RoomViewReset', '↺', 16, PALETTE.inkSoft, 24, 24, 52, 80, { bold: true });
    addLabel(ctrl, 'RoomYawLabel', '旋转', 13, PALETTE.brown, 52, 20, -43, 58, { bold: true, align: 'left' });
    this.roomYawValueLabel = addLabel(ctrl, 'RoomYawValue', '0°', 15, PALETTE.orange, 46, 22, 37, 58, { bold: true, align: 'right' });
    addLabel(ctrl, 'RoomZoomLabel', '缩放', 13, PALETTE.brown, 52, 20, -43, 8, { bold: true, align: 'left' });
    this.roomZoomValueLabel = addLabel(ctrl, 'RoomZoomValue', '1.00×', 15, PALETTE.orange, 46, 22, 37, 8, { bold: true, align: 'right' });
    drawRoundRect(g, -55, 41, 110, 6, 3, '#F0E2CC', 255);
    drawRoundRect(g, -1, 38, 2, 12, 1, '#D9C7AD', 255);
    drawRoundRect(g, -55, -11, 110, 6, 3, '#F0E2CC', 255);
    addLabel(ctrl, 'RoomYawMin', '-30°', 11, PALETTE.inkSoft, 40, 14, -40, 27, { bold: true, align: 'left' });
    addLabel(ctrl, 'RoomYawMax', '+30°', 11, PALETTE.inkSoft, 40, 14, 40, 27, { bold: true, align: 'right' });
    addLabel(ctrl, 'RoomZoomMin', '1.0×', 11, PALETTE.inkSoft, 40, 14, -40, -25, { bold: true, align: 'left' });
    addLabel(ctrl, 'RoomZoomMax', '2.4×', 11, PALETTE.inkSoft, 40, 14, 40, -25, { bold: true, align: 'right' });
    g.lineWidth = 1.5;
    g.strokeColor = hexColor('#F0E2CC', 255);
    g.moveTo(-55, -39);
    g.lineTo(55, -39);
    g.stroke();
    addLabel(ctrl, 'RoomViewHint1', '拖动房间也可调整', 10.5, PALETTE.inkSoft, 110, 14, 0, -55, { bold: true });
    addLabel(ctrl, 'RoomViewHint2', '双指缩放 · 左右旋转', 10.5, PALETTE.inkSoft, 110, 14, 0, -71, { bold: true });
    const makeKnob = (name: string): Node => {
      const knob = makeNode(name, ctrl, 20, 20, 0, 0);
      const kg = knob.addComponent(Graphics);
      kg.fillColor = hexColor('#C45512', 255);
      kg.circle(0, -2, 8);
      kg.fill();
      kg.fillColor = hexColor('#FF7A2F', 255);
      kg.circle(0, 0, 8);
      kg.fill();
      kg.lineWidth = 2.5;
      kg.strokeColor = hexColor(PALETTE.cream, 255);
      kg.circle(0, 0, 8);
      kg.stroke();
      return knob;
    };
    this.roomYawKnob = makeKnob('RoomYawKnob');
    this.roomZoomKnob = makeKnob('RoomZoomKnob');
    this.updateRoomControllerUi();
  }

  private updateRoomControllerUi(): void {
    const yawT = (this.roomYawTarget - ROOM_P1_YAW_MIN) / (ROOM_P1_YAW_MAX - ROOM_P1_YAW_MIN);
    if (this.roomYawKnob) this.roomYawKnob.setPosition(-55 + yawT * 110, 44, 0);
    const zoomT = (this.roomZoomTarget - ROOM_P1_ZOOM_MIN) / (ROOM_P1_ZOOM_MAX - ROOM_P1_ZOOM_MIN);
    if (this.roomZoomKnob) this.roomZoomKnob.setPosition(-55 + zoomT * 110, -8, 0);
    if (this.roomYawValueLabel) this.roomYawValueLabel.string = `${Math.round(this.roomYawTarget)}°`;
    if (this.roomZoomValueLabel) this.roomZoomValueLabel.string = `${this.roomZoomTarget.toFixed(2)}×`;
  }

  private roomControllerLocal(x: number, y: number): { x: number; y: number } {
    return { x: x - ROOM_CTRL_CENTER_X, y: y - ROOM_CTRL_CENTER_Y };
  }

  private isInsideRoomController(x: number, y: number): boolean {
    const l = this.roomControllerLocal(x, y);
    return Math.abs(l.x) <= ROOM_CTRL_HALF_W && Math.abs(l.y) <= ROOM_CTRL_HALF_H;
  }

  private hitRoomControllerSlider(x: number, y: number): 'yaw' | 'zoom' | 'reset' | null {
    const l = this.roomControllerLocal(x, y);
    if (Math.abs(l.x) > ROOM_CTRL_HALF_W || Math.abs(l.y) > ROOM_CTRL_HALF_H) return null;
    if (Math.hypot(l.x - 52, l.y - 80) <= 20) return 'reset';
    if (Math.abs(l.x) <= 62 && l.y >= 34 && l.y <= 62) return 'yaw';
    if (Math.abs(l.x) <= 62 && l.y >= -20 && l.y <= 8) return 'zoom';
    return null;
  }

  private updateRoomControllerDrag(p: { x: number; y: number }): void {
    const l = this.roomControllerLocal(p.x, p.y);
    const t = Math.max(0, Math.min(1, (l.x + 55) / 110));
    if (this.roomControllerTouch === 'yaw') {
      this.setRoomYaw(ROOM_P1_YAW_MIN + t * (ROOM_P1_YAW_MAX - ROOM_P1_YAW_MIN));
    } else if (this.roomControllerTouch === 'zoom') {
      this.setRoomZoom(ROOM_P1_ZOOM_MIN + t * (ROOM_P1_ZOOM_MAX - ROOM_P1_ZOOM_MIN));
    }
  }

  private touchToLocal(touch: Touch): { x: number; y: number } {
    const loc = touch.getUILocation();
    const local = this.canvasTransform.convertToNodeSpaceAR(new Vec3(loc.x, loc.y, 0));
    return { x: local.x, y: local.y };
  }

  private onRoomTouchStart(event: EventTouch): void {
    const touch = event.touch;
    if (!touch) return;
    const id = touch.getID();
    const p = this.touchToLocal(touch);
    this.roomTouches.set(id, p);
    if (this.roomTouches.size === 1) {
      this.roomPrimaryTouchId = id;
      this.startRoomGesture(id, p);
    } else if (this.roomTouches.size === 2) {
      this.cancelRoomSingleGesture();
      const pts = Array.from(this.roomTouches.values());
      this.roomPinchStartDist = Math.max(1, Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y));
      this.roomPinchStartZoom = this.roomZoomTarget;
      this.roomTouchMode = 'pinch';
      this.roomControllerTouch = null;
    }
  }

  private startRoomGesture(id: number, p: { x: number; y: number }): void {
    void id;
    const slider = this.hitRoomControllerSlider(p.x, p.y);
    if (slider) {
      this.roomTouchMode = 'controller';
      this.roomControllerTouch = slider;
      if (slider === 'reset') {
        this.setRoomYaw(0, true);
        this.setRoomZoom(1, true);
        this.sfx.play('button', 0.6);
      } else {
        this.updateRoomControllerDrag(p);
      }
      return;
    }
    if (this.isInsideRoomController(p.x, p.y)) {
      this.roomTouchMode = 'controller';
      this.roomControllerTouch = null;
      return;
    }
    const button = this.hitButton(this.roomButtons, p.x, p.y);
    if (button) {
      this.pressedButton = button;
      button.setPressed(true);
      this.roomTouchMode = 'button';
      return;
    }
    const viewPoint = this.roomStageToView(p.x, p.y);
    const drag = this.beginRoomDrag(viewPoint.x, viewPoint.y);
    if (drag) {
      this.roomDrag = drag;
      this.roomTouchMode = 'item';
      return;
    }
    this.roomTouchMode = 'rotate';
    this.roomRotateStartX = p.x;
    this.roomRotateStartYaw = this.roomYawTarget;
  }

  private cancelRoomSingleGesture(): void {
    const wasYawGesture =
      this.roomTouchMode === 'rotate' ||
      (this.roomTouchMode === 'controller' && this.roomControllerTouch === 'yaw');
    if (this.pressedButton) {
      this.pressedButton.setPressed(false);
      this.pressedButton = null;
    }
    if (this.roomDrag) {
      this.cancelRoomDrag();
      this.roomDrag = null;
    }
    this.roomControllerTouch = null;
    this.roomTouchMode = 'none';
    if (wasYawGesture) this.snapRoomYawTarget();
  }

  private onRoomTouchMove(event: EventTouch): void {
    const touch = event.touch;
    if (!touch) return;
    const id = touch.getID();
    const p = this.touchToLocal(touch);
    if (!this.roomTouches.has(id)) return;
    this.roomTouches.set(id, p);
    if (this.roomTouchMode === 'pinch' && this.roomTouches.size >= 2) {
      const pts = Array.from(this.roomTouches.values());
      const dist = Math.max(1, Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y));
      this.setRoomZoom(this.roomPinchStartZoom * (dist / this.roomPinchStartDist));
      return;
    }
    if (id !== this.roomPrimaryTouchId) return;
    if (this.roomTouchMode === 'controller') {
      this.updateRoomControllerDrag(p);
    } else if (this.roomTouchMode === 'button') {
      if (this.pressedButton) this.pressedButton.setPressed(this.pressedButton.contains(p.x, p.y));
    } else if (this.roomTouchMode === 'item') {
      if (this.roomDrag) {
        const vp = this.roomStageToView(p.x, p.y);
        this.updateRoomDrag(vp.x, vp.y);
      }
    } else if (this.roomTouchMode === 'rotate') {
      const dx = p.x - this.roomRotateStartX;
      this.setRoomYaw(this.roomRotateStartYaw + dx * ROOM_YAW_PER_PX);
    }
  }

  private onRoomTouchEnd(event: EventTouch): void {
    const touch = event.touch;
    if (!touch) return;
    const id = touch.getID();
    const p = this.touchToLocal(touch);
    this.roomTouches.delete(id);
    if (this.roomTouchMode === 'pinch') {
      if (this.roomTouches.size < 2) {
        this.roomTouchMode = 'none';
        this.roomControllerTouch = null;
        this.roomPrimaryTouchId = null;
      }
      return;
    }
    if (id !== this.roomPrimaryTouchId) return;
    const mode = this.roomTouchMode;
    const controllerTouch = this.roomControllerTouch;
    this.roomTouchMode = 'none';
    this.roomControllerTouch = null;
    this.roomPrimaryTouchId = null;
    if (mode === 'rotate' || (mode === 'controller' && controllerTouch === 'yaw')) {
      this.snapRoomYawTarget();
    }
    if (mode === 'button') {
      const pressed = this.pressedButton;
      this.pressedButton = null;
      if (pressed) {
        pressed.setPressed(false);
        if (pressed.contains(p.x, p.y) && pressed.enabled) {
          this.sfx.play('button', 0.7);
          pressed.onTap();
        }
      }
      return;
    }
    if (mode === 'item') {
      const rd = this.roomDrag;
      this.roomDrag = null;
      if (rd) {
        const vp = this.roomStageToView(p.x, p.y);
        this.finishRoomDrag(rd, vp.x, vp.y);
      }
    }
  }

  private onRoomTouchCancel(event: EventTouch): void {
    const touch = event.touch;
    if (touch) this.roomTouches.delete(touch.getID());
    this.roomTouches.clear();
    this.cancelRoomSingleGesture();
    this.roomPrimaryTouchId = null;
  }

  private buildRoomLayer(): void {
    if (!this.level || !this.config || !this.roomLayer) return;
    this.roomRunToken++;
    this.roomButtons = [];
    this.roomItems.clear();
    this.roomCollected = [];
    this.roomRequired = [];
    this.roomDrag = null;
    this.roomHintNode = null;
    this.roomHintItemId = null;
    this.roomRugGlow = null;
    this.roomSuitcaseNode = null;
    this.roomNextBanner = null;
    this.roomUndoButton = null;
    this.roomRestartButton = null;
    this.roomHintButton = null;
    this.roomControllerNode = null;
    this.roomYawValueLabel = null;
    this.roomZoomValueLabel = null;
    this.roomYawKnob = null;
    this.roomZoomKnob = null;
    this.roomView = null;
    this.roomBackdrop = null;
    this.roomBgSpriteA = null;
    this.roomBgSpriteB = null;
    this.roomBgOpacityB = null;
    this.roomFrontMaskA = null;
    this.roomFrontMaskB = null;
    this.roomFrontGraphicsA = null;
    this.roomFrontGraphicsB = null;
    this.roomFrontSpriteA = null;
    this.roomFrontSpriteB = null;
    this.roomFrontOpacityA = null;
    this.roomFrontOpacityB = null;
    this.roomFrontBuiltA = -1;
    this.roomFrontBuiltB = -1;
    this.roomTouches.clear();
    this.roomTouchMode = 'none';
    this.roomControllerTouch = null;
    this.roomPrimaryTouchId = null;
    this.pressedButton = null;
    this.roomYaw = 0;
    this.roomZoom = 1;
    this.roomYawTarget = 0;
    this.roomZoomTarget = 1;
    this.roomRugLocalOutline = [];
    this.roomRugCenterLocal = { x: 0, y: 0 };
    clearLayer(this.roomLayer);
    this.roomItemsLayer = null;
    this.roomChecklistLayer = null;

    const levelItems = this.config.items;

    // 1) Required checklist groups (by item sprite type).
    const order: string[] = [];
    const needMap = new Map<string, number>();
    for (const item of levelItems) {
      const key = item.sprite ?? '';
      if (!needMap.has(key)) {
        needMap.set(key, 0);
        order.push(key);
      }
      needMap.set(key, (needMap.get(key) ?? 0) + 1);
    }
    this.roomRequired = order.map((spriteKey) => ({ spriteKey, need: needMap.get(spriteKey) ?? 1 }));

    // 2) Randomly distribute room items across the 14 Blender-calibrated furniture slots.
    const rng = roomRandom(0x524f4f4d ^ Math.imul(this.levelIndex + 1, 2654435761));
    const baseSlots = ROOM_P1_FRAMES[Math.floor(ROOM_P1_FRAME_COUNT / 2)]!.slots;
    type SlotWithIndex = { host: string; x: number; surfaceY: number; size: number; index: number };
    const slots: SlotWithIndex[] = baseSlots.map((slot, index) => ({
      host: slot.host,
      x: slot.x,
      surfaceY: slot.surfaceY,
      size: slot.size,
      index,
    }));
    const byHost = new Map<string, SlotWithIndex[]>();
    for (const slot of slots) {
      const list = byHost.get(slot.host) ?? [];
      list.push(slot);
      byHost.set(slot.host, list);
    }
    for (const [key, list] of Array.from(byHost.entries())) byHost.set(key, shuffledRoom(list, rng));
    const chosenSlots: SlotWithIndex[] = [];
    const usedHosts = new Map<string, number>();
    const hostKeys = shuffledRoom(Array.from(byHost.keys()), rng);
    if (levelItems.length >= hostKeys.length) {
      for (const key of hostKeys) {
        const list = byHost.get(key)!;
        chosenSlots.push(list[0]!);
        usedHosts.set(key, 1);
      }
    }
    const leftovers: SlotWithIndex[] = [];
    for (const key of hostKeys) {
      const list = byHost.get(key)!;
      const startIndex = usedHosts.get(key) ?? 0;
      for (let i = startIndex; i < list.length; i++) leftovers.push(list[i]!);
    }
    for (const slot of shuffledRoom(leftovers, rng)) {
      if (chosenSlots.length >= levelItems.length) break;
      chosenSlots.push(slot);
    }
    levelItems.forEach((item, index) => {
      const slot = chosenSlots[index];
      const spriteKey = item.sprite ?? '';
      const size = slot?.size ?? 52;
      let initial = { x: -200 + (index % 5) * 80, y: 60 };
      if (slot) {
        const bf = ROOM_P1_ITEM_BOTTOM_FRAC[spriteKey] ?? 0.27;
        initial = { x: slot.x - 360, y: 640 - (slot.surfaceY - size * bf) };
      }
      this.roomItems.set(item.id, {
        itemId: item.id,
        spriteKey,
        initial,
        size,
        node: null,
        collected: false,
        slotIndex: slot?.index ?? -1,
      });
    });

    // 3) Full-screen warm cream backdrop + transformed room view (frames / rug glow / items).
    const backdrop = makeNode('RoomBackdrop', this.roomLayer, this.canvasW, this.canvasH, 0, 0);
    const bgG = backdrop.addComponent(Graphics);
    bgG.fillColor = hexColor('#F7ECD9', 255);
    bgG.rect(-this.canvasW / 2, -this.canvasH / 2, this.canvasW, this.canvasH);
    bgG.fill();
    this.roomBackdrop = backdrop;

    const view = makeNode('RoomView', this.roomLayer, this.canvasW, this.canvasH, 0, 0);
    this.roomView = view;
    const bgA = makeNode('RoomBgA', view, ROOM_P1_DISPLAY_W, ROOM_P1_DISPLAY_H, 0, ROOM_FRAME_LOCAL_CENTER_Y);
    const spriteA = bgA.addComponent(Sprite);
    spriteA.sizeMode = Sprite.SizeMode.CUSTOM;
    this.roomBgSpriteA = spriteA;
    const bgB = makeNode('RoomBgB', view, ROOM_P1_DISPLAY_W, ROOM_P1_DISPLAY_H, 0, ROOM_FRAME_LOCAL_CENTER_Y);
    const spriteB = bgB.addComponent(Sprite);
    spriteB.sizeMode = Sprite.SizeMode.CUSTOM;
    this.roomBgSpriteB = spriteB;
    const opacityB = bgB.addComponent(UIOpacity);
    opacityB.opacity = 0;
    this.roomBgOpacityB = opacityB;

    const glow = makeNode('RoomRugGlow', view, 0, 0, 0, 0);
    glow.addComponent(Graphics);
    glow.active = false;
    this.roomRugGlow = glow;

    this.roomItemsLayer = makeNode('RoomItemsLayer', view, this.canvasW, this.canvasH, 0, 0);
    for (const item of Array.from(this.roomItems.values())) {
      const size = item.size;
      const box = Math.max(60, size + 14);
      const node = makeNode(`RoomItem_${item.itemId}`, this.roomItemsLayer, box, box, item.initial.x, item.initial.y);
      const ig = node.addComponent(Graphics);
      drawSoftEllipse(ig, 0, -size * 0.42, size * 0.42, size * 0.15, '#2B211A', 38);
      drawSoftEllipse(ig, 0, -size * 0.33, size * 0.42, size * 0.15, '#FFFCF5', 135);
      const entry = this.itemById(item.itemId);
      const color = ITEM_COLORS[(entry?.index ?? 0) % ITEM_COLORS.length]!;
      this.createPropSprite(node, 0, 0, size, color, item.spriteKey, 0);
      item.node = node;
    }

    // 3b) Furniture foreground occluder layer: the same room frame re-drawn above the items,
    // clipped by per-yaw stencil polygons generated from the Blender occluder proxy passes, so
    // shelf frames / chair back / bed headboard hide overlapping items (no see-through).
    const createRoomFront = (name: string): { node: Node; g: Graphics; sprite: Sprite; op: UIOpacity } => {
      const maskNode = makeNode(name, view, ROOM_P1_DISPLAY_W, ROOM_P1_DISPLAY_H, 0, ROOM_FRAME_LOCAL_CENTER_Y);
      const g = maskNode.addComponent(Graphics);
      g.lineWidth = 1;
      g.fillColor = hexColor('#FFFFFF', 255);
      const mask = maskNode.addComponent(MaskComponent);
      mask.type = MaskComponent.Type.GRAPHICS_STENCIL;
      const spriteNode = makeNode(`${name}Sprite`, maskNode, ROOM_P1_DISPLAY_W, ROOM_P1_DISPLAY_H, 0, 0);
      const sprite = spriteNode.addComponent(Sprite);
      sprite.sizeMode = Sprite.SizeMode.CUSTOM;
      const op = spriteNode.addComponent(UIOpacity);
      op.opacity = 255;
      return { node: maskNode, g, sprite, op };
    };
    const frontA = createRoomFront('RoomFrontA');
    const frontB = createRoomFront('RoomFrontB');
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

    // 4) Fixed UI overlays: checklist, header, bottom actions, next-level prompt, view controller.
    this.roomChecklistLayer = makeNode('RoomChecklistLayer', this.roomLayer, this.canvasW, this.canvasH, 0, 0);
    this.refreshRoomChecklist();
    this.buildRoomHeader();
    this.buildRoomActions();
    this.refreshRoomActions();
    const nextExists = this.levelIndex + 1 < STORAGE_LEVELS.length;
    if (nextExists && (this.progress.stars[this.level.id] ?? 0) > 0) {
      const next = new GameButton({
        parent: this.roomLayer,
        name: 'RoomNextLevel',
        text: `下一关 · 第 ${this.levelIndex + 2} 关`,
        x: 0,
        y: -396,
        w: 336,
        h: 88,
        fontSize: 28,
        variant: 'primary',
        radius: 28,
        onTap: () => this.openLevelRoom(this.levelIndex + 1),
      });
      this.roomNextBanner = next.node;
      this.roomButtons.push(next);
    }
    this.loadRoomFrames();
    this.buildRoomController();
    this.applyRoomView();
  }

  private buildRoomHeader(): void {
    if (!this.level || !this.roomLayer) return;
    const headerY = this.topSafe - 48;
    const plaqueW = 366;
    const plaqueH = 70;
    const plaque = makeNode('RoomLevelPlaque', this.roomLayer, plaqueW, plaqueH, 0, headerY);
    const pg = plaque.addComponent(Graphics);
    drawRoundRect(pg, -plaqueW / 2, -plaqueH / 2 - 9, plaqueW, plaqueH, 28, PALETTE.ink, 20);
    drawRoundRect(pg, -plaqueW / 2, -plaqueH / 2 - 5, plaqueW, plaqueH, 28, PALETTE.lip, 255);
    drawRoundRect(
      pg,
      -plaqueW / 2,
      -plaqueH / 2,
      plaqueW,
      plaqueH,
      28,
      PALETTE.cream,
      255,
      PALETTE.wallDark,
      255,
      2.5,
    );
    drawRoundRect(pg, -plaqueW / 2 + 24, plaqueH / 2 - 13, plaqueW - 48, 6, 3, '#FFFFFF', 215);
    const tierName = TIER_LABEL[this.level.difficulty_tier] ?? '';
    addLabel(plaque, 'RoomLevelTitle', `第 ${this.levelIndex + 1} 关 · ${tierName}`, 30, PALETTE.ink, plaqueW - 30, 44, 0, 1, {
      bold: true,
      shrink: true,
    });

    const makeArrow = (dir: -1 | 1, enabled: boolean, onTap: () => void): void => {
      const btn = new GameButton({
        parent: this.roomLayer!,
        name: dir < 0 ? 'RoomPrevLevel' : 'RoomNextLevelArrow',
        text: '',
        x: dir * 278,
        y: headerY,
        w: 88,
        h: 88,
        fontSize: 20,
        radius: 44,
        customDraw: (cg, _w, _h, enabled) => {
          const on = enabled;
          cg.fillColor = hexColor(PALETTE.ink, on ? 22 : 10);
          cg.circle(0, -8, 38);
          cg.fill();
          cg.fillColor = hexColor(on ? PALETTE.lip : PALETTE.disabledLip, 255);
          cg.circle(0, -5, 39);
          cg.fill();
          cg.fillColor = hexColor(on ? PALETTE.cream : PALETTE.disabledFill, 255);
          cg.circle(0, 0, 38);
          cg.fill();
          cg.lineWidth = 2.5;
          cg.strokeColor = hexColor(on ? PALETTE.wallDark : PALETTE.disabledStroke, 255);
          cg.circle(0, 0, 38);
          cg.stroke();
          cg.lineWidth = 5.5;
          cg.strokeColor = hexColor(on ? PALETTE.ink : PALETTE.disabled, 255);
          const s = dir;
          cg.moveTo(s * -5, 11);
          cg.lineTo(s * 5, 0);
          cg.lineTo(s * -5, -10);
          cg.stroke();
        },
        onTap,
      });
      btn.label.node.active = false;
      btn.setEnabled(enabled);
      this.roomButtons.push(btn);
    };
    const prevEnabled = this.levelIndex > 0;
    const unlocked = Math.max(1, Math.floor(this.progress.unlocked));
    const nextEnabled = this.levelIndex + 1 < STORAGE_LEVELS.length && this.levelIndex + 1 < unlocked;
    makeArrow(-1, prevEnabled, () => {
      if (this.levelIndex > 0) this.openLevelRoom(this.levelIndex - 1);
    });
    makeArrow(1, nextEnabled, () => {
      if (this.levelIndex + 1 < STORAGE_LEVELS.length && this.levelIndex + 1 < unlocked) {
        this.openLevelRoom(this.levelIndex + 1);
      } else {
        this.showToast(TEXT.toastLocked);
      }
    });
  }

  private refreshRoomChecklist(): void {
    const layer = this.roomChecklistLayer;
    if (!layer) return;
    clearLayer(layer);
    const totalItems = this.roomItems.size;
    const collectedCounts = new Map<string, number>();
    for (const id of this.roomCollected) {
      const item = this.roomItems.get(id);
      if (!item) continue;
      collectedCounts.set(item.spriteKey, (collectedCounts.get(item.spriteKey) ?? 0) + 1);
    }
    const groups = this.roomRequired;
    const perRow = 7;
    const rows = Math.max(1, Math.ceil(groups.length / perRow));
    const panelW = 668;
    const panelH = 34 + rows * 42 + 10;
    const panelTop = 432;
    const panelCenterY = panelTop - panelH / 2;
    const panel = makeNode('RoomChecklist', layer, panelW, panelH, 0, panelCenterY);
    const g = panel.addComponent(Graphics);
    drawRoundRect(g, -panelW / 2, -panelH / 2 - 8, panelW, panelH, 24, PALETTE.ink, 18);
    drawRoundRect(g, -panelW / 2, -panelH / 2 - 4, panelW, panelH, 24, PALETTE.lip, 255);
    drawRoundRect(g, -panelW / 2, -panelH / 2, panelW, panelH, 24, PALETTE.cream, 252, PALETTE.cardStroke, 255, 2.2);
    drawRoundRect(g, -panelW / 2 + 20, panelH / 2 - 11, panelW - 40, 5, 2.5, '#FFFFFF', 210);

    const headerY = panelH / 2 - 18;
    addLabel(panel, 'ChecklistTitle', '待收纳清单', 20, PALETTE.ink, 150, 28, -panelW / 2 + 92, headerY, {
      bold: true,
      align: 'left',
    });
    addLabel(panel, 'ChecklistHint', '把物品从家具拖到地毯上', 16, PALETTE.inkSoft, 250, 24, 52, headerY, {
      bold: true,
    });
    addLabel(
      panel,
      'ChecklistProgress',
      `${this.roomCollected.length}/${totalItems}`,
      20,
      PALETTE.orangeDark,
      110,
      28,
      panelW / 2 - 74,
      headerY,
      { bold: true, align: 'right' },
    );

    const chipW = 84;
    const gap = 4;
    const totalW = perRow * chipW + (perRow - 1) * gap;
    const firstX = -totalW / 2 + chipW / 2;
    for (let i = 0; i < groups.length; i++) {
      const group = groups[i]!;
      const got = collectedCounts.get(group.spriteKey) ?? 0;
      const done = got >= group.need;
      const row = Math.floor(i / perRow);
      const col = i % perRow;
      const chip = makeNode(`CheckChip_${i}`, panel, chipW, 38, firstX + col * (chipW + gap), panelH / 2 - 55 - row * 42);
      const cg = chip.addComponent(Graphics);
      drawRoundRect(cg, -chipW / 2, -19, chipW, 38, 12, done ? '#E7F6EC' : '#FFF7E8', 255, done ? '#8EDFA4' : '#EAD8BC', 255, 1.8);
      this.addChecklistMiniIcon(chip, group.spriteKey, -22, 0, 34);
      const text = done ? '✓' : group.need > 1 ? `${got}/${group.need}` : `×${group.need}`;
      addLabel(chip, 'CheckCount', text, done ? 20 : 16, done ? PALETTE.greenDark : PALETTE.ink, 38, 26, 18, 0, {
        bold: true,
      });
    }
  }

  private addChecklistMiniIcon(parent: Node, spriteKey: string, x: number, y: number, size: number): void {
    const frame = this.propFrame(spriteKey, 0);
    if (frame) {
      const icon = makeNode('MiniIcon', parent, size, size, x, y);
      const sprite = icon.addComponent(Sprite);
      sprite.sizeMode = Sprite.SizeMode.CUSTOM;
      sprite.spriteFrame = frame;
      return;
    }
    addLabel(parent, 'MiniGlyph', SPRITE_GLYPH[spriteKey] ?? '?', Math.round(size * 0.58), PALETTE.ink, size, size, x, y, {
      bold: true,
    });
  }

  private drawRoomActionBadge(g: Graphics, kind: 'overview' | 'undo' | 'restart' | 'hint', enabled: boolean): void {
    const cx = -30;
    const cy = 0;
    const radius = 18;
    const colorsEnabled = {
      overview: { bg: '#E8F4E5', stroke: '#9FD4A8', ink: '#2E7D4F' },
      undo: { bg: '#E3F4FD', stroke: '#9DD7F2', ink: '#2B7FA8' },
      restart: { bg: '#FFF3CC', stroke: '#EBCB73', ink: '#8A5E0C' },
      hint: { bg: '#FFFCF5', stroke: '#FFD6B4', ink: '#FF7A2F' },
    } as const;
    const colors = enabled ? colorsEnabled[kind] : { bg: '#E2D6C5', stroke: '#C9B79E', ink: '#B6A590' };
    g.fillColor = hexColor(colors.bg, 255);
    g.circle(cx, cy, radius);
    g.fill();
    g.lineWidth = 2.2;
    g.strokeColor = hexColor(colors.stroke, 255);
    g.circle(cx, cy, radius);
    g.stroke();
    if (kind === 'overview') {
      drawRoundRect(g, cx - 7.5, cy + 1.5, 6.5, 6.5, 1.8, colors.ink, 255);
      drawRoundRect(g, cx + 1, cy + 1.5, 6.5, 6.5, 1.8, colors.ink, 255);
      drawRoundRect(g, cx - 7.5, cy - 8, 6.5, 6.5, 1.8, colors.ink, 255);
      drawRoundRect(g, cx + 1, cy - 8, 6.5, 6.5, 1.8, colors.ink, 255);
      return;
    }
    if (kind === 'undo') {
      const r = 7.2;
      this.strokeIconArc(g, cx, cy, r, -35, 165, colors.ink, 3.4);
      const endAngle = (165 * Math.PI) / 180;
      this.fillIconArrowHead(
        g,
        cx + Math.cos(endAngle) * r,
        cy + Math.sin(endAngle) * r,
        -Math.sin(endAngle),
        Math.cos(endAngle),
        9,
        colors.ink,
      );
      g.lineWidth = 3.4;
      g.strokeColor = hexColor(colors.ink, 255);
      g.moveTo(cx + r * Math.cos((-35 * Math.PI) / 180), cy + r * Math.sin((-35 * Math.PI) / 180));
      g.lineTo(cx + 5.2, cy - 6.4);
      g.stroke();
      return;
    }
    if (kind === 'restart') {
      const r = 7.4;
      this.strokeIconArc(g, cx, cy, r, 345, 45, colors.ink, 3.4);
      const endAngle = (45 * Math.PI) / 180;
      this.fillIconArrowHead(
        g,
        cx + Math.cos(endAngle) * r,
        cy + Math.sin(endAngle) * r,
        Math.sin(endAngle),
        -Math.cos(endAngle),
        9,
        colors.ink,
      );
      return;
    }
    // Hint: line bulb.
    g.lineWidth = 2.4;
    g.strokeColor = hexColor(colors.ink, 255);
    g.circle(cx, cy + 1.8, 5.4);
    g.stroke();
    g.moveTo(cx - 3.5, cy - 4.3);
    g.lineTo(cx + 3.5, cy - 4.3);
    g.moveTo(cx - 2.4, cy - 7.1);
    g.lineTo(cx + 2.4, cy - 7.1);
    g.stroke();
  }

  private roomActionButton(
    name: string,
    label: string,
    x: number,
    kind: 'overview' | 'undo' | 'restart' | 'hint',
    primary: boolean,
    onTap: () => void,
  ): GameButton {
    return new GameButton({
      parent: this.roomLayer,
      name,
      text: label,
      x,
      y: this.actionY,
      w: 154,
      h: 88,
      fontSize: 26,
      variant: primary ? 'primary' : 'secondary',
      radius: 26,
      labelX: 22,
      labelColor: primary ? PALETTE.cream : PALETTE.ink,
      icon: (g, _color, enabled) => this.drawRoomActionBadge(g, kind, enabled),
      onTap,
    });
  }

  private buildRoomActions(): void {
    if (!this.roomLayer) return;
    const xs = [-246, -82, 82, 246];
    const overview = this.roomActionButton('RoomOverview', '总览', xs[0]!, 'overview', false, () => {
      if (this.roomDrag) return;
      this.showHome();
    });
    this.roomUndoButton = this.roomActionButton('RoomUndo', '撤销', xs[1]!, 'undo', false, () => this.onRoomUndoTap());
    this.roomRestartButton = this.roomActionButton('RoomRestart', '重开', xs[2]!, 'restart', false, () =>
      this.onRoomRestartTap(),
    );
    this.roomHintButton = this.roomActionButton('RoomHint', '提示', xs[3]!, 'hint', true, () => this.onRoomHintTap());
    this.roomButtons.push(overview, this.roomUndoButton, this.roomRestartButton, this.roomHintButton);
  }

  private refreshRoomActions(): void {
    if (this.roomUndoButton) this.roomUndoButton.setEnabled(this.roomCollected.length > 0);
    if (this.roomRestartButton) this.roomRestartButton.setEnabled(true);
    if (this.roomHintButton) this.roomHintButton.setEnabled(this.roomCollected.length < this.roomItems.size);
  }

  private clearRoomHint(): void {
    if (this.roomHintNode && this.roomHintNode.isValid) {
      Tween.stopAllByTarget(this.roomHintNode);
      this.roomHintNode.destroy();
    }
    this.roomHintNode = null;
    this.roomHintItemId = null;
  }

  private beginRoomDrag(x: number, y: number): RoomDragState | null {
    if (!this.roomItemsLayer || this.screen !== 'room') return null;
    let best: RoomItemState | null = null;
    let bestDist = 44;
    for (const item of Array.from(this.roomItems.values())) {
      if (item.collected || !item.node || !item.node.isValid) continue;
      const dist = Math.hypot(item.node.position.x - x, item.node.position.y - y);
      if (dist <= bestDist) {
        bestDist = dist;
        best = item;
      }
    }
    if (!best || !best.node) return null;
    this.clearRoomHint();
    const node = best.node;
    node.setSiblingIndex(this.roomItemsLayer.children.length - 1);
    tween(node).to(0.08, { scale: new Vec3(1.14, 1.14, 1) }, { easing: 'quadOut' }).start();
    this.sfx.play('pickup', 0.75);
    if (this.roomRugGlow) this.roomRugGlow.active = false;
    // Hide the furniture foreground while an item is dragged so it stays on top of everything.
    if (this.roomFrontMaskA) this.roomFrontMaskA.active = false;
    if (this.roomFrontMaskB) this.roomFrontMaskB.active = false;
    this.roomFrontBuiltA = -1;
    this.roomFrontBuiltB = -1;
    return {
      itemId: best.itemId,
      offsetX: node.position.x - x,
      offsetY: node.position.y - y,
      startX: x,
      startY: y,
    };
  }

  private updateRoomDrag(x: number, y: number): void {
    const rd = this.roomDrag;
    if (!rd) return;
    const item = this.roomItems.get(rd.itemId);
    if (!item?.node) return;
    item.node.setPosition(x + rd.offsetX, y + rd.offsetY, 0);
    if (this.roomRugGlow) this.roomRugGlow.active = this.isOverRoomRugViewLocal(x, y);
  }

  private finishRoomDrag(rd: RoomDragState, x: number, y: number): void {
    const item = this.roomItems.get(rd.itemId);
    if (this.roomRugGlow) this.roomRugGlow.active = false;
    this.roomDrag = null;
    this.syncRoomFront();
    if (!item?.node) return;
    if (this.isOverRoomRugViewLocal(x, y)) {
      this.collectRoomItem(item);
    } else {
      const node = item.node;
      this.sfx.play('invalid', 0.45);
      tween(node)
        .to(0.18, { position: new Vec3(item.initial.x, item.initial.y, 0), scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' })
        .start();
    }
  }

  private cancelRoomDrag(): void {
    const rd = this.roomDrag;
    if (this.roomRugGlow) this.roomRugGlow.active = false;
    this.roomDrag = null;
    this.syncRoomFront();
    if (!rd) return;
    const item = this.roomItems.get(rd.itemId);
    const node = item?.node;
    if (node && node.isValid) {
      tween(node)
        .to(0.14, { position: new Vec3(item!.initial.x, item!.initial.y, 0), scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' })
        .start();
    }
  }

  private collectRoomItem(item: RoomItemState): void {
    if (item.collected || !item.node) return;
    item.collected = true;
    this.roomCollected.push(item.itemId);
    this.clearRoomHint();
    const target = this.currentRoomRugSlotLocal(this.roomCollected.length - 1, this.roomItems.size);
    const node = item.node;
    tween(node)
      .to(0.15, { position: new Vec3(target.x, target.y, 0), scale: new Vec3(0.88, 0.88, 1) }, { easing: 'backOut' })
      .start();
    this.sfx.play('place', 0.9);
    this.refreshRoomChecklist();
    this.refreshRoomActions();
    if (this.roomCollected.length >= this.roomItems.size) {
      if (this.roomHintButton) this.roomHintButton.setEnabled(false);
      this.showToast('清单齐了！开始装箱');
      const token = this.roomRunToken;
      this.scheduleOnce(() => {
        if (
          this.screen === 'room' &&
          this.roomRunToken === token &&
          this.roomCollected.length >= this.roomItems.size
        ) {
          this.enterLevel(this.levelIndex, true);
        }
      }, 0.55);
    }
  }

  private onRoomUndoTap(): void {
    if (this.screen !== 'room' || this.roomCollected.length === 0) return;
    const id = this.roomCollected.pop()!;
    const item = this.roomItems.get(id);
    if (item?.node) {
      item.collected = false;
      const node = item.node;
      tween(node)
        .to(0.18, { position: new Vec3(item.initial.x, item.initial.y, 0), scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
        .start();
    }
    this.clearRoomHint();
    this.sfx.play('button', 0.7);
    this.refreshRoomChecklist();
    this.refreshRoomActions();
    this.showToast('已放回原处');
  }

  private onRoomRestartTap(): void {
    if (this.screen !== 'room') return;
    this.sfx.play('button', 0.7);
    this.clearRoomHint();
    this.buildRoomLayer();
  }

  private onRoomHintTap(): void {
    if (this.screen !== 'room' || !this.roomItemsLayer) return;
    const item = Array.from(this.roomItems.values()).find((entry) => !entry.collected && entry.node);
    if (!item || !item.node) return;
    this.clearRoomHint();
    const ring = makeNode('RoomHintRing', this.roomView ?? this.roomLayer, 80, 80, item.node.position.x, item.node.position.y);
    const rg = ring.addComponent(Graphics);
    rg.lineWidth = 5;
    rg.strokeColor = hexColor(PALETTE.gold, 255);
    rg.circle(0, 0, 32);
    rg.stroke();
    rg.lineWidth = 2.5;
    rg.strokeColor = hexColor(PALETTE.cream, 230);
    rg.circle(0, 0, 27);
    rg.stroke();
    tween(ring)
      .repeatForever(
        tween(ring)
          .to(0.45, { scale: new Vec3(1.14, 1.14, 1) }, { easing: 'sineInOut' })
          .to(0.45, { scale: new Vec3(1, 1, 1) }, { easing: 'sineInOut' }),
      )
      .start();
    this.roomHintNode = ring;
    this.roomHintItemId = item.itemId;
    this.hintsUsed++;
    const name = SPRITE_NAME[item.spriteKey] ?? '物品';
    this.showToast(`把「${name}」拖到地毯上`);
    this.sfx.play('button', 0.65);
    if (this.level) {
      this.analytics?.track('hint_request', {
        level_id: this.level.id,
        attempt: this.attempt,
        hint_type: 'free',
      });
    }
  }

  /**
   * Enter the suitcase packing phase. When `fromRoom` is true the collection pre-phase in the
   * room just completed, so attempt / timer / hint counters are kept and no second level_start
   * event is sent.
   */
  private enterLevel(index: number, fromRoom = false): void {
    const level = STORAGE_LEVELS[index];
    if (!level) return;
    this.refreshCanvasSize();
    if (!fromRoom) {
      this.levelIndex = index;
      this.level = level;
      this.config = storageLevelToConfig(level);
      this.attempt = (this.attempts[level.id] ?? 0) + 1;
      this.attempts[level.id] = this.attempt;
      this.hintsUsed = 0;
      this.levelStartedAt = Date.now();
      this.analytics?.track('level_start', { level_id: level.id, attempt: this.attempt });
    }
    this.game = new StorageGame(this.config!);
    this.trayRotations = {};
    this.screen = 'playing';
    this.releaseAllRoomFrames();
    this.drag = null;
    this.roomDrag = null;
    this.pointerActive = false;
    this.pressedButton = null;
    this.loadingLayer.active = false;
    this.roomLayer.active = false;
    this.homeLayer.active = false;
    this.resultLayer.active = false;
    this.gameLayer.active = true;
    clearLayer(this.dragLayer);
    clearLayer(this.toastLayer);
    this.toastNode = null;
    this.buildGameLayer();
  }

  private buildGameLayer(): void {
    if (!this.level || !this.config || !this.game) return;
    this.clearTutorial();
    clearLayer(this.gameLayer);
    this.clearBalanceHelp();
    this.tutorialKind = 'none';
    this.tutorialActive = false;
    this.placedNodes.clear();
    this.trayNodes.clear();
    this.gameButtons = [];
    this.suitcaseNode = null;
    this.boardBaseGraphics = null;
    this.boardItemsRoot = null;
    this.boardPropsRoot = null;
    this.placedFootprintNodes.clear();
    this.placedBadgeNodes.clear();
    this.placedBadgeAnchors.clear();
    this.hintNode = null;
    this.hintGraphics = null;
    this.balanceMarkerNode = null;
    this.balanceMarkerGraphics = null;
    this.balanceMarkerAlpha = 1;
    this.balanceMarkerX = 0;
    this.balanceMarkerY = 0;
    this.balanceMarkerBalanced = true;
    this.balanceMarkerDrawn = false;
    this.balanceMarkerSignature = '';
    this.balanceMarkerPulseTime = 0;
    this.balanceMarkerPulsing = false;
    this.trayRoot = null;
    this.titleLabel = null;
    this.subtitleLabel = null;
    this.balanceBadgeNode = null;
    this.balanceBadgeLabel = null;
    this.balanceStateLabel = null;
    this.balanceBadgeGraphics = null;
    this.undoButton = null;
    this.restartButton = null;
    this.hintButton = null;
    this.suitcaseShadowNode = null;
    this.suitcaseFrontNode = null;
    this.badgeRoot = null;
    this.imbalanceCountdownNode = null;
    this.imbalanceCountdownLabel = null;
    this.imbalanceCountdownTenths = -1;
    this.imbalanceCountdownSecond = -1;
    this.slideAnimation = null;
    this.boardPivot = null;
    this.boardGroup = null;
    this.lastBalanceOut = false;
    this.balanceBubbleNorm = 0;

    this.computeTraySlots();
    const cols = this.config.board.width;
    const rows = this.config.board.height;
    this.boardCam = suitcaseBoardCamera(cols, rows, this.boardCenterX, this.boardCenterY);
    this.boardPivot = makeNode('BoardPivot', this.gameLayer, 0, 0, this.boardCenterX, this.boardCenterY);
    this.boardGroup = makeNode('BoardGroup', this.boardPivot, 0, 0, -this.boardCenterX, -this.boardCenterY);

    this.createSuitcaseNode();

    const baseNode = makeNode('BoardBase', this.boardGroup, 0, 0, 0, 0);
    this.boardBaseGraphics = baseNode.addComponent(Graphics);
    this.drawBoardBaseGraphics();

    this.boardItemsRoot = makeNode('BoardItems', this.boardGroup, 0, 0, 0, 0);

    this.hintNode = makeNode('HintLayer', this.boardGroup, 0, 0, 0, 0);
    this.hintGraphics = this.hintNode.addComponent(Graphics);

    this.balanceMarkerNode = makeNode('ComMarker', this.boardGroup, 0, 0, 0, 0);
    this.balanceMarkerGraphics = this.balanceMarkerNode.addComponent(Graphics);
    // Opacity is baked into the Graphics colours when redrawing (UIOpacity does not partially
    // fade Graphics), resetting to 1 on every center-of-mass recalculation then pulsing.

    // Standing props live in their own layer above all floor decals (footprints, hints, marker),
    // back-to-front sorted, so a lower item's footprint can never cover an upper item's model.
    this.boardPropsRoot = makeNode('BoardProps', this.boardGroup, 0, 0, 0, 0);

    // Near-rim overlay above dots/footprints/items; weight-number badges sit above the rim too.
    this.createSuitcaseFrontNode();
    this.badgeRoot = makeNode('BadgeLayer', this.boardGroup, 0, 0, 0, 0);
    this.arrangeBoardOverlays(false);

    this.trayRoot = makeNode('TrayLayer', this.gameLayer, 0, 0, 0, 0);

    this.buildHud();
    this.buildActionBar();
    this.renderGame();
    this.setupTutorial();
  }

  private createSuitcaseNode(): void {
    if (!this.suitcaseFrame || !this.gameLayer || this.suitcaseNode) return;
    const parent = this.boardGroup ?? this.gameLayer;
    // Soft baked-style contact shadow under the Z suitcase.
    const shadow = makeNode('SuitcaseShadow', parent, 0, 0, this.boardCenterX, this.boardCenterY);
    const sg = shadow.addComponent(Graphics);
    const shadowY = -Z_VISIBLE_HALF_H + 38 * Z_LAYOUT_SCALE;
    drawSoftEllipse(sg, 0, shadowY, 226 * Z_LAYOUT_SCALE, 40 * Z_LAYOUT_SCALE, '#5A3714', 14);
    drawSoftEllipse(sg, 0, shadowY, 190 * Z_LAYOUT_SCALE, 28 * Z_LAYOUT_SCALE, '#5A3714', 18);
    drawSoftEllipse(sg, 0, shadowY, 150 * Z_LAYOUT_SCALE, 17 * Z_LAYOUT_SCALE, '#5A3714', 20);
    this.suitcaseShadowNode = shadow;

    const node = makeNode(
      'Suitcase',
      parent,
      Z_FRAME_W * Z_SCALE,
      Z_FRAME_H * Z_SCALE,
      this.boardCenterX + Z_DOT_OFFSET_X,
      this.boardCenterY + Z_DOT_OFFSET_Y,
    );
    const sprite = node.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame = this.suitcaseFrame;
    shadow.setSiblingIndex(0);
    node.setSiblingIndex(1);
    this.suitcaseNode = node;
  }

  private createSuitcaseFrontNode(): void {
    if (!this.suitcaseFrontFrame || !this.boardGroup || !this.gameLayer) return;
    if (this.suitcaseFrontNode && this.suitcaseFrontNode.isValid) return;
    const node = makeNode(
      'SuitcaseFront',
      this.boardGroup,
      Z_FRAME_W * Z_SCALE,
      Z_FRAME_H * Z_SCALE,
      this.boardCenterX + Z_DOT_OFFSET_X,
      this.boardCenterY + Z_DOT_OFFSET_Y,
    );
    const sprite = node.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame = this.suitcaseFrontFrame;
    this.suitcaseFrontNode = node;
    this.arrangeBoardOverlays(false);
  }

  /**
   * Keep board overlay order deterministic inside BoardGroup:
   *   ... items/hints/marker < SuitcaseFront < BadgeLayer < (ghost + highlight when outside the rim).
   * Ghosts inside the board tuck behind the near rim; ghosts moved outside the board rise above it
   * so they rest on top of the box instead of clipping through the rim.
   */
  private arrangeBoardOverlays(ghostAboveFront: boolean): void {
    const group = this.boardGroup;
    if (!group) return;
    const front = this.suitcaseFrontNode;
    const badges = this.badgeRoot;
    if (front && front.isValid) front.setSiblingIndex(group.children.length - 1);
    if (badges && badges.isValid) badges.setSiblingIndex(group.children.length - 1);
    // Centre-of-mass marker stays visible above items, weight labels and the near rim.
    if (this.balanceMarkerNode && this.balanceMarkerNode.isValid) {
      this.balanceMarkerNode.setSiblingIndex(group.children.length - 1);
    }
    if (ghostAboveFront && this.drag) {
      const highlight = this.drag.highlightNode;
      const ghost = this.drag.ghostNode;
      if (highlight && highlight.isValid) highlight.setSiblingIndex(group.children.length - 1);
      if (ghost && ghost.isValid) ghost.setSiblingIndex(group.children.length - 1);
    }
  }

  private drawBoardBaseGraphics(): void {
    if (!this.boardBaseGraphics || !this.boardCam || !this.config) return;
    const g = this.boardBaseGraphics;
    const cols = this.config.board.width;
    const rows = this.config.board.height;
    g.clear();
    // The Z suitcase render ships a clean lining; every white dot is drawn here at the
    // centre of a logical cell, so dots always equal placeable cell centres for 6x6 / 7x7 / 8x8.
    const dotRadius = Math.max(3.4, Math.min(5.1, Math.abs(this.boardCam.tw) * 0.066));
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const center = isoGridToScreen(this.boardCam, col, row);
        g.fillColor = hexColor('#1E3B2C', 80);
        g.ellipse(center.x, center.y - dotRadius * 0.35, dotRadius * 1.05, dotRadius * 0.95);
        g.fill();
        g.fillColor = hexColor('#EFE0B8', 255);
        g.circle(center.x, center.y, dotRadius);
        g.fill();
        g.fillColor = hexColor('#FFF8E6', 235);
        g.circle(center.x - dotRadius * 0.28, center.y + dotRadius * 0.3, dotRadius * 0.46);
        g.fill();
      }
    }
    // Blocked cells cover their dots; balance band is drawn above the dots.
    for (const cell of this.config.board.blocked ?? []) {
      drawBlockedCell(g, this.boardCam, cell.x, cell.y);
    }
    const balance = this.config.balance;
    if (balance?.enabled) {
      drawBalanceZone(g, this.boardCam, cols, rows, balance.toleranceRatio ?? 0.35);
    }
  }

  private computeTraySlots(): void {
    this.traySlots = {};
    if (!this.config) return;
    const items = this.config.items;
    const candidates = [72, 66, 60, 54, 48, 42, 38, 34, 30, 26, 22, 18];
    let chosenTw = 18;
    let chosenRows: TrayRowItem[][] = [];

    for (const tw of candidates) {
      const rows: TrayRowItem[][] = [];
      let current: TrayRowItem[] = [];
      let currentWidth = 0;
      let totalHeight = 0;
      let fits = true;
      for (const item of items) {
        const layout = isoMirrorLayout(shapeAtRotation(item.cells, 0), tw, 0, 0);
        const w = layout.bounds.width + 16;
        const h = layout.bounds.height + 16;
        if (w > SCATTER_WIDTH) {
          fits = false;
          break;
        }
        if (current.length > 0 && currentWidth + w > SCATTER_WIDTH) {
          rows.push(current);
          totalHeight += this.rowHeight(current) + 4;
          current = [];
          currentWidth = 0;
        }
        current.push({ id: item.id, w, h });
        currentWidth += w;
      }
      if (!fits) continue;
      if (current.length > 0) {
        rows.push(current);
        totalHeight += this.rowHeight(current);
      }
      if (totalHeight <= SCATTER_HEIGHT) {
        chosenTw = tw;
        chosenRows = rows;
        break;
      }
    }

    const totalHeight =
      chosenRows.reduce((sum, row) => sum + this.rowHeight(row), 0) + Math.max(0, chosenRows.length - 1) * 4;
    const trayCenterY = (this.trayTop + this.trayBottom) / 2;
    let cursorTop = trayCenterY + totalHeight / 2;
    for (const row of chosenRows) {
      const rowHeight = this.rowHeight(row);
      const rowWidth = row.reduce((sum, entry) => sum + entry.w, 0);
      let cursorX = -rowWidth / 2;
      const centerY = cursorTop - rowHeight / 2;
      for (const entry of row) {
        const cx = cursorX + entry.w / 2;
        cursorX += entry.w;
        const item = this.itemById(entry.id)?.item;
        if (!item) continue;
        const rotation = this.trayRotationOf(entry.id);
        const cells = shapeAtRotation(item.cells, rotation);
        const layout = isoMirrorLayout(cells, chosenTw, 0, 0);
        this.traySlots[entry.id] = {
          x: cx,
          y: centerY,
          tw: chosenTw,
          bounds: { ...layout.bounds },
          layout,
          cells,
        };
      }
      cursorTop -= rowHeight + 4;
    }
  }

  private rowHeight(row: readonly TrayRowItem[]): number {
    return Math.max(...row.map((entry) => entry.h));
  }

  private buildHud(): void {
    if (!this.gameLayer || !this.config || !this.level) return;
    const W = this.canvasW;

    // Circular back button with a drawn chevron (P1).
    const back = new GameButton({
      parent: this.gameLayer,
      name: 'BackButton',
      text: '',
      x: -W / 2 + 68,
      y: this.hudY,
      w: 88,
      h: 88,
      fontSize: 24,
      radius: 44,
      labelColor: PALETTE.ink,
      customDraw: (g) => {
        g.fillColor = hexColor(PALETTE.ink, 22);
        g.circle(0, -10, 42);
        g.fill();
        g.fillColor = hexColor(PALETTE.lip, 255);
        g.circle(0, -6, 43);
        g.fill();
        g.fillColor = hexColor(PALETTE.cream, 255);
        g.circle(0, 0, 42);
        g.fill();
        g.lineWidth = 2.5;
        g.strokeColor = hexColor(PALETTE.wallDark, 255);
        g.circle(0, 0, 42);
        g.stroke();
        g.lineWidth = 5.5;
        g.strokeColor = hexColor(PALETTE.ink, 255);
        g.moveTo(5, 11);
        g.lineTo(-6, 0);
        g.lineTo(5, -11);
        g.stroke();
      },
      onTap: () => this.returnToRoom(),
    });
    back.label.node.active = false;
    this.gameButtons.push(back);

    // Centered plaque: 44px level title + 21px remaining/moves subtitle.
    const plaqueW = 300;
    const plaqueH = 92;
    const plaque = makeNode('HudPlaque', this.gameLayer, plaqueW, plaqueH, 0, this.hudY);
    const pg = plaque.addComponent(Graphics);
    drawRoundRect(pg, -plaqueW / 2, -plaqueH / 2 - 10, plaqueW, plaqueH, 36, PALETTE.ink, 18);
    drawRoundRect(pg, -plaqueW / 2, -plaqueH / 2 - 6, plaqueW, plaqueH, 36, PALETTE.lip, 255);
    drawRoundRect(pg, -plaqueW / 2, -plaqueH / 2, plaqueW, plaqueH, 36, PALETTE.cream, 255, PALETTE.wallDark, 255, 2.5);
    drawRoundRect(pg, -plaqueW / 2 + 26, plaqueH / 2 - 14, plaqueW - 52, 6, 3, '#FFFFFF', 210);
    this.titleLabel = addLabel(plaque, 'HudTitle', TEXT.levelTitle(this.levelIndex + 1), 44, PALETTE.ink, plaqueW - 24, 54, 0, 10, {
      bold: true,
    });
    this.subtitleLabel = addLabel(plaque, 'HudSubtitle', TEXT.remaining(this.config.items.length), 21, PALETTE.inkSoft, plaqueW - 32, 28, 0, -26, {
      bold: true,
      shrink: true,
    });

    const balance = this.config.balance;
    if (balance?.enabled) {
      const badgeW = 158;
      const badgeH = 68;
      const badge = makeNode('BalanceBadge', this.gameLayer, badgeW, badgeH, W / 2 - 22 - badgeW / 2, this.hudY);
      this.balanceBadgeGraphics = badge.addComponent(Graphics);
      this.balanceBadgeLabel = addLabel(badge, 'BalanceTolLabel', '', 16, PALETTE.mintDark, 108, 22, -12, 18, {
        bold: true,
        align: 'left',
      });
      this.balanceStateLabel = addLabel(badge, 'BalanceStateLabel', '', 23, PALETTE.mintDark, 48, 30, 45, -11, { bold: true });
      this.balanceBadgeNode = badge;
      this.buildImbalanceCountdown();
    }
  }

  /** Red HUD pill: "重心偏离 · 4.2 秒后滑移" shown only while the imbalance countdown runs. */
  private buildImbalanceCountdown(): void {
    if (!this.gameLayer || !this.config?.balance?.enabled) return;
    const w = 336;
    const h = 44;
    const node = makeNode('ImbalanceCountdown', this.gameLayer, w, h, 0, this.hudBottom - 24);
    const g = node.addComponent(Graphics);
    drawRoundRect(g, -w / 2, -h / 2 - 6, w, h, 22, PALETTE.ink, 36);
    drawRoundRect(g, -w / 2, -h / 2 - 3, w, h, 22, '#A62E27', 255);
    drawRoundRect(g, -w / 2, -h / 2, w, h, 22, PALETTE.red, 255, PALETTE.cream, 255, 2.5);
    g.fillColor = hexColor(PALETTE.cream, 255);
    g.circle(-w / 2 + 26, 0, 12);
    g.fill();
    addLabel(node, 'ImbalanceBang', '!', 20, '#C0392B', 24, 24, -w / 2 + 26, -1, { bold: true });
    this.imbalanceCountdownLabel = addLabel(node, 'ImbalanceText', '', 21, PALETTE.cream, w - 66, 30, 14, 0, {
      bold: true,
      shrink: true,
    });
    node.active = false;
    this.imbalanceCountdownNode = node;
  }

  /** Stroke an arc (degrees, y-up) using line segments. */
  private strokeIconArc(
    g: Graphics,
    cx: number,
    cy: number,
    radius: number,
    startDeg: number,
    endDeg: number,
    colorHex: string,
    width: number,
  ): void {
    const steps = 24;
    g.lineWidth = width;
    g.strokeColor = hexColor(colorHex, 255);
    for (let i = 0; i <= steps; i++) {
      const angle = ((startDeg + ((endDeg - startDeg) * i) / steps) * Math.PI) / 180;
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }

  /** Filled arrowhead with its tip at (x,y) pointing along (dx,dy). */
  private fillIconArrowHead(
    g: Graphics,
    x: number,
    y: number,
    dx: number,
    dy: number,
    size: number,
    colorHex: string,
  ): void {
    const len = Math.max(0.001, Math.hypot(dx, dy));
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;
    g.fillColor = hexColor(colorHex, 255);
    g.moveTo(x + ux * size * 0.35, y + uy * size * 0.35);
    g.lineTo(x - ux * size * 0.75 + px * size * 0.58, y - uy * size * 0.75 + py * size * 0.58);
    g.lineTo(x - ux * size * 0.75 - px * size * 0.58, y - uy * size * 0.75 - py * size * 0.58);
    g.close();
    g.fill();
  }

  /**
   * Option E · 暖阳圆徽按钮: a 44px tinted circular badge (soft blue / soft gold / cream)
   * carrying the action glyph, paired with a 30px bold label on a cream/orange capsule.
   */
  private drawActionBadge(g: Graphics, action: 'undo' | 'restart' | 'hint', enabled: boolean): void {
    const cx = -56;
    const cy = 0;
    const radius = 22;
    const enabledColors = {
      undo: { bg: '#E3F4FD', stroke: '#9DD7F2', ink: '#2B7FA8' },
      restart: { bg: '#FFF3CC', stroke: '#EBCB73', ink: '#8A5E0C' },
      hint: { bg: '#FFFCF5', stroke: '#FFD6B4', ink: '#FF7A2F' },
    } as const;
    const colors = enabled
      ? enabledColors[action]
      : { bg: '#E2D6C5', stroke: '#C9B79E', ink: '#B6A590' };
    g.fillColor = hexColor(colors.bg, 255);
    g.circle(cx, cy, radius);
    g.fill();
    g.lineWidth = 2.5;
    g.strokeColor = hexColor(colors.stroke, 255);
    g.circle(cx, cy, radius);
    g.stroke();
    this.drawBadgeGlyph(g, action, cx, cy, colors.ink);
  }

  private drawBadgeGlyph(g: Graphics, action: 'undo' | 'restart' | 'hint', cx: number, cy: number, colorHex: string): void {
    if (action === 'undo') {
      const radius = 9;
      this.strokeIconArc(g, cx, cy, radius, -35, 165, colorHex, 4.2);
      const endAngle = (165 * Math.PI) / 180;
      this.fillIconArrowHead(
        g,
        cx + Math.cos(endAngle) * radius,
        cy + Math.sin(endAngle) * radius,
        -Math.sin(endAngle),
        Math.cos(endAngle),
        11,
        colorHex,
      );
      g.lineWidth = 4.2;
      g.strokeColor = hexColor(colorHex, 255);
      g.moveTo(cx + radius * Math.cos((-35 * Math.PI) / 180), cy + radius * Math.sin((-35 * Math.PI) / 180));
      g.lineTo(cx + 6.5, cy - 8);
      g.stroke();
      return;
    }
    if (action === 'restart') {
      const radius = 9.2;
      // Clockwise near-loop: starts lower-right, sweeps through bottom/left/top and ends at the
      // upper-right with a clockwise arrowhead (classic restart glyph).
      const startDeg = 345;
      const endDeg = 45;
      this.strokeIconArc(g, cx, cy, radius, startDeg, endDeg, colorHex, 4.2);
      const endAngle = (endDeg * Math.PI) / 180;
      this.fillIconArrowHead(
        g,
        cx + Math.cos(endAngle) * radius,
        cy + Math.sin(endAngle) * radius,
        Math.sin(endAngle),
        -Math.cos(endAngle),
        11,
        colorHex,
      );
      return;
    }
    // Hint: minimal line lightbulb (glass circle + two base bars).
    g.lineWidth = 3;
    g.strokeColor = hexColor(colorHex, 255);
    g.circle(cx, cy + 2.4, 7);
    g.stroke();
    g.moveTo(cx - 4.6, cy - 5.4);
    g.lineTo(cx + 4.6, cy - 5.4);
    g.moveTo(cx - 3.3, cy - 8.8);
    g.lineTo(cx + 3.3, cy - 8.8);
    g.stroke();
  }

  private buildActionBar(): void {
    if (!this.gameLayer) return;
    this.undoButton = new GameButton({
      parent: this.gameLayer,
      name: 'UndoButton',
      text: TEXT.undo,
      x: -216,
      y: this.actionY,
      w: 198,
      h: 88,
      fontSize: 30,
      variant: 'secondary',
      radius: 28,
      labelX: 29,
      labelColor: PALETTE.ink,
      icon: (g, _color, enabled) => this.drawActionBadge(g, 'undo', enabled),
      onTap: () => this.onUndoTap(),
    });
    this.restartButton = new GameButton({
      parent: this.gameLayer,
      name: 'RestartButton',
      text: TEXT.restart,
      x: 0,
      y: this.actionY,
      w: 198,
      h: 88,
      fontSize: 30,
      variant: 'secondary',
      radius: 28,
      labelX: 29,
      labelColor: PALETTE.ink,
      icon: (g, _color, enabled) => this.drawActionBadge(g, 'restart', enabled),
      onTap: () => this.onRestartTap(),
    });
    this.hintButton = new GameButton({
      parent: this.gameLayer,
      name: 'HintButton',
      text: TEXT.hint,
      x: 216,
      y: this.actionY,
      w: 198,
      h: 88,
      fontSize: 30,
      variant: 'primary',
      radius: 28,
      labelX: 29,
      labelColor: PALETTE.cream,
      icon: (g, _color, enabled) => this.drawActionBadge(g, 'hint', enabled),
      onTap: () => this.onHintTap(),
    });
    this.gameButtons.push(this.undoButton, this.restartButton, this.hintButton);
  }

  private leaveToHome(): void {
    if (!this.game || !this.level) {
      this.showHome();
      return;
    }
    const state = this.game.getState();
    const placed = Object.keys(state.placements).length;
    const total = this.config?.items.length ?? 1;
    if (this.screen === 'playing') {
      this.analytics?.track('level_exit', {
        level_id: this.level.id,
        attempt: this.attempt,
        duration_ms: Date.now() - this.levelStartedAt,
        progress: Math.max(0, Math.min(1, placed / total)),
      });
    }
    this.showHome();
  }

  // ---------------------------------------------------------------- rendering

  private renderGame(): void {
    if (!this.game || !this.config || !this.boardCam || !this.boardItemsRoot || !this.trayRoot) return;
    const state = this.game.getState();

    // Placed items: floor footprints all go into the decal layer, standing props go into a
    // separate layer sorted back-to-front (larger y first), so a footprint (especially of an
    // item lower on screen) never covers another item's model; weight chips stay on top.
    clearLayer(this.boardItemsRoot);
    if (this.boardPropsRoot) clearLayer(this.boardPropsRoot);
    this.placedNodes.clear();
    this.placedFootprintNodes.clear();
    this.placedBadgeNodes.clear();
    if (this.badgeRoot) clearLayer(this.badgeRoot);
    const cam = this.boardCam!;
    const hideWeightFor = this.drag && this.drag.moved && this.drag.from === 'board' ? this.drag.itemId : null;
    const allPlacements = valuesOf(state.placements);
    const visualOfPlacement = allPlacements.map((placement) => {
      const centroid = footprintCentroid(cam, placement.cells);
      const iconSize = this.placedIconSize(cam, placement.cells);
      return { id: placement.itemId, centroid, iconSize };
    });
    // Weight chips are sticky: an already-anchored chip never moves when other items are
    // placed/removed. Only a new (or moved/rotated) item's OWN chip yields when its default
    // spot would overlap a chip that is already anchored.
    const badgeAnchorById = new Map<string, { x: number; y: number }>();
    const placedBadges: Array<{ x: number; y: number; radius: number }> = [];
    const sigOf = (placement: StoragePlacementState): string => `${placement.x},${placement.y},${placement.rotation}`;
    const presentIds = new Set(allPlacements.map((placement) => placement.itemId));
    for (const id of Array.from(this.placedBadgeAnchors.keys())) {
      if (!presentIds.has(id)) this.placedBadgeAnchors.delete(id);
    }
    // 1) Keep every still-valid anchor untouched and reserve its chip first.
    for (const placement of allPlacements) {
      const cached = this.placedBadgeAnchors.get(placement.itemId);
      if (cached && cached.sig === sigOf(placement)) {
        badgeAnchorById.set(placement.itemId, { x: cached.x, y: cached.y });
        placedBadges.push({ x: cached.x, y: cached.y, radius: PLACED_WEIGHT_RADIUS });
      }
    }
    // 2) Anchor newcomers (or moved/rotated items); they are the only chips allowed to yield.
    for (const placement of allPlacements) {
      if (badgeAnchorById.has(placement.itemId)) continue;
      const visual = visualOfPlacement.find((v) => v.id === placement.itemId)!;
      const anchor = weightBadgeAnchor(
        cam,
        placement.cells,
        visual.centroid,
        visual.iconSize,
        PLACED_WEIGHT_RADIUS,
        [],
        placedBadges,
      );
      this.placedBadgeAnchors.set(placement.itemId, { sig: sigOf(placement), x: anchor.x, y: anchor.y });
      badgeAnchorById.set(placement.itemId, anchor);
      placedBadges.push({ x: anchor.x, y: anchor.y, radius: PLACED_WEIGHT_RADIUS });
    }
    const ordered = allPlacements
      .map((placement) => ({ placement, depth: footprintCentroid(cam, placement.cells).y }))
      .sort((a, b) => b.depth - a.depth);
    for (const { placement } of ordered) {
      const entry = this.itemById(placement.itemId);
      if (!entry) continue;
      const color = ITEM_COLORS[entry.index % ITEM_COLORS.length]!;
      const footprintNode = this.createPlacedFootprintNode(placement, color);
      this.boardItemsRoot.addChild(footprintNode);
      this.placedFootprintNodes.set(placement.itemId, footprintNode);
      if (this.boardPropsRoot) {
        const propNode = this.createPlacedPropNode(placement, color, entry.item);
        this.boardPropsRoot.addChild(propNode);
        this.placedNodes.set(placement.itemId, propNode);
      }
      if (placement.itemId !== hideWeightFor && entry.item.weight !== undefined && this.badgeRoot) {
        const anchor = badgeAnchorById.get(placement.itemId)!;
        const badgeNode = this.createWeightBadge(
          this.badgeRoot,
          anchor.x,
          anchor.y,
          PLACED_WEIGHT_RADIUS,
          entry.item.weight,
        );
        this.placedBadgeNodes.set(placement.itemId, badgeNode);
      }
    }

    // Tray layer.
    clearLayer(this.trayRoot);
    this.trayNodes.clear();
    for (const itemId of this.game.getTrayItemIds()) {
      const node = this.createTrayItemNode(itemId);
      if (node) {
        this.trayRoot.addChild(node);
        this.trayNodes.set(itemId, node);
      }
    }
    if (this.drag && this.drag.moved) {
      const source = this.drag.from === 'tray' ? this.trayNodes.get(this.drag.itemId) : this.placedNodes.get(this.drag.itemId);
      if (source) source.active = false;
      if (this.drag.from === 'board') {
        const sourceFootprint = this.placedFootprintNodes.get(this.drag.itemId);
        if (sourceFootprint) sourceFootprint.active = false;
      }
    }

    this.updateHud(state);
    this.updateBalanceMarker(state);
    this.updateImbalanceCountdownUi(this.game.getImbalanceRemaining());
  }

  /** Floor decal: exact occupied-cells silhouette, drawn in the footprint layer below all props. */
  private createPlacedFootprintNode(placement: StoragePlacementState, color: string): Node {
    const cam = this.boardCam!;
    const node = makeNode(`Footprint_${placement.itemId}`, null, 0, 0, 0, 0);
    const g = node.addComponent(Graphics);
    // Kept intentionally light so the standing prop stays the focal point: pale fill + fine rim.
    drawFootprint(g, cam, placement.cells, color, {
      fillAlpha: 46,
      creamWidth: 1.7,
      haloWidth: 2.8,
      inset: 0.955,
    });
    return node;
  }

  /** Standing prop model, pivoted on the footprint centroid so bounce/shake pulses stay centred. */
  private createPlacedPropNode(placement: StoragePlacementState, color: string, item: StorageLevelItem): Node {
    const cam = this.boardCam!;
    const centroid = footprintCentroid(cam, placement.cells);
    const node = makeNode(`Placed_${placement.itemId}`, null, 0, 0, centroid.x, centroid.y);
    const iconSize = this.placedIconSize(cam, placement.cells);
    this.createPropSprite(node, 0, 0, iconSize, color, item.sprite ?? '', placement.rotation);
    return node;
  }

  private createTrayItemNode(itemId: string): Node | null {
    const slot = this.traySlotFor(itemId);
    const entry = this.itemById(itemId);
    if (!slot || !entry) return null;
    const color = ITEM_COLORS[entry.index % ITEM_COLORS.length]!;
    const layout = slot.layout;
    const node = makeNode(`Tray_${itemId}`, null, 0, 0, slot.x, slot.y);
    const g = node.addComponent(Graphics);
    // Desk contact shadow under the footprint.
    const centroid = footprintCentroid(layout.cam, slot.cells);
    drawSoftEllipse(g, centroid.x, centroid.y - Math.abs(layout.cam.th) * 0.34, Math.max(20, layout.bounds.width * 0.34), Math.max(7, Math.abs(layout.cam.th) * 0.2), '#6B3F16', 34);
    // Occupancy preview in the waiting list: exact shape-hugging footprint.
    // Pastel, thin-rimmed occupancy preview: shape still reads, but the item icon dominates.
    const fp = drawFootprint(g, layout.cam, slot.cells, color, {
      fillAlpha: 72,
      creamWidth: 1.9,
      haloWidth: 3.2,
      inset: 0.93,
    });
    const iconSize = this.trayIconSize(slot);
    const rotation = this.trayRotationOf(itemId);
    this.createPropSprite(node, centroid.x, centroid.y, iconSize, color, entry.item.sprite ?? '', rotation);
    if (entry.item.weight !== undefined) {
      const weightRadius = this.trayWeightRadius(slot);
      const anchor = this.trayWeightBadgeAnchor(itemId, slot, centroid, iconSize, weightRadius);
      this.createWeightBadge(node, anchor.x, anchor.y, weightRadius, entry.item.weight);
    }
    return node;
  }

  /** Tray prop size: small enough relative to the footprint to leave room for the weight chip inside. */
  private trayIconSize(slot: TraySlot): number {
    const fp = footprintSize(slot.layout.cam, slot.cells);
    return Math.max(38, Math.min(98, Math.max(Math.min(fp.width, fp.height) * 0.82, slot.tw * 0.94)));
  }

  /** Placed prop size: larger with the bigger board; still leaves room for the weight chip. */
  private placedIconSize(cam: IsoCamera, cells: readonly GridCell[]): number {
    const fp = footprintSize(cam, cells);
    return Math.max(46, Math.min(126, Math.min(fp.width, fp.height) * 0.68));
  }

  /** Tray weight-tag size: small capsule inside the mini footprint preview. */
  private trayWeightRadius(slot: TraySlot): number {
    return Math.max(9.5, Math.min(11.5, slot.tw * 0.25));
  }

  /**
   * Weight-chip anchor for a tray item. Derived only from this item's own footprint + model size,
   * so removing/placing other items never moves an existing chip.
   */
  private trayWeightBadgeAnchor(
    itemId: string,
    slot: TraySlot,
    centroid: { x: number; y: number },
    iconSize: number,
    radius: number,
  ): { x: number; y: number } {
    void itemId;
    return weightBadgeAnchor(slot.layout.cam, slot.cells, centroid, iconSize, radius);
  }

  /** Prop model sprite; falls back to a circular glyph badge when the icon atlas is unavailable. */
  private createPropSprite(parent: Node, x: number, y: number, size: number, itemColor: string, spriteKey: string, rotationDeg: number): void {
    // Pick the pre-rendered yaw view (3D rotation about the vertical centre axis); never use
    // 2D sprite.angle so the model keeps standing upright on the desk in every orientation.
    const frame = this.propFrame(spriteKey, rotationDeg);
    if (frame) {
      const icon = makeNode('Prop', parent, size, size, x, y);
      const sprite = icon.addComponent(Sprite);
      sprite.sizeMode = Sprite.SizeMode.CUSTOM;
      sprite.spriteFrame = frame;
      icon.angle = 0;
      return;
    }
    const badge = makeNode('IconBadge', parent, size, size, x, y);
    const g = badge.addComponent(Graphics);
    const radius = size * 0.46;
    g.fillColor = hexColor(PALETTE.cream, 255);
    g.circle(0, 0, radius);
    g.fill();
    g.lineWidth = 2.5;
    g.strokeColor = shade(itemColor, 0.55);
    g.circle(0, 0, radius);
    g.stroke();
    const glyph = SPRITE_GLYPH[spriteKey] ?? '物';
    addLabel(badge, 'Glyph', glyph, Math.round(size * 0.48), PALETTE.ink, size, size, 0, 0, {
      bold: true,
      shrink: true,
    });
    badge.angle = 0;
  }

  /**
   * Mini luggage-tag weight chip: a compact cream capsule with a thin orange outline and a
   * dark-orange bold digit. Area is roughly half the old r=18 orange disc and reads as a light
   * label rather than a solid token, so the model and footprint stay clearly visible.
   * Alphas are baked into the Graphics colours (UIOpacity does not partially fade Graphics).
   */
  private createWeightBadge(parent: Node, x: number, y: number, radius: number, weight: number): Node {
    const w = radius * 2;
    const h = radius * 1.62;
    const corner = h / 2;
    const badge = makeNode('WeightBadge', parent, w, h, x, y);
    const g = badge.addComponent(Graphics);
    // Soft tail shadow under the tag for gentle lift off the footprint.
    drawRoundRect(g, -w / 2, -h / 2 - 1.4, w, h, corner, PALETTE.ink, 24);
    drawRoundRect(
      g,
      -w / 2,
      -h / 2,
      w,
      h,
      corner,
      PALETTE.cream,
      WEIGHT_TAG_FILL_ALPHA,
      PALETTE.orange,
      WEIGHT_TAG_STROKE_ALPHA,
      1.8,
    );
    addLabel(
      badge,
      'WeightText',
      String(weight),
      Math.round(radius * 1.5),
      WEIGHT_TAG_TEXT,
      w - 3,
      h - 1,
      0,
      0,
      { bold: true, shrink: true },
    );
    return badge;
  }

  private updateHud(state: ReturnType<StorageGame['getState']>): void {
    if (!this.config || !this.game) return;
    const remaining = this.game.getTrayItemIds().length;
    if (this.titleLabel) this.titleLabel.string = TEXT.levelTitle(this.levelIndex + 1);
    if (this.subtitleLabel) {
      let text = TEXT.remaining(remaining);
      if (this.config.moveLimit !== undefined) {
        text += ` · ${TEXT.moves(state.moves, this.config.moveLimit)}`;
      }
      this.subtitleLabel.string = text;
      setLabelColor(this.subtitleLabel, this.config.moveLimit !== undefined && state.moves >= this.config.moveLimit - 2 ? PALETTE.redDark : PALETTE.inkSoft);
    }
    if (this.undoButton) this.undoButton.setEnabled(this.game.canUndo() && state.status === 'playing');
    if (this.restartButton) this.restartButton.setEnabled(state.status === 'playing');
    if (this.hintButton) this.hintButton.setEnabled(state.status === 'playing' && !this.isTutorialGating());

    if (this.balanceBadgeNode && this.balanceBadgeLabel && this.balanceStateLabel && this.balanceBadgeGraphics) {
      const placedCount = Object.keys(state.placements).length;
      const tolerance = this.config.balance?.toleranceRatio ?? 0.35;
      let normX = 0;
      let inBand = true;
      if (placedCount > 0) {
        const com = this.game.getCenterOfMass();
        normX = (com.x - this.config.board.width / 2) / (tolerance * this.config.board.width);
        inBand = this.game.isBalanced();
      }
      this.balanceBubbleNorm = Math.max(-1.3, Math.min(1.3, normX));
      const out = placedCount > 0 && !inBand;
      const g = this.balanceBadgeGraphics;
      const bw = 158;
      const bh = 68;
      g.clear();
      // P1 gauge: soft shadow + lip + mint pill body.
      drawRoundRect(g, -bw / 2, -bh / 2 - 9, bw, bh, 34, PALETTE.ink, 20);
      drawRoundRect(g, -bw / 2, -bh / 2 - 5, bw, bh, 34, PALETTE.lip, 255);
      drawRoundRect(g, -bw / 2, -bh / 2, bw, bh, 34, out ? '#FFE8E2' : PALETTE.mint, 255, out ? '#E58A7A' : PALETTE.mintBorder, 255, 2.5);
      // Level tube track + tolerance band + centre tick.
      const trackY = -13;
      const trackW = 82;
      const trackX = -66;
      const trackH = 14;
      drawRoundRect(g, trackX, trackY - trackH / 2, trackW, trackH, 7, PALETTE.cream, 255, PALETTE.mintTrackBorder, 255, 2);
      const bandW = 54;
      drawRoundRect(g, trackX + trackW / 2 - bandW / 2, trackY - 4, bandW, 8, 4, PALETTE.mintBand, 255);
      g.lineWidth = 2;
      g.strokeColor = hexColor(PALETTE.mintDark, 170);
      g.moveTo(trackX + trackW / 2, trackY - 5);
      g.lineTo(trackX + trackW / 2, trackY + 5);
      g.stroke();
      const bubbleX = trackX + trackW / 2 + Math.max(-1, Math.min(1, normX / 1.3)) * (trackW / 2 - 9);
      const bubbleColor = placedCount === 0 ? PALETTE.gold : inBand ? '#3FA66B' : PALETTE.red;
      g.fillColor = hexColor(bubbleColor, 255);
      g.circle(bubbleX, trackY, 9);
      g.fill();
      g.lineWidth = 2.5;
      g.strokeColor = hexColor(PALETTE.ink, 255);
      g.circle(bubbleX, trackY, 9);
      g.stroke();
      this.balanceBadgeLabel.string = TEXT.balanceTolerance(Math.round(tolerance * 100));
      if (placedCount === 0) {
        this.balanceStateLabel.string = '—';
        setLabelColor(this.balanceStateLabel, PALETTE.inkSoft);
      } else if (inBand) {
        this.balanceStateLabel.string = TEXT.balanceOk;
        setLabelColor(this.balanceStateLabel, '#2E8C5C');
      } else {
        this.balanceStateLabel.string = TEXT.balanceOff;
        setLabelColor(this.balanceStateLabel, PALETTE.red);
      }
    }
  }

  private updateBalanceMarkerPulse(deltaTime: number): void {
    if (!this.balanceMarkerPulsing) return;
    const dt = Math.max(0, Math.min(deltaTime, 0.25));
    this.balanceMarkerPulseTime = (this.balanceMarkerPulseTime + dt) % COM_MARKER_PULSE_PERIOD;
    const phase = this.balanceMarkerPulseTime / COM_MARKER_PULSE_PERIOD;
    const breath = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2); // 0 at start/end, 1 at midpoint
    this.balanceMarkerAlpha = 1 - (1 - COM_MARKER_MIN_ALPHA) * breath;
    if (this.balanceMarkerDrawn && this.balanceMarkerGraphics) {
      // Graphics ignores partial UIOpacity, so redraw the small marker with baked alpha.
      drawBalanceMarker(
        this.balanceMarkerGraphics,
        this.balanceMarkerX,
        this.balanceMarkerY,
        this.balanceMarkerBalanced,
        true,
        this.balanceMarkerAlpha,
      );
    }
  }

  private resetBalanceMarkerPulse(): void {
    this.balanceMarkerPulseTime = 0;
    this.balanceMarkerAlpha = 1;
  }

  private updateBalanceMarker(state: ReturnType<StorageGame['getState']>): void {
    if (!this.balanceMarkerGraphics || !this.boardCam || !this.config || !this.game) return;
    const balance = this.config.balance;
    this.balanceMarkerGraphics.clear();
    this.balanceMarkerDrawn = false;
    if (!balance?.enabled) {
      this.balanceMarkerPulsing = false;
      this.resetBalanceMarkerPulse();
      return;
    }
    const pivot = this.boardPivot;
    const placedCount = Object.keys(state.placements).length;
    if (placedCount === 0) {
      this.lastBalanceOut = false;
      this.balanceMarkerSignature = '';
      this.balanceMarkerPulsing = false;
      this.resetBalanceMarkerPulse();
      if (pivot) {
        Tween.stopAllByTarget(pivot);
        tween(pivot).to(0.16, { angle: 0 }, { easing: 'quadOut' }).start();
      }
      return;
    }
    // Reset the marker opacity to 1 whenever the center of mass is recomputed after a change
    // (placement / move / rotate / retrieve / undo), then restart the 1→min→1 breathing loop.
    const signature = valuesOf(state.placements)
      .map((placement) => `${placement.itemId}:${placement.x},${placement.y},${placement.rotation}`)
      .sort()
      .join('|');
    if (signature !== this.balanceMarkerSignature) {
      this.balanceMarkerSignature = signature;
      this.balanceMarkerPulsing = true;
      this.resetBalanceMarkerPulse();
    }
    const tolerance = balance.toleranceRatio ?? 0.35;
    const cols = this.config.board.width;
    const rows = this.config.board.height;
    const com = this.game.getCenterOfMass();
    const dx = (com.x - cols / 2) / (tolerance * cols);
    const dy = (com.y - rows / 2) / (tolerance * rows);
    const inBand = Math.abs(dx) <= 1 + 1e-9 && Math.abs(dy) <= 1 + 1e-9;
    const out = !inBand;
    const point = isoBoardPoint(this.boardCam, com.x, com.y);
    if (!this.balanceMarkerPulsing) {
      this.balanceMarkerPulsing = true;
      this.resetBalanceMarkerPulse();
    }
    this.balanceMarkerX = point.x;
    this.balanceMarkerY = point.y;
    this.balanceMarkerBalanced = inBand;
    this.balanceMarkerDrawn = true;
    drawBalanceMarker(this.balanceMarkerGraphics, point.x, point.y, inBand, true, this.balanceMarkerAlpha);
    if (out && !this.lastBalanceOut && state.status === 'playing') {
      // The red countdown pill under the HUD now carries the warning, so no toast covers it.
      this.sfx.play('invalid', 0.5);
    }
    this.lastBalanceOut = out;
    if (pivot) {
      const clampedX = Math.max(-1.3, Math.min(1.3, dx));
      const clampedY = Math.max(-1.3, Math.min(1.3, dy));
      const maxDeg = out ? 5.2 : 2.4;
      let degrees = -clampedX * maxDeg;
      if (Math.abs(clampedX) < 0.16) {
        degrees = (dy >= 0 ? 1 : -1) * Math.max(0.25, Math.abs(clampedY)) * (out ? 4.4 : 2.0);
      }
      degrees = Math.max(-5.6, Math.min(5.6, degrees));
      Tween.stopAllByTarget(pivot);
      if (state.status === 'won' && out) {
        const strong = degrees * 1.45;
        tween(pivot)
          .to(0.14, { angle: strong }, { easing: 'quadOut' })
          .to(0.11, { angle: strong * 0.82 }, { easing: 'sineInOut' })
          .to(0.1, { angle: strong * 1.06 }, { easing: 'sineInOut' })
          .to(0.09, { angle: strong }, { easing: 'quadOut' })
          .start();
      } else {
        tween(pivot).to(0.18, { angle: degrees }, { easing: 'quadOut' }).start();
      }
    }
  }

  private updateImbalanceCountdownUi(remaining: number | null): void {
    if (!this.imbalanceCountdownNode || !this.imbalanceCountdownLabel) return;
    const active =
      remaining !== null &&
      !this.slideAnimation &&
      this.screen === 'playing' &&
      this.config?.balance?.enabled === true &&
      this.game?.getState().status === 'playing';
    if (this.imbalanceCountdownNode.active !== active) this.imbalanceCountdownNode.active = active;
    if (!active || remaining === null) {
      this.imbalanceCountdownTenths = -1;
      this.imbalanceCountdownSecond = -1;
      return;
    }
    const tenths = Math.max(0, Math.ceil(remaining * 10 - 1e-6));
    if (tenths !== this.imbalanceCountdownTenths) {
      this.imbalanceCountdownTenths = tenths;
      this.imbalanceCountdownLabel.string = TEXT.balanceCountdown(tenths / 10);
      const second = Math.ceil(tenths / 10);
      if (second !== this.imbalanceCountdownSecond) {
        this.imbalanceCountdownSecond = second;
        const node = this.imbalanceCountdownNode;
        Tween.stopAllByTarget(node);
        node.setScale(1.05, 1.05, 1);
        tween(node).to(0.12, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
      }
    }
  }

  /** Stop any in-flight drag so the slide animation can take over the board cleanly. */
  private cancelActiveDragForSlide(): void {
    if (this.pointerActive) {
      this.pointerActive = false;
      this.pressedButton?.setPressed(false);
      this.pressedButton = null;
    }
    const drag = this.drag;
    if (!drag) return;
    this.drag = null;
    this.destroyDragGhost(drag);
    if (drag.from === 'tray') {
      const node = this.trayNodes.get(drag.itemId);
      if (node) node.active = true;
    } else {
      const node = this.placedNodes.get(drag.itemId);
      if (node) node.active = true;
      const footprint = this.placedFootprintNodes.get(drag.itemId);
      if (footprint) footprint.active = true;
      const badge = this.placedBadgeNodes.get(drag.itemId);
      if (badge) badge.active = true;
    }
  }

  /** True if translating this shape along the straight segment would cross a blocked/stationary cell. */
  private straightSlideHitsObstacle(
    from: GridCell,
    to: GridCell,
    offsets: ReadonlyArray<GridCell>,
    obstacles: ReadonlySet<string>,
  ): boolean {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const steps = Math.max(4, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 8));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const ax = from.x + dx * t;
      const ay = from.y + dy * t;
      for (const offset of offsets) {
        const cx = Math.floor(ax + offset.x + 0.5);
        const cy = Math.floor(ay + offset.y + 0.5);
        if (obstacles.has(`${cx},${cy}`)) return true;
      }
    }
    return false;
  }

  private startSlideAnimation(moved: readonly StorageSlideMove[]): void {
    this.cancelActiveDragForSlide();
    this.clearHint();
    if (this.tutorialKind === 'balance' && this.balanceHelpExpanded) this.setBalanceHelpExpanded(false);
    if (moved.length === 0) {
      this.renderGame();
      return;
    }
    const movedIds = new Set(moved.map((move) => move.itemId));
    const obstacles = new Set<string>();
    for (const cell of this.config?.board.blocked ?? []) obstacles.add(`${cell.x},${cell.y}`);
    if (this.game) {
      for (const placement of valuesOf(this.game.getState().placements)) {
        if (movedIds.has(placement.itemId)) continue;
        for (const cell of placement.cells) obstacles.add(`${cell.x},${cell.y}`);
      }
    }
    const items: SlideAnimItem[] = [];
    let maxLength = 1;
    for (const move of moved) {
      const nodes: SlideAnimNode[] = [];
      const addNode = (node: Node | undefined | null): void => {
        if (!node || !node.isValid) return;
        node.active = true;
        nodes.push({ node, baseX: node.position.x, baseY: node.position.y });
      };
      addNode(this.placedNodes.get(move.itemId));
      addNode(this.placedFootprintNodes.get(move.itemId));
      addNode(this.placedBadgeNodes.get(move.itemId));
      const placement = this.game?.getPlacement(move.itemId) ?? null;
      const offsets = placement
        ? placement.cells.map((cell) => ({ x: cell.x - placement.x, y: cell.y - placement.y }))
        : [{ x: 0, y: 0 }];
      // Direct straight line to the target unless it would cut through an obstacle; then use
      // the solver's safe axis route (e.g. two segments around the obstacle).
      let path: GridCell[];
      if (this.straightSlideHitsObstacle(move.from, move.to, offsets, obstacles)) {
        path = [];
        for (const point of move.ways) {
          const prev = path[path.length - 1];
          if (prev && prev.x === point.x && prev.y === point.y) continue;
          path.push({ x: point.x, y: point.y });
        }
        if (path.length < 2) path = [{ ...move.from }, { ...move.to }];
      } else {
        path = [{ ...move.from }, { ...move.to }];
      }
      const segmentLengths: number[] = [];
      let totalLength = 0;
      for (let i = 1; i < path.length; i++) {
        const seg = Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.y - path[i - 1]!.y);
        segmentLengths.push(seg);
        totalLength += seg;
      }
      totalLength = Math.max(totalLength, 0.001);
      if (totalLength > maxLength) maxLength = totalLength;
      items.push({
        itemId: move.itemId,
        path: path.length > 0 ? path : [{ ...move.from }, { ...move.to }],
        segmentLengths,
        totalLength,
        nodes,
      });
    }
    const duration = Math.min(0.8, 0.22 + 0.065 * Math.max(0, maxLength - 1));
    this.slideAnimation = {
      items,
      moved: moved.map((move) => ({
        itemId: move.itemId,
        from: { ...move.from },
        to: { ...move.to },
        cells: move.cells.map((cell) => ({ ...cell })),
        ways: move.ways.map((point) => ({ ...point })),
      })),
      elapsed: 0,
      duration,
      maxLength,
    };
    this.sfx.play('place', 0.8);
  }

  private slidePointAlongPath(item: SlideAnimItem, distance: number): { x: number; y: number } {
    const start = item.path[0] ?? { x: 0, y: 0 };
    if (item.path.length < 2) return { x: start.x, y: start.y };
    let remaining = Math.min(Math.max(0, distance), item.totalLength);
    for (let i = 0; i < item.segmentLengths.length; i++) {
      const len = item.segmentLengths[i]!;
      const a = item.path[i]!;
      const b = item.path[i + 1]!;
      if (remaining <= len + 1e-9) {
        const ratio = len > 1e-9 ? remaining / len : 0;
        return { x: a.x + (b.x - a.x) * ratio, y: a.y + (b.y - a.y) * ratio };
      }
      remaining -= len;
    }
    const end = item.path[item.path.length - 1]!;
    return { x: end.x, y: end.y };
  }

  private slideTravelDistance(anim: SlideAnimState): number {
    const raw = Math.min(1, Math.max(0, anim.elapsed / Math.max(0.001, anim.duration)));
    // Smooth physical start/stop while keeping the same distance parameter for every item.
    const eased = raw * raw * (3 - 2 * raw);
    return eased * anim.maxLength;
  }

  private advanceSlideAnimation(deltaTime: number): void {
    const anim = this.slideAnimation;
    if (!anim) return;
    if (!this.boardCam || !this.game) {
      this.slideAnimation = null;
      return;
    }
    anim.elapsed += Math.min(Math.max(deltaTime, 0), 0.1);
    if (anim.elapsed >= anim.duration) {
      this.slideAnimation = null;
      this.completeSlideArrival(anim);
      return;
    }
    this.applySlideAnimationPositions(anim);
  }

  private applySlideAnimationPositions(anim: SlideAnimState): void {
    const cam = this.boardCam;
    if (!cam) return;
    const travel = this.slideTravelDistance(anim);
    for (const item of anim.items) {
      const origin = item.path[0] ?? { x: 0, y: 0 };
      const cur = this.slidePointAlongPath(item, travel);
      const dxCells = cur.x - origin.x;
      const dyCells = cur.y - origin.y;
      const sx = (dxCells - dyCells) * (cam.tw / 2);
      const sy = (dxCells + dyCells) * (cam.th / 2);
      for (const entry of item.nodes) {
        if (!entry.node.isValid) continue;
        entry.node.setPosition(entry.baseX + sx, entry.baseY + sy, 0);
      }
    }
  }

  private completeSlideArrival(anim: SlideAnimState): void {
    if (!this.game || this.screen !== 'playing') return;
    const state = this.game.getState();
    this.renderGame();
    if (state.status === 'failed') {
      this.scheduleOnce(() => this.showFailResult(), 0.24);
      return;
    }
    if (anim.moved.length > 0) {
      for (const move of anim.moved) this.bouncePlacedItem(move.itemId);
    }
  }

  /** Nearest free grid anchor for an item at its current straight-line slide position. */
  private nearestSlideSnapAnchor(
    anim: SlideAnimState,
    item: SlideAnimItem,
    placement: StoragePlacementState,
    occupied: Set<string>,
  ): { x: number; y: number } {
    const config = this.config;
    if (!config) return { x: placement.x, y: placement.y };
    const current = this.slidePointAlongPath(item, this.slideTravelDistance(anim));
    const curX = current.x;
    const curY = current.y;
    const offsets = placement.cells.map((cell) => ({
      x: cell.x - placement.x,
      y: cell.y - placement.y,
    }));
    let minOffX = offsets[0]!.x;
    let maxOffX = offsets[0]!.x;
    let minOffY = offsets[0]!.y;
    let maxOffY = offsets[0]!.y;
    for (const offset of offsets) {
      minOffX = Math.min(minOffX, offset.x);
      maxOffX = Math.max(maxOffX, offset.x);
      minOffY = Math.min(minOffY, offset.y);
      maxOffY = Math.max(maxOffY, offset.y);
    }
    const minX = -minOffX;
    const maxX = config.board.width - 1 - maxOffX;
    const minY = -minOffY;
    const maxY = config.board.height - 1 - maxOffY;
    let best: { x: number; y: number } | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let ay = minY; ay <= maxY; ay++) {
      for (let ax = minX; ax <= maxX; ax++) {
        let ok = true;
        for (const offset of offsets) {
          if (occupied.has(`${ax + offset.x},${ay + offset.y}`)) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        const dist = (ax - curX) * (ax - curX) + (ay - curY) * (ay - curY);
        if (dist < bestDist - 1e-9) {
          bestDist = dist;
          best = { x: ax, y: ay };
        }
      }
    }
    return best ?? { x: placement.x, y: placement.y };
  }

  /**
   * User touched the screen while the imbalance slide animation is still running: stop the
   * motion at the nearest free grid cells to the current straight-line positions. Touching a
   * placed block consumes the touch, settles it at its nearest cell and charges +1 step; other
   * touches settle without the surcharge so buttons / tray dragging keep working.
   */
  private interruptSlideForTouch(x: number, y: number): boolean {
    const anim = this.slideAnimation;
    if (!anim || !this.game || !this.boardCam || !this.config) return false;
    const state = this.game.getState();
    const movedIds = new Set(anim.items.map((item) => item.itemId));
    const occupied = new Set<string>();
    for (const cell of this.config.board.blocked ?? []) occupied.add(`${cell.x},${cell.y}`);
    for (const placement of valuesOf(state.placements)) {
      if (movedIds.has(placement.itemId)) continue;
      for (const cell of placement.cells) occupied.add(`${cell.x},${cell.y}`);
    }
    const snapped = new Map<string, { x: number; y: number }>();
    for (const item of anim.items) {
      const placement = this.game.getPlacement(item.itemId);
      if (!placement) continue;
      const anchor = this.nearestSlideSnapAnchor(anim, item, placement, occupied);
      snapped.set(item.itemId, anchor);
      for (const cell of placement.cells) {
        occupied.add(`${anchor.x + (cell.x - placement.x)},${anchor.y + (cell.y - placement.y)}`);
      }
    }

    const boardPoint = this.toBoardLocal(x, y);
    const picked = isoPickCell(this.boardCam, boardPoint.x, boardPoint.y);
    let blockTouched = false;
    for (const placement of valuesOf(state.placements)) {
      const anchor = snapped.get(placement.itemId) ?? { x: placement.x, y: placement.y };
      for (const cell of placement.cells) {
        const cx = anchor.x + (cell.x - placement.x);
        const cy = anchor.y + (cell.y - placement.y);
        if (cx === picked.col && cy === picked.row) {
          blockTouched = true;
          break;
        }
      }
      if (blockTouched) break;
    }

    const inputs: StoragePlacementInput[] = [];
    for (const item of anim.items) {
      const anchor = snapped.get(item.itemId);
      const placement = this.game.getPlacement(item.itemId);
      if (!anchor || !placement) continue;
      inputs.push({ itemId: item.itemId, x: anchor.x, y: anchor.y, rotation: placement.rotation });
    }
    this.slideAnimation = null;
    const result = this.game.settleInterruptedSlide(inputs, blockTouched ? 1 : 0);
    if (!result.ok) {
      // Extremely defensive fallback: keep the already-committed final slide layout.
      this.renderGame();
      return blockTouched;
    }
    this.clearHint();
    this.renderGame();
    if (blockTouched) {
      this.showToast(TEXT.balanceInterrupted);
      this.sfx.play('place', 0.55);
      if (this.game.getState().status === 'failed') {
        this.scheduleOnce(() => this.showFailResult(), 0.24);
      }
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ motion

  private redrawTrayItem(itemId: string): void {
    if (!this.config || !this.trayRoot) return;
    const item = this.itemById(itemId)?.item;
    const slot = this.traySlotFor(itemId);
    if (!item || !slot) return;
    const rotation = this.trayRotationOf(itemId);
    const cells = shapeAtRotation(item.cells, rotation);
    const layout = isoMirrorLayout(cells, slot.tw, 0, 0);
    this.traySlots[itemId] = { ...slot, layout, cells, bounds: { ...layout.bounds } };
    if (!this.game?.getTrayItemIds().includes(itemId)) return;
    const old = this.trayNodes.get(itemId);
    const node = this.createTrayItemNode(itemId);
    if (!node) return;
    this.trayRoot.addChild(node);
    this.trayNodes.set(itemId, node);
    if (old) old.destroy();
  }

  private bounceTrayItem(itemId: string): void {
    const node = this.trayNodes.get(itemId);
    if (!node || !node.isValid) return;
    node.setScale(1.12, 1.12, 1);
    tween(node)
      .to(0.16, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
      .start();
  }

  private bouncePlacedItem(itemId: string): void {
    const node = this.placedNodes.get(itemId);
    if (!node || !node.isValid) return;
    // Node draws in board coordinates, so scale around the item centroid via a temporary pivot is
    // unnecessary for feel: a quick scale pop on the item node (origin 0,0) reads as a settle pulse.
    node.setScale(1.05, 1.05, 1);
    tween(node)
      .to(0.14, { scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' })
      .start();
  }

  private shakeTrayItem(itemId: string): void {
    const node = this.trayNodes.get(itemId);
    if (!node || !node.isValid) return;
    const baseX = node.position.x;
    const baseY = node.position.y;
    tween(node)
      .to(0.05, { position: new Vec3(baseX - 8, baseY, 0) })
      .to(0.05, { position: new Vec3(baseX + 8, baseY, 0) })
      .to(0.05, { position: new Vec3(baseX - 5, baseY, 0) })
      .to(0.05, { position: new Vec3(baseX, baseY, 0) })
      .start();
  }

  private shakePlacedItem(itemId: string): void {
    const node = this.placedNodes.get(itemId);
    if (!node || !node.isValid) return;
    // Placed node coordinates are board-space; briefly tint the node via scale pulse instead of moving
    // the logical placement (render-only feedback).
    tween(node)
      .to(0.05, { scale: new Vec3(1.03, 0.97, 1) })
      .to(0.05, { scale: new Vec3(0.97, 1.03, 1) })
      .to(0.05, { scale: new Vec3(1.03, 0.97, 1) })
      .to(0.06, { scale: new Vec3(1, 1, 1) })
      .start();
  }

  private showToast(text: string): void {
    this.lastToastText = text;
    if (this.toastNode && this.toastNode.isValid) this.toastNode.destroy();
    const width = Math.min(660, Math.max(220, 64 + text.length * 26));
    const node = makeNode('Toast', this.toastLayer, width, 64, 0, this.hudBottom - 36);
    const g = node.addComponent(Graphics);
    drawRoundRect(g, -width / 2, -32, width, 64, 32, PALETTE.ink, 228, PALETTE.gold, 230, 3);
    addLabel(node, 'ToastLabel', text, 24, PALETTE.cream, width - 36, 56, 0, 0, { shrink: true });
    const opacity = node.addComponent(UIOpacity);
    opacity.opacity = 0;
    tween(opacity)
      .to(0.12, { opacity: 255 })
      .delay(1.35)
      .to(0.22, { opacity: 0 })
      .call(() => {
        if (node.isValid) node.destroy();
      })
      .start();
    this.toastNode = node;
  }

  // --------------------------------------------------------------- results


  // ------------------------------------------------------- tutorial & polish

  private clearTutorial(): void {
    // Level 6 balance help is a persistent, minimizable widget (cleared with the game layer).
    if (this.tutorialKind === 'balance') return;
    if (this.tutorialSwayNode && this.tutorialSwayNode.isValid) {
      Tween.stopAllByTarget(this.tutorialSwayNode);
      this.tutorialSwayNode.angle = 0;
    }
    this.tutorialSwayNode = null;
    if (this.tutorialRoot && this.tutorialRoot.isValid) {
      const stopAll = (node: Node): void => {
        Tween.stopAllByTarget(node);
        const opacity = node.getComponent(UIOpacity);
        if (opacity) Tween.stopAllByTarget(opacity);
        for (const child of node.children) stopAll(child);
      };
      stopAll(this.tutorialRoot);
      this.tutorialRoot.destroy();
    }
    this.tutorialRoot = null;
    this.tutorialActive = false;
    this.tutorialKind = 'none';
    this.tutorialFocusItemId = null;
    this.tutorialTargetCells = null;
  }

  private setupTutorial(): void {
    this.clearTutorial();
    if (!this.level || !this.config || !this.game || !this.boardCam || !this.gameLayer) return;
    if (this.screen !== 'playing' || this.game.getState().status !== 'playing') return;
    if (this.levelIndex === 0) {
      // Merged tutorial (former levels 1+2): rotate first, then drag.
      this.setupLevel1RotateCue();
    } else if (this.config?.balance?.enabled) {
      // Level 2 is the dedicated balance tutorial and opens the card by default; later
      // balance levels start collapsed to the floating "重心规则" pill until tapped.
      this.setupBalanceTutorial(this.levelIndex === 1);
    }
  }

  /** Minimizable "重心规则" help card (expanded card ↔ floating pill under the gauge). */
  private setupBalanceTutorial(expandedByDefault: boolean): void {
    if (!this.gameLayer || !this.config?.balance?.enabled) return;
    this.clearBalanceHelp();
    this.tutorialActive = true;
    this.tutorialKind = 'balance';
    this.balanceHelpExpanded = expandedByDefault;
    const root = makeNode('BalanceHelp', this.gameLayer, 0, 0, 0, 0);
    this.balanceHelpRoot = root;

    const cardW = 566;
    const cardH = 352;
    const cardY = this.boardCenterY + 4;
    const card = makeNode('BalanceTutorialCard', root, cardW, cardH, 0, cardY);
    const g = card.addComponent(Graphics);
    drawRoundRect(g, -cardW / 2, -cardH / 2 - 10, cardW, cardH, 30, PALETTE.ink, 26);
    drawRoundRect(g, -cardW / 2, -cardH / 2 - 6, cardW, cardH, 30, PALETTE.lip, 255);
    drawRoundRect(g, -cardW / 2, -cardH / 2, cardW, cardH, 30, PALETTE.cream, 252, PALETTE.wallDark, 255, 2.5);
    drawRoundRect(g, -cardW / 2 + 30, cardH / 2 - 16, cardW - 60, 7, 3.5, '#FFFFFF', 220);

    addLabel(card, 'BalanceTutTitle', '认识重心', 32, PALETTE.ink, 300, 42, 0, 132, { bold: true });
    addLabel(card, 'BalanceTutSub', '把重物放中间，让重心落在金色虚线框里', 20, PALETTE.brown, 500, 28, 0, 94, {
      bold: true,
    });

    const rowY = [50, 8, -34, -76];
    const iconX = -224;
    const textX = -196;
    const rowTexts = [
      '重量标签：数字越大，物品越重',
      '重心点：所有物品重量的中心',
      '金色虚线框：重心落在框内才平衡',
      '平衡仪：气泡在绿带内显示「稳」',
    ];
    rowTexts.forEach((text, index) => {
      addLabel(card, `BalanceTutRow_${index}`, text, 21, PALETTE.ink, 440, 30, textX + 220, rowY[index]!, {
        bold: true,
        align: 'left',
      });
    });

    // Row 1 icon: weight tag (same look as in-game weight chip).
    const weightIcon = makeNode('TutWeightIcon', card, 36, 30, iconX, rowY[0]!);
    const wg = weightIcon.addComponent(Graphics);
    drawRoundRect(wg, -17, -15.5, 34, 27, 13.5, PALETTE.ink, 24);
    drawRoundRect(
      wg,
      -17,
      -13.5,
      34,
      27,
      13.5,
      PALETTE.cream,
      WEIGHT_TAG_FILL_ALPHA,
      PALETTE.orange,
      WEIGHT_TAG_STROKE_ALPHA,
      2.2,
    );
    addLabel(weightIcon, 'TutWeightText', '5', 20, WEIGHT_TAG_TEXT, 31, 26, 0, 0, { bold: true });

    // Row 2 icon: centre-of-mass marker (gold ball + crosshair).
    const comIcon = makeNode('TutComIcon', card, 44, 44, iconX, rowY[1]!);
    const cg = comIcon.addComponent(Graphics);
    cg.lineWidth = 4;
    cg.strokeColor = hexColor(PALETTE.gold, 255);
    cg.moveTo(-19, 0);
    cg.lineTo(19, 0);
    cg.moveTo(0, -19);
    cg.lineTo(0, 19);
    cg.stroke();
    cg.fillColor = hexColor(PALETTE.gold, 255);
    cg.circle(0, 0, 9);
    cg.fill();
    cg.lineWidth = 3;
    cg.strokeColor = hexColor(PALETTE.ink, 255);
    cg.circle(0, 0, 9);
    cg.stroke();

    // Row 3 icon: dashed gold balance band (small diamond).
    const zoneIcon = makeNode('TutZoneIcon', card, 48, 44, iconX, rowY[2]!);
    const zg = zoneIcon.addComponent(Graphics);
    zg.lineWidth = 3.5;
    zg.strokeColor = hexColor('#F0B429', 255);
    const dash = 7;
    const gap = 5;
    const corners = [
      { x: 0, y: 16 },
      { x: 21, y: 0 },
      { x: 0, y: -16 },
      { x: -21, y: 0 },
    ];
    for (let i = 0; i < 4; i++) {
      const a = corners[i]!;
      const b = corners[(i + 1) % 4]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      const ux = dx / len;
      const uy = dy / len;
      let t = 0;
      while (t < len) {
        const e = Math.min(len, t + dash);
        zg.moveTo(a.x + ux * t, a.y + uy * t);
        zg.lineTo(a.x + ux * e, a.y + uy * e);
        zg.stroke();
        t = e + gap;
      }
    }

    // Row 4 icon: mini balance gauge.
    const gaugeIcon = makeNode('TutGaugeIcon', card, 56, 40, iconX, rowY[3]!);
    const gg = gaugeIcon.addComponent(Graphics);
    drawRoundRect(gg, -26, -15, 52, 30, 15, PALETTE.mint, 255, PALETTE.mintBorder, 255, 2);
    drawRoundRect(gg, -19, -5, 38, 10, 5, PALETTE.cream, 255, PALETTE.mintTrackBorder, 255, 1.5);
    drawRoundRect(gg, -9, -3, 18, 6, 3, PALETTE.mintBand, 255);
    gg.fillColor = hexColor('#3FA66B', 255);
    gg.circle(0, 0, 5.5);
    gg.fill();
    gg.lineWidth = 2;
    gg.strokeColor = hexColor(PALETTE.ink, 255);
    gg.circle(0, 0, 5.5);
    gg.stroke();

    addLabel(card, 'BalanceTutHint', '点右上角按钮可收起，随时点「重心规则」再看', 18, PALETTE.inkSoft, 460, 26, 0, -140, {
      bold: true,
    });

    // Pulsing gold rings around the real balance gauge and the first weighted tray item's chip.
    const ringsRoot = makeNode('BalanceHelpRings', root, 0, 0, 0, 0);
    const pulse = (node: Node): void => {
      const opacity = node.addComponent(UIOpacity);
      opacity.opacity = 255;
      tween(opacity)
        .repeatForever(
          tween(opacity)
            .to(0.5, { opacity: 90 }, { easing: 'sineInOut' })
            .to(0.5, { opacity: 255 }, { easing: 'sineInOut' }),
        )
        .start();
    };
    if (this.balanceBadgeNode) {
      const ring = makeNode('TutGaugeRing', ringsRoot, 176, 86, this.canvasW / 2 - 22 - 79, this.hudY);
      const rg = ring.addComponent(Graphics);
      rg.lineWidth = 4;
      rg.strokeColor = hexColor(PALETTE.gold, 255);
      rg.roundRect(-88, -43, 176, 86, 43);
      rg.stroke();
      pulse(ring);
    }
    const firstWeighted = this.game?.getTrayItemIds().find((id) => this.itemById(id)?.item.weight !== undefined);
    if (firstWeighted) {
      const slot = this.traySlotFor(firstWeighted);
      if (slot) {
        const iconSize = this.trayIconSize(slot);
        const weightRadius = this.trayWeightRadius(slot);
        const anchor = this.trayWeightBadgeAnchor(
          firstWeighted,
          slot,
          footprintCentroid(slot.layout.cam, slot.cells),
          iconSize,
          weightRadius,
        );
        const ringR = weightRadius + 7;
        const ringSize = (ringR + 4) * 2;
        const ring = makeNode('TutWeightRing', ringsRoot, ringSize, ringSize, slot.x + anchor.x, slot.y + anchor.y);
        const rg = ring.addComponent(Graphics);
        rg.lineWidth = 4;
        rg.strokeColor = hexColor(PALETTE.gold, 255);
        rg.circle(0, 0, ringR);
        rg.stroke();
        pulse(ring);
      }
    }

    // Minimize button at the card's top-right corner.
    const minBtn = new GameButton({
      parent: root,
      name: 'BalanceHelpMinimize',
      text: '',
      x: cardW / 2 - 34,
      y: cardY + cardH / 2 - 34,
      w: 88,
      h: 88,
      fontSize: 20,
      radius: 44,
      labelColor: PALETTE.ink,
      customDraw: (bg) => {
        bg.fillColor = hexColor(PALETTE.ink, 20);
        bg.circle(0, -8, 23);
        bg.fill();
        bg.fillColor = hexColor(PALETTE.lip, 255);
        bg.circle(0, -4, 23);
        bg.fill();
        bg.fillColor = hexColor(PALETTE.cream, 255);
        bg.circle(0, 0, 22);
        bg.fill();
        bg.lineWidth = 2.5;
        bg.strokeColor = hexColor(PALETTE.wallDark, 255);
        bg.circle(0, 0, 22);
        bg.stroke();
        bg.lineWidth = 4.5;
        bg.strokeColor = hexColor(PALETTE.ink, 255);
        bg.moveTo(-9, 0);
        bg.lineTo(9, 0);
        bg.stroke();
      },
      onTap: () => {
        this.sfx.play('button', 0.6);
        this.setBalanceHelpExpanded(false);
      },
    });
    minBtn.label.node.active = false;
    this.balanceHelpMinButton = minBtn;
    this.gameButtons.push(minBtn);

    // Floating "重心规则" pill right below the balance gauge (collapsed state).
    const pillX = this.canvasW / 2 - 22 - 79;
    const pillY = this.hudY - 34 - 5 - 12 - 22;
    const pillBtn = new GameButton({
      parent: root,
      name: 'BalanceHelpPill',
      text: '重心规则',
      x: pillX,
      y: pillY,
      w: 168,
      h: 88,
      fontSize: 20,
      radius: 22,
      labelColor: PALETTE.ink,
      customDraw: (bg) => {
        const pw = 148;
        const ph = 44;
        drawRoundRect(bg, -pw / 2, -ph / 2 - 5, pw, ph, 22, PALETTE.lip, 255);
        drawRoundRect(bg, -pw / 2, -ph / 2, pw, ph, 22, PALETTE.cream, 255, PALETTE.wallDark, 255, 2.5);
        bg.lineWidth = 3;
        bg.strokeColor = hexColor(PALETTE.gold, 255);
        bg.moveTo(-52, 0);
        bg.lineTo(-36, 0);
        bg.moveTo(-44, -8);
        bg.lineTo(-44, 8);
        bg.stroke();
        bg.fillColor = hexColor(PALETTE.gold, 255);
        bg.circle(-44, 0, 5.5);
        bg.fill();
        bg.lineWidth = 2;
        bg.strokeColor = hexColor(PALETTE.ink, 255);
        bg.circle(-44, 0, 5.5);
        bg.stroke();
      },
      onTap: () => {
        this.sfx.play('button', 0.6);
        this.setBalanceHelpExpanded(true);
      },
    });
    pillBtn.label.node.setPosition(12, 0, 0);
    this.balanceHelpPillButton = pillBtn;
    this.gameButtons.push(pillBtn);

    this.balanceHelpCard = card;
    this.balanceHelpRings = ringsRoot;
    this.applyBalanceHelpState();
  }

  private setBalanceHelpExpanded(expanded: boolean): void {
    this.balanceHelpExpanded = expanded;
    this.applyBalanceHelpState();
  }

  private applyBalanceHelpState(): void {
    const expanded = this.balanceHelpExpanded;
    if (this.balanceHelpCard?.isValid) this.balanceHelpCard.active = expanded;
    if (this.balanceHelpRings?.isValid) this.balanceHelpRings.active = expanded;
    if (this.balanceHelpMinButton) {
      this.balanceHelpMinButton.node.active = expanded;
      this.balanceHelpMinButton.setEnabled(expanded);
    }
    if (this.balanceHelpPillButton) {
      this.balanceHelpPillButton.node.active = !expanded;
      this.balanceHelpPillButton.setEnabled(!expanded);
    }
  }

  private clearBalanceHelp(): void {
    if (this.balanceHelpMinButton) {
      this.gameButtons = this.gameButtons.filter((button) => button !== this.balanceHelpMinButton);
      this.balanceHelpMinButton = null;
    }
    if (this.balanceHelpPillButton) {
      this.gameButtons = this.gameButtons.filter((button) => button !== this.balanceHelpPillButton);
      this.balanceHelpPillButton = null;
    }
    if (this.balanceHelpRoot && this.balanceHelpRoot.isValid) this.balanceHelpRoot.destroy();
    this.balanceHelpRoot = null;
    this.balanceHelpCard = null;
    this.balanceHelpRings = null;
    this.balanceHelpExpanded = true;
  }

  /** First tutorial phase: cue a rotatable tray item to be tapped (rotated). */
  private setupLevel1RotateCue(): void {
    if (!this.game || !this.gameLayer) return;
    const trayIds = this.game.getTrayItemIds();
    const targetId =
      trayIds.find((id) => {
        const item = this.itemById(id)?.item;
        return item !== undefined && hasMultipleOrientations(item.cells);
      }) ?? trayIds[0];
    if (!targetId) return;
    const slot = this.traySlotFor(targetId);
    if (!slot) return;
    this.tutorialActive = true;
    this.tutorialKind = 'rotate';
    this.tutorialFocusItemId = targetId;
    this.tutorialTargetCells = null;
    this.tutorialRoot = makeNode('TutorialLayer', this.gameLayer, 0, 0, 0, 0);
    if (this.hintButton) this.hintButton.setEnabled(false);

    const itemNode = this.trayNodes.get(targetId);
    if (itemNode && itemNode.isValid) {
      this.tutorialSwayNode = itemNode;
      itemNode.angle = -4;
      tween(itemNode)
        .repeatForever(
          tween(itemNode)
            .to(0.45, { angle: 4 }, { easing: 'sineInOut' })
            .to(0.45, { angle: -4 }, { easing: 'sineInOut' }),
        )
        .start();
    }

    const cue = makeNode('RotateCue', this.tutorialRoot, 64, 64, slot.x, slot.y + slot.bounds.top / 2 + 14);
    const g = cue.addComponent(Graphics);
    g.fillColor = hexColor(PALETTE.cream, 248);
    g.circle(0, 0, 27);
    g.fill();
    g.lineWidth = 4;
    g.strokeColor = hexColor(PALETTE.goldDark, 255);
    g.circle(0, 0, 27);
    g.stroke();
    // Circular arrow (open arc + arrowhead), no font/emoji dependency.
    const radius = 14;
    const arcPoints: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 20; i++) {
      const angle = Math.PI * 0.35 + (Math.PI * 1.45 * i) / 20;
      arcPoints.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
    }
    g.lineWidth = 5;
    g.strokeColor = hexColor(PALETTE.ink, 255);
    g.moveTo(arcPoints[0]!.x, arcPoints[0]!.y);
    for (let i = 1; i < arcPoints.length; i++) g.lineTo(arcPoints[i]!.x, arcPoints[i]!.y);
    g.stroke();
    const tip = arcPoints[arcPoints.length - 1]!;
    const prev = arcPoints[arcPoints.length - 3]!;
    const dx = tip.x - prev.x;
    const dy = tip.y - prev.y;
    const dl = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / dl;
    const uy = dy / dl;
    g.fillColor = hexColor(PALETTE.ink, 255);
    g.moveTo(tip.x + ux * 3, tip.y + uy * 3);
    g.lineTo(tip.x - ux * 10 - uy * 8, tip.y - uy * 10 + ux * 8);
    g.lineTo(tip.x - ux * 10 + uy * 8, tip.y - uy * 10 - ux * 8);
    g.close();
    g.fill();

    tween(cue)
      .repeatForever(
        tween(cue)
          .to(0.5, { angle: -12 }, { easing: 'sineInOut' })
          .to(0.5, { angle: 12 }, { easing: 'sineInOut' }),
      )
      .start();
  }

  /** First legal placement for the tutorial item at its current tray rotation, closest to board centre. */
  private findTutorialTargetCells(itemId: string, rotation: StorageRotation): GridCell[] | null {
    if (!this.config) return null;
    const { width, height } = this.config.board;
    let best: { cells: GridCell[]; distance: number } | null = null;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const result = this.canPlaceAt(itemId, x, y, rotation);
        if (!result.ok || result.cells.length === 0) continue;
        const cx = result.cells.reduce((sum, cell) => sum + cell.x, 0) / result.cells.length;
        const cy = result.cells.reduce((sum, cell) => sum + cell.y, 0) / result.cells.length;
        const distance = Math.hypot(cx - (width - 1) / 2, cy - (height - 1) / 2);
        if (!best || distance < best.distance) best = { cells: result.cells, distance };
      }
    }
    return best?.cells ?? null;
  }

  /** Second tutorial phase: a looping finger dot slides from the rotated tray item to target cells. */
  private setupLevel1DragGuide(itemId: string): void {
    if (!this.game || !this.boardCam || !this.gameLayer) return;
    const slot = this.traySlotFor(itemId);
    if (!slot) return;
    const rotation = this.trayRotationOf(itemId);
    const hint = this.game.getHint();
    const targetCells =
      hint && hint.itemId === itemId && hint.rotation === rotation
        ? hint.cells
        : this.findTutorialTargetCells(itemId, rotation);
    if (!targetCells || targetCells.length === 0) return;
    this.tutorialActive = true;
    this.tutorialKind = 'drag';
    this.tutorialFocusItemId = itemId;
    this.tutorialTargetCells = targetCells.map((cell) => ({ x: cell.x, y: cell.y }));
    this.tutorialRoot = makeNode('TutorialLayer', this.gameLayer, 0, 0, 0, 0);
    if (this.hintButton) this.hintButton.setEnabled(false);
    const cam = this.boardCam;

    const targetNode = makeNode('GuideTarget', this.tutorialRoot, 0, 0, 0, 0);
    const highlight = targetNode.addComponent(Graphics);
    for (const cell of targetCells) {
      drawCellFill(highlight, cam, cell.x, cell.y, '#FFE08A', 130);
      drawCellOutline(highlight, cam, cell.x, cell.y, '#FFC940', 255, 5);
    }
    const targetOpacity = targetNode.addComponent(UIOpacity);
    targetOpacity.opacity = 255;
    tween(targetOpacity)
      .repeatForever(
        tween(targetOpacity)
          .to(0.45, { opacity: 120 }, { easing: 'sineInOut' })
          .to(0.45, { opacity: 255 }, { easing: 'sineInOut' }),
      )
      .start();

    const targetPoints = targetCells.map((cell) => isoGridToScreen(cam, cell.x, cell.y));
    const target = {
      x: targetPoints.reduce((sum, point) => sum + point.x, 0) / targetPoints.length,
      y: targetPoints.reduce((sum, point) => sum + point.y, 0) / targetPoints.length,
    };
    const start = { x: slot.x, y: slot.y };
    const control = {
      x: (start.x + target.x) / 2 - 30,
      y: Math.max(start.y, target.y) + 40,
    };
    const at = (t: number): { x: number; y: number } => {
      const u = 1 - t;
      return {
        x: u * u * start.x + 2 * u * t * control.x + t * t * target.x,
        y: u * u * start.y + 2 * u * t * control.y + t * t * target.y,
      };
    };

    const pathNode = makeNode('GuidePath', this.tutorialRoot, 0, 0, 0, 0);
    const pathGraphics = pathNode.addComponent(Graphics);
    pathGraphics.lineWidth = 6;
    pathGraphics.strokeColor = hexColor('#FFC940', 225);
    const samples = 30;
    for (let i = 0; i < samples; i += 2) {
      const a = at(i / samples);
      const b = at((i + 1) / samples);
      pathGraphics.moveTo(a.x, a.y);
      pathGraphics.lineTo(b.x, b.y);
    }
    pathGraphics.stroke();
    // Arrowhead at the target end of the curve.
    const near = at(0.9);
    const dirX = target.x - near.x;
    const dirY = target.y - near.y;
    const len = Math.max(1, Math.hypot(dirX, dirY));
    const ux = dirX / len;
    const uy = dirY / len;
    pathGraphics.lineWidth = 7;
    pathGraphics.strokeColor = hexColor('#FFC940', 240);
    pathGraphics.moveTo(target.x - ux * 22 - uy * 13, target.y - uy * 22 + ux * 13);
    pathGraphics.lineTo(target.x, target.y);
    pathGraphics.lineTo(target.x - ux * 22 + uy * 13, target.y - uy * 22 - ux * 13);
    pathGraphics.stroke();

    const finger = makeNode('GuideFinger', this.tutorialRoot, 52, 52, start.x, start.y);
    const fg = finger.addComponent(Graphics);
    fg.fillColor = hexColor(PALETTE.ink, 55);
    fg.circle(2, -4, 21);
    fg.fill();
    fg.fillColor = hexColor(PALETTE.cream, 255);
    fg.circle(0, 0, 20);
    fg.fill();
    fg.lineWidth = 4;
    fg.strokeColor = hexColor(PALETTE.goldDark, 255);
    fg.circle(0, 0, 20);
    fg.stroke();
    fg.fillColor = hexColor(PALETTE.gold, 255);
    fg.circle(0, 0, 9);
    fg.fill();

    const chain = tween(finger);
    const steps = 18;
    for (let cycle = 0; cycle < 3; cycle++) {
      chain.call(() => {
        if (finger.isValid) finger.setPosition(start.x, start.y, 0);
      });
      for (let step = 1; step <= steps; step++) {
        const point = at(step / steps);
        chain.to(0.045, { position: new Vec3(point.x, point.y, 0) }, { easing: 'linear' });
      }
      chain.delay(0.28);
    }
    chain.start();
  }

  private showWinCheck(): void {
    if (!this.gameLayer) return;
    const node = makeNode('WinCheck', this.gameLayer, 120, 120, this.boardCenterX, this.boardCenterY + 14);
    const g = node.addComponent(Graphics);
    g.fillColor = hexColor(PALETTE.green, 245);
    g.circle(0, 0, 50);
    g.fill();
    g.lineWidth = 7;
    g.strokeColor = hexColor(PALETTE.cream, 255);
    g.circle(0, 0, 50);
    g.stroke();
    g.lineWidth = 10;
    g.strokeColor = hexColor('#FFFFFF', 255);
    g.moveTo(-22, 0);
    g.lineTo(-5, -17);
    g.lineTo(24, 16);
    g.stroke();
    const opacity = node.addComponent(UIOpacity);
    opacity.opacity = 255;
    node.setScale(0.4, 0.4, 1);
    tween(node)
      .to(0.16, { scale: new Vec3(1.08, 1.08, 1) }, { easing: 'backOut' })
      .to(0.08, { scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' })
      .start();
    tween(opacity)
      .delay(0.2)
      .to(0.12, { opacity: 0 })
      .call(() => {
        if (node.isValid) node.destroy();
      })
      .start();
  }

  private showWinResult(): void {
    if (!this.game || !this.level || !this.config) return;
    const state = this.game.getState();
    if (state.status !== 'won') return;
    const stars = this.game.getStars();
    const balanced = this.game.isBalanced();
    const level = this.level;
    const previousStars = this.progress.stars[level.id] ?? 0;
    if (stars > previousStars) this.progress.stars[level.id] = stars;
    this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(STORAGE_LEVELS.length, this.levelIndex + 2));
    this.saveProgress();
    this.analytics?.track('level_complete', {
      level_id: level.id,
      attempt: this.attempt,
      duration_ms: Date.now() - this.levelStartedAt,
      moves: state.moves,
      free_hints_used: this.hintsUsed,
      ad_hints_used: 0,
    });

    this.sfx.play('win');
    this.screen = 'result';
    this.resultButtons = [];
    this.resultLayer.active = true;
    clearLayer(this.resultLayer);
    this.buildResultBackdrop();

    const card = makeNode('WinCard', this.resultLayer, 580, 700, 0, 20);
    const g = card.addComponent(Graphics);
    drawRoundRect(g, -290, -350 - 8, 580, 700, 36, PALETTE.ink, 70);
    drawRoundRect(g, -290, -350, 580, 700, 36, PALETTE.cream, 255, PALETTE.gold, 255, 6);

    addLabel(card, 'WinTitle', TEXT.resultWin, 48, PALETTE.ink, 420, 64, 0, 286, { bold: true });

    for (let i = 0; i < 3; i++) {
      const filled = i < stars;
      addLabel(card, `ResultStar_${i}`, '★', 78, filled ? PALETTE.gold : '#D8CDB8', 86, 86, (i - 1) * 86, 180, {
        bold: true,
      });
    }
    addLabel(card, 'WinSubtitle', TEXT.resultStars(stars), 30, PALETTE.inkSoft, 360, 40, 0, 104, { bold: true });

    addLabel(card, 'StatMoves', TEXT.resultMoves(state.moves), 26, PALETTE.ink, 420, 36, 0, 46);
    addLabel(card, 'StatHints', TEXT.resultHints(this.hintsUsed), 26, PALETTE.ink, 420, 36, 0, 4);
    const balanceEnabled = Boolean(this.config.balance?.enabled);
    if (balanceEnabled) {
      addLabel(
        card,
        'StatBalance',
        TEXT.resultBalance(balanced),
        26,
        balanced ? PALETTE.greenDark : PALETTE.redDark,
        420,
        36,
        0,
        -38,
        { bold: true },
      );
    }

    // "稳装" stamp for balanced 3★ wins.
    if (balanceEnabled && balanced && stars === 3) {
      const stamp = makeNode('Stamp', card, 150, 68, 176, 268);
      const sg = stamp.addComponent(Graphics);
      drawRoundRect(sg, -75, -34, 150, 68, 14, PALETTE.red, 245, PALETTE.redDark, 255, 5);
      drawRoundRect(sg, -67, -26, 134, 52, 10, PALETTE.red, 0, PALETTE.cream, 220, 2);
      addLabel(stamp, 'StampText', TEXT.resultStamp, 38, PALETTE.cream, 140, 58, 0, 0, { bold: true });
      stamp.angle = -14;
      stamp.setScale(0.4, 0.4, 1);
      tween(stamp)
        .delay(0.3)
        .to(0.22, { scale: new Vec3(1.16, 1.16, 1) }, { easing: 'backOut' })
        .to(0.1, { scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' })
        .start();
    }

    if (balanceEnabled && !balanced) {
      const warn = makeNode('UnbalancedStamp', card, 190, 64, 166, 268);
      const wg = warn.addComponent(Graphics);
      drawRoundRect(wg, -93, -30, 186, 60, 14, '#FFF1EC', 250, PALETTE.red, 255, 5);
      addLabel(warn, 'UnbalancedText', TEXT.resultUnbalanced, 26, PALETTE.redDark, 172, 52, 0, 0, { bold: true, shrink: true });
      warn.angle = -10;
      warn.setScale(0.6, 0.6, 1);
      tween(warn)
        .delay(0.24)
        .to(0.2, { scale: new Vec3(1.12, 1.12, 1) }, { easing: 'backOut' })
        .to(0.08, { scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' })
        .start();
    }

    const nextExists = this.levelIndex + 1 < STORAGE_LEVELS.length;
    // Result buttons are parented to resultLayer (not the card) so stored hit-test
    // coordinates are canvas-local like every other button.
    const primary = new GameButton({
      parent: this.resultLayer,
      name: 'NextButton',
      text: nextExists ? TEXT.nextLevel : TEXT.backToLevels,
      x: 0,
      y: 20 - 150,
      w: 420,
      h: 96,
      fontSize: 34,
      variant: 'primary',
      radius: 28,
      onTap: () => {
        if (nextExists) {
          this.openLevelRoom(this.levelIndex + 1);
        } else {
          this.leaveToHome();
        }
      },
    });
    const replay = new GameButton({
      parent: this.resultLayer,
      name: 'ReplayButton',
      text: TEXT.replay,
      x: -126,
      y: 20 - 264,
      w: 232,
      h: 88,
      fontSize: 28,
      variant: 'secondary',
      radius: 24,
      onTap: () => this.openLevelRoom(this.levelIndex),
    });
    const back = new GameButton({
      parent: this.resultLayer,
      name: 'BackButton',
      text: TEXT.backToLevels,
      x: 126,
      y: 20 - 264,
      w: 232,
      h: 88,
      fontSize: 28,
      variant: 'secondary',
      radius: 24,
      onTap: () => this.leaveToHome(),
    });
    this.resultButtons.push(primary, replay, back);

    spawnConfetti(this.resultLayer, 0, 220, ITEM_COLORS);
    this.animateResultIn(card);
  }

  private showFailResult(): void {
    if (!this.game || !this.level || !this.config) return;
    const state = this.game.getState();
    if (state.status !== 'failed') return;
    const level = this.level;
    this.analytics?.track('level_fail', {
      level_id: level.id,
      attempt: this.attempt,
      duration_ms: Date.now() - this.levelStartedAt,
      moves: state.moves,
      reason: state.failureReason ?? 'move_limit',
    });
    this.sfx.play('invalid');
    this.screen = 'result';
    this.resultButtons = [];
    this.resultLayer.active = true;
    clearLayer(this.resultLayer);
    this.buildResultBackdrop();

    const card = makeNode('FailCard', this.resultLayer, 580, 520, 0, 30);
    const g = card.addComponent(Graphics);
    drawRoundRect(g, -290, -260 - 8, 580, 520, 36, PALETTE.ink, 70);
    drawRoundRect(g, -290, -260, 580, 520, 36, PALETTE.wall, 255, PALETTE.red, 255, 6);

    addLabel(card, 'FailTitle', TEXT.resultFailTitle, 46, PALETTE.ink, 480, 60, 0, 172, { bold: true });
    addLabel(card, 'FailBody', TEXT.resultFailBody(this.config.moveLimit ?? state.moves), 26, PALETTE.inkSoft, 480, 80, 0, 96, {
      shrink: true,
    });
    addLabel(card, 'FailMoves', `已操作 ${state.moves} 次 · 放进 ${Object.keys(state.placements).length}/${this.config.items.length} 件`, 24, PALETTE.ink, 480, 36, 0, 30, {
      shrink: true,
    });

    const retry = new GameButton({
      parent: this.resultLayer,
      name: 'RetryButton',
      text: TEXT.replay,
      x: 0,
      y: 30 - 78,
      w: 420,
      h: 96,
      fontSize: 34,
      variant: 'primary',
      radius: 28,
      onTap: () => this.openLevelRoom(this.levelIndex),
    });
    const back = new GameButton({
      parent: this.resultLayer,
      name: 'BackButton',
      text: TEXT.backToLevels,
      x: 0,
      y: 30 - 190,
      w: 420,
      h: 88,
      fontSize: 28,
      variant: 'secondary',
      radius: 24,
      onTap: () => this.leaveToHome(),
    });
    this.resultButtons.push(retry, back);
    this.animateResultIn(card);
  }

  private buildResultBackdrop(): void {
    const dim = makeNode('ResultDim', this.resultLayer, this.canvasW, this.canvasH, 0, 0);
    const g = dim.addComponent(Graphics);
    g.fillColor = hexColor(PALETTE.overlay, 172);
    g.rect(-this.canvasW / 2, -this.canvasH / 2, this.canvasW, this.canvasH);
    g.fill();
  }

  /** Dev hook: open any level for verification (browser preview scripts only). */
  debugOpenLevel(levelNumber: number): void {
    if (Number.isInteger(levelNumber) && levelNumber >= 1 && levelNumber <= STORAGE_LEVELS.length) {
      this.enterLevel(levelNumber - 1);
    }
  }

  /** Dev hook: open a level's room hub / collection pre-phase (browser verification scripts only). */
  debugOpenRoom(levelNumber: number): void {
    if (Number.isInteger(levelNumber) && levelNumber >= 1 && levelNumber <= STORAGE_LEVELS.length) {
      this.openLevelRoom(levelNumber - 1);
    }
  }

  /** Dev hook: skip the room collection phase for packing-page regression scripts. */
  debugCollectAllRoomItems(): void {
    if (this.screen !== 'room') return;
    for (const item of Array.from(this.roomItems.values())) {
      if (!item.collected) this.collectRoomItem(item);
    }
  }

  /** Read-only snapshot for local verification scripts (browser preview only). */
  debugState(): Record<string, unknown> {
    const state = this.game?.getState();
    return {
      screen: this.screen,
      levelIndex: this.levelIndex,
      levelId: this.level?.id ?? null,
      roomPhase:
        this.screen === 'room'
          ? this.roomCollected.length >= this.roomItems.size
            ? 'ready'
            : 'collecting'
          : null,
      roomCollected: [...this.roomCollected],
      roomRequired: this.roomRequired.map((group) => ({ ...group })),
      roomItems: Array.from(this.roomItems.values()).map((item) => ({
        itemId: item.itemId,
        spriteKey: item.spriteKey,
        x: item.node ? Math.round(item.node.position.x) : item.initial.x,
        y: item.node ? Math.round(item.node.position.y) : item.initial.y,
        initialX: item.initial.x,
        initialY: item.initial.y,
        collected: item.collected,
      })),
      roomRug: { x: this.roomRugCenterLocal.x, y: this.roomRugCenterLocal.y, rx: 130, ry: 60 },
      roomYaw: this.roomYaw,
      roomZoom: this.roomZoom,
      roomYawTarget: this.roomYawTarget,
      roomZoomTarget: this.roomZoomTarget,
      roomFramesLoaded: this.roomLoLoaded,
      roomFrameCache: this.roomLoFrames.map((frame, index) => (frame ? index : -1)).filter((index) => index >= 0),
      roomFrameLoading: this.roomLoLoading,
      roomFrameQueued: this.roomLoQueued.length,
      roomLoLoadsStarted: this.roomLoLoadsStarted,
      roomLoReleases: this.roomLoReleases,
      roomHiFrameIndex: this.roomHiFrameIndex,
      roomHiLoadingIndex: this.roomHiLoadingIndex,
      roomHiReady: Boolean(this.roomHiFrame),
      roomHiLoadsStarted: this.roomHiLoadsStarted,
      roomHiReleases: this.roomHiReleases,
      roomDisplayFrames: [this.roomDisplayFrameIndexA, this.roomDisplayFrameIndexB],
      roomDisplayT: this.roomDisplayT,
      roomDisplayIsHi: this.roomDisplayIsHi,
      roomFramePair: (() => {
        const pair = this.roomFramePair();
        return {
          i0: pair.i0,
          i1: pair.i1,
          t: Number(pair.t.toFixed(3)),
          aLoaded: Boolean(this.roomLoFrames[pair.i0]),
          bLoaded: Boolean(this.roomLoFrames[pair.i1]),
        };
      })(),
      roomControllerVisible: Boolean(this.roomControllerNode && this.roomControllerNode.isValid),
      roomNextVisible: Boolean(this.roomNextBanner && this.roomNextBanner.isValid),
      roomHintVisible: Boolean(this.roomHintNode && this.roomHintNode.isValid),
      status: state?.status ?? null,
      moves: state?.moves ?? 0,
      undoCount: state?.undoCount ?? 0,
      placements: state ? valuesOf(state.placements).map((p) => ({ itemId: p.itemId, x: p.x, y: p.y, rotation: p.rotation })) : [],
      trayItemIds: this.game?.getTrayItemIds() ?? [],
      attempt: this.attempt,
      hintsUsed: this.hintsUsed,
      stars: this.game?.getStars() ?? 0,
      balanced: this.game?.isBalanced() ?? false,
      canvasW: this.canvasW,
      canvasH: this.canvasH,
      boardCam: this.boardCam,
      boardCenterY: this.boardCenterY,
      hudY: this.hudY,
      actionY: this.actionY,
      trayTop: this.trayTop,
      traySlots: Object.keys(this.traySlots).map((id) => {
        const slot = this.traySlots[id]!;
        return { id, x: slot.x, y: slot.y, tw: slot.tw, rotation: this.trayRotationOf(id) };
      }),
      solution: this.level?.solver_meta.solution ?? [],
      progress: this.progress,
      tutorialActive: this.tutorialActive,
      tutorialKind: this.tutorialKind,
      balanceHelpExpanded: this.balanceHelpExpanded,
      hasBalanceHelp: Boolean(this.balanceHelpRoot && this.balanceHelpRoot.isValid),
      imbalanceRemaining: this.game?.getImbalanceRemaining() ?? null,
      imbalanceCountdownVisible: Boolean(
        this.imbalanceCountdownNode && this.imbalanceCountdownNode.isValid && this.imbalanceCountdownNode.active,
      ),
      imbalanceCountdownText: this.imbalanceCountdownLabel?.string ?? '',
      slideAnimating: Boolean(this.slideAnimation),
      comMarkerOpacity: Math.round(this.balanceMarkerAlpha * 255),
      comMarkerPulsing: this.balanceMarkerPulsing,
      comMarkerPulseTime: this.balanceMarkerPulseTime,
      boardTilt: this.boardPivot ? this.boardPivot.angle : 0,
      balanceBubbleNorm: this.balanceBubbleNorm,
      balanceOut: this.lastBalanceOut,
      toastText: this.lastToastText,
      audioLoaded: this.sfx.loadedCount(),
      trackedEvents: (() => {
        const mock = this.adapter as unknown as { getTrackedEvents?: () => { name: string }[] } | null;
        return mock?.getTrackedEvents ? mock.getTrackedEvents().map((event) => event.name) : [];
      })(),
    };
  }

  private animateResultIn(card: Node): void {
    const opacity = this.resultLayer.getComponent(UIOpacity) ?? this.resultLayer.addComponent(UIOpacity);
    opacity.opacity = 0;
    tween(opacity).to(0.18, { opacity: 255 }).start();
    card.setScale(0.92, 0.92, 1);
    tween(card)
      .delay(0.04)
      .to(0.24, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
      .start();
  }
}


