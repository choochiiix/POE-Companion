import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';

const ref = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const read = path => readFileSync(new URL(path, ref));
const hash = value => createHash('sha256').update(value).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical) :
  value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const inputs = JSON.parse(read('phase33-firebolt-explosion-inputs.json'));
const capture = JSON.parse(read('phase33-firebolt-explosion-candidate.json'));
assert.equal(hash(read('phase33-firebolt-explosion-inputs.json')), capture.inputSha256);
assert.equal(hash(read('reference.lua')), capture.captureScriptSha256);
assert.equal(hash(read('capture.py')), capture.runnerSha256);
assert.deepEqual(capture.reference, JSON.parse(read('../fixtures.json')).upstream);
const data = Object.fromEntries([
  ['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json'],
].map(([key, path]) => [key, JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + path, import.meta.url)))]));
let matches = 0;
for (const input of inputs.fixtures) {
  const row = capture.fixtures.find(f => f.id === input.id);
  assert.equal(hash(input.referenceXml), row.referenceXmlSha256);
  assert.equal(hash(JSON.stringify(canonical(input.companionBuild))), row.companionBuildSha256);
  assert.deepEqual(input.context, row.context);
  assert.equal(input.companionBuild.poe2Skills[0].statSetId, 'FireboltExplosionPlayer');
  assert.match(input.referenceXml, /skillPart="2"/);
  assert.equal(row.reference.context.class, input.context.className);
  assert.deepEqual(row.reference.trace.selectedGroupGemIds, [input.context.selectedSkillGroup]);
  const evaluation = evaluateBuild(input.companionBuild, data);
  const offence = evaluation.result.offence;
  for (const [actual, expected] of [
    [offence.averageHit, row.reference.metrics.AverageDamage],
    [offence.rate, row.reference.metrics.Speed],
    [offence.criticalChance, row.reference.metrics.CritChance],
  ]) {
    assert.ok(Number.isFinite(actual) && Number.isFinite(expected) &&
      Math.abs(actual - expected) <= Math.max(1e-6, Math.abs(expected) * 1e-9), input.id + ': ' + actual + ' vs ' + expected);
    matches++;
  }
  const eligibility = evaluateBuildMetricEligibility(evaluation, 'offence.averageHit');
  assert.equal(eligibility.status, input.context.selectedQuality === 0 ? 'eligible' : 'unknown');
  if (input.context.selectedQuality !== 0)
    assert.ok(eligibility.reasons.some(reason => reason.includes('quality')));
}
assert.equal(matches, 6);
console.log('Matched', matches, 'Firebolt selected-part request values. Quality 20 remains conservatively blocked.');
