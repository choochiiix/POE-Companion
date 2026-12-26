import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { mkdirSync, mkdtempSync } from 'node:fs';

const app = fileURLToPath(new URL('../', import.meta.url));
const scratch = join(app, '.validation');
mkdirSync(scratch, { recursive: true });
const market = mkdtempSync(join(scratch, 'preflight-'));
const steps = [
  ['Version manifest', 'scripts/generate-poe2-version-manifest.mjs', '--check'],
  ['Starter catalog', 'scripts/generate-poe2-studio-starters.mjs', '--check'],
  ['Crafting types', 'node_modules/typescript/bin/tsc', '--project', 'crafting-engine/tsconfig.json'],
  ['Calculation types', 'node_modules/typescript/bin/tsc', '--project', 'calculation-engine/tsconfig.json'],
  ['Renderer types', 'renderer/node_modules/typescript/bin/tsc', '--project', 'renderer/tsconfig.json'],
  ['Regressions including starter parity, decisions and desktop', '--test', '--test-concurrency=4',
    'crafting-engine/test/*.test.ts', 'crafting-ui/test/*.test.mjs', 'calculation-engine/test/*.test.ts',
    'crafting-ui/market/*.test.mjs', 'renderer/src/features/poe2/**/*.test.ts',
    'renderer/src/features/poe2/**/*.test.mjs', 'desktop/*.test.cjs'],
  ['Discover coverage', 'scripts/poe2-discovery-audit.mjs', '--check'],
  ['Discover benchmarks', 'scripts/poe2-discovery-benchmarks.mjs', '--check'],
  ['Production independence', 'scripts/test-poe2-independence.mjs'],
];
for (const [label, ...args] of steps) {
  console.log('\n=== ' + label + ' ===');
  const started = performance.now();
  const result = spawnSync(process.execPath, ['--experimental-strip-types', ...args], {
    cwd: app, windowsHide: true, stdio: 'inherit',
    env: { ...process.env, POE_MARKET_DIR: market, POE_MARKET_RELAY: '', POE_MARKET_CONTACT: '' },
  });
  if (result.error || result.status !== 0) {
    console.error('FAILED', label, result.error?.message ?? result.signal ?? result.status);
    process.exit(result.status || 1);
  }
  console.log('PASS', label, Math.round(performance.now() - started) + ' ms');
}
console.log('Offline preflight passed. Run verify:integration for a fresh bundle and browser workflows.');
