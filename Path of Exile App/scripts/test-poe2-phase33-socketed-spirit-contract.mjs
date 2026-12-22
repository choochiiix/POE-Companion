import { readFileSync } from 'node:fs';
import { poe2CampaignRewardIds } from '../calculation-engine/poe2/model.ts';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const data = Object.fromEntries([
  ['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json'],
].map(([key, path]) => [key, read('../renderer/public/poe2/' + path)]));
const fixture = read('../calculation-engine/poe2/validation/reference-driven/phase33-spirit-reservation-inputs.json').fixtures[0].companionBuild;
const gem = name => data.skills.gems.find(g => g.name === name && g.selectable);
const make = (name, socketedSkillIds, supports = [], enabled = true) => {
  const build = structuredClone(fixture);
  const g = gem(name);
  const definition = g.skillDefinitions.find(d => d.primary);
  const set = definition.statSets[0];
  build.poe2Skills.push({ groupId: 'socket-test', name, skillId: g.id,
    skillDefinitionId: definition.id, statSetId: set.id, level: 1, quality: 0, weaponSet: 1,
    selected: false, enabled, socketedSkillIds, supports,
    supportMetadata: Object.fromEntries(supports.map(id => [id, { level: 1, quality: 0, enabled: true }])) });
  return build;
};

import assert from 'node:assert/strict';
import test from 'node:test';
const evaluate = build => evaluateBuild(build, data);
const cost = build => evaluate(build).result.reservation;
test('socket count determines exact source reservation', () => {
  assert.equal(cost(make('Blasphemy', [gem('Enfeeble').id])).used.value, 60);
  assert.equal(cost(make('Blasphemy', [gem('Enfeeble').id, gem('Temporal Chains').id])).used.value, 120);
  assert.equal(cost(make('Blasphemy', [])).used.value, 0);
  assert.equal(cost(make('Enduring Legacy', [gem('War Banner').id])).used.value, 60);
});
test('over-reservation is rejected', () => {
  const e = evaluate(make('Blasphemy', [gem('Enfeeble').id, gem('Temporal Chains').id]));
  assert.equal(e.result.reservation.overReserved, true);
  assert.equal(evaluateBuildMetricEligibility(e, 'reservation.used').status, 'rejected');
});
test('unknown, duplicate and wrong-kind sockets cannot produce an authoritative cost', () => {
  for (const ids of [undefined, [gem('Enfeeble').id, gem('Enfeeble').id], [gem('Fireball').id]]) {
    const e = evaluate(make('Blasphemy', ids));
    assert.equal(e.result.reservation.used.value, null);
    assert.equal(evaluateBuildMetricEligibility(e, 'reservation.used').status, 'unknown');
  }
});
test('disabled socket container does not reserve', () => {
  const e = evaluate(make('Blasphemy', undefined, [], false));
  assert.equal(e.result.reservation.used.value, 0);
  assert.equal(evaluateBuildMetricEligibility(e, 'reservation.used').status, 'eligible');
});

test('linked Atziri conversion affects only its enabled herald group', () => {
  const build = read('../renderer/src/features/poe2/intelligence/doctor-supported-fixture.json');
  build.calculation = { ...build.calculation, campaignRewards: Object.fromEntries(
    poe2CampaignRewardIds.map(id => [id, 'absent'])) };
  const support = 'Metadata/Items/Gem/SupportGemAtzirisCommunion';
  build.poe2Skills.push({ groupId: 'ash', skillId: 'Metadata/Items/Gems/SkillGemHeraldOfAsh',
    statSetId: 'HeraldOfAshPlayer', skillPart: 1, level: 1, quality: 0, weaponSet: 1,
    enabled: true, selected: false, supports: [support], supportMetadata: { [support]: { level: 1, quality: 0 } } });
  const linked = evaluate(build).result;
  assert.equal(linked.reservation.groups[0].lifePercent, 19.8);
  assert.equal(linked.reservation.used.value, 0);
  build.poe2Skills.at(-1).supportMetadata[support].enabled = false;
  const disabled = evaluate(build).result;
  assert.equal(disabled.reservation.used.value, 30);
  assert.equal(disabled.lifeReserved ?? 0, 0);
  build.poe2Skills.at(-1).supports = ['unknown-support'];
  const unknown = evaluate(build);
  assert.equal(evaluateBuildMetricEligibility(unknown, 'reservation.used').status, 'unknown');
});

