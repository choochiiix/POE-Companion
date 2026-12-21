import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from './evaluation.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = {
  characters: read('../../../public/poe2/character/classes.json'),
  tree: read('../../../public/poe2/tree/tree.json'),
  items: read('../../../public/poe2/items/items.json'),
  skills: read('../../../public/poe2/skills/data.json'),
};
const fixture = read('../../../../calculation-engine/poe2/validation/reference-driven/phase33-melee-support-inputs.json');

test('Multishot modifies a legal Bow Shot hit without multiplying by projectile count', () => {
  const build = structuredClone(fixture.fixtures[0].companionBuild);
  const group = build.poe2Skills.find((entry: { selected?: boolean }) => entry.selected);
  const active = data.skills.gems.find((entry: { name: string }) => entry.name === 'Bow Shot');
  const support = data.skills.gems.find((entry: { name: string }) => entry.name === 'Multishot I');
  const bow = data.items.bases.find((entry: { name: string }) => entry.name === 'Crude Bow');
  build.weaponSets['1']['main-hand'] = { itemId: bow.id, baseId: bow.id, baseType: bow.baseType,
    itemClass: bow.itemClass, name: bow.name, rarity: 'Normal', requirements: bow.requirements, explicit: [] };
  Object.assign(group, { skillId: active.id, name: active.name, supports: [], supportMetadata: {} });
  delete group.skillPart;
  const baseline = evaluateBuild(build, data);
  group.supports = [support.id];
  group.supportMetadata = { [support.id]: { level: 1, quality: 0, enabled: true } };
  const linked = evaluateBuild(build, data);
  assert.equal(evaluateBuildMetricEligibility(linked, 'offence.averageHit').status, 'eligible',
    JSON.stringify(linked.result.diagnostics));
  // Physical damage endpoints round after the 35% less modifier.
  assert.equal(baseline.result.offence!.rawAverageHit, 7.5);
  assert.equal(linked.result.offence!.rawAverageHit, 5);
  const linkedRate = linked.result.offence?.rate;
  const baselineRate = baseline.result.offence?.rate;
  assert.ok(typeof linkedRate === 'number' && typeof baselineRate === 'number' && baselineRate > 0);
  assert.ok(Math.abs(linkedRate / baselineRate - 0.8) < 1e-8);
  assert.notEqual(evaluateBuildMetricEligibility(linked, 'offence.dps').status, 'eligible');
});


