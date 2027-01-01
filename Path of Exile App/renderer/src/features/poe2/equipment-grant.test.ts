import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { adaptPoe2Build } from './calculations-adapter.ts';

const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const items = JSON.parse(readFileSync(new URL('../../../public/poe2/items/items.json', import.meta.url), 'utf8'));
const spear = items.bases.find((base: { name: string }) => base.name === 'Hardwood Spear');
const spearThrow = 'Metadata/Items/Gem/SkillGemPlayerDefaultSpearThrow';

const build = (weaponSet: number, equipped: boolean) => ({
  className: 'Huntress', level: 1, weaponSet,
  weaponSets: {
    '1': equipped ? { 'main-hand': { id: spear.id, baseId: spear.id } } : {},
    '2': { 'main-hand': { id: 'other-spear', itemClass: 'Spear' } },
  },
  poe2Skills: [{ groupId: 'throw', skillId: spearThrow, selected: true, level: 1, weaponSet,
    statSetId: 'SpearThrowPlayer' }],
});

test('Hardwood Spear proves only its exact active-set Spear Throw grant', () => {
  assert.ok(spear);
  assert.deepEqual(spear.implicit.map((line: { id: string; text: string }) => [line.id, line.text]), [
    ['SpearImplicitDisplaySpearThrow1', 'Grants Skill: Spear Throw'],
  ]);

  const active = adaptPoe2Build(build(1, true), { skills, items });
  assert.equal(active.equipment?.find(row => row.sourceId === 'skill-group:throw')?.requirementsKnown, true);

  const removed = adaptPoe2Build(build(1, false), { skills, items });
  assert.equal(removed.equipment?.find(row => row.sourceId === 'skill-group:throw')?.requirementsKnown, false);

  const inactiveSet = adaptPoe2Build(build(2, true), { skills, items });
  assert.equal(inactiveSet.equipment?.find(row => row.sourceId === 'skill-group:throw')?.requirementsKnown, false);
});

test('an unfamiliar item line cannot grant Spear Throw', () => {
  const altered = structuredClone(items);
  const hardwood = altered.bases.find((base: { name: string }) => base.name === 'Hardwood Spear');
  hardwood.implicit = [{ id: 'unfamiliar-spear-grant', text: 'Grants Skill: Spear Throw' }];
  const input = adaptPoe2Build(build(1, true), { skills, items: altered });
  assert.equal(input.equipment?.find(row => row.sourceId === 'skill-group:throw')?.requirementsKnown, false);
});

test('the pinned raw implicit identity still proves the historical default attack without trusting conflicting text', () => {
  const historical = structuredClone(items);
  const old = historical.bases.find((base: { name: string }) => base.name === 'Hardwood Spear');
  const id = 'SpearImplicitDisplaySpearThrow1';
  old.implicit = [{ id, text: id, source: 'RePoE implicit', stats: [] }];
  const check = (catalog: typeof items) => adaptPoe2Build(build(1, true), { skills, items: catalog })
    .equipment?.find(row => row.sourceId === 'skill-group:throw')?.requirementsKnown;
  assert.equal(check(historical), true);
  old.implicit[0].text = 'Grants Skill: Unfamiliar';
  assert.equal(check(historical), false);
});
