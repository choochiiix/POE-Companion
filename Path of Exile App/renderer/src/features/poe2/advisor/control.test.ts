import test from 'node:test';
import assert from 'node:assert/strict';
import { controlFacts } from './control.ts';
import type { Candidate, DamageType } from './types.ts';
import type { SkillRecord } from '../theory-data.ts';

const support = (name: string, lines: string[]): SkillRecord => ({
  id: name, name, kind: 'support', skillDefinitions: [{
    supportRules: {}, statSets: [{ id: 'source', staticLines: lines.map(text => ({ text })), levels: [] }],
  }],
} as unknown as SkillRecord);
function candidate(lines: string[], components: DamageType[], linked: SkillRecord[] = [], options: Partial<Candidate['profile']> = {}): Candidate {
  return {
    lines, linked, support: support('candidate', lines), encounter: { penalty: 0, enemy: 0 },
    profile: {
      skill: {} as SkillRecord, group: {}, draft: {}, types: new Set(['Hit']), components: new Set(components),
      attack: false, spell: true, hit: true, dot: false, minion: false, manual: true, blocked: [], unknown: [],
      ...options,
    },
  };
}

test('verified hit components and explicit ailment grants are necessary', () => {
  assert.equal(controlFacts(candidate(['Supported Skills cause 50% more Freeze Buildup'], ['Physical'])).benefits.length, 0);
  assert.equal(controlFacts(candidate(['Supported Skills cause 50% more Freeze Buildup'], ['Cold'])).benefits.length, 1);
  assert.equal(controlFacts(candidate(['75% more Magnitude of Poison inflicted with Supported Skills'], ['Chaos'])).benefits.length, 0);
  const poison = support('Poison', ['Supported Skills have 40% chance to Poison on Hit']);
  assert.equal(controlFacts(candidate(['75% more Magnitude of Poison inflicted with Supported Skills'], ['Chaos'], [poison])).benefits.length, 1);
  assert.equal(controlFacts(candidate(['Supported Skills have 40% chance to Poison on Hit'], ['Fire'])).benefits.length, 0);
});

test('explicit prevention blocks an incompatible linked support and preserves the drawback', () => {
  const shock = support('Shock', ['Supported Skills have 100% more chance to Shock']);
  const blocked = controlFacts(candidate(['Supported Skills cannot inflict Elemental Ailments'], ['Lightning'], [shock]));
  assert.equal(blocked.benefits.length, 0);
  assert.equal(blocked.tradeoffs.length, 1);
  assert.match(blocked.blocked[0], /linked Shock/);
  const focus = support('Elemental Focus', ['Supported Skills cannot inflict Elemental Ailments']);
  const conflict = controlFacts(candidate(['Supported Skills have 100% more chance to inflict Ailments'], ['Cold'], [focus]));
  assert.equal(conflict.benefits.length, 0);
  assert.equal(conflict.blocked.length, 1);
});

test('false keyword matches and nonhit/trigger misuse are excluded; curse and conversion claims stay scoped', () => {
  assert.equal(controlFacts(candidate(['Supported Skills cause 30% more Stun buildup'], ['Physical'], [], { hit: false, dot: true })).benefits.length, 0);
  assert.equal(controlFacts(candidate(['Supported Skills deal 25% more Damage against Frozen Enemies', 'Supported Skills cause Aftershocks'], ['Cold'])).benefits.length, 0);
  const curse = candidate(['Curse zones from Supported Skills erupt after 50% less delay'], [], [], { hit: false, types: new Set(['AppliesCurse']) });
  assert.equal(controlFacts(curse).benefits.length, 1);
  const convert = controlFacts(candidate(['Chaos Damage from Hits with Supported Skills also Contributes to Freeze Buildup'], ['Chaos']));
  assert.equal(convert.benefits.length, 1);
  const conditional = controlFacts(candidate(['Supported Skills inflict Exposure for 8 seconds on Igniting a target'], ['Fire']));
  assert.match(conditional.benefits[0].condition ?? '', /ailment/);
});

test('mixed hit and damage-over-time components cannot be cross-attributed', () => {
  const mixed = candidate(['Supported Skills have 100% more chance to Shock'], ['Lightning','Physical'], [], { hit: true, dot: true,
    statSet: { staticLines: [{ text: 'Deals 5 to 10 Physical Damage' }, { text: 'Deals 20 Lightning Damage per second' }], levels: [] } as unknown as Candidate['profile']['statSet'],
  });
  assert.equal(controlFacts(mixed).benefits.length, 0);
});
