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
const inputs = json('phase33-armour-stun-inputs.json');
const capture = json('phase33-armour-stun-candidate.json');
assert.equal(hash(read('phase33-armour-stun-inputs.json')), capture.inputSha256);
assert.equal(hash(read('reference.lua')), capture.captureScriptSha256);
assert.equal(hash(read('capture.py')), capture.runnerSha256);
assert.deepEqual(capture.reference, json('../fixtures.json').upstream);
assert.equal(capture.reference.archiveSha256, '7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8');
const ids = [6, 10, 13].map(n => 'phase33-armour-stun-' + n);
assert.deepEqual(inputs.fixtures.map(x => x.id), ids);
assert.deepEqual(capture.fixtures.map(x => x.id), ids);
const data = Object.fromEntries([['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json']].map(([k, path]) =>
  [k, JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + path, import.meta.url)))]));
for (const [i, input] of inputs.fixtures.entries()) {
  const captured = capture.fixtures[i];
  assert.equal(hash(input.referenceXml), captured.referenceXmlSha256);
  assert.equal(hash(JSON.stringify(canonical(input.companionBuild))), captured.companionBuildSha256);
  assert.deepEqual(input.context, captured.context);
  assert.equal(captured.reference.context.class, input.context.className);
  assert.equal(captured.reference.context.level, input.context.level);
  const [armour, stun] = [[6, 8], [10, 11], [13, 13]][i];
  const helmet = input.companionBuild.equipment.helmet;
  assert.equal(helmet.baseId, 'Metadata/Items/Armours/Helmets/FourHelmetStr1');
  assert.deepEqual(helmet.explicit[0], { id: 'LocalArmourAndStunThreshold1',
    text: armour + '% increased Armour\n+' + stun + ' to Stun Threshold', stats: [
      { id: 'local_physical_damage_reduction_rating_+%', value: armour },
      { id: 'stun_threshold_+', value: stun }] });
  const evaluation = evaluateBuild(input.companionBuild, data);
  const r = evaluation.result, m = captured.reference.metrics;
  assert.ok(r.diagnostics.some(row => row.domains?.includes('stunThreshold')), input.id + ' scoped stun diagnostic');
  const pairs = [['resources.armour', r.resources.armour.value, m.Armour],
    ['resources.evasion', r.resources.evasion.value, m.Evasion],
    ['resources.energyShield', r.resources.energyShield.value, m.EnergyShield],
    ['attributes.strength', r.attributes.strength.value, m.Str],
    ['resistances.fire', r.resistances.fire.effective, m.FireResist]];
  for (const [metric, actual, expected] of pairs) {
    assert.equal(actual, expected, input.id + ' ' + metric);
    const eligibility = evaluateBuildMetricEligibility(evaluation, metric);
    assert.equal(eligibility.status, 'eligible', input.id + ' ' + metric + ' ' + eligibility.reasons.join(', '));
    assert.equal(evaluateBuildMetricEligibility(evaluation, metric, false).status, 'unknown');
  }
  console.log('PASS ' + input.id);
}
