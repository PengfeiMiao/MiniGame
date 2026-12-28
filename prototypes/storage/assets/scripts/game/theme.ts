import { Color, Graphics, Label, Layers, Node, UITransform, tween, Vec2, Vec3 } from 'cc';

/** Shared visual tokens and zh-CN copy for the storage prototype. */
export const DESIGN_WIDTH = 720;
export const SAFE_TOP = 120;
export const SAFE_BOTTOM = 100;
export const MIN_HIT = 88;

export const PALETTE = {
  // v1.2 / P1 warm-sunny wooden desk palette.
  ink: '#2B211A',
  inkSoft: '#8C7A6B',
  cream: '#FFFCF5',
  creamDim: '#FFF4E1',
  wall: '#F5EBDD',
  wallDark: '#E6D2B4',
  gold: '#FFC940',
  goldDark: '#9A6B10',
  green: '#66BB6A',
  greenDark: '#2E8C5C',
  red: '#E05252',
  redDark: '#9E2F2F',
  blue: '#4FC3F7',
  blueDark: '#2B7FA8',
  overlay: '#2B211A',
  liner: '#3A7D63',
  linerDark: '#23503E',
  linerLine: '#CFE5C8',
  blocked: '#6B4526',
  blockedLine: '#D2A36B',
  disabled: '#B6A590',
  trayWood: '#C9A97A',
  orange: '#FF7A2F',
  orangeDark: '#D95E18',
  orangeLip: '#C45512',
  brown: '#6B4C36',
  lip: '#C9A97A',
  lipSoft: '#D8C7AE',
  cardStroke: '#E5CDA8',
  disabledFill: '#EDE2D2',
  disabledStroke: '#D9C7AD',
  disabledLip: '#D4C1A5',
  mint: '#EAF6EF',
  mintDark: '#2E6B54',
  mintBorder: '#9FD4B9',
  mintTrackBorder: '#8FCBAE',
  mintBand: '#8EDFA4',
} as const;

export const ITEM_COLORS = ['#FF7A2F', '#4FC3F7', '#66BB6A', '#FFC940', '#EC6F9B', '#B388FF'] as const;

export const SPRITE_GLYPH: Record<string, string> = {
  camera: '相',
  cup: '杯',
  book: '书',
  shoe: '鞋',
  towel: '巾',
  earphone: '耳',
  sunglasses: '镜',
  hairdryer: '吹',
  bottle: '瓶',
  charger: '充',
  socks: '袜',
  umbrella: '伞',
  hat: '帽',
  scarf: '围',
  razor: '剃',
  brush: '刷',
  wallet: '钱',
  snack: '零',
};

export const SPRITE_NAME: Record<string, string> = {
  camera: '相机',
  cup: '水杯',
  book: '书',
  shoe: '运动鞋',
  towel: '毛巾卷',
  earphone: '耳机',
  sunglasses: '墨镜',
  hairdryer: '吹风机',
  bottle: '水瓶',
  charger: '充电器',
  socks: '袜子',
  umbrella: '雨伞',
  hat: '帽子',
  scarf: '围巾',
  razor: '剃须刀',
  brush: '梳子',
  wallet: '钱包',
  snack: '零食',
};

export const TIER_LABEL: Record<string, string> = {
  tutorial: '引导',
  intermediate: '进阶',
  challenge: '挑战',
};

export const TEXT = {
  title: '装箱时刻',
  subtitle: '把行李稳稳装进箱子',
  homeHint: '拖拽入箱 · 点击旋转 · 放稳拿三星',
  deskRemaining: (n: number) => `桌面上还有 ${n} 件待整理`,
  cleared: '已通关',
  collected: '已收集',
  levelTitle: (n: number) => `第 ${n} 关`,
  remaining: (n: number) => `剩余 ${n} 件`,
  moves: (used: number, limit: number) => `步数 ${used}/${limit}`,
  balance: '平衡',
  balanceTolerance: (percent: number) => `平衡 ±${percent}%`,
  balanceWarn: '重心偏了！3 秒内把重物往中间挪一挪',
  balanceCountdown: (seconds: number) => `重心偏离 · ${seconds.toFixed(1)} 秒后滑移`,
  balanceSlid: '重心失衡，物品滑走了！',
  balanceStuck: '箱子被卡住了，重心仍然偏离',
  balanceInterrupted: '已停在最近位置，步数 +1',
  balanceOk: '稳',
  balanceOff: '偏',
  backToLevels: '关卡',
  undo: '撤销',
  restart: '重开',
  hint: '提示',
  toastFitFail: '这里放不下，换个位置试试',
  toastRotateFail: '这里转不开，先腾个空位',
  toastHint: (name: string) => `试试把「${name}」放到发光的位置`,
  toastHintNone: '现在没有可用的提示',
  toastLocked: '先通过前面的关卡',
  toastTutorialRotate: '点一下物品可以旋转',
  tutorialRotateFirst: '先点一下发光的方块旋转',
  tutorialDragTarget: '跟着提示拖到高亮格子',
  toastRetrieved: '已放回托盘',
  resultWin: '装箱完成',
  resultStamp: '稳装',
  resultUnbalanced: '箱子有点歪',
  resultStars: (stars: number) => `${stars} 星通关`,
  resultMoves: (moves: number) => `操作 ${moves} 次`,
  resultHints: (hints: number) => `提示 ${hints} 次`,
  resultBalance: (balanced: boolean) => (balanced ? '重心平衡' : '重心偏离'),
  resultFailTitle: '操作次数用完',
  resultFailBody: (limit: number) => `挑战关最多操作 ${limit} 次，整理一下再试`,
  nextLevel: '下一关',
  replay: '再试一次',
  allClear: '全部通关！',
  allClearBody: '24 关收纳完成，回关卡列表看看成绩吧',
  levelButton: (n: number) => `${n}`,
  locked: '未解锁',
  starsAria: (stars: number) => `${stars} 星`,
  hintBubble: '点这里',
} as const;

export function hexColor(hex: string, alpha = 255): Color {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return new Color(r, g, b, alpha);
}

/** Multiply RGB by factor (keeps alpha), used for iso 3-face shading. */
export function shade(hex: string, factor: number, alpha = 255): Color {
  const base = hexColor(hex, alpha);
  return new Color(
    Math.max(0, Math.min(255, Math.round(base.r * factor))),
    Math.max(0, Math.min(255, Math.round(base.g * factor))),
    Math.max(0, Math.min(255, Math.round(base.b * factor))),
    alpha,
  );
}

export function makeNode(name: string, parent: Node | null, w = 0, h = 0, x = 0, y = 0): Node {
  const node = new Node(name);
  node.layer = Layers.Enum.UI_2D;
  if (parent) parent.addChild(node);
  const transform = node.addComponent(UITransform);
  transform.setContentSize(w, h);
  transform.setAnchorPoint(0.5, 0.5);
  node.setPosition(x, y, 0);
  return node;
}

export interface LabelOptions {
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  shrink?: boolean;
  outline?: string;
  outlineWidth?: number;
  shadow?: string;
  shadowX?: number;
  shadowY?: number;
}

export function addLabel(
  parent: Node,
  name: string,
  text: string,
  fontSize: number,
  colorHex: string,
  w: number,
  h: number,
  x: number,
  y: number,
  options: LabelOptions = {},
): Label {
  const node = makeNode(name, parent, w, h, x, y);
  const label = node.addComponent(Label);
  label.string = text;
  label.fontSize = fontSize;
  label.lineHeight = Math.round(fontSize * 1.24);
  label.color = hexColor(colorHex);
  label.horizontalAlign =
    options.align === 'left'
      ? Label.HorizontalAlign.LEFT
      : options.align === 'right'
        ? Label.HorizontalAlign.RIGHT
        : Label.HorizontalAlign.CENTER;
  label.verticalAlign = Label.VerticalAlign.CENTER;
  if (options.bold) label.isBold = true;
  if (options.shrink) {
    label.overflow = Label.Overflow.SHRINK;
    label.enableWrapText = false;
  }
  if (options.outline) {
    label.enableOutline = true;
    label.outlineColor = hexColor(options.outline);
    label.outlineWidth = options.outlineWidth ?? 4;
  }
  if (options.shadow) {
    label.enableShadow = true;
    label.shadowColor = hexColor(options.shadow);
    label.shadowOffset = new Vec2(options.shadowX ?? 0, options.shadowY ?? -4);
    label.shadowBlur = 0;
  }
  return label;
}

export function setLabelColor(label: Label, hex: string, alpha = 255): void {
  label.color = hexColor(hex, alpha);
}

export function drawRoundRect(
  g: Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  fill: string,
  fillAlpha = 255,
  stroke?: string,
  strokeAlpha = 255,
  lineWidth = 0,
): void {
  g.roundRect(x, y, w, h, radius);
  g.fillColor = hexColor(fill, fillAlpha);
  g.fill();
  if (stroke && lineWidth > 0) {
    g.lineWidth = lineWidth;
    g.strokeColor = hexColor(stroke, strokeAlpha);
    g.stroke();
  }
}

export interface ButtonStyle {
  fill: string;
  text: string;
  stroke?: string;
  lip?: string;
  disabledFill?: string;
  disabledText?: string;
  disabledStroke?: string;
  disabledLip?: string;
}

export type ButtonVariant = 'primary' | 'secondary' | 'dark' | 'green' | 'danger';

const BUTTON_STYLES: Record<ButtonVariant, ButtonStyle> = {
  primary: {
    fill: PALETTE.orange,
    text: PALETTE.cream,
    stroke: PALETTE.orangeDark,
    lip: PALETTE.orangeLip,
    disabledFill: PALETTE.disabledFill,
    disabledText: PALETTE.disabled,
    disabledStroke: PALETTE.disabledStroke,
    disabledLip: PALETTE.disabledLip,
  },
  secondary: {
    fill: PALETTE.cream,
    text: PALETTE.ink,
    stroke: '#E0C7A2',
    lip: PALETTE.lip,
    disabledFill: PALETTE.disabledFill,
    disabledText: PALETTE.disabled,
    disabledStroke: PALETTE.disabledStroke,
    disabledLip: PALETTE.disabledLip,
  },
  dark: { fill: '#3A2C22', text: PALETTE.cream, stroke: PALETTE.ink, lip: '#1D1510' },
  green: { fill: PALETTE.green, text: '#FFFFFF', stroke: '#4A9E4E', lip: '#3F8E44' },
  danger: { fill: PALETTE.red, text: '#FFFFFF', stroke: '#C23E3E', lip: '#9E2F2F' },
};

export class GameButton {
  readonly node: Node;
  readonly label: Label;
  readonly cx: number;
  readonly cy: number;
  readonly w: number;
  readonly h: number;
  readonly onTap: () => void;
  enabled = true;
  private readonly background: Graphics;
  private readonly variant: ButtonVariant;
  private readonly radius: number;
  private readonly fontSize: number;
  private readonly customDraw?: (g: Graphics, w: number, h: number, enabled: boolean) => void;
  private readonly icon?: (g: Graphics, colorHex: string, enabled: boolean) => void;
  private readonly labelColor?: string;

  constructor(options: {
    parent: Node;
    name: string;
    text: string;
    x: number;
    y: number;
    w?: number;
    h?: number;
    fontSize?: number;
    variant?: ButtonVariant;
    radius?: number;
    labelX?: number;
    labelY?: number;
    labelColor?: string;
    icon?: (g: Graphics, colorHex: string, enabled: boolean) => void;
    customDraw?: (g: Graphics, w: number, h: number, enabled: boolean) => void;
    onTap: () => void;
  }) {
    this.cx = options.x;
    this.cy = options.y;
    this.w = Math.max(MIN_HIT, options.w ?? 160);
    this.h = Math.max(MIN_HIT, options.h ?? 88);
    this.variant = options.variant ?? 'secondary';
    this.radius = options.radius ?? 24;
    this.fontSize = options.fontSize ?? 30;
    this.customDraw = options.customDraw;
    this.icon = options.icon;
    this.labelColor = options.labelColor;
    this.onTap = options.onTap;
    this.node = makeNode(options.name, options.parent, this.w, this.h, options.x, options.y);
    const bgNode = makeNode(`${options.name}_Bg`, this.node, this.w, this.h, 0, 0);
    this.background = bgNode.addComponent(Graphics);
    this.label = addLabel(
      this.node,
      `${options.name}_Label`,
      options.text,
      this.fontSize,
      PALETTE.ink,
      this.w - (options.icon ? 78 : 12),
      this.h - 8,
      options.labelX ?? 0,
      options.labelY ?? 0,
      { bold: true, shrink: true },
    );
    this.redraw();
  }

  contains(x: number, y: number): boolean {
    return Math.abs(x - this.cx) <= this.w / 2 && Math.abs(y - this.cy) <= this.h / 2;
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    this.redraw();
  }

  setText(text: string): void {
    this.label.string = text;
  }

  setPressed(pressed: boolean): void {
    if (!this.enabled) return;
    this.node.setScale(pressed ? 0.95 : 1, pressed ? 0.95 : 1, 1);
  }

  bounce(): void {
    this.node.setScale(1, 1, 1);
    tween(this.node)
      .to(0.06, { scale: new Vec3(0.95, 0.95, 1) }, { easing: 'quadOut' })
      .to(0.1, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
      .start();
  }

  private redraw(): void {
    const style = BUTTON_STYLES[this.variant];
    const g = this.background;
    g.clear();
    if (this.customDraw) {
      this.customDraw(g, this.w, this.h, this.enabled);
      this.label.color = hexColor(this.labelColor ?? style.text);
      return;
    }
    if (!this.enabled) {
      // Lip + disabled body: keep geometry so hit areas stay stable.
      drawRoundRect(g, -this.w / 2, -this.h / 2 - 6, this.w, this.h, this.radius, style.disabledLip ?? PALETTE.disabledLip, 255);
      drawRoundRect(
        g,
        -this.w / 2,
        -this.h / 2,
        this.w,
        this.h,
        this.radius,
        style.disabledFill ?? PALETTE.disabledFill,
        255,
        style.disabledStroke ?? PALETTE.disabledStroke,
        255,
        2.5,
      );
      this.label.color = hexColor(style.disabledText ?? PALETTE.disabled);
      if (this.icon) this.icon(g, style.disabledText ?? PALETTE.disabled, false);
      return;
    }
    // Chunky P1 button: solid bottom lip + body + top gloss.
    drawRoundRect(g, -this.w / 2, -this.h / 2 - 6, this.w, this.h, this.radius, style.lip ?? PALETTE.lip, 255);
    drawRoundRect(g, -this.w / 2, -this.h / 2, this.w, this.h, this.radius, style.fill, 255, style.stroke ?? style.fill, 255, 2.5);
    drawRoundRect(g, -this.w / 2 + 14, this.h / 2 - 15, this.w - 28, 7, 3.5, '#FFFFFF', 60);
    const iconColor = this.labelColor ?? style.text;
    if (this.icon) this.icon(g, iconColor, true);
    this.label.color = hexColor(iconColor);
  }
}

/** Tier tab embedded in the top-right corner of a card (only TL=0, TR=20, BR=0, BL=16). */
export function drawTierTab(g: Graphics, cardW: number, cardH: number, fill: string, tabW = 58, tabH = 30): void {
  const x1 = cardW / 2 - 2;
  const x0 = x1 - tabW;
  const yTop = cardH / 2 - 2;
  const yBot = yTop - tabH;
  g.moveTo(x0, yTop);
  g.lineTo(x1 - 20, yTop);
  g.quadraticCurveTo(x1, yTop, x1, yTop - 20);
  g.lineTo(x1, yBot);
  g.lineTo(x0 + 16, yBot);
  g.quadraticCurveTo(x0, yBot, x0, yBot + 16);
  g.close();
  g.fillColor = hexColor(fill);
  g.fill();
}

/** Soft ellipse contact shadow (Cocos Graphics, no runtime blur needed). */
export function drawSoftEllipse(g: Graphics, x: number, y: number, rx: number, ry: number, colorHex: string, alpha: number): void {
  g.fillColor = hexColor(colorHex, alpha);
  g.ellipse(x, y, rx, ry);
  g.fill();
}

/** Simple radial burst of confetti nodes for the win moment (destroyed after 0.9s). */
export function spawnConfetti(parent: Node, x: number, y: number, colors: readonly string[]): void {
  for (let i = 0; i < 18; i++) {
    const node = makeNode(`Confetti_${i}`, parent, 14, 10, x, y);
    const g = node.addComponent(Graphics);
    drawRoundRect(g, -7, -5, 14, 10, 3, colors[i % colors.length]!);
    const angle = (Math.PI * 2 * i) / 18 + (i % 3) * 0.12;
    const distance = 150 + (i % 4) * 46;
    const tx = x + Math.cos(angle) * distance;
    const ty = y + Math.sin(angle) * distance - 30;
    node.angle = (i * 47) % 360;
    tween(node)
      .to(0.5, { position: new Vec3(tx, ty, 0), scale: new Vec3(0.9, 0.9, 1) }, { easing: 'quadOut' })
      .to(0.25, { scale: new Vec3(0, 0, 1) }, { easing: 'quadIn' })
      .call(() => node.destroy())
      .start();
  }
}
