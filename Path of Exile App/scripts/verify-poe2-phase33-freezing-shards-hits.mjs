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
const inputs = read('phase33-freezing-shards-hits-inputs.json');
const capture = read('phase33-freezing-shards-hits-candidate.json');
assert.equal(hash(bytes('phase33-freezing-shards-hits-inputs.json')), capture.inputSha256);
assert.equal(hash(bytes('reference.lua')), capture.captureScriptSha256);
assert.equal(hash(bytes('capture.py')), capture.runnerSha256);
assert.deepEqual(capture.reference, read('../fixtures.json').upstream);
assert.equal(capture.reference.archiveSha256, '7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8');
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
  assert.deepEqual(row.reference.trace.selectedGroupGemIds, ['Metadata/Items/Gems/SkillGemFreezingShards']);
  const group = input.companionBuild.poe2Skills[0];
  assert.equal(group.statSetId, 'FreezingShardsPlayer');
  assert.ok([1, 3, 5].includes(group.projectileHits));
  assert.equal(group.projectileHits, input.context.projectileHits);
  const e = evaluateBuild(input.companionBuild, data);
  assert.equal(evaluateBuildMetricEligibility(e, 'offence.dps').status, 'eligible');
  const offence = e.result.offence;
  // PoB supplies the single-projectile baseline. The scenario count is an explicit input to the Companion.

  assert.equal(row.reference.trace.outputScalars.DpsMultiplier, 1);

  const metrics = row.reference.metrics;
  for (const [actual, expected] of [[offence.averageHit, metrics.AverageHit], [offence.dps, metrics.TotalDPS * group.projectileHits],
    [offence.rate, metrics.Speed], [offence.criticalChance, metrics.CritChance]]) {
    assert.ok(Number.isFinite(actual) && Number.isFinite(expected) &&
      Math.abs(actual - expected) <= Math.max(1e-6, Math.abs(expected) * 1e-9), input.id + ': ' + actual + ' vs ' + expected);
    matches++;
  }
}
assert.equal(matches, 24);
console.log('Matched', matches, 'pinned Freezing Shards values, scaling the single-hit PoB DPS by explicit landed hits.');



