import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import type { SkillRecord } from '../theory-data.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';
import type { Profile } from './types';
import { checkLink } from './links.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../../public/poe2/skills/data.json', import.meta.url), 'utf8')) as { gems: SkillRecord[]; skillTypes: string[] };
const supportList = catalog.gems.filter(gem => gem.kind === 'support');
const gem = (name: string) => catalog.gems.find(row => row.name === name)!;
const skill = gem('Fireball');
const definition = skill.skillDefinitions.find(row => row.primary)!;
const statSet = definition.statSets[0]!;
const cold = gem('Cold Attunement');
const fire = gem('Fire Attunement');
const statFor = (gem: SkillRecord) => gem.skillDefinitions.find(row => row.supportRules)!.statSets[0]!.id;

function profile(group: SkillGroupSave): Profile {
  return { skill, group: { skillId: skill.id, ...group }, draft: {}, definition, statSet,
    types: new Set(definition.types), components: new Set(['Fire']), attack: false, spell: true,
    hit: true, dot: false, minion: false, manual: true, blocked: [], unknown: [] };
}
const meta = (gem: SkillRecord, socket: number) => ({ socket, level: 1, quality: 0, statSetId: statFor(gem) });

test('adds a source-resolved support into the actual free sparse socket without asserting provenance', () => {
  const group: SkillGroupSave = { supports: [cold.id], supportMetadata: { [cold.id]: meta(cold, 3), stale: { socket: 5 } } };
  const before = structuredClone(group);
  const check = checkLink(profile(group), fire, supportList, catalog.skillTypes);
  assert.equal(check.state, 'eligible');
  assert.deepEqual(check.next?.supports, [cold.id, fire.id]);
  assert.deepEqual(check.next?.supportMetadata?.[fire.id], { socket: 1, level: 1, quality: 0, statSetId: statFor(fire) });
  assert.deepEqual(check.next?.supportMetadata?.[cold.id], meta(cold, 3));
  assert.deepEqual(check.next?.supportMetadata?.stale, { socket: 5 });
  assert.deepEqual(group, before);
});
test('explicit replacement uses the old socket and preserves disabled links and context', () => {
  const rapid = gem('Rapid Casting I');
  const group: SkillGroupSave = { supports: [cold.id, rapid.id], skillInfusion: 'fire',
    supportMetadata: { [cold.id]: meta(cold, 4), [rapid.id]: { socket: 2, enabled: false, verified: false } } };
  const check = checkLink(profile(group), fire, supportList, catalog.skillTypes, cold.id);
  assert.equal(check.state, 'eligible');
  assert.deepEqual(check.next?.supports, [fire.id, rapid.id]);
  assert.equal(check.next?.supportMetadata?.[fire.id]?.socket, 4);
  assert.equal(check.next?.supportMetadata?.[cold.id], undefined);
  assert.deepEqual(check.next?.supportMetadata?.[rapid.id], group.supportMetadata?.[rapid.id]);
  assert.equal(check.next?.skillInfusion, 'fire');
});
test('unresolved active metadata and explicit socket collisions block recommendations', () => {
  assert.equal(checkLink(profile({ supports: [cold.id] }), fire, supportList, catalog.skillTypes).state, 'unverified');
  const rapid = gem('Rapid Casting I');
  const group: SkillGroupSave = { supports: [cold.id, rapid.id], supportMetadata: { [cold.id]: meta(cold, 2), [rapid.id]: meta(rapid, 2) } };
  assert.equal(checkLink(profile(group), fire, supportList, catalog.skillTypes).state, 'unverified');
  assert.equal(checkLink(profile({}), fire, supportList, catalog.skillTypes, 'missing').state, 'ineligible');
});
test('source-backed tier collision requires explicit replacement', () => {
  const first = gem('Rapid Casting I'), second = gem('Rapid Casting II');
  const group: SkillGroupSave = { supports: [first.id], supportMetadata: { [first.id]: meta(first, 5) } };
  const check = checkLink(profile(group), second, supportList, catalog.skillTypes);
  assert.equal(check.state, 'ineligible');
  assert.match(check.reasons.join(' '), /same source support family/);
  const replace = checkLink(profile(group), second, supportList, catalog.skillTypes, first.id);
  assert.equal(replace.state, 'eligible');
  assert.equal(replace.next?.supportMetadata?.[second.id]?.socket, 5);
});
