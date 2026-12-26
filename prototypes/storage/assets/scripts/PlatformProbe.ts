import { _decorator, Component, Label } from 'cc';

import { createDefaultPlatformAdapter, type PlatformAdapter } from './generated/platform/index';

const { ccclass } = _decorator;

/**
 * Gate 0 platform layer probe.
 * Uses the shared @minigame/platform adapter boundary: wx -> WeChat, tt -> Douyin,
 * browser preview -> mock fallback. No direct wx/tt branching in prototype code.
 */
@ccclass('PlatformProbe')
export class PlatformProbe extends Component {
  private adapter: PlatformAdapter | null = null;

  async start(): Promise<void> {
    const adapter = createDefaultPlatformAdapter();
    await adapter.init();
    this.adapter = adapter;

    const key = 'storage.shell.open_count';
    const opens = Number(adapter.getStorageItem(key) ?? '0') + 1;
    adapter.setStorageItem(key, String(opens));

    const launch = adapter.getLaunchOptions();
    adapter.track('session_start', { source: 'gate0_shell', scene: launch.scene ?? '' });

    const foot = this.node.getChildByName('Foot')?.getComponent(Label) ?? null;
    if (foot) {
      foot.string = `platform=${adapter.platform} · opens=${opens} · atlas=storage_atlas_props_01`;
    }
  }
}
