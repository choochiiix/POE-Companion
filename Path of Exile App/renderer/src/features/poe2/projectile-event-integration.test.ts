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

test('Pierce applies only to the selected projectile event and gates whole-skill DPS', () => {
  const build = structuredClone(fixture.fixtures[0].companionBuild);
  const group = build.poe2Skills.find((entry: { selected?: boolean }) => entry.selected);
  const active = data.skills.gems.find((entry: { name: string }) => entry.name === 'Bow Shot');
  const support = data.skills.gems.find((entry: { name: string }) => entry.name === 'Pierce I');
  const bow = data.items.bases.find((entry: { name: string }) => entry.name === 'Crude Bow');
  build.weaponSets['1']['main-hand'] = { itemId: bow.id, baseId: bow.id, baseType: bow.baseType,
    itemClass: bow.itemClass, name: bow.name, rarity: 'Normal', requirements: bow.requirements, explicit: [] };
  Object.assign(group, { skillId: active.id, name: active.name, supports: [], supportMetadata: {} });
  delete group.skillPart;
  const baseline = evaluateBuild(build, data);
  group.supports = [support.id];
  group.supportMetadata = { [support.id]: { level: 1, quality: 0, enabled: true } };
  const evaluate = (priorPierces?: number) => evaluateBuild(build, data, 0, 0, undefined,
    { supportCombat: { priorPierces } });
  const first = evaluate(0);
  const pierced = evaluate(1);
  assert.equal(evaluateBuildMetricEligibility(first, 'offence.averageHit').status, 'eligible',
    JSON.stringify(first.result.diagnostics));
  assert.equal(evaluateBuildMetricEligibility(pierced, 'offence.averageHit').status, 'eligible');
  assert.equal(first.result.offence?.averageHit, baseline.result.offence?.averageHit);
  assert.ok(Math.abs(pierced.result.offence!.averageHit / first.result.offence!.averageHit - 0.8) < 1e-8);
  assert.notEqual(evaluateBuildMetricEligibility(pierced, 'offence.dps').status, 'eligible');
  assert.notEqual(evaluateBuildMetricEligibility(evaluate(), 'offence.averageHit').status, 'eligible');
});
