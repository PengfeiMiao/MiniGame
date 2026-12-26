// Regenerate packages/levels/data/storage/levels.json from the deterministic
// storage generator, then run the normal level verification suite.
import { spawnSync } from 'node:child_process';

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';

const regenerate = spawnSync(
  npx,
  ['vitest', 'run', 'packages/levels/test/storage-levels.test.ts'],
  {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, UPDATE_STORAGE_LEVELS: '1' },
  },
);
if (regenerate.status !== 0) process.exit(regenerate.status ?? 1);

const verify = spawnSync(
  npx,
  ['vitest', 'run', 'packages/levels/test/storage-levels.test.ts'],
  {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: (() => {
      const env = { ...process.env };
      delete env.UPDATE_STORAGE_LEVELS;
      return env;
    })(),
  },
);
process.exit(verify.status ?? 1);
