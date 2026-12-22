import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Poe2CalculationInput } from '../../../../calculation-engine/poe2/model.ts';
import { buildSelectedManaCost } from './build-mana-cost.ts';

const skills = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const gem = (name: string) => skills.gems.find((g: { name: string }) => g.name === name);
const arc = gem('Arc'), support = gem('Efficiency I'), definition = arc.skillDefinitions[0];
const build = { equipment: {}, tree: { allocatedNodeIds: [] }, poe2Skills: [{
  selected: true, skillId: arc.id, supports: [support.id],
  supportMetadata: { [support.id]: { level: 1, quality: 0 } },
}] };
const input: Poe2CalculationInput = { version: 1, ruleset: 'test', pools: {}, sources: [],
  skill: { id: arc.id, kind: 'spell', damage: {}, mechanicProfile: {
    definitionId: definition.id, statSetId: definition.statSets[0].id, level: 2,
    actor: 'player', delivery: 'spell', formula: 'spell-base', hitReasons: [], dpsReasons: [],
  } } };

test('selected catalog skill and compatible support assemble exact level cost', () => {
  const result = buildSelectedManaCost(build, { skills }, input);
  assert.ok(result);
  assert.equal(result.base, 9);
  assert.equal(result.moreGenericCost, 0.7);
});

test('legacy selected groups default to weapon set one when resolving Mana cost', () => {
  const legacy = build.poe2Skills[0]!;
  const fireball = gem('Fireball');
  const selected = { ...legacy, weaponSet: 2, skillId: fireball.id, supports: [], supportMetadata: {} };
  const secondDefinition = fireball.skillDefinitions[0];
  const second = { ...input, weaponSet: 2 as const, skill: { ...input.skill!, id: fireball.id,
    mechanicProfile: { ...input.skill!.mechanicProfile!, definitionId: secondDefinition.id,
      statSetId: secondDefinition.statSets[0].id } } };
  const both = { ...build, poe2Skills: [legacy, selected] };
  assert.equal(buildSelectedManaCost(both, { skills }, input)?.moreGenericCost, 0.7);
  assert.ok(buildSelectedManaCost(both, { skills }, second));
  assert.equal(buildSelectedManaCost({ ...both, poe2Skills: [legacy] }, { skills }, second), undefined);
});
test('ambiguous groups, missing metadata, duplicate and incompatible supports fail closed', () => {
  const group = build.poe2Skills[0]!;
  const run = (groups: unknown[]) => buildSelectedManaCost({ ...build, poe2Skills: groups }, { skills }, input);
  assert.equal(run([group, group]), undefined);
  assert.equal(run([{ ...group, supportMetadata: {} }]), undefined);
  assert.equal(run([{ ...group, supports: [support.id, support.id] }]), undefined);
  const incompatible = gem('Martial Tempo I');
  if (incompatible) assert.equal(run([{ ...group, supports: [incompatible.id],
    supportMetadata: { [incompatible.id]: { level: 1, quality: 0 } } }]), undefined);
  assert.equal(buildSelectedManaCost(build, { skills }, { ...input,
    sources: [{ id: 'calculation:adapter', kind: 'configuration', modifiers: [], unsupported: ['missing'] }] }), undefined);
});


test('shared granted effects contribute a single support multiplier', () => {
  const duplicates = skills.gems.filter((g: { name: string }) => g.name === 'Elemental Penetration').slice(0, 2);
  assert.equal(duplicates.length, 2);
  const group = { ...build.poe2Skills[0]!, supports: duplicates.map((g: { id: string }) => g.id),
    supportMetadata: Object.fromEntries(duplicates.map((g: { id: string }) => [g.id, { level: 1, quality: 0 }])) };
  const result = buildSelectedManaCost({ ...build, poe2Skills: [group] }, { skills }, input);
  assert.ok(result);
  assert.deepEqual(result.supportMultipliers, [1.2]);
});

test('duplicate grant ranking requires valid metadata even for superseded links', () => {
  const duplicates = skills.gems.filter((g: { name: string }) => g.name === 'Elemental Penetration').slice(0, 2);
  const group = { ...build.poe2Skills[0]!, supports: duplicates.map((g: { id: string }) => g.id),
    supportMetadata: { [duplicates[0].id]: { level: 1, quality: 0 } } };
  assert.equal(buildSelectedManaCost({ ...build, poe2Skills: [group] }, { skills }, input), undefined);
});
