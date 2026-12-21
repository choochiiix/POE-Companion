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
const inputs = read('phase33-gain-penetration-inputs.json');
const reference = read('phase33-gain-penetration-candidate.json');
const pin = read('../fixtures.json').upstream;
assert.deepEqual(reference.reference, pin);
assert.equal(sha(bytes('../../../../node_modules/pob2.zip')), pin.archiveSha256);
assert.equal(sha(bytes('phase33-gain-penetration-inputs.json')), reference.inputSha256);
assert.equal(sha(bytes('reference.lua').toString('utf8').replaceAll('\r\n', '\n')), reference.captureScriptSha256);
assert.equal(sha(bytes('capture.py')), reference.runnerSha256);
assert.equal(reference.fixtures.length, inputs.fixtures.length);
const data = Object.fromEntries([
  ['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json'],
].map(([key, path]) => [key, read('../../../../renderer/public/poe2/' + path)]));
const pobIds = {
  'Metadata/Items/Gems/SupportGemFireInfusion': 'Metadata/Items/Gems/SkillGemAddedFireDamageSupport',
  'Metadata/Items/Gems/SupportGemElementalPenetration': 'Metadata/Items/Gems/SkillGemElementalPenetrationSupport',
};
for (const fixture of inputs.fixtures) {
  const captured = reference.fixtures.find(row => row.id === fixture.id);
  assert.ok(captured);
  assert.equal(sha(fixture.referenceXml), captured.referenceXmlSha256);
  assert.equal(sha(JSON.stringify(canonical(fixture.companionBuild))), captured.companionBuildSha256);
  assert.deepEqual(captured.context, fixture.context);
  assert.deepEqual(captured.reference.trace.selectedGroupGemIds, [
    'Metadata/Items/Gems/SkillGemFirebolt', ...fixture.context.selectedSupportIds.map(id => {
      assert.ok(pobIds[id], 'Unknown support identity');
      return pobIds[id];
    }),
  ]);
  assert.equal(captured.reference.trace.configInputs.enemyFireResist, 30);
  const offence = evaluateBuild(fixture.companionBuild, data).result.offence;
  for (const [actual, expected] of [
    [offence?.averageHit, captured.reference.metrics.AverageHit],
    [offence?.dps, captured.reference.metrics.TotalDPS],
  ]) {
    assert.ok(typeof actual === 'number' && typeof expected === 'number');
    assert.ok(Math.abs(actual - expected) <= 1e-6, `${fixture.id}: ${actual} versus ${expected}`);
  }
  console.log(fixture.id, offence.averageHit, offence.dps);
}
