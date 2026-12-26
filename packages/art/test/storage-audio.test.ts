import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');
const manifestPath = resolve(root, 'art-source/audio/storage/sfx.manifest.json');

interface SoundEntry {
  event: string;
  file: string;
  description: string;
  duration_ms: number;
  bytes: number;
  peak_dbfs: number;
  rms_dbfs: number;
  license: string;
}

interface SfxManifest {
  schema_version: number;
  game: string;
  sample_rate: number;
  bit_depth: number;
  channels: number;
  sounds: SoundEntry[];
}

describe('storage action sound effects', () => {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as SfxManifest;

  it('ships the 7 required action cues within the per-game budget', () => {
    expect(manifest.game).toBe('storage');
    expect(manifest.sample_rate).toBe(22050);
    expect(manifest.bit_depth).toBe(16);
    expect(manifest.channels).toBe(1);
    expect(manifest.sounds.map((sound) => sound.event)).toEqual([
      'pickup',
      'rotate',
      'place',
      'invalid',
      'lid',
      'win',
      'button',
    ]);
    expect(new Set(manifest.sounds.map((sound) => sound.file)).size).toBe(7);
    const totalBytes = manifest.sounds.reduce((sum, sound) => sum + sound.bytes, 0);
    expect(totalBytes).toBeLessThanOrEqual(100 * 1024);
    expect(manifest.sounds.every((sound) => sound.license.includes('自研'))).toBe(true);
  });

  it('runtime and source WAV files match the manifest and are valid PCM', () => {
    for (const sound of manifest.sounds) {
      const runtimePath = resolve(root, 'prototypes/storage/assets/resources/audio', sound.file);
      const sourcePath = resolve(root, 'art-source/audio/storage', sound.file);
      expect(existsSync(runtimePath), sound.file).toBe(true);
      expect(existsSync(sourcePath), sound.file).toBe(true);
      const runtime = readFileSync(runtimePath);
      const source = readFileSync(sourcePath);
      expect(runtime.equals(source)).toBe(true);
      expect(runtime.length).toBe(sound.bytes);
      expect(runtime.toString('ascii', 0, 4)).toBe('RIFF');
      expect(runtime.toString('ascii', 8, 12)).toBe('WAVE');
      expect(runtime.toString('ascii', 12, 16)).toBe('fmt ');
      expect(runtime.readUInt16LE(20)).toBe(1); // PCM
      expect(runtime.readUInt16LE(22)).toBe(manifest.channels);
      expect(runtime.readUInt32LE(24)).toBe(manifest.sample_rate);
      expect(runtime.readUInt16LE(34)).toBe(manifest.bit_depth);
      expect(runtime.toString('ascii', 36, 40)).toBe('data');
      const dataBytes = runtime.readUInt32LE(40);
      expect(dataBytes).toBe(runtime.length - 44);
      const durationMs = Math.round((dataBytes / (manifest.channels * (manifest.bit_depth / 8))) / manifest.sample_rate * 1000);
      expect(Math.abs(durationMs - sound.duration_ms)).toBeLessThanOrEqual(1);
      expect(sound.duration_ms).toBeGreaterThanOrEqual(50);
      expect(sound.duration_ms).toBeLessThanOrEqual(1000);
      expect(sound.peak_dbfs).toBeLessThan(0);
      expect(sound.peak_dbfs).toBeGreaterThan(-3);
    }
  });

  it('covers every StorageSfx cue name referenced by the runtime audio helper', () => {
    const helper = readFileSync(
      resolve(root, 'prototypes/storage/assets/scripts/game/audio.ts'),
      'utf8',
    );
    for (const sound of manifest.sounds) {
      expect(helper).toContain(`audio/storage_sfx_${sound.event}`);
    }
  });
});
