import { _decorator, Component, Label, Node, profiler, Rect, resources, Size, Sprite, SpriteFrame, UITransform } from 'cc';

const { ccclass } = _decorator;

interface AtlasFrameSpec {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Gate 0 / storage pilot 2D sprite proof.
 * Loads the runtime background + props atlas from assets/resources/art,
 * slices atlas frames at runtime (rects match storage.manifest.json) and
 * lays them out on the 720x1280 FIXED_WIDTH canvas.
 */
@ccclass('PilotStage')
export class PilotStage extends Component {
  private artRoot: Node | null = null;
  private bgRoot: Node | null = null;

  start(): void {
    this.layoutHud();
    try {
      profiler.hideStats();
    } catch {
      // Stats overlay is debug-only; ignore if unavailable.
    }
    const root = new Node('PilotArt');
    root.layer = this.node.layer;
    this.node.addChild(root);
    root.setSiblingIndex(0);
    this.artRoot = root;
    // Dedicated layers keep the async background below props regardless of load order.
    const bgRoot = new Node('BgLayer');
    bgRoot.layer = this.node.layer;
    root.addChild(bgRoot);
    this.bgRoot = bgRoot;
    const propRoot = new Node('PropLayer');
    propRoot.layer = this.node.layer;
    root.addChild(propRoot);
    this.artRoot = propRoot;

    resources.load('art/bg/storage_bg_desk@1.5x/spriteFrame', SpriteFrame, (err, frame) => {
      if (err) {
        console.error('[PilotStage] background load failed', err);
        return;
      }
      // Cover the whole canvas on taller screens (19.5:9 / 20:9) by scaling and
      // cropping the wood texture horizontally instead of showing clear-color bands.
      const canvasTransform = this.node.getComponent(UITransform);
      const canvasWidth = canvasTransform?.width ?? 720;
      const canvasHeight = canvasTransform?.height ?? 1280;
      const scale = Math.max(canvasWidth / 720, canvasHeight / 1280);
      this.addSprite('BgDesk', frame, 0, 0, 720 * scale, 1280 * scale, this.bgRoot);
    });

    resources.load('art/atlases/storage_atlas_props_01/spriteFrame', SpriteFrame, (err, atlasBase) => {
      if (err) {
        console.error('[PilotStage] atlas load failed', err);
        return;
      }
      const suitcase = this.sliceFrame(atlasBase, { x: 0, y: 0, w: 720, h: 640 });
      const se = this.sliceFrame(atlasBase, { x: 720, y: 0, w: 480, h: 480 });
      const sw = this.sliceFrame(atlasBase, { x: 1200, y: 0, w: 480, h: 480 });
      const nw = this.sliceFrame(atlasBase, { x: 720, y: 480, w: 480, h: 480 });
      const ne = this.sliceFrame(atlasBase, { x: 1200, y: 480, w: 480, h: 480 });

      this.addSprite('SuitcaseEmpty', suitcase, 0, 170, 360, 320);
      this.addSprite('CameraInSuitcase', se, 0, 170, 240, 240);

      const dirs: Array<[string, SpriteFrame, number]> = [
        ['se', se, -240],
        ['sw', sw, -80],
        ['nw', nw, 80],
        ['ne', ne, 240],
      ];
      for (const [label, frame, x] of dirs) {
        this.addSprite(`Camera_${label}`, frame, x, -390, 144, 144);
        this.addCaption(label, x, -490);
      }
      this.addCaption('四朝向切帧（atlas props_01）', 0, -560);
    });
  }

  private layoutHud(): void {
    const title = this.node.getChildByName('Title');
    const subtitle = this.node.getChildByName('Subtitle');
    const foot = this.node.getChildByName('Foot');
    title?.setPosition(0, 520);
    subtitle?.setPosition(0, 455);
    foot?.setPosition(0, -610);
    const subLabel = subtitle?.getComponent(Label);
    if (subLabel) {
      subLabel.string = '2D 精灵样板 · 360px 验收';
      subLabel.color.set(27, 35, 51, 255);
    }
    const footLabel = foot?.getComponent(Label);
    if (footLabel) {
      footLabel.string = '试点贴图：storage_bg_desk + storage_atlas_props_01';
      footLabel.color.set(27, 35, 51, 255);
    }
  }

  private sliceFrame(base: SpriteFrame, spec: AtlasFrameSpec): SpriteFrame {
    const frame = new SpriteFrame();
    frame.texture = base.texture;
    frame.rect = new Rect(spec.x, spec.y, spec.w, spec.h);
    frame.originalSize = new Size(spec.w, spec.h);
    frame.offset = new Size(0, 0);
    frame.isRotated = false;
    return frame;
  }

  private addSprite(
    name: string,
    frame: SpriteFrame,
    x: number,
    y: number,
    w: number,
    h: number,
    parent: Node | null = this.artRoot,
  ): Node {
    const node = new Node(name);
    node.layer = this.node.layer;
    parent?.addChild(node);
    node.setPosition(x, y, 0);
    const transform = node.addComponent(UITransform);
    transform.setContentSize(w, h);
    transform.setAnchorPoint(0.5, 0.5);
    const sprite = node.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame = frame;
    return node;
  }

  private addCaption(text: string, x: number, y: number): void {
    const node = new Node(`Caption_${text}`);
    node.layer = this.node.layer;
    this.artRoot?.addChild(node);
    node.setPosition(x, y, 0);
    const transform = node.addComponent(UITransform);
    transform.setContentSize(360, 40);
    const label = node.addComponent(Label);
    label.string = text;
    label.fontSize = 24;
    label.lineHeight = 30;
    label.color.set(27, 35, 51, 255);
  }
}
