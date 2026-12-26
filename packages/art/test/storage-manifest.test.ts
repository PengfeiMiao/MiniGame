import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { validateArtManifest, type ArtManifest } from '../src/index';

const root = resolve(import.meta.dirname, '../../..');
const manifestPath = resolve(root, 'art-source/manifests/storage.manifest.json');

describe('storage pilot manifest', () => {
  it('validates against @minigame/art budgets and schema', () => {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as ArtManifest;
    const result = validateArtManifest(manifest);
    expect(result.ok, JSON.stringify(result.ok ? [] : result.errors)).toBe(true);
    if (!result.ok) return;

    expect(manifest.textures).toHaveLength(3);
    expect(manifest.sprites.map((sprite) => sprite.id)).toEqual([
      'storage_bg_desk',
      'storage_prop_suitcase_empty',
      'storage_item_camera_se',
      'storage_item_camera_sw',
      'storage_item_camera_nw',
      'storage_item_camera_ne',
      ...['camera', 'cup', 'book', 'shoe', 'towel', 'earphone', 'sunglasses', 'hairdryer', 'bottle', 'charger', 'socks', 'umbrella', 'hat', 'scarf', 'razor', 'brush', 'wallet', 'snack'].map(
        (key) => `storage_icon_${key}`,
      ),
    ]);
  });

  it('runtime texture files exist and match recorded byte sizes', () => {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as ArtManifest;
    for (const texture of manifest.textures) {
      const dir = texture.kind === 'background' ? 'bg' : 'atlases';
      const file = resolve(root, 'prototypes/storage/assets/resources/art', dir, texture.file);
      expect(existsSync(file)).toBe(true);
      expect(readFileSync(file).length).toBe(texture.bytes);
    }
    const total = manifest.textures.reduce((sum, texture) => sum + texture.bytes, 0);
    expect(total).toBeLessThanOrEqual(2_000_000);
    const desk = manifest.textures.find((texture) => texture.kind === 'background');
    expect(desk?.bytes).toBeLessThanOrEqual(350 * 1024);
  });
});
