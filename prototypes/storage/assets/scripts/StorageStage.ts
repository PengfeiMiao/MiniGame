import {
  _decorator,
  Component,
  EventTouch,
  Graphics,
  input,
  Input,
  Label,
  Node,
  profiler,
  Rect,
  resources,
  Size,
  Sprite,
  SpriteFrame,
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
  isoBoardCamera,
  isoGridToScreen,
  isoBoardPoint,
  isoLayoutShape,
  isoPickCell,
  storageLevelToConfig,
  type GridCell,
  type IsoCamera,
  type IsoShapeLayout,
  type LevelDefinition,
  type Rotation as StorageRotation,
  type StorageLevelConfig,
  type StorageLevelItem,
  type StoragePlacementState,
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
  drawBoardBase,
  drawBoardGrid,
  drawCellFill,
  drawCellOutline,
  drawHighlightCells,
  drawShapeTiles,
  drawTileAt,
} from './game/iso-graphics';

const { ccclass } = _decorator;

const BOARD_MAX_SPAN = 480;
const BOARD_PAD_X = 22;
const BOARD_PAD_Y = 36;
const SUITCASE_SCALE = 0.95;
const TRAY_WIDTH = 672;
const TRAY_HEIGHT = 210;
const PROGRESS_KEY = 'storage.progress.v1';
const ROTATIONS: StorageRotation[] = [0, 90, 180, 270];
const DRAG_THRESHOLD = 12;

type Screen = 'boot' | 'home' | 'playing' | 'result';

interface Progress {
  unlocked: number;
  stars: Record<string, number>;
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
  private hudBottom = 428;
  private actionY = -488;
  private trayBottom = -436;
  private trayTop = -226;
  private boardCenterX = 0;
  private boardCenterY = 99;

  private bgNode: Node | null = null;
  private bgFrame: SpriteFrame | null = null;
  private atlasBase: SpriteFrame | null = null;
  private suitcaseFrame: SpriteFrame | null = null;
  private iconFrames: Map<string, SpriteFrame> = new Map();

  private homeLayer!: Node;
  private gameLayer!: Node;
  private dragLayer!: Node;
  private resultLayer!: Node;
  private toastLayer!: Node;

  private screen: Screen = 'boot';
  private progress: Progress = { unlocked: 1, stars: {} };

  private homeButtons: GameButton[] = [];
  private gameButtons: GameButton[] = [];
  private resultButtons: GameButton[] = [];
  private pressedButton: GameButton | null = null;
  private toastNode: Node | null = null;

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
  private hintNode: Node | null = null;
  private hintGraphics: Graphics | null = null;
  private balanceMarkerNode: Node | null = null;
  private balanceMarkerGraphics: Graphics | null = null;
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
  private tutorialKind: 'none' | 'level1' | 'level2' = 'none';
  private tutorialSwayNode: Node | null = null;

  start(): void {
    try {
      profiler.hideStats();
    } catch {
      // Profiler overlay is debug-only.
    }
    this.canvasTransform = this.node.getComponent(UITransform) ?? this.node.addComponent(UITransform);
    this.refreshCanvasSize();
    this.destroyLegacySceneLabels();

    this.sfx.attach(this.node);
    this.createLayers();
    this.loadBackground();
    this.loadAtlas();
    this.registerInput();

    void this.bootstrapPlatform();
  }

  protected onDestroy(): void {
    input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
    input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
    input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
    input.off(Input.EventType.TOUCH_CANCEL, this.onTouchCancel, this);
    for (const unsubscribe of this.unsubscribers) unsubscribe();
    this.unsubscribers = [];
    if (this.analytics) this.analytics.endSession();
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
    this.showHome();
    const debugGlobal = globalThis as unknown as { __storageStage?: StorageStage };
    debugGlobal.__storageStage = this;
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
    this.hudBottom = this.hudY - 48;
    this.actionY = this.bottomSafe + 52;
    this.trayBottom = this.actionY + 52;
    this.trayTop = this.trayBottom + TRAY_HEIGHT;
    const availableTop = this.hudBottom - 8;
    const availableBottom = this.trayTop + 4;
    this.boardCenterY = (availableTop + availableBottom) / 2;
    this.boardCenterX = 0;
  }

  private destroyLegacySceneLabels(): void {
    for (const name of ['Title', 'Subtitle', 'Foot']) {
      const node = this.node.getChildByName(name);
      if (node) node.destroy();
    }
  }

  private createLayers(): void {
    this.gameLayer = makeNode('GameLayer', this.node, this.canvasW, this.canvasH, 0, 0);
    this.dragLayer = makeNode('DragLayer', this.node, this.canvasW, this.canvasH, 0, 0);
    this.homeLayer = makeNode('HomeLayer', this.node, this.canvasW, this.canvasH, 0, 0);
    this.resultLayer = makeNode('ResultLayer', this.node, this.canvasW, this.canvasH, 0, 0);
    this.toastLayer = makeNode('ToastLayer', this.node, this.canvasW, this.canvasH, 0, 0);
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
    resources.load('art/atlases/storage_atlas_props_01/spriteFrame', SpriteFrame, (err, base) => {
      if (err) {
        console.error('[StorageStage] atlas load failed', err);
        return;
      }
      this.atlasBase = base;
      this.suitcaseFrame = this.sliceFrame(base, 0, 0, 720, 640);
      if (this.screen === 'playing' && this.gameLayer.active && !this.suitcaseNode) {
        this.createSuitcaseNode();
      }
    });
    // Optional item icon atlas added by the art pass; falls back to glyph badges when absent.
    resources.load('art/atlases/storage_atlas_icons_01/spriteFrame', SpriteFrame, (err, base) => {
      if (err || !base) return;
      this.loadIconAtlas(base);
    });
  }

  private loadIconAtlas(base: SpriteFrame): void {
    // Icon frames are sliced lazily from a manifest baked into the atlas JSON:
    // icons atlas layout is 18 icons in a 6x3 grid over a 1024x512 texture.
    const keys = Object.keys(SPRITE_GLYPH);
    const cellW = 170;
    const cellH = 170;
    keys.forEach((key, index) => {
      const col = index % 6;
      const row = Math.floor(index / 6);
      this.iconFrames.set(key, this.sliceFrame(base, col * cellW, row * cellH, cellW, cellH));
    });
    if (this.screen === 'playing') this.renderGame();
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
  }

  private toLocal(event: EventTouch): { x: number; y: number } {
    const location = event.getUILocation();
    const local = this.canvasTransform.convertToNodeSpaceAR(new Vec3(location.x, location.y, 0));
    return { x: local.x, y: local.y };
  }

  private currentButtons(): GameButton[] {
    if (this.screen === 'home') return this.homeButtons;
    if (this.screen === 'result') return this.resultButtons;
    if (this.screen === 'playing') return this.gameButtons;
    return [];
  }

  private hitButton(buttons: readonly GameButton[], x: number, y: number): GameButton | null {
    for (let i = buttons.length - 1; i >= 0; i--) {
      const button = buttons[i]!;
      if (button.contains(x, y)) return button;
    }
    return null;
  }

  private onTouchStart(event: EventTouch): void {
    if (this.pointerActive) return;
    this.pointerActive = true;
    const point = this.toLocal(event);
    this.pointer = point;

    const button = this.hitButton(this.currentButtons(), point.x, point.y);
    if (button) {
      this.pressedButton = button;
      button.setPressed(true);
      return;
    }
    if (this.screen !== 'playing') return;
    if (!this.game || this.game.getState().status !== 'playing') return;

    const drag = this.beginDrag(point.x, point.y);
    this.drag = drag;
  }

  private onTouchMove(event: EventTouch): void {
    if (!this.pointerActive) return;
    const point = this.toLocal(event);
    this.pointer = point;

    if (this.pressedButton) {
      const pressed = this.pressedButton;
      const inside = pressed.contains(point.x, point.y);
      pressed.setPressed(inside);
      return;
    }
    const drag = this.drag;
    if (!drag) return;
    if (!drag.moved) {
      const dx = point.x - drag.startX;
      const dy = point.y - drag.startY;
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      drag.moved = true;
      this.activateDragGhost(drag);
    }
    this.updateDrag(drag, point.x, point.y);
  }

  private onTouchEnd(event: EventTouch): void {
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
        const rotation = this.trayRotationOf(itemId);
        const cells = shapeAtRotation(this.itemById(itemId)!.item.cells, rotation);
        const layout = isoLayoutShape(cells, slot.tw, 0, 0);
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
    this.clearTutorial();
    // Hide the source node while dragging; the ghost is drawn in the top drag layer.
    if (drag.from === 'tray') {
      const node = this.trayNodes.get(drag.itemId);
      if (node) node.active = false;
    } else {
      const node = this.placedNodes.get(drag.itemId);
      if (node) node.active = false;
    }
    this.sfx.play('pickup', 0.75);
    const dragParent = this.boardGroup ?? this.dragLayer;
    drag.highlightNode = makeNode('DragHighlight', dragParent, 0, 0, 0, 0);
    drag.highlightNode.addComponent(Graphics);
    drag.ghostNode = makeNode('DragGhost', dragParent, 0, 0, 0, 0);
    drag.ghostNode.addComponent(Graphics);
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

    if (drag.from === 'tray') {
      const check = this.canPlaceAt(drag.itemId, anchor.x, anchor.y, drag.rotation);
      drag.valid = check.ok;
      // Target cells highlight: green when legal, red when blocked/overlapping.
      for (const cell of cells) {
        drawCellFill(highlightGraphics, cam, cell.x, cell.y, check.ok ? '#4FD08A' : '#FF6B6B', check.ok ? 110 : 120);
        drawCellOutline(highlightGraphics, cam, cell.x, cell.y, check.ok ? '#4FD08A' : '#FF6B6B', 255, 5);
      }
      for (const cell of cells) {
        drawTileAt(
          ghostGraphics,
          isoGridToScreen(cam, cell.x, cell.y).x,
          isoGridToScreen(cam, cell.x, cell.y).y,
          cam.tw,
          cam.th,
          color,
          { inset: 0.92, depth: Math.max(5, cam.th * 0.16), alpha: 215 },
        );
      }
    } else {
      // Board item: allowed drop target is the tray (retrieve); board cells only show the ghost.
      const overTray = y <= this.trayTop + 24;
      drag.valid = overTray;
      if (!overTray) {
        for (const cell of cells) {
          drawTileAt(
            ghostGraphics,
            isoGridToScreen(cam, cell.x, cell.y).x,
            isoGridToScreen(cam, cell.x, cell.y).y,
            cam.tw,
            cam.th,
            color,
            { inset: 0.92, depth: Math.max(5, cam.th * 0.16), alpha: 205 },
          );
        }
      } else {
        // Draw a tray-drop hint bar where the item will land.
        const w = Math.min(360, cam.tw * 4);
        drawRoundRect(highlightGraphics, -w / 2, this.trayTop - 8, w, 52, 26, '#4FD08A', 150, '#FFF8EC', 220, 3);
      }
    }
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
      const boardPoint = this.toBoardLocal(x, y);
      const picked = isoPickCell(this.boardCam, boardPoint.x, boardPoint.y);
      const anchor = { x: picked.col - drag.grabCell.x, y: picked.row - drag.grabCell.y };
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
    // Board item dragged back to tray → retrieve; anything else snaps back.
    if (y <= this.trayTop + 24) {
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
    this.cancelDrag(drag);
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
    if (drag.from === 'tray') {
      const rotation = nextRotation(this.trayRotationOf(drag.itemId));
      this.trayRotations[drag.itemId] = rotation;
      this.clearTutorial();
      this.sfx.play('rotate');
      this.redrawTrayItem(drag.itemId);
      this.bounceTrayItem(drag.itemId);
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
      if (events.some((event) => event.type === 'placed') && state.status !== 'failed') {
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

  private onHintTap(): void {
    if (!this.game || !this.boardCam || !this.config || !this.level) return;
    if (this.game.getState().status !== 'playing') return;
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
    if (this.hintGraphics) drawHighlightCells(this.hintGraphics, this.boardCam, hint.cells, '#F5B83D', 130);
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
    this.clearTutorial();
    this.clearHint();
    this.gameLayer.active = false;
    this.resultLayer.active = false;
    this.homeLayer.active = true;
    this.homeButtons = [];
    clearLayer(this.homeLayer);
    clearLayer(this.dragLayer);
    clearLayer(this.toastLayer);
    this.toastNode = null;

    const W = this.canvasW;
    const H = this.canvasH;
    const top = H / 2;

    // Title block sits inside the top safe area (non-interactive).
    addLabel(this.homeLayer, 'HomeTitle', TEXT.title, 64, PALETTE.ink, 620, 88, 0, top - 114, { bold: true });
    addLabel(this.homeLayer, 'HomeSubtitle', TEXT.subtitle, 28, PALETTE.inkSoft, 620, 44, 0, top - 172);

    const cols = 4;
    const card = 128;
    const gapX = 16;
    const gapY = 12;
    const startY = top - 308;
    const totalStars = valuesOf(this.progress.stars).reduce((sum, value) => sum + value, 0);
    const cleared = valuesOf(this.progress.stars).filter((value) => value > 0).length;
    addLabel(
      this.homeLayer,
      'HomeProgress',
      `已通关 ${cleared}/${STORAGE_LEVELS.length} · 已收集 ${totalStars}/${STORAGE_LEVELS.length * 3} 星`,
      24,
      PALETTE.ink,
      620,
      36,
      0,
      startY + 62 + 16,
      { bold: true },
    );

    STORAGE_LEVELS.forEach((level, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = -((cols - 1) * (card + gapX)) / 2 + col * (card + gapX);
      const y = startY - row * (card + gapY + 4);
      const unlocked = index < this.progress.unlocked;
      const stars = this.progress.stars[level.id] ?? 0;
      const tier = level.difficulty_tier;
      const tierColor =
        tier === 'tutorial' ? PALETTE.green : tier === 'intermediate' ? PALETTE.blue : PALETTE.red;

      const button = new GameButton({
        parent: this.homeLayer,
        name: `LevelCard_${index + 1}`,
        text: `${index + 1}`,
        x,
        y,
        w: card,
        h: card,
        fontSize: 36,
        labelY: 8,
        radius: 22,
        onTap: () => {
          if (unlocked) {
            this.enterLevel(index);
          } else {
            this.showToast(TEXT.toastLocked);
          }
        },
        customDraw: (g, w, h) => {
          drawRoundRect(
            g,
            -w / 2,
            -h / 2,
            w,
            h,
            22,
            unlocked ? PALETTE.cream : '#D6CFC1',
            255,
            unlocked ? tierColor : '#A79F90',
            255,
            4,
          );
          if (unlocked) {
            // Tier accent strip.
            drawRoundRect(g, -w / 2 + 12, h / 2 - 20, w - 24, 10, 5, tierColor, 230);
          } else {
            // Lock glyph drawn with primitives so it never depends on emoji fonts.
            drawRoundRect(g, -16, -10, 32, 26, 6, '#8A8173', 255, '#5E574C', 255, 2);
            g.lineWidth = 5;
            g.strokeColor = hexColor('#5E574C');
            g.circle(0, 18, 11);
            g.stroke();
          }
        },
      });
      if (unlocked) {
        setLabelColor(button.label, PALETTE.ink);
        addLabel(button.node, 'TierTag', TIER_LABEL[tier] ?? '', 18, tierColor, 44, 24, -36, 32, {
          bold: true,
        });
        for (let s = 0; s < 3; s++) {
          const filled = s < stars;
          addLabel(
            button.node,
            `Star_${s}`,
            '★',
            24,
            filled ? PALETTE.gold : '#C9BFA9',
            30,
            30,
            (s - 1) * 26,
            -32,
            { bold: true },
          );
        }
      } else {
        // Locked cards show the lock glyph + label instead of the level number.
        button.label.node.active = false;
        addLabel(button.node, 'LockText', TEXT.locked, 18, '#5E574C', 100, 24, 0, -34);
      }
      this.homeButtons.push(button);
    });

    addLabel(
      this.homeLayer,
      'HomeFooter',
      TEXT.homeHint,
      22,
      PALETTE.cream,
      680,
      32,
      0,
      this.bottomSafe + 30,
      { shrink: true },
    );
    void W;
  }

  private enterLevel(index: number): void {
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
    this.screen = 'playing';
    this.drag = null;
    this.pointerActive = false;
    this.pressedButton = null;
    this.homeLayer.active = false;
    this.resultLayer.active = false;
    this.gameLayer.active = true;
    clearLayer(this.dragLayer);
    clearLayer(this.toastLayer);
    this.toastNode = null;
    this.buildGameLayer();
    this.analytics?.track('level_start', { level_id: level.id, attempt: this.attempt });
  }

  private buildGameLayer(): void {
    if (!this.level || !this.config || !this.game) return;
    this.clearTutorial();
    clearLayer(this.gameLayer);
    this.placedNodes.clear();
    this.trayNodes.clear();
    this.gameButtons = [];
    this.suitcaseNode = null;
    this.boardBaseGraphics = null;
    this.boardItemsRoot = null;
    this.hintNode = null;
    this.hintGraphics = null;
    this.balanceMarkerNode = null;
    this.balanceMarkerGraphics = null;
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
    this.boardPivot = null;
    this.boardGroup = null;
    this.lastBalanceOut = false;
    this.balanceBubbleNorm = 0;

    this.computeTraySlots();
    const cols = this.config.board.width;
    const rows = this.config.board.height;
    this.boardCam = isoBoardCamera(cols, rows, BOARD_MAX_SPAN, BOARD_MAX_SPAN, this.boardCenterX, this.boardCenterY);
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

    this.trayRoot = makeNode('TrayLayer', this.gameLayer, 0, 0, 0, 0);

    this.buildHud();
    this.buildActionBar();
    this.renderGame();
    this.setupTutorial();
  }

  private createSuitcaseNode(): void {
    if (!this.suitcaseFrame || !this.gameLayer || this.suitcaseNode) return;
    const node = makeNode(
      'Suitcase',
      this.boardGroup ?? this.gameLayer,
      720 * SUITCASE_SCALE,
      640 * SUITCASE_SCALE,
      this.boardCenterX,
      this.boardCenterY,
    );
    const sprite = node.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame = this.suitcaseFrame;
    node.setSiblingIndex(0);
    this.suitcaseNode = node;
  }

  private drawBoardBaseGraphics(): void {
    if (!this.boardBaseGraphics || !this.boardCam || !this.config) return;
    const g = this.boardBaseGraphics;
    const cols = this.config.board.width;
    const rows = this.config.board.height;
    g.clear();
    drawBoardBase(g, this.boardCam, cols, rows, BOARD_PAD_X, BOARD_PAD_Y);
    drawBoardGrid(g, this.boardCam, cols, rows);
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
        const layout = isoLayoutShape(shapeAtRotation(item.cells, 0), tw, 0, 0);
        const w = layout.bounds.width + 16;
        const h = layout.bounds.height + 16;
        if (w > TRAY_WIDTH) {
          fits = false;
          break;
        }
        if (current.length > 0 && currentWidth + w > TRAY_WIDTH) {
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
      if (totalHeight <= TRAY_HEIGHT) {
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
        const layout = isoLayoutShape(cells, chosenTw, 0, 0);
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

    const panel = makeNode('HudPanel', this.gameLayer, W - 24, 96, 0, this.hudY);
    const panelGraphics = panel.addComponent(Graphics);
    drawRoundRect(panelGraphics, -(W - 24) / 2, -48 - 6, W - 24, 96, 28, PALETTE.ink, 45);
    drawRoundRect(panelGraphics, -(W - 24) / 2, -48, W - 24, 96, 28, PALETTE.cream, 244, PALETTE.wallDark, 255, 4);

    const back = new GameButton({
      parent: this.gameLayer,
      name: 'BackButton',
      text: TEXT.backToLevels,
      x: -W / 2 + 68,
      y: this.hudY,
      w: 96,
      h: 84,
      fontSize: 26,
      variant: 'secondary',
      radius: 22,
      onTap: () => this.leaveToHome(),
    });
    this.gameButtons.push(back);

    this.titleLabel = addLabel(this.gameLayer, 'HudTitle', TEXT.levelTitle(this.levelIndex + 1), 36, PALETTE.ink, 300, 44, 0, this.hudY + 18, {
      bold: true,
    });
    this.subtitleLabel = addLabel(this.gameLayer, 'HudSubtitle', TEXT.remaining(this.config.items.length), 24, PALETTE.inkSoft, 380, 32, 0, this.hudY - 20, {
      shrink: true,
    });

    const balance = this.config.balance;
    if (balance?.enabled) {
      const badgeW = 158;
      const badgeH = 64;
      const badge = makeNode('BalanceBadge', this.gameLayer, badgeW, badgeH, W / 2 - 18 - badgeW / 2, this.hudY);
      this.balanceBadgeGraphics = badge.addComponent(Graphics);
      this.balanceBadgeLabel = addLabel(badge, 'BalanceTolLabel', '', 19, PALETTE.inkSoft, badgeW - 14, 24, 0, 17, { bold: true, shrink: true });
      this.balanceStateLabel = addLabel(badge, 'BalanceStateLabel', '', 24, PALETTE.ink, 44, 30, 52, -12, { bold: true });
      this.balanceBadgeNode = badge;
    }
  }

  private buildActionBar(): void {
    if (!this.gameLayer) return;
    this.undoButton = new GameButton({
      parent: this.gameLayer,
      name: 'UndoButton',
      text: TEXT.undo,
      x: -216,
      y: this.actionY,
      w: 196,
      h: 88,
      fontSize: 30,
      variant: 'secondary',
      radius: 26,
      onTap: () => this.onUndoTap(),
    });
    this.restartButton = new GameButton({
      parent: this.gameLayer,
      name: 'RestartButton',
      text: TEXT.restart,
      x: 0,
      y: this.actionY,
      w: 196,
      h: 88,
      fontSize: 30,
      variant: 'secondary',
      radius: 26,
      onTap: () => this.onRestartTap(),
    });
    this.hintButton = new GameButton({
      parent: this.gameLayer,
      name: 'HintButton',
      text: TEXT.hint,
      x: 216,
      y: this.actionY,
      w: 196,
      h: 88,
      fontSize: 30,
      variant: 'primary',
      radius: 26,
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

    // Placed items layer.
    clearLayer(this.boardItemsRoot);
    this.placedNodes.clear();
    for (const placement of valuesOf(state.placements)) {
      const node = this.createPlacedItemNode(placement);
      this.boardItemsRoot.addChild(node);
      this.placedNodes.set(placement.itemId, node);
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
    }

    this.updateHud(state);
    this.updateBalanceMarker(state);
  }

  private createPlacedItemNode(placement: StoragePlacementState): Node {
    const cam = this.boardCam!;
    const entry = this.itemById(placement.itemId)!;
    const color = ITEM_COLORS[entry.index % ITEM_COLORS.length]!;
    const node = makeNode(`Placed_${placement.itemId}`, null, 0, 0, 0, 0);
    const g = node.addComponent(Graphics);
    for (const cell of placement.cells) {
      const center = isoGridToScreen(cam, cell.x, cell.y);
      drawTileAt(g, center.x, center.y, cam.tw, cam.th, color, {
        inset: 0.93,
        depth: Math.max(5, cam.th * 0.16),
      });
    }
    // Icon badge at the item centroid.
    const centers = placement.cells.map((cell) => isoGridToScreen(cam, cell.x, cell.y));
    const cx = centers.reduce((sum, point) => sum + point.x, 0) / centers.length;
    const cy = centers.reduce((sum, point) => sum + point.y, 0) / centers.length;
    const iconRadius = Math.max(13, Math.min(23, cam.tw * 0.29));
    this.createItemBadge(node, cx, cy, iconRadius, color, entry.item.sprite ?? '');

    if (entry.item.weight !== undefined) {
      // Weight badge at the bottom-right of the lowest (screen-bottom) cell.
      let bottomCell = placement.cells[0]!;
      let bottomCenter = centers[0]!;
      placement.cells.forEach((cell, index) => {
        if (cell.x + cell.y < bottomCell.x + bottomCell.y) {
          bottomCell = cell;
          bottomCenter = centers[index]!;
        }
      });
      const weightRadius = Math.max(13, Math.min(19, cam.tw * 0.24));
      this.createWeightBadge(
        node,
        bottomCenter.x + cam.tw * 0.2,
        bottomCenter.y - cam.th * 0.22,
        weightRadius,
        entry.item.weight,
      );
    }
    return node;
  }

  private createTrayItemNode(itemId: string): Node | null {
    const slot = this.traySlotFor(itemId);
    const entry = this.itemById(itemId);
    if (!slot || !entry) return null;
    const color = ITEM_COLORS[entry.index % ITEM_COLORS.length]!;
    const node = makeNode(`Tray_${itemId}`, null, 0, 0, slot.x, slot.y);
    const g = node.addComponent(Graphics);
    drawShapeTiles(g, slot.layout, color, {
      inset: 0.92,
      depth: Math.max(4, slot.tw * 0.15),
      shadow: true,
    });
    const cellCount = slot.layout.cells.length;
    const cx = slot.layout.cells.reduce((sum, point) => sum + point.x, 0) / cellCount;
    const cy = slot.layout.cells.reduce((sum, point) => sum + point.y, 0) / cellCount;
    const iconRadius = Math.max(10, Math.min(17, slot.tw * 0.34));
    this.createItemBadge(node, cx, cy, iconRadius, color, entry.item.sprite ?? '');
    if (entry.item.weight !== undefined) {
      let bottomIndex = 0;
      for (let i = 1; i < slot.cells.length; i++) {
        const current = slot.cells[i]!;
        const best = slot.cells[bottomIndex]!;
        if (current.x + current.y < best.x + best.y) bottomIndex = i;
      }
      const bottomPoint = slot.layout.cells[bottomIndex]!;
      const weightRadius = Math.max(11, Math.min(16, slot.tw * 0.28));
      this.createWeightBadge(
        node,
        bottomPoint.x + slot.tw * 0.22,
        bottomPoint.y - slot.layout.cam.th * 0.22,
        weightRadius,
        entry.item.weight,
      );
    }
    return node;
  }

  private createItemBadge(parent: Node, x: number, y: number, radius: number, itemColor: string, spriteKey: string): void {
    const badge = makeNode('IconBadge', parent, radius * 2, radius * 2, x, y);
    const frame = this.iconFrames.get(spriteKey);
    const g = badge.addComponent(Graphics);
    if (frame) {
      g.fillColor = hexColor(PALETTE.cream, 255);
      g.circle(0, 0, radius);
      g.fill();
      g.lineWidth = 2.5;
      g.strokeColor = shade(itemColor, 0.55);
      g.circle(0, 0, radius);
      g.stroke();
      const icon = makeNode('IconSprite', badge, radius * 2.1, radius * 2.1, 0, 0);
      const sprite = icon.addComponent(Sprite);
      sprite.sizeMode = Sprite.SizeMode.CUSTOM;
      sprite.spriteFrame = frame;
      return;
    }
    g.fillColor = hexColor(PALETTE.cream, 255);
    g.circle(0, 0, radius);
    g.fill();
    g.lineWidth = 2.5;
    g.strokeColor = shade(itemColor, 0.55);
    g.circle(0, 0, radius);
    g.stroke();
    const glyph = SPRITE_GLYPH[spriteKey] ?? '物';
    addLabel(badge, 'Glyph', glyph, Math.round(radius * 1.08), PALETTE.ink, radius * 2, radius * 2, 0, 0, {
      bold: true,
      shrink: true,
    });
  }

  private createWeightBadge(parent: Node, x: number, y: number, radius: number, weight: number): void {
    const badge = makeNode('WeightBadge', parent, radius * 2, radius * 2, x, y);
    const g = badge.addComponent(Graphics);
    g.fillColor = hexColor('#2F3B4F', 255);
    g.circle(0, 0, radius);
    g.fill();
    g.lineWidth = 2.5;
    g.strokeColor = hexColor(PALETTE.gold, 255);
    g.circle(0, 0, radius);
    g.stroke();
    addLabel(badge, 'WeightText', String(weight), Math.round(radius * 1.2), PALETTE.cream, radius * 2, radius * 2, 0, 0, {
      bold: true,
      shrink: true,
    });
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
    if (this.hintButton) this.hintButton.setEnabled(state.status === 'playing');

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
      const bh = 64;
      g.clear();
      drawRoundRect(
        g,
        -bw / 2,
        -bh / 2,
        bw,
        bh,
        22,
        out ? '#FFE8E2' : PALETTE.creamDim,
        255,
        out ? PALETTE.red : PALETTE.wallDark,
        255,
        out ? 4 : 3,
      );
      // Level tube track + tolerance band + centre tick.
      const trackY = -12;
      const trackW = 84;
      const trackX = -66;
      const trackH = 14;
      drawRoundRect(g, trackX, trackY - trackH / 2, trackW, trackH, 7, '#E4D5B8', 255, '#CBB893', 255, 2);
      const bandW = Math.round((trackW * 0.86) / 1.3);
      drawRoundRect(g, trackX + trackW / 2 - bandW / 2, trackY - trackH / 2 + 2, bandW, trackH - 4, 5, '#BEE6C9', 255);
      g.lineWidth = 2;
      g.strokeColor = hexColor(PALETTE.inkSoft, 190);
      g.moveTo(trackX + trackW / 2, trackY - 9);
      g.lineTo(trackX + trackW / 2, trackY + 9);
      g.stroke();
      const bubbleX = trackX + trackW / 2 + Math.max(-1, Math.min(1, normX / 1.3)) * (trackW / 2 - 8);
      const bubbleColor = placedCount === 0 ? PALETTE.gold : inBand ? PALETTE.green : PALETTE.red;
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
        setLabelColor(this.balanceStateLabel, PALETTE.greenDark);
      } else {
        this.balanceStateLabel.string = TEXT.balanceOff;
        setLabelColor(this.balanceStateLabel, PALETTE.red);
      }
    }
  }

  private updateBalanceMarker(state: ReturnType<StorageGame['getState']>): void {
    if (!this.balanceMarkerGraphics || !this.boardCam || !this.config || !this.game) return;
    const balance = this.config.balance;
    this.balanceMarkerGraphics.clear();
    if (!balance?.enabled) return;
    const pivot = this.boardPivot;
    const placedCount = Object.keys(state.placements).length;
    if (placedCount === 0) {
      this.lastBalanceOut = false;
      if (pivot) {
        Tween.stopAllByTarget(pivot);
        tween(pivot).to(0.16, { angle: 0 }, { easing: 'quadOut' }).start();
      }
      return;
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
    drawBalanceMarker(this.balanceMarkerGraphics, point.x, point.y, inBand, true);
    if (out && !this.lastBalanceOut && state.status === 'playing') {
      this.showToast(TEXT.balanceWarn);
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

  // ------------------------------------------------------------------ motion

  private redrawTrayItem(itemId: string): void {
    if (!this.config || !this.trayRoot) return;
    const item = this.itemById(itemId)?.item;
    const slot = this.traySlotFor(itemId);
    if (!item || !slot) return;
    const rotation = this.trayRotationOf(itemId);
    const cells = shapeAtRotation(item.cells, rotation);
    const layout = isoLayoutShape(cells, slot.tw, 0, 0);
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
  }

  private setupTutorial(): void {
    this.clearTutorial();
    if (!this.level || !this.config || !this.game || !this.boardCam || !this.gameLayer) return;
    if (this.screen !== 'playing' || this.game.getState().status !== 'playing') return;
    if (this.levelIndex === 0) {
      this.setupLevel1Guide();
    } else if (this.levelIndex === 1) {
      this.setupLevel2RotateCue();
    }
  }

  /** Level 1: a looping finger dot slides from the first tray item to the solver target cells (no text). */
  private setupLevel1Guide(): void {
    if (!this.game || !this.boardCam || !this.gameLayer) return;
    const hint = this.game.getHint();
    if (!hint) return;
    const slot = this.traySlotFor(hint.itemId);
    if (!slot) return;
    this.tutorialActive = true;
    this.tutorialKind = 'level1';
    this.tutorialRoot = makeNode('TutorialLayer', this.gameLayer, 0, 0, 0, 0);
    const cam = this.boardCam;

    const targetNode = makeNode('GuideTarget', this.tutorialRoot, 0, 0, 0, 0);
    const highlight = targetNode.addComponent(Graphics);
    for (const cell of hint.cells) {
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

    const targetPoints = hint.cells.map((cell) => isoGridToScreen(cam, cell.x, cell.y));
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
    fg.fillColor = hexColor('#1B2333', 55);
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

  /** Level 2: sway a rotatable tray item and show a circular rotate-arrow cue until first rotation. */
  private setupLevel2RotateCue(): void {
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
    this.tutorialKind = 'level2';
    this.tutorialRoot = makeNode('TutorialLayer', this.gameLayer, 0, 0, 0, 0);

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
          this.enterLevel(this.levelIndex + 1);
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
      onTap: () => this.enterLevel(this.levelIndex),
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
      onTap: () => this.enterLevel(this.levelIndex),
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

  /** Read-only snapshot for local verification scripts (browser preview only). */
  debugState(): Record<string, unknown> {
    const state = this.game?.getState();
    return {
      screen: this.screen,
      levelIndex: this.levelIndex,
      levelId: this.level?.id ?? null,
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


