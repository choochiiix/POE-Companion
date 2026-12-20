import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
const ref = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const read = p => readFileSync(new URL(p, ref));
const json = p => JSON.parse(read(p));
const hash = v => createHash('sha256').update(v).digest('hex');
const canonical = v => Array.isArray(v) ? v.map(canonical)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])])) : v;
const inputs = json('phase33-passive-hybrid-inputs.json'), capture = json('phase33-passive-hybrid-candidate.json');
assert.equal(hash(read('phase33-passive-hybrid-inputs.json')), capture.inputSha256);
assert.equal(hash(read('reference.lua')), capture.captureScriptSha256);
assert.equal(hash(read('capture.py')), capture.runnerSha256);
assert.deepEqual(capture.reference, json('../fixtures.json').upstream);
const ids = ['witch','ranger','duelist','shadow','druid'].map(x => 'phase33-passive-hybrid-' + x);
assert.deepEqual(inputs.fixtures.map(x => x.id), ids);
assert.deepEqual(capture.fixtures.map(x => x.id), ids);
const data = Object.fromEntries([['characters','character/classes.json'],['tree','tree/tree.json'],
  ['items','items/items.json'],['skills','skills/data.json']].map(([k,p]) =>
  [k,JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + p, import.meta.url)))]));
let count = 0;
for (const input of inputs.fixtures) {
  const row = capture.fixtures.find(x => x.id === input.id);
  assert.equal(hash(input.referenceXml), row.referenceXmlSha256);
  assert.equal(hash(JSON.stringify(canonical(input.companionBuild))), row.companionBuildSha256);
  assert.deepEqual(input.context, row.context);
  assert.equal(row.reference.context.class, input.context.className);
  assert.equal(row.reference.context.level, input.context.level);
  const evaluation = evaluateBuild(input.companionBuild, data), r = evaluation.result, m = row.reference.metrics;
  const pairs = [
    ['attributes.strength',r.attributes.strength.value,m.Str],['attributes.dexterity',r.attributes.dexterity.value,m.Dex],
    ['attributes.intelligence',r.attributes.intelligence.value,m.Int],['resources.life',r.resources.life.value,m.Life],
    ['resources.mana',r.resources.mana.value,m.Mana],['resources.armour',r.resources.armour.value,m.Armour],
    ['resources.evasion',r.resources.evasion.value,m.Evasion],['resources.energyShield',r.resources.energyShield.value,m.EnergyShield],
  ];
  for (const [metric, actual, expected] of pairs) {
    assert.ok(Number.isFinite(actual) && Number.isFinite(expected), input.id + ' ' + metric);
    assert.equal(actual, expected, input.id + ' ' + metric);
    assert.equal(evaluateBuildMetricEligibility(evaluation, metric).status, 'eligible', input.id + ' ' + metric);
    count++;
  }
}
assert.equal(count, 40);
console.log('Matched', count, 'pinned passive hybrid values.');
