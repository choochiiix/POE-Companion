import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { evaluateBuild } from '../../../../renderer/src/features/poe2/evaluation.ts';

const here = new URL('./', import.meta.url);
const bytes = path => readFileSync(new URL(path, here));
const read = path => JSON.parse(bytes(path).toString('utf8'));
const sha = value => createHash('sha256').update(value).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const inputs = read('phase33-dual-wield-separate-inputs.json');
const reference = read('phase33-dual-wield-separate-candidate.json');
const pin = read('../fixtures.json').upstream;
assert.deepEqual(reference.reference, pin);
assert.equal(sha(bytes('../../../../node_modules/pob2.zip')), pin.archiveSha256);
assert.equal(sha(bytes('phase33-dual-wield-separate-inputs.json')), reference.inputSha256);
assert.equal(sha(bytes('reference.lua').toString('utf8').replaceAll('\r\n', '\n')), reference.captureScriptSha256);
assert.equal(sha(bytes('capture.py')), reference.runnerSha256);
assert.equal(reference.fixtures.length, inputs.fixtures.length);
const data = Object.fromEntries([
  ['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json'],
].map(([key, path]) => [key, read('../../../../renderer/public/poe2/' + path)]));
for (const fixture of inputs.fixtures) {
  const captured = reference.fixtures.find(row => row.id === fixture.id);
  assert.ok(captured);
  assert.equal(sha(fixture.referenceXml), captured.referenceXmlSha256);
  assert.equal(sha(JSON.stringify(canonical(fixture.companionBuild))), captured.companionBuildSha256);
  assert.deepEqual(captured.context, fixture.context);
  assert.deepEqual(captured.reference.trace.selectedGroupGemIds, ['Metadata/Items/Gems/SkillGemEngage']);
  const result = evaluateBuild(fixture.companionBuild, data);
  assert.equal(result.input.skill?.dualWield?.mode, 'separate-hits');
  const dualDamage = result.input.sources.flatMap(source => source.modifiers)
    .filter(modifier => modifier.id === 'dual-wield-damage');
  assert.equal(dualDamage.length, 1);
  assert.equal(dualDamage[0].kind, 'MORE');
  assert.equal(dualDamage[0].value, -35);
  const offence = result.result.offence;
  assert.ok(offence);
  const metrics = captured.reference.metrics;
  for (const [actual, expected] of [
    [offence.criticalChance, metrics.CritChance], [offence.chanceToHit, metrics.HitChance],
    [offence.rate, metrics.Speed], [offence.averageHit, metrics.AverageDamage], [offence.dps, metrics.TotalDPS],
  ]) {
    assert.ok(typeof actual === 'number' && typeof expected === 'number');
    assert.ok(Math.abs(actual - expected) <= 1e-6, fixture.id + ': ' + actual + ' versus ' + expected);
  }
  console.log(fixture.id, offence.rate, offence.averageHit, offence.dps);
}
