import test from 'node:test';
import assert from 'node:assert/strict';
import { resourceFacts } from './resources.ts';
import type { Candidate, Profile } from './types.ts';
import type { SkillRecord } from '../theory-data.ts';
import type { SkillStatSet } from '../skills-types.ts';

const skill = { id: 'skill', name: 'Test skill' } as SkillRecord;
const support = { id: 'support', name: 'Test support', skillDefinitions: [] } as unknown as SkillRecord;
const statSet = (costs: Record<string, number> = { Mana: 12 }, reservations: Record<string, number> = {}): SkillStatSet => ({
  id: 'selected', label: '', qualityLines: [], alternateQualityLines: [],
  levels: [
    { level: 1, costs, reservations, statLines: [], valuesById: {} },
    { level: 2, costs: {}, reservations: {}, statLines: [], valuesById: {} },
  ],
});
const profile = (extras: Partial<Profile> = {}): Profile => ({
  skill, group: { level: 1 }, draft: {}, statSet: statSet(),
  types: new Set(['Attack', 'Hit', 'Melee']), components: new Set(['Physical']),
  hit: true, dot: false, minion: false, spell: false, attack: true, manual: true,
  blocked: [], unknown: [], ...extras,
});
function inspect(lines: string[], p = profile(), extras: Partial<Candidate> = {}) {
  return resourceFacts({ profile: p, support, linked: [], lines, costMultiplier: 100,
    encounter: { penalty: -60, enemy: 25 }, ...extras });
}

test('cost leads require exact selected positive expense and actually favorable multiplier', () => {
  const decrease = 'Supported Skills have 30% less Cost';
  assert.equal(inspect([decrease]).benefits.length, 1);
  assert.equal(inspect([decrease], profile(), { costMultiplier: 150 }).benefits.length, 0);
  assert.match(inspect([decrease], profile(), { costMultiplier: 150 }).tradeoffs.join(' '), /offsets/);
  assert.equal(inspect([decrease], profile({ group: { level: 2 } })).benefits.length, 0);
  assert.equal(inspect([decrease], profile({ group: {} })).benefits.length, 0);
  assert.equal(inspect([decrease], profile({ statSet: undefined })).benefits.length, 0);
  assert.equal(inspect([], profile(), { costMultiplier: 90 }).benefits[0].line, 'Cost multiplier 90%');
  assert.equal(inspect(['Supported Skills have 0% less Cost']).benefits.length, 0);
});

test('Mana efficiency, conversion and Spirit reservation remain distinct', () => {
  const efficiency = 'Supported Skills have 25% increased Mana Cost Efficiency';
  const conversion = 'Supported Skills have Mana Costs Converted to Life Costs';
  assert.equal(inspect([efficiency]).benefits.length, 1);
  assert.equal(inspect([efficiency, conversion]).benefits.length, 0);
  assert.equal(inspect([efficiency], profile({ statSet: statSet({ Life: 12 }) })).benefits.length, 0);
  assert.equal(inspect([conversion]).benefits.length, 0);
  const reserve = 'Supported Skills Reserve a percentage of your maximum Life equal to 66% of base Spirit Reservation';
  assert.equal(inspect([reserve], profile({ statSet: statSet({}, { spirit: 30 }) })).benefits.length, 0);
  assert.match(inspect([reserve], profile({ statSet: statSet({}) })).tradeoffs.join(' '), /No positive Spirit/);
});

test('linked Mana-to-Life source prevents a Mana-specific efficiency claim', () => {
  const linked = {
    id: 'linked', skillDefinitions: [{ supportRules: {}, statSets: [{
      staticLines: [{ text: 'Supported Skills have Mana Costs Converted to Life Costs' }],
      levels: [{ level: 1, statLines: [] }],
    }] }],
  } as unknown as SkillRecord;
  const outcome = inspect(['Supported Skills have 25% increased Mana Cost Efficiency'], profile(), { linked: [linked] });
  assert.equal(outcome.benefits.length, 0);
  assert.match(outcome.tradeoffs.join(' '), /Life/);
});

test('conditional source timing and actual Physical Attack component are required', () => {
  const empowered = 'Supported Skills cost 30% less if used while Empowered';
  assert.match(inspect([empowered]).benefits[0].condition!, /Empowered/);
  assert.equal(inspect([empowered], profile(), { encounter: { enemy: 25, penalty: 0, supportCombat: { empowered: true } } }).benefits[0].condition, undefined);
  const leech = 'Leech 8% of Physical Attack Damage from Supported Skills as Mana';
  assert.equal(inspect([leech], profile({ components: new Set(['Lightning']) })).benefits.length, 0);
  assert.equal(inspect([leech], profile({ minion: true })).benefits.length, 0);
  assert.equal(inspect([leech]).benefits[0].goal, 'resource');
});

test('recovery and mitigation facts preserve actor and event scope', () => {
  const minionLife = 'Minions from Supported Skills have 30% more maximum Life';
  assert.equal(inspect([minionLife]).benefits.length, 0);
  assert.equal(inspect([minionLife], profile({ types: new Set(['CreatesMinion']), minion: true })).benefits[0].goal, 'defence');
  const guard = 'Gain 10 Guard when you Stun an Enemy Gain an additional 10 Guard if Heavy Stunning';
  assert.equal(inspect([guard]).benefits.length, 0);
  assert.match(inspect([guard], profile({ types: new Set(['Attack', 'ShieldSkill']) })).benefits[0].condition!, /Stuns/);
  const rally = 'Supported Skills Consume all Endurance Charges on use Supported Skills restore 10% of your maximum Life on use per Endurance Charge Consumed this way';
  const result = inspect([rally]);
  assert.match(result.benefits[0].condition!, /Endurance Charges/);
  assert.ok(result.tradeoffs.includes(rally));
});

test('persistent recovery is conditional and additional support reservation is a warning', () => {
  const aura = profile({ types: new Set(['Persistent', 'Buff']), statSet: statSet({}, { spirit: 30 }), manual: false });
  const clarity = { id: 'clarity', skillDefinitions: [{ supportRules: {}, statSets: [{ levels: [{ level: 1, reservations: { spirit: 10 } }] }] }] } as unknown as SkillRecord;
  const result = inspect(['30% Increased Mana Regeneration Rate while a Supported Skill is active'], aura, { support: clarity });
  assert.equal(result.benefits[0].goal, 'resource');
  assert.match(result.benefits[0].condition!, /active/);
  assert.match(result.tradeoffs.join(' '), /10 spirit reservation/);
});
