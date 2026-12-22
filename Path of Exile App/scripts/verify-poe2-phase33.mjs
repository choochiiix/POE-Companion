import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const checks = [
  ['focused item and passive gate', ['scripts/verify-poe2-phase33-item-passive.mjs']],
  ['full Phase 3.2 regression', ['scripts/verify-poe2-phase32.mjs']],
  ['progression and offence captures', ['scripts/verify-poe2-phase33-progression.mjs']],
  ['support captures and eligibility probe', ['scripts/probe-poe2-phase33-support.mjs']],
  ['Considered Casting capture and eligibility', ['scripts/probe-poe2-phase33-considered.mjs']],
  ['Rapid Casting capture and eligibility', ['scripts/probe-poe2-phase33-rapid-casting.mjs']],
  ['skill and support combinations', ['scripts/verify-poe2-phase33-skill-support.mjs']],
  ['attack support speed and damage combinations', ['scripts/verify-poe2-phase33-attack-support.mjs']],
  ['melee support hit-only combinations', ['scripts/verify-poe2-phase33-melee-support.mjs']],
  ['diverse offence captures and eligibility', ['scripts/probe-poe2-phase33-diverse-offence.mjs']],
  ['Armour Breaker attack timing capture', ['scripts/probe-poe2-phase33-armour-breaker.mjs']],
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
  ['requested Firebolt explosion reference values', ['scripts/verify-poe2-phase33-firebolt-explosion.mjs']],
  ['gain and penetration pinned reference', ['calculation-engine/poe2/validation/reference-driven/verify-phase33-gain-penetration.mjs']],
  ['critical order pinned reference', ['calculation-engine/poe2/validation/reference-driven/verify-phase33-critical-order.mjs']],
  ['dual-wield pinned reference', ['calculation-engine/poe2/validation/reference-driven/verify-phase33-dual-wield.mjs']],
  ['upfront Mana cost pinned reference', ['calculation-engine/poe2/validation/reference-driven/verify-phase33-mana-cost.mjs']],
  ['separate dual-wield pinned reference', ['calculation-engine/poe2/validation/reference-driven/verify-phase33-dual-wield-separate.mjs']],
  ['Frostbolt first-hit pinned reference', ['scripts/verify-poe2-phase33-frostbolt-first-hit.mjs']],
  ['Flicker uncharged pinned reference', ['scripts/verify-poe2-phase33-flicker-uncharged.mjs']],
  ['Lightning Spear uncharged pinned reference', ['scripts/verify-poe2-phase33-lightning-spear-uncharged.mjs']],
  ['Freezing Shards hit-count pinned reference', ['scripts/verify-poe2-phase33-freezing-shards-hits.mjs']],
  ['ordinary multi-hit pinned reference', ['scripts/verify-poe2-phase33-ordinary-multihit.mjs']],
  ['Exsanguinate isolated pinned reference', ['scripts/verify-poe2-phase33-exsanguinate-isolated.mjs']],
  ['direct spell pinned reference', ['scripts/verify-poe2-phase33-direct-spells.mjs']],
  ['phase33 production and mechanics integration tests', ['--test',
    'calculation-engine/test/poe2-critical-chance-rounding.test.ts',
    'calculation-engine/test/poe2-critical-prohibition.test.ts',
    'calculation-engine/test/poe2-critical-roll-order.test.ts',
    'calculation-engine/test/poe2-dual-wield-aggregation.test.ts',
    'calculation-engine/test/poe2-dual-wield-engine.test.ts',
    'calculation-engine/test/poe2-attack-sequence.test.ts',
    'calculation-engine/test/poe2-flat-critical-chance.test.ts',
    'calculation-engine/test/poe2-hits-per-use.test.ts',
    'calculation-engine/test/poe2-minion-reservation.test.ts',
    'calculation-engine/test/poe2-reservation-requirements.test.ts',
    'calculation-engine/test/poe2-upfront-mana-cost.test.ts',
    'renderer/src/features/poe2/ballistics-integration.test.ts',
    'renderer/src/features/poe2/build-mana-cost.test.ts',
    'renderer/src/features/poe2/dual-wield-profile.test.ts',
    'renderer/src/features/poe2/external-mana-cost.test.ts',
    'renderer/src/features/poe2/phase33-active-damage-ranges.test.ts',
    'renderer/src/features/poe2/phase33-active-prerequisites.test.ts',
    'renderer/src/features/poe2/phase33-active-quality-rules.test.ts',
    'renderer/src/features/poe2/phase33-ailment-count-damage.test.ts',
    'renderer/src/features/poe2/phase33-conditional-gain.test.ts',
    'renderer/src/features/poe2/phase33-conditional-gain-production.test.ts',
    'renderer/src/features/poe2/phase33-corpse-conditional-damage.test.ts',
    'renderer/src/features/poe2/phase33-poison-count-support.test.ts',
    'renderer/src/features/poe2/phase33-projectile-event-support.test.ts',
    'renderer/src/features/poe2/phase33-support-non-hit-clauses.test.ts',
    'renderer/src/features/poe2/phase33-additional-quality.test.ts',
    'renderer/src/features/poe2/phase33-additional-quality-passive.test.ts',
    'renderer/src/features/poe2/phase33-additional-quality-production.test.ts',
    'renderer/src/features/poe2/phase33-sealed-attack-scenario.test.ts',
    'renderer/src/features/poe2/phase33-sealed-attack-production.test.ts',
    'renderer/src/features/poe2/phase33-exsanguinate-scenario.test.ts',
    'renderer/src/features/poe2/intelligence/encounter-presets.test.ts',
    'renderer/src/features/poe2/projectile-event-integration.test.ts',
    'renderer/src/features/poe2/phase33-arc-scenario.test.ts',
    'renderer/src/features/poe2/phase33-attack-context-rules.test.ts',
    'renderer/src/features/poe2/phase33-attack-rules.test.ts',
    'renderer/src/features/poe2/phase33-blinded-critical-support.test.ts',
    'renderer/src/features/poe2/phase33-conditional-delivery-rules.test.ts',
    'renderer/src/features/poe2/phase33-critical-context.test.ts',
    'renderer/src/features/poe2/phase33-close-combat-rules.test.ts',
    'renderer/src/features/poe2/phase33-conditional-hit-support.test.ts',
    'renderer/src/features/poe2/phase33-assault-support.test.ts',
    'renderer/src/features/poe2/phase33-resource-conditional-damage.test.ts',
    'renderer/src/features/poe2/phase33-multihit-projectile-scenario.test.ts',
    'renderer/src/features/poe2/phase33-multihit-production.test.ts',
    'renderer/src/features/poe2/phase33-freezing-shards-production.test.ts',
    'renderer/src/features/poe2/phase33-evaluation-context.test.ts',
    'renderer/src/features/poe2/phase33-freezing-shards-scenario.test.ts',
    'renderer/src/features/poe2/phase33-frostbolt-scenario.test.ts',
    'renderer/src/features/poe2/phase33-group-support-resolution.test.ts',
    'renderer/src/features/poe2/phase33-melee-rules.test.ts',
    'renderer/src/features/poe2/phase33-minion-production.test.ts',
    'renderer/src/features/poe2/phase33-projectile-rules.test.ts',
    'renderer/src/features/poe2/phase33-resource-effects.test.ts',
    'renderer/src/features/poe2/phase33-spell-rules.test.ts',
    'renderer/src/features/poe2/phase33-spirit-production.test.ts',
    'renderer/src/features/poe2/phase33-spirit-applicability.test.ts',
    'renderer/src/features/poe2/phase33-weapon-set-regression.test.ts',
    'renderer/src/features/poe2/phase33-support-compatibility.test.ts',
    'renderer/src/features/poe2/phase33-support-child-actor.test.ts',
    'renderer/src/features/poe2/phase33-support-damage-rules.test.ts',
    'renderer/src/features/poe2/phase33-support-exclusivity.test.ts',
    'renderer/src/features/poe2/phase33-support-extra-rules.test.ts',
    'renderer/src/features/poe2/phase33-support-projectile-rules.test.ts',
    'renderer/src/features/poe2/phase33-support-speed-rules.test.ts',
    'renderer/src/features/poe2/phase33-support-utility-rules.test.ts',
    'renderer/src/features/poe2/selected-mana-cost.test.ts',
    'renderer/src/features/poe2/support-combat-context.test.ts',
    'renderer/src/features/poe2/target-culling-context.test.ts',
  ]],
  ['new family integration tests', ['--test',
    'calculation-engine/test/poe2-equipment-weapon-properties.test.ts',
    'calculation-engine/test/poe2-equipped-defence-mapping.test.ts',
    'calculation-engine/test/poe2-scoped-defence.test.ts',
    'calculation-engine/test/poe2-physical-reduction.test.ts',
    'calculation-engine/test/poe2-gain-penetration.test.ts',
    'renderer/src/features/poe2/support-gain-integration.test.ts',
    'calculation-engine/test/poe2-ordinary-passive-stat-lines.test.ts',
    'renderer/src/features/poe2/equipped-defence-integration.test.ts',
    'renderer/src/features/poe2/dialla-adapter.test.ts',
    'renderer/src/features/poe2/spell-delivery-profile.test.ts',
    'renderer/src/features/poe2/spell-hit-profile.test.ts',
    'renderer/src/features/poe2/spirit-classification.test.ts',
    'renderer/src/features/poe2/support-quality-effects.test.ts',
    'scripts/test-poe2-phase33-legal-added-damage.mjs',
    'scripts/test-poe2-phase33-exsanguinate-production.mjs',
  ]],
  ['class and level domain', ['--test', 'renderer/src/features/poe2/progression-domain.test.ts']],
  ['catalog parser inventory', ['scripts/audit-poe2-phase33-catalog.mjs', '--summary']],
  ['structured item stat inventory', ['scripts/audit-poe2-structured-item-stats.mjs', '--summary']],
  ['pinned sceptre Spirit source integrity', ['scripts/verify-poe2-sceptre-spirit.mjs']],
  ['tree parser inventory', ['scripts/audit-poe2-phase33-tree.mjs']],
  ['reservation source inventory', ['scripts/audit-poe2-phase33-reservation.mjs', '--summary']],
  ['skill source inventory', ['scripts/audit-poe2-phase33-skills.mjs', '--summary']],
  ['component source inventory', ['scripts/audit-poe2-phase33-components.mjs', '--summary']],
  ['skill component inventory', ['scripts/audit-poe2-phase33-skill-components.mjs', '--summary']],
  ['skill worklist integrity', ['scripts/audit-poe2-phase33-skill-components.mjs', '--check-worklist']],
  ['evidence validation tests', ['--test', 'scripts/test-poe2-phase33-evidence.mjs']],
  ['source audit validation tests', ['--test', 'scripts/test-poe2-phase33-audit.mjs']],
  ['skill source dispositions', ['--test', 'scripts/test-poe2-phase33-source-dispositions.mjs']],
  ['active skill numerical rules', ['--test', 'scripts/test-poe2-phase33-active-numerics.mjs']],
  ['Spirit conversion numerical rules', ['--test', 'scripts/test-poe2-phase33-spirit-conversion.mjs']],
  ['Doctor positive and negative integration', ['scripts/test-poe2-doctor-consumer.mjs']],
  ['mixed numerical evidence', ['scripts/report-poe2-phase33-mixed-evidence.mjs', '--check']],
  ['gem quality numerical evidence', ['scripts/report-poe2-phase33-quality-v8.mjs', '--check']],
  ['measured coverage and open-gate matrix', ['scripts/audit-poe2-phase33-coverage-matrix.mjs']],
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
let openGates = [];
try {
  const matrix = JSON.parse(readFileSync(new URL('../calculation-engine/poe2/validation/phase33-rule-family-coverage.json', import.meta.url), 'utf8'));
  if (matrix.schemaVersion !== 3 || !Array.isArray(matrix.completionGateIds) ||
      !Array.isArray(matrix.openCompletionGates))
    throw new Error('Coverage matrix schema or open-gate inventory is invalid.');
  const requiredGateIds = new Set(['item-and-passive-coverage', 'skill-support-spirit-coverage',
    'mixed-build-coverage', 'legality-and-dependency-closure', 'consumer-source-correctness']);
  const actualGateIds = new Set(matrix.completionGateIds);
  for (const missing of [...requiredGateIds].filter(id => !actualGateIds.has(id))) {
    throw new Error(`Coverage matrix is missing required gate evidence: ${missing}`);
  }
  const skill = matrix.skillCompletion;
  if (!skill || !Array.isArray(skill.activeIds) || !Array.isArray(skill.supportIds))
    throw new Error('Coverage matrix is missing measured skill completion evidence.');
  if (process.argv.includes('--require-complete') &&
      (!skill.passed || new Set(skill.activeIds).size < 50 || new Set(skill.supportIds).size < 100 ||
       !skill.spirit || skill.spirit.mismatches || skill.spirit.missingCostRows || skill.unresolvedFamilies))
    failed = true;
  openGates = matrix.openCompletionGates;
  for (const gate of openGates) {
    console.log(`OPEN: ${gate.gate}`);
    console.log(`  Completion criterion: ${gate.completionCriterion}`);
    if (gate.scopeNote) console.log(`  Scope note: ${gate.scopeNote}`);
    console.log(`  Measured evidence: ${JSON.stringify(gate.evidence)}`);
  }
  if (!openGates.length) console.log('PASS Phase 3.3 coverage, source evidence, comparison and eligibility gates.');
} catch (error) {
  console.error('FAIL measured Phase 3.3 coverage matrix:', error);
  failed = true;
}
if (process.argv.includes('--require-complete') && openGates.length) {
  console.error(`FAIL Phase 3.3 completion: ${openGates.length} measured mandatory gates remain open.`);
  failed = true;
}
if (failed) process.exitCode = 1;
