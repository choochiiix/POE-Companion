import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { adaptPoe2Build } from './calculations-adapter.ts';

const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const defaultId = 'Metadata/Items/Gem/SkillGemPlayerDefaultBow';
const fireballId = 'Metadata/Items/Gem/SkillGemFireball';
const build = (skillId: string) => ({
  className: 'Ranger', level: 10,
  equipment: { 'main-hand': { id: 'test-bow', itemClass: 'Bow',
    requirements: { level: 20, strength: 0, dexterity: 50, intelligence: 0 } } },
  poe2Skills: [{ groupId: 'attack', skillId, selected: true, level: 1 }],
});

test('innate weapon attack has no gem requirements while weapon requirements remain', () => {
  const input = adaptPoe2Build(build(defaultId), { skills });
  const innate = input.equipment?.find(row => row.sourceId === 'skill-group:attack');
  const weapon = input.equipment?.find(row => row.itemId === 'test-bow');
  assert.equal(innate?.requirementsKnown, true);
  assert.equal(innate?.requiredLevel, 1);
  assert.deepEqual(innate?.requiredAttributes, { strength: 0, dexterity: 0, intelligence: 0 });
  assert.equal(weapon?.requirementsKnown, true);
  assert.equal(weapon?.requiredLevel, 20);
  assert.equal(weapon?.requiredAttributes?.dexterity, 50);
});

test('missing requirements remain unknown outside the verified innate contract', () => {
  const altered = structuredClone(skills);
  const gem = altered.gems.find((row: { id: string }) => row.id === defaultId);
  delete gem.requirementWeights;
  const input = adaptPoe2Build(build(defaultId), { skills: altered });
  assert.equal(input.equipment?.find(row => row.sourceId === 'skill-group:attack')?.requirementsKnown, false);
  const ordinary = altered.gems.find((row: { id: string }) => row.id === fireballId);
  for (const definition of ordinary.skillDefinitions) for (const set of definition.statSets)
    for (const level of set.levels) delete level.requiredLevel;
  ordinary.requirementWeights = { strength: 0, dexterity: 0, intelligence: 0 };
  const missing = adaptPoe2Build(build(fireballId), { skills: altered });
  assert.equal(missing.equipment?.find(row => row.sourceId === 'skill-group:attack')?.requirementsKnown, false);
});
