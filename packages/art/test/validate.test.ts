import { describe, expect, it } from 'vitest';

import {
  ART_GAME_BUDGETS,
  assertValidArtManifest,
  validateArtManifest,
} from '../src/index';

function sprite(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'storage_item_camera_se',
    game: 'storage',
    category: 'item',
    file: 'storage_atlas_props_01.png',
    frame: { x: 0, y: 0, w: 512, h: 512 },
    logical_size: [240, 240],
    pivot: [0.5, 0.5],
    footprint: { cols: 2, rows: 2 },
    direction: 'se',
    z_order: 'iso_row_col',
    shadow: 'runtime_blob',
    source_blend: 'art-source/blender/storage/camera.blend',
    license: '自研',
    ...overrides,
  };
}

function manifest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema_version: 1,
    game: 'storage',
    generated_at: '2026-12-24T12:00:00.000Z',
    textures: [
      {
        file: 'storage_atlas_props_01.png',
        kind: 'atlas',
        width: 2048,
        height: 2048,
        bytes: 500_000,
      },
    ],
    sprites: [sprite()],
    ...overrides,
  };
}

describe('validateArtManifest', () => {
  it('accepts a valid manifest and returns the typed result', () => {
    const result = validateArtManifest(manifest());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.manifest.game).toBe('storage');
      expect(result.manifest.sprites[0]?.id).toBe('storage_item_camera_se');
    }
    expect(assertValidArtManifest(manifest()).game).toBe('storage');
  });

  it('rejects non-object input', () => {
    expect(validateArtManifest(null).ok).toBe(false);
    expect(validateArtManifest([]).ok).toBe(false);
  });

  it('rejects wrong schema version and unknown game', () => {
    expect(validateArtManifest(manifest({ schema_version: 2 })).ok).toBe(false);
    expect(validateArtManifest(manifest({ game: 'pack' })).ok).toBe(false);
  });

  it('rejects sprite/game mismatch and id/category mismatch', () => {
    const wrongGame = manifest({
      sprites: [sprite({ game: 'parking', id: 'parking_item_camera_se' })],
    });
    const r1 = validateArtManifest(wrongGame);
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.errors.some((e) => e.path === 'sprites[0].game')).toBe(true);

    const wrongId = manifest({
      sprites: [sprite({ category: 'token', id: 'storage_item_camera_se', direction: 'se' })],
    });
    const r2 = validateArtManifest(wrongId);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.errors.some((e) => e.path === 'sprites[0].id')).toBe(true);
  });

  it('enforces direction rules per category', () => {
    const missingVehicleDir = manifest({
      sprites: [
        sprite({
          id: 'storage_vehicle_car_se',
          category: 'vehicle',
          direction: null,
        }),
      ],
    });
    expect(validateArtManifest(missingVehicleDir).ok).toBe(false);

    const bgWithDir = manifest({
      sprites: [
        sprite({
          id: 'storage_bg_desk',
          category: 'bg',
          direction: 'se',
          z_order: 'layer_bg',
        }),
      ],
    });
    expect(validateArtManifest(bgWithDir).ok).toBe(false);
  });

  it('rejects frames outside the referenced texture and unknown files', () => {
    const outOfBounds = manifest({
      sprites: [sprite({ frame: { x: 1800, y: 0, w: 512, h: 512 } })],
    });
    const r1 = validateArtManifest(outOfBounds);
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.errors.some((e) => e.path === 'sprites[0].frame')).toBe(true);

    const unknownFile = manifest({ sprites: [sprite({ file: 'storage_atlas_nope_01.png' })] });
    const r2 = validateArtManifest(unknownFile);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.errors.some((e) => e.path === 'sprites[0].file')).toBe(true);

    const zeroFrame = manifest({ sprites: [sprite({ frame: { x: 0, y: 0, w: 0, h: 10 } })] });
    expect(validateArtManifest(zeroFrame).ok).toBe(false);
  });

  it('rejects bad logical size, pivot, and missing provenance fields', () => {
    expect(
      validateArtManifest(manifest({ sprites: [sprite({ logical_size: [0, 100] })] })).ok,
    ).toBe(false);
    expect(validateArtManifest(manifest({ sprites: [sprite({ pivot: [1.2, 0.5] })] })).ok).toBe(
      false,
    );
    expect(validateArtManifest(manifest({ sprites: [sprite({ license: ' ' })] })).ok).toBe(false);
    expect(
      validateArtManifest(manifest({ sprites: [sprite({ source_blend: '' })] })).ok,
    ).toBe(false);
  });

  it('rejects duplicate sprite ids, duplicate texture files and bad atlas names', () => {
    const dupSprites = manifest({ sprites: [sprite(), sprite()] });
    const r1 = validateArtManifest(dupSprites);
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.errors.some((e) => e.message.includes('duplicate sprite id'))).toBe(true);

    const dupTextures = manifest({
      textures: [
        { file: 'storage_atlas_props_01.png', kind: 'atlas', width: 1024, height: 1024, bytes: 1 },
        { file: 'storage_atlas_props_01.png', kind: 'atlas', width: 1024, height: 1024, bytes: 1 },
      ],
    });
    const r2 = validateArtManifest(dupTextures);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.errors.some((e) => e.message.includes('duplicate texture file'))).toBe(true);

    const badAtlas = manifest({
      textures: [
        { file: 'storage_props.png', kind: 'atlas', width: 1024, height: 1024, bytes: 1 },
      ],
      sprites: [sprite({ file: 'storage_props.png' })],
    });
    const r3 = validateArtManifest(badAtlas);
    expect(r3.ok).toBe(false);
    if (!r3.ok) expect(r3.errors.some((e) => e.path === 'textures[0].file')).toBe(true);
  });

  it('rejects blank ids while still validating the rest of the manifest', () => {
    const r = validateArtManifest(manifest({ sprites: [sprite({ id: '' })] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'sprites[0].id')).toBe(true);
  });

  it('enforces per-game texture count and payload budgets', () => {
    const twoTextures = manifest({
      textures: [
        { file: 'storage_atlas_props_01.png', kind: 'atlas', width: 1024, height: 1024, bytes: 10 },
        { file: 'storage_atlas_props_02.png', kind: 'atlas', width: 1024, height: 1024, bytes: 10 },
      ],
    });
    expect(validateArtManifest(twoTextures, { budget: { maxTextures: 1 } }).ok).toBe(false);

    const tooBig = manifest({
      textures: [
        {
          file: 'storage_atlas_props_01.png',
          kind: 'atlas',
          width: 2048,
          height: 2048,
          bytes: ART_GAME_BUDGETS.storage.maxArtBytes + 1,
        },
      ],
    });
    expect(validateArtManifest(tooBig).ok).toBe(false);

    const oversizedEdge = manifest({
      textures: [
        { file: 'storage_atlas_props_01.png', kind: 'atlas', width: 4096, height: 2048, bytes: 1 },
      ],
    });
    const r = validateArtManifest(oversizedEdge);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'textures[0].width')).toBe(true);
  });

  it('rejects invalid generated_at timestamps', () => {
    expect(validateArtManifest(manifest({ generated_at: '2026-12-24' })).ok).toBe(false);
  });
});
