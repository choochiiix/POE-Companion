import { spawnSync } from 'node:child_process';

const checks = [
  ['full Phase 3.2 regression', ['scripts/verify-poe2-phase32.mjs']],
  ['progression and offence captures', ['scripts/verify-poe2-phase33-progression.mjs']],
  ['support captures and eligibility probe', ['scripts/probe-poe2-phase33-support.mjs']],
  ['Considered Casting capture and eligibility', ['scripts/probe-poe2-phase33-considered.mjs']],
  ['Rapid Casting capture and eligibility', ['scripts/probe-poe2-phase33-rapid-casting.mjs']],
  ['skill and support combinations', ['scripts/verify-poe2-phase33-skill-support.mjs']],
  ['attack support speed and damage combinations', ['scripts/verify-poe2-phase33-attack-support.mjs']],
  ['melee support hit-only combinations', ['scripts/verify-poe2-phase33-melee-support.mjs']],
  ['diverse offence captures and eligibility', ['scripts/probe-poe2-phase33-diverse-offence.mjs']],
  ['Armour Breaker timing exclusion', ['scripts/probe-poe2-phase33-armour-breaker.mjs']],
  ['Ice Nova base hit and DPS', ['scripts/probe-poe2-phase33-ice-nova.mjs']],
  ['Ice Nova level changes', ['scripts/probe-poe2-phase33-ice-nova-levels.mjs']],
  ['item-granted spell levels', ['scripts/probe-poe2-phase33-ice-nova-spell-amulet.mjs']],
  ['item-granted projectile spell levels', ['scripts/probe-poe2-phase33-firebolt-amulet.mjs']],
  ['Spirit reservation captures and legality', ['scripts/verify-poe2-phase33-spirit-reservation.mjs']],
  ['seeded mixed-build captures and eligibility', ['scripts/probe-poe2-phase33-mixed-v4.mjs']],
  ['equipment and passive captures and eligibility', ['scripts/verify-poe2-phase33-equipment-modifiers.mjs']],
  ['passive hybrid captures and eligibility', ['scripts/verify-poe2-phase33-passive-hybrid.mjs']],
  ['composite armour and stun captures', ['scripts/verify-poe2-phase33-armour-stun.mjs']],
  ['scoped attack and spell modifier captures', ['scripts/verify-poe2-phase33-scoped-rolls.mjs']],
  ['local weapon modifier captures', ['scripts/verify-poe2-phase33-local-crit.mjs']],
  ['class and level domain', ['--test', 'renderer/src/features/poe2/progression-domain.test.ts']],
  ['catalog parser inventory', ['scripts/audit-poe2-phase33-catalog.mjs', '--summary']],
  ['structured item stat inventory', ['scripts/audit-poe2-structured-item-stats.mjs', '--summary']],
  ['tree parser inventory', ['scripts/audit-poe2-phase33-tree.mjs']],
  ['reservation source inventory', ['scripts/audit-poe2-phase33-reservation.mjs', '--summary']],
  ['skill source inventory', ['scripts/audit-poe2-phase33-skills.mjs', '--summary']],
];
let failed = false;
for (const [label, args] of checks) {
  console.log(`CHECK ${label}`);
  const run = spawnSync(process.execPath, ['--experimental-strip-types', ...args], { stdio: 'inherit' });
  if (run.error || run.status !== 0) {
    console.error(`FAIL ${label}`, run.error ?? run.status);
    failed = true;
  }
}
// These gates require evidence beyond parser recognition and the focused captures above.
// Keep partial development runs useful while making release checks explicitly strict.
const openGates = [
  'Complete structured item and passive applicability and reference coverage',
  'Full selectable skill, support and Spirit mechanical coverage',
  'Mixed-build coverage beyond the current two offence mechanics and limited item/passive families',
  'Complete legality, dependency closure and comparison-context coverage',
  'Full consumer and source correctness verification',
];
for (const gate of openGates) console.log(`OPEN: ${gate}`);
console.log('PARTIAL: passing focused checks does not establish Phase 3.3 completion.');
if (process.argv.includes('--require-complete')) {
  console.error('FAIL Phase 3.3 completion: mandatory evidence remains open.');
  failed = true;
}
if (failed) process.exitCode = 1;
