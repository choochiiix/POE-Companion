import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../', import.meta.url));
const renderer = join(app, 'renderer');
const evidence = join(app, '.validation');
mkdirSync(evidence, { recursive: true });
const run = mkdtempSync(join(evidence, 'integration-'));
const env = { ...process.env, POE_MARKET_DIR: join(run, 'market'), POE_MARKET_RELAY: '', POE_MARKET_CONTACT: '' };

/** Use installed, lockfile-resolved tools; no installs, live feeds or releases. */
const steps = [
  ['App engine types', app, ['node_modules/typescript/bin/tsc', '--project', 'crafting-engine/tsconfig.json']],
  ['Calculation types', app, ['node_modules/typescript/bin/tsc', '--project', 'calculation-engine/tsconfig.json']],
  ['Renderer types', renderer, ['node_modules/typescript/bin/tsc', '--noEmit']],
  ['Production renderer build', renderer, ['node_modules/vite/bin/vite.js', 'build']],
  ['App and renderer regressions', app, ['--experimental-strip-types', '--test', '--test-concurrency=4', 'crafting-engine/test/*.test.ts',
    'crafting-ui/test/*.test.mjs', 'calculation-engine/test/*.test.ts', 'crafting-ui/market/*.test.mjs',
    'renderer/src/features/poe2/**/*.test.ts', 'renderer/src/features/poe2/**/*.test.mjs']],
  ['Workspace boot, routes and saves', app, ['scripts/test-poe2-workspace-qa.mjs']],
  ['Player decisions at desktop and narrow widths', app, ['scripts/test-poe2-decision-flow.mjs']],
  ['Independent calculation runtime', app, ['--experimental-strip-types', 'scripts/test-poe2-independence.mjs']],
  ['Cross-screen build flow', app, ['scripts/test-poe2-build-flow.mjs']],
  ['Skill sockets', app, ['scripts/test-poe2-skill-sockets.mjs']],
  ['Theorycrafting to Skills', app, ['scripts/test-poe2-theorycrafting-handoff.mjs']],
  ['Mechanic coverage drift', app, ['--experimental-strip-types','scripts/poe2-discovery-audit.mjs','--check']],
  ['Theorycrafting benchmarks', app, ['--experimental-strip-types','scripts/poe2-discovery-benchmarks.mjs','--check']],
  ['Discovery and isolated plans', app, ['scripts/test-poe2-discovery.mjs','--smoke']],
  ['Milestone comparisons', app, ['--experimental-strip-types', 'scripts/test-poe2-milestones.mjs']],
  ['Milestone ordering', app, ['scripts/test-poe2-milestone-order.mjs']],
  ['Offline Market fixtures', app, ['scripts/test-market.mjs']],
];

for (const [label, cwd, args] of steps) {
  const started = Date.now();
  console.log('\n=== ' + label + ' ===');
  const result = spawnSync(process.execPath, args, { cwd, env, stdio: 'inherit', windowsHide: true });
  if (result.error || result.status !== 0) {
    console.error('FAILED ' + label, result.error?.message ?? result.signal ?? ('exit ' + result.status));
    process.exit(result.status || 1);
  }
  console.log('PASS ' + label + ' (' + ((Date.now() - started) / 1000).toFixed(1) + 's)');
}
console.log('\nIntegration checks passed. Isolated Market data: ' + run);
console.log('This is not a Phase 3.4 readiness, live Market or packaged Electron release check.');
