import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const data = Object.fromEntries([['characters','character/classes.json'],['tree','tree/tree.json'],
  ['items','items/items.json'],['skills','skills/data.json']].map(([key,path]) => [key,read('../renderer/public/poe2/'+path)]));
const dir = '../calculation-engine/poe2/validation/reference-driven/';
const spells = read(dir+'phase33-direct-spells-inputs.json');
const melee = read(dir+'phase33-melee-support-inputs.json').fixtures[0].companionBuild;

import assert from 'node:assert/strict';
import test from 'node:test';
const getGem = name => data.skills.gems.find(g => g.name === name && g.selectable);
function buildFor(name, setIndex = 0, weaponClass) {
  const gem = getGem(name);
  const definition = gem.skillDefinitions[0];
  const set = definition.statSets[setIndex];
  const build = structuredClone(['Fireball','Reap'].includes(name) ? spells.fixtures[0].companionBuild : melee);
  Object.assign(build.poe2Skills[0], { skillId: gem.id, name, skillDefinitionId: definition.id,
    statSetId: set.id, skillPart: setIndex + 1, level: 1, quality: 0, supports: [], supportMetadata: {} });
  if (weaponClass) {
    const base = data.items.bases.find(b => b.itemClass === weaponClass && b.availability === 'released' &&
      !Object.values(b.requirements ?? {}).some(v => typeof v === 'number' && v > 1));
    assert.ok(base, weaponClass);
    build.weaponSets['1'] = { 'main-hand': { itemId: base.id, baseId: base.id, baseType: base.baseType,
      itemClass: base.itemClass, name: base.name, rarity: 'Normal', requirements: base.requirements, explicit: [] } };
  }
  return build;
}
const status = (e, metric) => evaluateBuildMetricEligibility(e, metric).status;
test('Fireball selects exact impact while whole-skill multiplicity stays gated', () => {
  for (const part of [0, 1, 2]) {
    const e = evaluateBuild(buildFor('Fireball', part), data);
    assert.equal(status(e, 'offence.averageHit'), 'eligible');
    assert.notEqual(status(e, 'offence.dps'), 'eligible');
    assert.ok(e.result.offence.averageHit > 0);
  }
  const conflicting = buildFor('Fireball', 1);
  conflicting.poe2Skills[0].skillPart = 1;
  assert.notEqual(status(evaluateBuild(conflicting, data), 'offence.averageHit'), 'eligible');
});
test('Reap has a verified direct hit and rate', () => {
  const e = evaluateBuild(buildFor('Reap'), data);
  assert.equal(status(e, 'offence.averageHit'), 'eligible');
  assert.equal(status(e, 'offence.dps'), 'eligible');
  assert.ok(e.result.offence.dps > 0);
});
test('Poisonburst cloud cannot be substituted for the arrow hit', () => {
  const arrow = evaluateBuild(buildFor('Poisonburst Arrow', 0, 'Bow'), data);
  const cloud = evaluateBuild(buildFor('Poisonburst Arrow', 1, 'Bow'), data);
  assert.ok(arrow.result.offence.averageHit > 0);
  assert.notEqual(status(arrow, 'offence.dps'), 'eligible');
  assert.notEqual(status(cloud, 'offence.averageHit'), 'eligible');
});
test('melee impact profiles preserve unresolved whole-skill delivery', () => {
  for (const [name, weapon] of [['Thunderous Leap', 'Spear'], ['Leap Slam', 'One Hand Mace'],
    ['Earthquake', 'One Hand Mace']]) {
    const e = evaluateBuild(buildFor(name, 0, weapon), data);
    assert.ok(e.result.offence?.averageHit > 0, name);
    assert.notEqual(status(e, 'offence.dps'), 'eligible', name);
  }
});
test('source range changes reach the actual selected Fireball impact', () => {
  const build = buildFor('Fireball', 1);
  const gem = structuredClone(getGem('Fireball'));
  const row = gem.skillDefinitions[0].statSets[1].levels[0];
  const line = row.statLines.find(l => l.sourceIds.includes('spell_minimum_base_fire_damage'));
  line.values = [19, 23];
  line.text = 'Deals 19 to 23 Fire Damage';
  const mutated = { ...data, skills: { ...data.skills,
    gems: data.skills.gems.map(g => g.id === gem.id ? gem : g) } };
  const before = evaluateBuild(build, data).result.offence.averageHit;
  const after = evaluateBuild(build, mutated).result.offence.averageHit;
  assert.ok(after > before, 'selected source range must affect the result');
});
