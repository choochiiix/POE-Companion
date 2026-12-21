import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkItemPassiveSweep } from './poe2-phase33-item-passive-gate.mjs';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const checks = [
  ['source and safety checks', ['--test', 'scripts/test-poe2-phase33-item-passive-gate.mjs']],
  ['family math and real source cases', ['--test', 'scripts/test-poe2-phase33-family-math.mjs',
    'scripts/test-poe2-phase33-domain-gating.mjs',
    'renderer/src/features/poe2/passive-clause-integration.test.ts',
    'renderer/src/features/poe2/attribute-alternatives.test.ts',
    'renderer/src/features/poe2/equipment-source-rolls.test.ts',
    'calculation-engine/test/poe2-added-damage-mapping.test.ts',
    'calculation-engine/test/poe2-quiver-effect.test.ts',
    'calculation-engine/test/poe2-ordinary-item-scaling.test.ts',
    'calculation-engine/test/poe2-resource-scaling.test.ts',
    'calculation-engine/test/poe2-ordinary-resource-scaling.test.ts',
    'calculation-engine/test/poe2-deferred-extra-mechanics.test.ts',
    'calculation-engine/test/poe2-scoped-extra-mechanics.test.ts',
    'calculation-engine/test/poe2-keystone-overrides.test.ts',
    'calculation-engine/test/poe2-weapon-accuracy-scaling.test.ts',
    'calculation-engine/test/poe2-base-crit-armour-scope.test.ts',
    'calculation-engine/test/poe2-defence-gain-scaling.test.ts',
    'calculation-engine/test/poe2-spirit-source-flags.test.ts',
    'calculation-engine/test/poe2-deferred-resource-mechanics.test.ts',
    'calculation-engine/test/poe2-passive-gem-levels.test.ts',
    'calculation-engine/test/poe2-defence-cap-reservation-scope.test.ts',
    'calculation-engine/test/poe2-socketed-support-resistances.test.ts',
    'calculation-engine/test/poe2-equipment-augment-count.test.ts',
    'calculation-engine/test/poe2-jewellery-bonus-effect.test.ts',
    'calculation-engine/test/poe2-accuracy-penalty.test.ts',
    'calculation-engine/test/poe2-normal-body-armour-bonuses.test.ts',
    'calculation-engine/test/poe2-inherent-attribute-bonuses.test.ts',
    'calculation-engine/test/poe2-excess-hit-critical-chance.test.ts',
    'calculation-engine/test/poe2-resistance-passive-transforms.test.ts',
    'calculation-engine/test/poe2-slot-defence-multipliers.test.ts',
    'calculation-engine/test/poe2-body-armour-application.test.ts',
    'calculation-engine/test/poe2-bow-projectile-speed.test.ts',
    'calculation-engine/test/poe2-highest-gem-requirement-attribute.test.ts',
    'calculation-engine/test/poe2-small-passive-effect.test.ts',
    'calculation-engine/test/poe2-wildsurge-incantation.test.ts',
    'calculation-engine/test/poe2-elemental-damage-taken.test.ts',
    'calculation-engine/test/poe2-shield-block-scaling.test.ts',
    'calculation-engine/test/poe2-scoped-critical-travel.test.ts',
    'calculation-engine/test/poe2-deferred-source-mechanics.test.ts',
    'calculation-engine/test/poe2-passive-variant-instructions.test.ts',
    'calculation-engine/test/poe2-runeforging-scaling.test.ts',
    'calculation-engine/test/poe2-deferred-tree-mechanics.test.ts',
    'calculation-engine/test/poe2-deferred-trigger-mechanics.test.ts',
    'calculation-engine/test/poe2-deferred-actor-mechanics.test.ts',
    'calculation-engine/test/poe2-equipment-defence.test.ts',
    'calculation-engine/test/poe2-passive-stat-lines.test.ts',
    'calculation-engine/test/poe2-ordinary-passive-stat-lines.test.ts',
    'renderer/src/features/poe2/equipped-defence-integration.test.ts']],
  ['equipment and passive captures', ['scripts/verify-poe2-phase33-equipment-modifiers.mjs']],
  ['passive hybrid captures', ['scripts/verify-poe2-phase33-passive-hybrid.mjs']],
  ['scoped captures', ['scripts/verify-poe2-phase33-scoped-rolls.mjs']],
];
let failed = false;
for (const [label, args] of checks) {
  console.log('CHECK ' + label);
  const result = spawnSync(process.execPath, ['--experimental-strip-types', ...args], { cwd, stdio: 'inherit' });
  if (result.error || result.status !== 0) {
    console.error('FAIL ' + label, result.error ?? result.status);
    failed = true;
  }
}
const result = spawnSync(process.execPath, ['--experimental-strip-types',
  'scripts/audit-poe2-phase33-components.mjs', '--gate-data'], {
  cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
});
if (result.error || result.status !== 0) {
  console.error('FAIL source sweep', result.error ?? result.stderr);
  failed = true;
} else {
  const sweep = JSON.parse(result.stdout);
  const problems = checkItemPassiveSweep(sweep.expectedIds, sweep.rows);
  const byDisposition = {};
  for (const row of sweep.rows) {
    const errors = checkItemPassiveSweep([row.id], [row]);
    if (!errors.length) continue;
    const bucket = byDisposition[row.disposition] ??= { count: 0, example: row.id, reason: errors[0] };
    bucket.count++;
  }
  console.log(JSON.stringify({ byDisposition, sources: sweep.expectedIds.length, counts: sweep.counts,
    problems: problems.length, examples: problems.slice(0, 20) }, null, 2));
  if (problems.length) failed = true;
}
console.log(failed ? 'OPEN item-and-passive-coverage' : 'PASS item-and-passive-coverage');
if (failed) process.exitCode = 1;
