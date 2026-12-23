import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import type { Candidate, Encounter, Profile } from './types';
import type { SkillRecord } from '../theory-data.ts';
import { synergyDetails } from './synergies.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../../public/poe2/skills/data.json', import.meta.url), 'utf8')) as { gems: SkillRecord[] };
const gem = (name: string) => catalog.gems.find(row => row.name === name)!;
const grant = (gem: SkillRecord) => gem.skillDefinitions.find(row => row.supportRules)!;
const supportLines = (gem: SkillRecord) => {
  const set = grant(gem).statSets[0]!;
  return [...(set.staticLines ?? []), ...set.levels[0]!.statLines].map(line => line.text.replace(/\s+/g, ' ').trim());
};
function candidate(name: string, linkedNames: string[] = [], encounter: Encounter = { penalty: 0, enemy: 0 }, skillName = 'Fireball'): Candidate {
  const support = gem(name), skill = gem(skillName);
  const definition = skill.skillDefinitions.find(row => row.primary)!;
  const statSet = definition.statSets[0]!;
  const linked = linkedNames.map(gem);
  const profile: Profile = {
    skill, definition, statSet, draft: {}, types: new Set(definition.types), components: new Set(['Physical', 'Fire']),
    group: { level: statSet.levels[0]?.level, supports: linked.map(row => row.id), supportMetadata: Object.fromEntries(linked.map(row =>
      [row.id, { level: 1, quality: 0, statSetId: grant(row).statSets[0]!.id }])) },
    attack: definition.types.includes('Attack'), spell: definition.types.includes('Spell'), hit: definition.types.includes('Hit'),
    dot: false, minion: false, manual: true, unknown: [], blocked: [],
  };
  return { profile, support, linked, lines: supportLines(support), encounter };
}

test('explicit critical prevention conflicts with another link’s critical effect, while chance and bonus are separate terms', () => {
  const conflict = synergyDetails(candidate('Controlled Destruction', ['Supercritical']));
  assert.ok(conflict.blocked.some(reason => reason.includes('critical hit') && reason.includes('Supercritical')));
  const pair = synergyDetails(candidate('Pinpoint Critical', ['Supercritical']));
  assert.ok(pair.reasons.some(reason => reason.includes('separate critical terms')));
});

test('explicit Pin conversion retains linked Stun buildup as Pin only', () => {
  const input = candidate('Pin III', ['Stun I'], { penalty: 0, enemy: 0 }, 'Rolling Slam');
  input.profile.hit = true;
  const result = synergyDetails(input);
  assert.ok(result.reasons.some(reason => reason.includes('redirects')));
  assert.ok(result.conditions.some(reason => reason.includes('Pin threshold')));
  assert.ok(!result.blocked.some(reason => reason.includes('Stun I')));
});

test('Combo count must be explicit and Deliberation discloses movement while using the skill', () => {
  assert.ok(synergyDetails(candidate('Combo Finisher I')).conditions.some(reason => reason.includes('6 Combo')));
  assert.ok(synergyDetails(candidate('Combo Finisher I', [], { penalty: 0, enemy: 0, supportCombat: { comboBeforeUse: 2 } })).blocked.some(reason => reason.includes('specifies 2')));
  assert.ok(synergyDetails(candidate('Combo Finisher I', [], { penalty: 0, enemy: 0, supportCombat: { comboBeforeUse: 6 } })).reasons.some(reason => reason.includes('required pre-use')));
  assert.ok(synergyDetails(candidate('Deliberation')).tradeoffs.some(reason => reason.includes('Movement Speed penalty')));
});

test('distinct source clear mechanisms remain conditional coverage, not additional single-target hits', () => {
  const input = candidate('Multishot I', ['Magnified Area I']);
  input.profile.types = new Set(['Projectile', 'Area', 'Hit', 'Spell']);
  input.profile.hit = true;
  const result = synergyDetails(input);
  assert.ok(result.reasons.some(reason => reason.includes('distinct delivery mechanisms')));
  assert.ok(result.conditions.some(reason => reason.includes('overlapping hits')));
});

test('secondary skill bare prohibitions do not disable the selected skill', () => {
  const input = candidate('Concussive Runes', ['Stun I'], { penalty: 0, enemy: 0 }, 'Rolling Slam');
  assert.ok(input.support.skillDefinitions.some(definition => definition.statSets.some(set => [...(set.staticLines ?? []), ...(set.levels[0]?.statLines ?? [])].some(line => line.text === 'Cannot cause Stun buildup'))));
  input.lines.push('Cannot cause Stun buildup');
  assert.equal(synergyDetails(input).blocked.length, 0);
});

test('Spark off-element Attunements expose the primary Lightning loss and cannot be a clean damage fit', () => {
 for(const name of ['Cold Attunement','Fire Attunement']) {
  const input = candidate(name, [], { penalty: 0, enemy: 0 }, 'Spark');
  input.profile.components = new Set(['Lightning']);
  input.profile.hit = true;
  const result = synergyDetails(input);
  assert.ok(result.conditions.some(reason => reason.includes('only evidenced source component is Lightning') && reason.includes('50% less') && reason.includes('25%') && reason.includes('Net damage gain is unestablished')));
  assert.ok(result.tradeoffs.some(reason => reason.includes('Lightning')));
  assert.equal(result.blocked.length,0);
 }
 const matching = candidate('Lightning Attunement', [], { penalty: 0, enemy: 0 }, 'Spark');
 matching.profile.components = new Set(['Lightning']); matching.profile.hit = true;
 assert.ok(!synergyDetails(matching).conditions.some(reason => reason.includes('Net damage gain')));
});

test('mixed weapon components and Pure Brutality preserve explicit typed loss caution without claiming net damage', () => {
 const input = candidate('Brutality I', [], { penalty: 0, enemy: 0 }, 'Rolling Slam');
 input.profile.components = new Set(['Physical','Lightning']); input.profile.hit = true;
 const result = synergyDetails(input);
 assert.ok(result.conditions.some(reason => reason.includes('evidenced Physical, Lightning') && reason.includes('targets Lightning') && reason.includes('Net damage gain is unestablished')));
 const pure = candidate('Pure Brutality', [], { penalty: 0, enemy: 0 }, 'Rolling Slam');
 pure.profile.components = new Set(['Physical','Chaos','Cold']); pure.profile.hit = true;
 assert.ok(synergyDetails(pure).conditions.some(reason => reason.includes('deal no Chaos Damage')));
 assert.ok(synergyDetails(pure).conditions.some(reason => reason.includes('deal no Elemental Damage')));
});

test('cross-linked elemental penalties caution against independent extra gain claims', () => {
 const input = candidate('Cold Attunement', ['Fire Attunement'], { penalty: 0, enemy: 0 }, 'Spark');
 input.profile.components = new Set(['Lightning']); input.profile.hit = true;
 const result = synergyDetails(input);
 assert.ok(result.conditions.some(reason => reason.includes('gained Fire component')));
 assert.ok(result.conditions.some(reason => reason.includes('targets the Cold damage proposed')));
});

test('generic projectile damage penalty remains a coverage tradeoff without imposing an unconditional conflict', () => {
 const input = candidate('Multishot I', [], { penalty: 0, enemy: 0 }, 'Spark');
 input.profile.types = new Set(['Projectile','Hit','Spell']); input.profile.hit = true;
 const result = synergyDetails(input);
 assert.ok(result.tradeoffs.some(reason => reason.includes('35% less Damage') && reason.includes('coverage')));
 assert.equal(result.blocked.length,0);
 assert.ok(!result.conditions.some(reason => reason.includes('Net damage gain')));
});