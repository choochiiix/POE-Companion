import { evaluateHistoricalSpellBuild } from './phase33-historical-spell-context.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
import { evaluatePoe2Phase4Eligibility } from '../calculation-engine/poe2/eligibility.ts';

const reference = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const inputBytes = readFileSync(new URL('phase33-progression-inputs.json', reference));
const inputs = JSON.parse(inputBytes);
const capture = JSON.parse(readFileSync(new URL('phase33-progression-candidate.json', reference), 'utf8'));
const data = {
  characters: JSON.parse(readFileSync(new URL('../renderer/public/poe2/character/classes.json', import.meta.url), 'utf8')),
  tree: JSON.parse(readFileSync(new URL('../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8')),
  items: JSON.parse(readFileSync(new URL('../renderer/public/poe2/items/items.json', import.meta.url), 'utf8')),
  skills: JSON.parse(readFileSync(new URL('../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8')),
};
const hash = data => createHash('sha256').update(data).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]))
    : value;
assert.equal(hash(inputBytes), capture.inputSha256, 'capture input hash');
assert.equal(hash(readFileSync(new URL('reference.lua', reference))), capture.captureScriptSha256, 'capture script hash');
assert.equal(hash(readFileSync(new URL('capture.py', reference))), capture.runnerSha256, 'capture runner hash');
assert.equal(capture.reference.archiveSha256, '7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8');
assert.equal(inputs.fixtures.length, 50);
assert.equal(capture.fixtures.length, 50);
const required = new Set(data.characters.classes.flatMap(row => [1, 2, 37, 99, 100]
  .map(level => `phase33-${row.name.toLowerCase()}-${level}`)));
assert.deepEqual(new Set(inputs.fixtures.map(row => row.id)), required, 'class/level coverage');
let comparisons = 0;
for (const fixture of inputs.fixtures) {
  const captured = capture.fixtures.find(row => row.id === fixture.id);
  assert.ok(captured, fixture.id);
  assert.equal(hash(fixture.referenceXml), captured.referenceXmlSha256, fixture.id);
  assert.equal(hash(JSON.stringify(canonical(fixture.companionBuild))), captured.companionBuildSha256, fixture.id);
  assert.equal(captured.reference.context.class, fixture.context.className, fixture.id);
  assert.equal(captured.reference.context.level, fixture.context.level, fixture.id);
  const evaluation = evaluateHistoricalSpellBuild(fixture, data);
  const expected = captured.reference.metrics;
  const pairs = [
    ['attributes.strength', expected.Str, evaluation.result.attributes.strength.value],
    ['attributes.dexterity', expected.Dex, evaluation.result.attributes.dexterity.value],
    ['attributes.intelligence', expected.Int, evaluation.result.attributes.intelligence.value],
    ['resources.life', expected.Life, evaluation.result.resources.life.value],
    ['resources.mana', expected.Mana, evaluation.result.resources.mana.value],
    ['defences.playerAccuracy', captured.reference.trace.accuracyBase, evaluation.result.defences.playerAccuracy.value],
  ];
  for (const [id, want, actual] of pairs) {
    assert.equal(typeof want, 'number', `${fixture.id} ${id} missing reference value`);
    assert.equal(actual, want, `${fixture.id} ${id}`);
    assert.equal(evaluateBuildMetricEligibility(evaluation, id).status, 'eligible', `${fixture.id} ${id} eligibility`);
    comparisons++;
  }
  const defensivePairs = [
    ['Armour', expected.Armour, evaluation.result.resources.armour.value],
    ['Evasion', expected.Evasion, evaluation.result.resources.evasion.value],
    ['Energy Shield', expected.EnergyShield, evaluation.result.resources.energyShield.value],
    ['Fire resistance', expected.FireResist, evaluation.result.resistances.fire.effective],
    ['Cold resistance', expected.ColdResist, evaluation.result.resistances.cold.effective],
    ['Lightning resistance', expected.LightningResist, evaluation.result.resistances.lightning.effective],
    ['Chaos resistance', expected.ChaosResist, evaluation.result.resistances.chaos.effective],
  ];
  for (const [label, want, actual] of defensivePairs) {
    assert.equal(typeof want, 'number', `${fixture.id} ${label} missing reference value`);
    assert.equal(actual, want, `${fixture.id} ${label}`);
    comparisons++;
  }
  for (const id of ['resources.armour', 'resources.evasion', 'resources.energyShield', 'defences.playerEvasion',
    'resistances.fire', 'resistances.cold', 'resistances.lightning', 'resistances.chaos']) {
    assert.equal(evaluateBuildMetricEligibility(evaluation, id).status, 'eligible', `${fixture.id} ${id} eligibility`);
  }
}
const penaltyBytes = readFileSync(new URL('phase33-penalty-inputs.json', reference));
const penaltyInputs = JSON.parse(penaltyBytes);
const penaltyCapture = JSON.parse(readFileSync(new URL('phase33-penalty-candidate.json', reference), 'utf8'));
assert.equal(hash(penaltyBytes), penaltyCapture.inputSha256, 'penalty input hash');
assert.equal(penaltyCapture.captureScriptSha256, capture.captureScriptSha256);
assert.equal(penaltyCapture.runnerSha256, capture.runnerSha256);
assert.equal(penaltyCapture.reference.archiveSha256, capture.reference.archiveSha256);
assert.equal(penaltyInputs.fixtures.length, 20);
assert.equal(penaltyCapture.fixtures.length, 20);
const penaltyIds = new Set(data.characters.classes.flatMap(row => [37, 120]
  .map(penalty => `phase33-${row.name.toLowerCase()}-37-penalty-${penalty}`)));
assert.deepEqual(new Set(penaltyInputs.fixtures.map(row => row.id)), penaltyIds);
for (const fixture of penaltyInputs.fixtures) {
  const captured = penaltyCapture.fixtures.find(row => row.id === fixture.id);
  assert.ok(captured, fixture.id);
  assert.equal(hash(fixture.referenceXml), captured.referenceXmlSha256, fixture.id);
  assert.equal(hash(JSON.stringify(canonical(fixture.companionBuild))), captured.companionBuildSha256, fixture.id);
  assert.equal(captured.reference.context.class, fixture.context.className, fixture.id);
  assert.equal(captured.reference.context.level, fixture.context.level, fixture.id);
  assert.equal(captured.reference.trace.configInputs.resistancePenalty, fixture.context.resistancePenalty, fixture.id);
  const evaluation = evaluateHistoricalSpellBuild(fixture, data);
  for (const [type, key] of [['fire', 'FireResist'], ['cold', 'ColdResist'],
    ['lightning', 'LightningResist'], ['chaos', 'ChaosResist']]) {
    assert.equal(evaluation.result.resistances[type].effective, captured.reference.metrics[key], `${fixture.id} ${type}`);
    assert.equal(evaluateBuildMetricEligibility(evaluation, `resistances.${type}`).status, 'eligible', `${fixture.id} ${type}`);
    comparisons++;
  }
}
const oldInputs = JSON.parse(readFileSync(new URL('phase32-reference-inputs.json', reference), 'utf8'));
const attack = structuredClone(oldInputs.fixtures.find(row => row.id === 'real-attack-skewer-level-one-at-level-three').companionBuild);
const spirit = oldInputs.fixtures.find(row => row.id === 'real-spirit-herald-of-ash-with-three-rewards').companionBuild;
const herald = spirit.poe2Skills.find(row => row.skillId.includes('HeraldOfAsh'));
assert.ok(herald, 'missing preserved Herald group');
assert.equal(evaluateBuildMetricEligibility(evaluateBuild(attack, data), 'offence.dps').status, 'eligible');
attack.poe2Skills.push({ ...structuredClone(herald), groupId: 'phase33-overreservation', selected: false });
const overreserved = evaluateBuild(attack, data);
assert.equal(overreserved.legality.reservation, 'illegal');
assert.equal(evaluateBuildMetricEligibility(overreserved, 'offence.dps').status, 'rejected');
const hitBytes = readFileSync(new URL('phase33-hit-inputs.json', reference));
const hitInputs = JSON.parse(hitBytes);
const hitCapture = JSON.parse(readFileSync(new URL('phase33-hit-candidate.json', reference), 'utf8'));
assert.equal(hash(hitBytes), hitCapture.inputSha256, 'hit input hash');
assert.equal(hitCapture.captureScriptSha256, capture.captureScriptSha256);
assert.equal(hitCapture.runnerSha256, capture.runnerSha256);
assert.equal(hitCapture.reference.archiveSha256, capture.reference.archiveSha256);
assert.equal(hitInputs.fixtures.length, 2);
for (const fixture of hitInputs.fixtures) {
  const captured = hitCapture.fixtures.find(row => row.id === fixture.id);
  assert.ok(captured, fixture.id);
  assert.equal(hash(fixture.referenceXml), captured.referenceXmlSha256, fixture.id);
  assert.equal(hash(JSON.stringify(canonical(fixture.companionBuild))), captured.companionBuildSha256, fixture.id);
  assert.equal(captured.reference.context.class, fixture.context.className, fixture.id);
  assert.equal(captured.reference.context.level, fixture.context.level, fixture.id);
  const evaluation = evaluateHistoricalSpellBuild(fixture, data);
  const result = evaluation.result.offence;
  assert.ok(result, fixture.id);
  assert.ok(Math.abs(result.averageHit - captured.reference.metrics.AverageDamage) < 1e-9, fixture.id);
  assert.notEqual(result.rate, captured.reference.trace.mainHandOutputScalars.Speed, fixture.id);
  assert.notEqual(evaluation.result.validity['offence.dps'].status, 'verified', fixture.id);
  assert.notEqual(evaluateBuildMetricEligibility(evaluation, 'offence.dps').status, 'eligible', fixture.id);
}
const offenceBytes = readFileSync(new URL('phase33-offence-context-inputs.json', reference));
const offenceInputs = JSON.parse(offenceBytes);
const offenceCapture = JSON.parse(readFileSync(new URL('phase33-offence-context-candidate.json', reference), 'utf8'));
assert.equal(hash(offenceBytes), offenceCapture.inputSha256, 'offence context input hash');
assert.equal(offenceCapture.captureScriptSha256, capture.captureScriptSha256);
assert.equal(offenceCapture.runnerSha256, capture.runnerSha256);
assert.equal(offenceCapture.reference.archiveSha256, capture.reference.archiveSha256);
assert.equal(offenceInputs.fixtures.length, 2);
for (const fixture of offenceInputs.fixtures) {
  const captured = offenceCapture.fixtures.find(row => row.id === fixture.id);
  assert.ok(captured, fixture.id);
  assert.equal(hash(fixture.referenceXml), captured.referenceXmlSha256, fixture.id);
  assert.equal(hash(JSON.stringify(canonical(fixture.companionBuild))), captured.companionBuildSha256, fixture.id);
  assert.equal(captured.reference.context.class, fixture.context.className, fixture.id);
  assert.equal(captured.reference.context.level, fixture.context.level, fixture.id);
  const evaluation = evaluateHistoricalSpellBuild(fixture, data);
  const actual = evaluation.result.offence;
  assert.ok(actual, fixture.id);
  for (const [id, value, expected] of [['offence.averageHit', actual.averageHit, captured.reference.metrics.AverageDamage],
    ['offence.dps', actual.dps, captured.reference.metrics.TotalDPS]]) {
    assert.ok(typeof expected === 'number' && Math.abs(value - expected) <= Math.max(1e-6, Math.abs(expected) * 1e-9), `${fixture.id} ${id}`);
    assert.equal(evaluateBuildMetricEligibility(evaluation, id).status, 'eligible', `${fixture.id} ${id}`);
  }
  const forged = { ...evaluation.context, skillId: evaluation.context.skillId === 'Metadata/Items/Gems/SkillGemSkewer'
    ? 'Metadata/Items/Gems/SkillGemPowerSiphon' : 'Metadata/Items/Gems/SkillGemSkewer' };
  assert.equal(evaluatePoe2Phase4Eligibility({ result: evaluation.result, metricId: 'offence.dps',
    legality: evaluation.legality, context: forged }).status, 'rejected', `${fixture.id} forged skill context`);
  assert.equal(evaluatePoe2Phase4Eligibility({ result: evaluation.result, metricId: 'offence.dps',
    legality: evaluation.legality, context: { ...evaluation.context, statSetId: 'different-stat-set' } }).status,
  'rejected', `${fixture.id} forged stat-set context`);
}
const criticalBytes = readFileSync(new URL('phase33-critical-inputs.json', reference));
const criticalInputs = JSON.parse(criticalBytes);
const criticalCapture = JSON.parse(readFileSync(new URL('phase33-critical-candidate.json', reference), 'utf8'));
assert.equal(hash(criticalBytes), criticalCapture.inputSha256, 'critical input hash');
assert.equal(criticalCapture.captureScriptSha256, capture.captureScriptSha256);
assert.equal(criticalCapture.runnerSha256, capture.runnerSha256);
assert.equal(criticalCapture.reference.archiveSha256, capture.reference.archiveSha256);
assert.equal(criticalInputs.fixtures.length, 2);
for (const fixture of criticalInputs.fixtures) {
  const captured = criticalCapture.fixtures.find(row => row.id === fixture.id);
  assert.ok(captured, fixture.id);
  assert.equal(hash(fixture.referenceXml), captured.referenceXmlSha256, fixture.id);
  assert.equal(hash(JSON.stringify(canonical(fixture.companionBuild))), captured.companionBuildSha256, fixture.id);
  assert.equal(captured.reference.context.class, fixture.context.className, fixture.id);
  assert.equal(captured.reference.context.level, fixture.context.level, fixture.id);
  const evaluation = evaluateHistoricalSpellBuild(fixture, data);
  const actual = evaluation.result.offence;
  assert.ok(actual, fixture.id);
  for (const [id, value, expected] of [['critical multiplier', actual.criticalMultiplier, captured.reference.metrics.CritMultiplier],
    ['average damage', actual.averageHit, captured.reference.metrics.AverageDamage],
    ['DPS', actual.dps, captured.reference.metrics.TotalDPS]]) {
    assert.ok(typeof value === 'number' && typeof expected === 'number' &&
      Math.abs(value - expected) <= Math.max(1e-6, Math.abs(expected) * 1e-9), `${fixture.id} ${id}`);
  }
  assert.equal(evaluateBuildMetricEligibility(evaluation, 'offence.dps').status, 'eligible', fixture.id);
}
console.log(`PASS 50 progression and 20 penalty pinned PoB2 cases; ${comparisons} exact comparisons and 780 progression/defence eligibility checks.`);
console.log('PASS over-reserved real skill configuration cannot rank offence DPS.');
console.log('PASS two Whirling Assault per-hit probes match; differing multi-strike timing remains blocked.');
console.log('PASS two established attack/spell mechanics at Monk level 10 match pinned reference and are eligible.');
console.log('PASS two real amulet critical-bonus rolls match multiplier, average damage and DPS.');
