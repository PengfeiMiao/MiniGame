#!/usr/bin/env node
/**
 * Synthesize the 7 storage action sound effects (self-made, CC0-equivalent)
 * and mirror them into the Cocos runtime resources folder.
 *
 * Outputs:
 *   art-source/audio/storage/storage_sfx_<action>.wav
 *   art-source/audio/storage/sfx.manifest.json
 *   prototypes/storage/assets/resources/audio/storage_sfx_<action>.wav
 *
 * Run: npm run build:storage-audio
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = join(root, 'art-source/audio/storage');
const RUNTIME_DIR = join(root, 'prototypes/storage/assets/resources/audio');
const SAMPLE_RATE = 22050;
const TAU = Math.PI * 2;

function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buffer(seconds) {
  return new Float64Array(Math.ceil(seconds * SAMPLE_RATE));
}

/** Add a pitch-swept oscillator with attack + exponential decay + release fade. */
function addTone(target, startSec, durationSec, options) {
  const {
    freqStart,
    freqEnd = freqStart,
    gain = 0.4,
    attack = 0.004,
    decay = 0.09,
    release = 0.02,
    harmonic = 0,
    harmonicGain = 0.25,
    shape = 'sine',
  } = options;
  const start = Math.floor(startSec * SAMPLE_RATE);
  const count = Math.floor(durationSec * SAMPLE_RATE);
  let phase = 0;
  const attackSamples = Math.max(1, Math.floor(attack * SAMPLE_RATE));
  const releaseSamples = Math.max(1, Math.floor(release * SAMPLE_RATE));
  for (let i = 0; i < count; i++) {
    const index = start + i;
    if (index < 0 || index >= target.length) continue;
    const t = i / SAMPLE_RATE;
    const u = i / Math.max(1, count - 1);
    const freq = freqStart * Math.pow(freqEnd / freqStart, u);
    phase += (TAU * freq) / SAMPLE_RATE;
    let wave = Math.sin(phase);
    if (shape === 'square') {
      wave = Math.tanh(wave * 3.2) * 0.78;
    } else if (shape === 'triangle') {
      wave = (2 / Math.PI) * Math.asin(Math.sin(phase));
    }
    if (harmonic > 0) wave += Math.sin(phase * harmonic) * harmonicGain;
    let env = Math.exp(-t / decay);
    if (i < attackSamples) env *= i / attackSamples;
    if (i > count - releaseSamples) env *= (count - i) / releaseSamples;
    target[index] += wave * env * gain;
  }
}

function addNoise(target, startSec, durationSec, options) {
  const { gain = 0.2, decay = 0.08, lowpass = 0.35, seed = 1, attack = 0.002, release = 0.015, swell = false } = options;
  const rng = createRng(seed);
  const start = Math.floor(startSec * SAMPLE_RATE);
  const count = Math.floor(durationSec * SAMPLE_RATE);
  const attackSamples = Math.max(1, Math.floor(attack * SAMPLE_RATE));
  const releaseSamples = Math.max(1, Math.floor(release * SAMPLE_RATE));
  let filtered = 0;
  for (let i = 0; i < count; i++) {
    const index = start + i;
    if (index < 0 || index >= target.length) continue;
    const t = i / SAMPLE_RATE;
    const white = rng() * 2 - 1;
    filtered += lowpass * (white - filtered);
    let env;
    if (swell) {
      const u = i / Math.max(1, count - 1);
      env = Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 1.6 * Math.exp(-u * 2.2);
    } else {
      env = Math.exp(-t / decay);
    }
    if (i < attackSamples) env *= i / attackSamples;
    if (i > count - releaseSamples) env *= (count - i) / releaseSamples;
    target[index] += filtered * env * gain;
  }
}

function normalize(samples, targetPeak = 0.82) {
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  if (peak <= 0) return;
  const scale = targetPeak / peak;
  for (let i = 0; i < samples.length; i++) samples[i] *= scale;
}

function metrics(samples) {
  let peak = 0;
  let sumSquares = 0;
  for (const value of samples) {
    peak = Math.max(peak, Math.abs(value));
    sumSquares += value * value;
  }
  const rms = Math.sqrt(sumSquares / Math.max(1, samples.length));
  return {
    peak_dbfs: Number((20 * Math.log10(Math.max(peak, 1e-9))).toFixed(2)),
    rms_dbfs: Number((20 * Math.log10(Math.max(rms, 1e-9))).toFixed(2)),
  };
}

function encodeWav(samples) {
  const dataBytes = samples.length * 2;
  const out = Buffer.alloc(44 + dataBytes);
  out.write('RIFF', 0, 'ascii');
  out.writeUInt32LE(36 + dataBytes, 4);
  out.write('WAVE', 8, 'ascii');
  out.write('fmt ', 12, 'ascii');
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20); // PCM
  out.writeUInt16LE(1, 22); // mono
  out.writeUInt32LE(SAMPLE_RATE, 24);
  out.writeUInt32LE(SAMPLE_RATE * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36, 'ascii');
  out.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    out.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return out;
}

const SFX = [
  {
    action: 'pickup',
    description: '拿起物品：轻快上滑 pop',
    build: () => {
      const b = buffer(0.13);
      addTone(b, 0.0, 0.11, { freqStart: 330, freqEnd: 720, gain: 0.5, decay: 0.055, harmonic: 2, harmonicGain: 0.16 });
      addNoise(b, 0.0, 0.035, { gain: 0.14, decay: 0.012, lowpass: 0.5, seed: 11 });
      return b;
    },
  },
  {
    action: 'rotate',
    description: '旋转：双击嗒 + 短促拨动',
    build: () => {
      const b = buffer(0.14);
      addTone(b, 0.0, 0.055, { freqStart: 760, freqEnd: 520, gain: 0.42, decay: 0.022, shape: 'triangle' });
      addTone(b, 0.055, 0.07, { freqStart: 560, freqEnd: 900, gain: 0.4, decay: 0.03, harmonic: 2, harmonicGain: 0.14 });
      addNoise(b, 0.0, 0.025, { gain: 0.12, decay: 0.008, lowpass: 0.6, seed: 23 });
      return b;
    },
  },
  {
    action: 'place',
    description: '落位：软木槌 + 低音落地',
    build: () => {
      const b = buffer(0.2);
      addTone(b, 0.0, 0.17, { freqStart: 170, freqEnd: 98, gain: 0.72, decay: 0.06 });
      addTone(b, 0.0, 0.13, { freqStart: 470, freqEnd: 430, gain: 0.32, decay: 0.035, harmonic: 2.02, harmonicGain: 0.2 });
      addTone(b, 0.004, 0.09, { freqStart: 880, freqEnd: 820, gain: 0.12, decay: 0.02 });
      addNoise(b, 0.0, 0.035, { gain: 0.16, decay: 0.009, lowpass: 0.3, seed: 37 });
      return b;
    },
  },
  {
    action: 'invalid',
    description: '非法/放不下：低沉双音闷响（不刺耳）',
    build: () => {
      const b = buffer(0.2);
      addTone(b, 0.0, 0.07, { freqStart: 205, freqEnd: 170, gain: 0.5, decay: 0.045, shape: 'square' });
      addTone(b, 0.095, 0.085, { freqStart: 170, freqEnd: 132, gain: 0.46, decay: 0.05, shape: 'square' });
      addTone(b, 0.0, 0.07, { freqStart: 410, freqEnd: 340, gain: 0.14, decay: 0.03, shape: 'triangle' });
      return b;
    },
  },
  {
    action: 'lid',
    description: '合盖：箱盖合拢风声 + 卡扣声',
    build: () => {
      const b = buffer(0.42);
      addNoise(b, 0.0, 0.22, { gain: 0.4, lowpass: 0.22, seed: 53, swell: true });
      addTone(b, 0.15, 0.2, { freqStart: 120, freqEnd: 72, gain: 0.75, decay: 0.075 });
      addNoise(b, 0.15, 0.04, { gain: 0.2, decay: 0.01, lowpass: 0.3, seed: 59 });
      addTone(b, 0.235, 0.05, { freqStart: 1500, freqEnd: 1180, gain: 0.3, decay: 0.016, shape: 'triangle' });
      addTone(b, 0.255, 0.06, { freqStart: 980, freqEnd: 760, gain: 0.22, decay: 0.02 });
      return b;
    },
  },
  {
    action: 'win',
    description: '过关：四音上行木琴 + 高音闪光',
    build: () => {
      const b = buffer(0.78);
      const notes = [
        [0.0, 659.25, 0.5],
        [0.1, 783.99, 0.48],
        [0.2, 987.77, 0.5],
        [0.31, 1318.51, 0.56],
      ];
      for (const [start, freq, gain] of notes) {
        addTone(b, start, 0.45, {
          freqStart: freq,
          freqEnd: freq,
          gain,
          decay: 0.15,
          release: 0.05,
          harmonic: 2.76,
          harmonicGain: 0.16,
        });
        addTone(b, start, 0.3, { freqStart: freq / 2, freqEnd: freq / 2, gain: gain * 0.22, decay: 0.08 });
      }
      addTone(b, 0.42, 0.34, { freqStart: 2637, freqEnd: 2637, gain: 0.1, decay: 0.11, release: 0.04 });
      addTone(b, 0.48, 0.26, { freqStart: 3136, freqEnd: 3136, gain: 0.08, decay: 0.09, release: 0.04 });
      addNoise(b, 0.31, 0.2, { gain: 0.05, lowpass: 0.7, seed: 71, swell: true });
      return b;
    },
  },
  {
    action: 'button',
    description: '按钮：短促双音轻点',
    build: () => {
      const b = buffer(0.07);
      addTone(b, 0.0, 0.06, { freqStart: 920, freqEnd: 860, gain: 0.42, decay: 0.018, harmonic: 2, harmonicGain: 0.18 });
      addNoise(b, 0.0, 0.018, { gain: 0.1, decay: 0.006, lowpass: 0.6, seed: 83 });
      return b;
    },
  },
];

mkdirSync(SOURCE_DIR, { recursive: true });
mkdirSync(RUNTIME_DIR, { recursive: true });

const manifest = {
  schema_version: 1,
  game: 'storage',
  generated_at: '2026-12-26T00:00:00.000Z',
  source: 'scripts/build-storage-audio.mjs (procedural synthesis, self-made)',
  license: '自研 / CC0-equivalent（项目自有，可商用）',
  sample_rate: SAMPLE_RATE,
  bit_depth: 16,
  channels: 1,
  sounds: [],
};

for (const sfx of SFX) {
  const samples = sfx.build();
  normalize(samples);
  const wav = encodeWav(samples);
  const file = `storage_sfx_${sfx.action}.wav`;
  writeFileSync(join(SOURCE_DIR, file), wav);
  writeFileSync(join(RUNTIME_DIR, file), wav);
  const stats = metrics(samples);
  manifest.sounds.push({
    event: sfx.action,
    file,
    description: sfx.description,
    duration_ms: Math.round((samples.length / SAMPLE_RATE) * 1000),
    bytes: wav.length,
    ...stats,
    license: '自研 / CC0-equivalent',
  });
  console.log(`[storage-audio] ${file} ${wav.length} bytes ${manifest.sounds.at(-1).duration_ms}ms peak=${stats.peak_dbfs}dBFS rms=${stats.rms_dbfs}dBFS`);
}

writeFileSync(join(SOURCE_DIR, 'sfx.manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(`[storage-audio] wrote ${SFX.length} sounds`);
