#!/usr/bin/env node
/**
 * Cocos Creator only bundles scripts located inside the project's assets/ tree
 * (external workspace symlinks / bare TS imports are not resolved by its
 * script builder). This script keeps a generated, read-only copy of
 * packages/platform/src under the Cocos project for Gate 0 integration.
 *
 * Source of truth: packages/platform/src/*.ts
 * Generated output: prototypes/storage/assets/scripts/generated/platform/*.ts
 * Run: npm run sync:cocos-platform  (before Cocos build after platform changes)
 */
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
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
