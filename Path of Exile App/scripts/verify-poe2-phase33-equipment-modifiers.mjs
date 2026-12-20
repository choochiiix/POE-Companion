import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
const ref = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const read = path => readFileSync(new URL(path, ref));
const json = path => JSON.parse(read(path));
const hash = value => createHash('sha256').update(value).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
const inputs = json('phase33-equipment-modifiers-inputs.json');
const capture = json('phase33-equipment-modifiers-candidate.json');
assert.equal(hash(read('phase33-equipment-modifiers-inputs.json')), capture.inputSha256);
assert.equal(hash(read('reference.lua')), capture.captureScriptSha256);
assert.equal(hash(read('capture.py')), capture.runnerSha256);
assert.deepEqual(capture.reference, json('../fixtures.json').upstream);
assert.equal(capture.reference.archiveSha256, '7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8');
const ids = Array.from({ length: 9 }, (_, i) => 'phase33-equipment-modifiers-' + Math.floor(i / 3) + '-' + i % 3);
assert.deepEqual(inputs.fixtures.map(x => x.id), ids);
assert.deepEqual(capture.fixtures.map(x => x.id), ids);
const data = Object.fromEntries([['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json']].map(([k, path]) =>
  [k, JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + path, import.meta.url)))]));
let comparisons = 0;
const failures = [];
for (const input of inputs.fixtures) {
  const captured = capture.fixtures.find(x => x.id === input.id);
  assert.equal(hash(input.referenceXml), captured.referenceXmlSha256, input.id);
  assert.equal(hash(JSON.stringify(canonical(input.companionBuild))), captured.companionBuildSha256, input.id);
  assert.deepEqual(input.context, captured.context);
  assert.equal(captured.reference.context.class, input.context.className);
  assert.equal(captured.reference.context.level, input.context.level);
  const evaluation = evaluateBuild(input.companionBuild, data);
  const r = evaluation.result;
  const m = captured.reference.metrics;
  const pairs = [
    ['resources.armour', r.resources.armour.value, m.Armour],
    ['resources.evasion', r.resources.evasion.value, m.Evasion],
    ['resources.energyShield', r.resources.energyShield.value, m.EnergyShield],
    ['attributes.strength', r.attributes.strength.value, m.Str],
    ['attributes.dexterity', r.attributes.dexterity.value, m.Dex],
    ['attributes.intelligence', r.attributes.intelligence.value, m.Int],
    ['resistances.fire', r.resistances.fire.effective, m.FireResist],
    ['resistances.cold', r.resistances.cold.effective, m.ColdResist],
    ['resistances.lightning', r.resistances.lightning.effective, m.LightningResist],
    ['resistances.chaos', r.resistances.chaos.effective, m.ChaosResist],
  ];
  for (const [metric, actual, expected] of pairs) {
    comparisons++;
    if (!Number.isFinite(actual) || !Number.isFinite(expected) || actual !== expected) {
      failures.push({ id: input.id, metric, actual, expected });
    }
    const eligibility = evaluateBuildMetricEligibility(evaluation, metric);
    assert.equal(eligibility.status, 'eligible', `${input.id} ${metric}: ${eligibility.reasons.join('; ')}`);
    assert.equal(evaluateBuildMetricEligibility(evaluation, metric, false).status, 'unknown',
      `${input.id} ${metric} mismatched context`);
  }
}
if (failures.length) console.error('MISMATCHES', failures);
assert.equal(comparisons, 90);
assert.deepEqual(failures, []);
console.log('Matched', comparisons, 'pinned equipment/passive values.');
