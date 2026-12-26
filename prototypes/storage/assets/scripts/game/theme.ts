import { Color, Graphics, Label, Layers, Node, UITransform, tween, Vec3 } from 'cc';

/** Shared visual tokens and zh-CN copy for the storage prototype. */
export const DESIGN_WIDTH = 720;
export const SAFE_TOP = 120;
export const SAFE_BOTTOM = 100;
export const MIN_HIT = 88;

export const PALETTE = {
  ink: '#1B2333',
  inkSoft: '#4A5568',
  cream: '#FFF8EC',
  creamDim: '#F1E4CC',
  wall: '#F3E3C4',
  wallDark: '#D9C29A',
  gold: '#F5B83D',
  goldDark: '#A96B10',
  green: '#3FA66B',
  greenDark: '#235E42',
  red: '#E05252',
  redDark: '#9E2F2F',
  blue: '#3B82C4',
  blueDark: '#255A8E',
  overlay: '#0F1420',
  liner: '#3A7D63',
  linerDark: '#25523F',
  linerLine: '#CFE5C8',
  blocked: '#6B4526',
  blockedLine: '#D2A36B',
  disabled: '#9AA0A8',
  trayWood: '#8A5A32',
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
  homeHint: '点击关卡开始收纳 · 拖拽入箱 · 点击旋转',
  levelTitle: (n: number) => `第 ${n} 关`,
  remaining: (n: number) => `剩余 ${n} 件`,
  moves: (used: number, limit: number) => `步数 ${used}/${limit}`,
  balance: '平衡',
  balanceTolerance: (percent: number) => `平衡 ±${percent}%`,
  balanceWarn: '重心偏了！把重物往中间挪一挪',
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
  disabledFill?: string;
  disabledText?: string;
}

export type ButtonVariant = 'primary' | 'secondary' | 'dark' | 'green' | 'danger';

const BUTTON_STYLES: Record<ButtonVariant, ButtonStyle> = {
  primary: { fill: PALETTE.gold, text: PALETTE.ink, stroke: PALETTE.goldDark },
  secondary: { fill: PALETTE.cream, text: PALETTE.ink, stroke: PALETTE.wallDark },
  dark: { fill: '#2F3B4F', text: PALETTE.cream, stroke: '#1A2333' },
  green: { fill: PALETTE.green, text: '#FFFFFF', stroke: PALETTE.greenDark },
  danger: { fill: PALETTE.red, text: '#FFFFFF', stroke: PALETTE.redDark },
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
    labelY?: number;
    labelColor?: string;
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
      this.w - 12,
      this.h - 8,
      0,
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
      drawRoundRect(g, -this.w / 2, -this.h / 2 - 6, this.w, this.h, this.radius, PALETTE.ink, 55);
      this.customDraw(g, this.w, this.h, this.enabled);
      this.label.color = hexColor(this.labelColor ?? style.text);
      return;
    }
    if (!this.enabled) {
      // Shadow + disabled body: keep geometry so hit areas stay stable.
      drawRoundRect(g, -this.w / 2, -this.h / 2 - 6, this.w, this.h, this.radius, PALETTE.ink, 40);
      drawRoundRect(g, -this.w / 2, -this.h / 2, this.w, this.h, this.radius, style.disabledFill ?? '#B9BEC6', 255, '#8D939C', 255, 3);
      this.label.color = hexColor(style.disabledText ?? '#6E747C');
      return;
    }
    drawRoundRect(g, -this.w / 2, -this.h / 2 - 6, this.w, this.h, this.radius, PALETTE.ink, 55);
    drawRoundRect(g, -this.w / 2, -this.h / 2, this.w, this.h, this.radius, style.fill, 255, style.stroke ?? style.fill, 255, 4);
    // Top highlight strip for a chunky commercial-cartoon look.
    drawRoundRect(g, -this.w / 2 + 10, this.h / 2 - 20, this.w - 20, 10, 5, '#FFFFFF', 70);
    this.label.color = hexColor(style.text);
  }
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
