import { AudioClip, AudioSource, Node, resources } from 'cc';

export type StorageSfxName = 'pickup' | 'rotate' | 'place' | 'invalid' | 'lid' | 'win' | 'button';

const SFX_PATHS: Record<StorageSfxName, string> = {
  pickup: 'audio/storage_sfx_pickup',
  rotate: 'audio/storage_sfx_rotate',
  place: 'audio/storage_sfx_place',
  invalid: 'audio/storage_sfx_invalid',
  lid: 'audio/storage_sfx_lid',
  win: 'audio/storage_sfx_win',
  button: 'audio/storage_sfx_button',
};

const SFX_NAMES = Object.keys(SFX_PATHS) as StorageSfxName[];

/**
 * Tiny one-shot SFX player. Clips are synthesized by scripts/build-storage-audio.mjs
 * and loaded from assets/resources/audio as AudioClips. Missing clips or blocked
 * audio contexts are ignored so gameplay never depends on audio availability.
 */
export class StorageSfx {
  private readonly clips = new Map<StorageSfxName, AudioClip>();
  private source: AudioSource | null = null;
  private readonly lastPlayedAt: Record<string, number> = {};
  private enabled = true;

  attach(host: Node): void {
    if (this.source) return;
    const node = new Node('SfxPlayer');
    node.layer = host.layer;
    host.addChild(node);
    const source = node.addComponent(AudioSource);
    source.playOnAwake = false;
    this.source = source;
    for (const name of SFX_NAMES) {
      resources.load(SFX_PATHS[name], AudioClip, (err, clip) => {
        if (err || !clip) {
          console.warn(`[StorageSfx] clip load failed: ${name}`, err);
          return;
        }
        this.clips.set(name, clip);
      });
    }
  }

  loadedCount(): number {
    return this.clips.size;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  play(name: StorageSfxName, volume = 0.85): void {
    if (!this.enabled || !this.source) return;
    const clip = this.clips.get(name);
    if (!clip) return;
    const now = Date.now();
    // Throttle the same cue within 30ms so rapid taps never stack into clipping.
    if (now - (this.lastPlayedAt[name] ?? 0) < 30) return;
    this.lastPlayedAt[name] = now;
    try {
      this.source.playOneShot(clip, volume);
    } catch {
      // Browsers may block audio until the first user gesture; ignore silently.
    }
  }
}
