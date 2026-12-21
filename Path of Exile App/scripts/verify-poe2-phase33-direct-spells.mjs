import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
const dir = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const bytes = path => readFileSync(new URL(path, dir));
const read = path => JSON.parse(bytes(path));
const hash = value => createHash('sha256').update(value).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical) :
  value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
const inputs = read('phase33-direct-spells-inputs.json');
const capture = read('phase33-direct-spells-candidate.json');
assert.equal(hash(bytes('phase33-direct-spells-inputs.json')), capture.inputSha256);
assert.equal(hash(bytes('reference.lua')), capture.captureScriptSha256);
assert.equal(hash(bytes('capture.py')), capture.runnerSha256);
assert.deepEqual(capture.reference, read('../fixtures.json').upstream);
const data = Object.fromEntries([
  ['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json'],
].map(([key, path]) => [key, JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + path, import.meta.url)))]));
assert.equal(inputs.fixtures.length, 4);
let matches = 0;
for (const input of inputs.fixtures) {
  const row = capture.fixtures.find(f => f.id === input.id);
  assert.equal(hash(input.referenceXml), row.referenceXmlSha256);
  assert.equal(hash(JSON.stringify(canonical(input.companionBuild))), row.companionBuildSha256);
  assert.deepEqual(input.context, row.context);
  assert.deepEqual(row.reference.trace.selectedGroupGemIds, [input.context.selectedSkillGroup.replace('Items/Gem/', 'Items/Gems/')]);
  const group = input.companionBuild.poe2Skills[0];
  assert.ok(['FireballPlayer', 'ReapPlayer'].includes(group.statSetId));
  const evaluation = evaluateBuild(input.companionBuild, data);
  const offence = evaluation.result.offence;
  const metrics = row.reference.metrics;
  for (const [actual, expected] of [[offence.averageHit, metrics.AverageHit], [offence.dps, metrics.TotalDPS],
    [offence.rate, metrics.Speed], [offence.criticalChance, metrics.CritChance]]) {
    assert.ok(Number.isFinite(actual) && Number.isFinite(expected) &&
      Math.abs(actual - expected) <= Math.max(1e-6, Math.abs(expected) * 1e-9), input.id + ': ' + actual + ' vs ' + expected);
    matches++;
  }
  const eligibility = evaluateBuildMetricEligibility(evaluation, 'offence.averageHit');
  assert.equal(eligibility.status, group.level === 1 ? 'eligible' : 'rejected');
}
assert.equal(matches, 16);
console.log('Matched', matches, 'pinned direct-spell numerical values.');
