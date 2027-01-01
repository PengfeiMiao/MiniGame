#!/usr/bin/env node
/**
 * Cocos Creator only bundles scripts located inside the project's assets/ tree
 * (external workspace symlinks / bare TS imports are not resolved by its
 * script builder). This script keeps generated, read-only copies of the shared
 * packages under the Cocos project:
 *
 *   packages/platform/src + analytics types -> assets/scripts/generated/platform/*.ts
 *   packages/levels + core storage + iso    -> assets/scripts/generated/game/*.ts
 *
 * Source of truth stays in packages/*. Run before every Cocos build after
 * changing shared packages: `npm run sync:cocos-platform` (aliased as
 * `npm run sync:cocos`).
 */
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function syncPlatform() {
  const sourceDir = join(root, 'packages/platform/src');
  const analyticsSource = join(root, 'packages/analytics/src/types.ts');
  const targetDir = join(root, 'prototypes/storage/assets/scripts/generated/platform');

  rmSync(targetDir, { recursive: true, force: true });
  mkdirSync(targetDir, { recursive: true });

  cpSync(analyticsSource, join(targetDir, 'analytics-types.ts'));
  for (const file of readdirSync(sourceDir)) {
    if (!file.endsWith('.ts')) continue;
    const source = readFileSync(join(sourceDir, file), 'utf8');
    const rewritten = source.replaceAll("from '@minigame/analytics'", "from './analytics-types'");
    const header = `// AUTO-GENERATED from packages/platform/src/${file} — do not edit.\n// Run \`npm run sync:cocos-platform\` to refresh.\n`;
    writeFileSync(join(targetDir, file), header + rewritten, 'utf8');
  }
  console.log(`[sync:cocos-platform] copied platform adapter to ${targetDir}`);
}

function writeGenerated(targetDir, file, source, headerSource) {
  const header = `// AUTO-GENERATED from ${headerSource} — do not edit.\n// Run \`npm run sync:cocos-platform\` to refresh.\n`;
  writeFileSync(join(targetDir, file), header + source, 'utf8');
}

function syncGameRuntime() {
  const targetDir = join(root, 'prototypes/storage/assets/scripts/generated/game');
  rmSync(targetDir, { recursive: true, force: true });
  mkdirSync(targetDir, { recursive: true });

  const read = (relative) => readFileSync(join(root, relative), 'utf8');

  writeGenerated(targetDir, 'levels-types.ts', read('packages/levels/src/types.ts'), 'packages/levels/src/types.ts');

  writeGenerated(
    targetDir,
    'storage-solver.ts',
    read('packages/levels/src/solvers/storage.ts').replaceAll("from '../types'", "from './levels-types'"),
    'packages/levels/src/solvers/storage.ts',
  );

  const levelsJson = JSON.parse(read('packages/levels/data/storage/levels.json'));
  const levelsData = [
    "import type { LevelDefinition } from './levels-types';",
    '',
    '/** Frozen 24-level storage set (source: packages/levels/data/storage/levels.json). */',
    `export const STORAGE_LEVELS = ${JSON.stringify(levelsJson)} as unknown as LevelDefinition[];`,
    '',
  ].join('\n');
  writeGenerated(targetDir, 'levels-data.ts', levelsData, 'packages/levels/data/storage/levels.json');

  const levelsRuntime = [
    "export * from './levels-types';",
    "export { solveStorage, validateStoragePuzzle } from './storage-solver';",
    "export type { Rotation, StorageItem, StoragePlacement, StoragePuzzle, StorageSolveOptions, StorageSolveResult, StorageSolution } from './storage-solver';",
    "export { STORAGE_LEVELS } from './levels-data';",
    '',
  ].join('\n');
  writeGenerated(targetDir, 'levels-runtime.ts', levelsRuntime, 'packages/levels/src/index.ts (runtime subset)');

  writeGenerated(
    targetDir,
    'storage-game.ts',
    read('packages/core/src/storage.ts').replaceAll("from '@minigame/levels'", "from './levels-runtime'"),
    'packages/core/src/storage.ts',
  );

  writeGenerated(targetDir, 'iso.ts', read('packages/core/src/iso.ts'), 'packages/core/src/iso.ts');

  writeGenerated(targetDir, 'room-sort.ts', read('packages/core/src/roomSort.ts'), 'packages/core/src/roomSort.ts');

  const roomsJson = JSON.parse(read('packages/levels/data/storage/rooms.json'));
  const roomsData = [
    "import type { RoomSortRoomDef } from './room-sort';",
    '',
    'export interface RoomSortHouseDef { id: string; name: string; theme: string; floors: number; roomIds: string[]; }',
    '',
    `export const STORAGE_HOUSES = ${JSON.stringify(roomsJson.houses)} as unknown as RoomSortHouseDef[];`,
    `export const STORAGE_ROOMS = ${JSON.stringify(roomsJson.rooms)} as unknown as RoomSortRoomDef[];`,
    '',
  ].join('\n');
  writeGenerated(targetDir, 'rooms-data.ts', roomsData, 'packages/levels/data/storage/rooms.json');

  const barrel = [
    "export * from './storage-game';",
    "export * from './iso';",
    "export { STORAGE_LEVELS } from './levels-runtime';",
    "export type { GridCell, LevelDefinition, LevelValidationIssue } from './levels-runtime';",
    "export * from './room-sort';",
    "export { STORAGE_HOUSES, STORAGE_ROOMS } from './rooms-data';",
    "export type { RoomSortHouseDef } from './rooms-data';",
    "export type { Rotation } from './levels-runtime';",
    '',
  ].join('\n');
  writeGenerated(targetDir, 'index.ts', barrel, 'packages/core + packages/levels (runtime subset)');

  console.log(`[sync:cocos-platform] copied shared game runtime to ${targetDir}`);
}

function syncAnalytics() {
  const sourceDir = join(root, 'packages/analytics/src');
  const targetDir = join(root, 'prototypes/storage/assets/scripts/generated/analytics');
  rmSync(targetDir, { recursive: true, force: true });
  mkdirSync(targetDir, { recursive: true });
  for (const file of ['types.ts', 'validate.ts', 'reporter.ts', 'index.ts']) {
    const source = readFileSync(join(sourceDir, file), 'utf8');
    writeGenerated(targetDir, file, source, `packages/analytics/src/${file}`);
  }
  console.log(`[sync:cocos-platform] copied analytics reporter to ${targetDir}`);
}

syncPlatform();
syncAnalytics();
syncGameRuntime();
