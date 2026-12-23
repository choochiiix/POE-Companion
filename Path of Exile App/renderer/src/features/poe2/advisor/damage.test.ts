import test from 'node:test';
import assert from 'node:assert/strict';
import { damageFacts } from './damage.ts';
import type { Candidate, DamageType, Profile } from './types.ts';
import type { SkillRecord } from '../theory-data.ts';

const skill = { id: 'skill', name: 'Test skill' } as SkillRecord;
const support = { id: 'support', name: 'Test support' } as SkillRecord;
const profile = (type: DamageType, extras: Partial<Profile> = {}): Profile => ({
  skill, group: { level: 1 }, draft: {}, types: new Set(['Spell', 'Projectile', 'Hit']),
  components: new Set([type]), hit: true, dot: false, minion: false, spell: true, attack: false,
  manual: true, blocked: [], unknown: [], ...extras,
});
function facts(lines: string[], p = profile('Lightning'), encounter: Partial<Candidate['encounter']> = {}) {
  return damageFacts({ profile: p, support, linked: [], lines, encounter: { penalty: -60, enemy: 25, ...encounter } });
}

test('matches actual typed and delivery scopes rather than elemental or melee tags alone', () => {
  assert.equal(facts(['Supported Skills deal 25% more Elemental Damage']).benefits.length, 1);
  assert.equal(facts(['Supported Skills deal 20% more Elemental Attack damage']).benefits.length, 0);
  assert.equal(facts(['Supported Skills deal 35% more Melee Physical Damage']).benefits.length, 0);
  assert.equal(facts(['Supported Skills deal 15% more Cold Damage']).benefits.length, 0);
  assert.equal(facts(['Supported Skills deal 15% more Cold Damage'], profile('Lightning', { types: new Set(['Cold', 'Spell', 'Hit']) })).benefits.length, 0);
  assert.equal(facts(['Projectiles from Supported Skills deal 15% more Damage']).benefits.length, 1);
});

test('tiered gain-as clauses and actual component penalties remain distinct', () => {
  const brutality = facts(['Supported Skills Gain 30% of Damage as Extra Physical Damage', 'Supported Skills deal 50% less Elemental Damage']);
  assert.equal(brutality.benefits.length, 1);
  assert.ok(brutality.tradeoffs[0].includes('50% less Elemental Damage'));
  assert.equal(facts(['Supported Skills Gain 40% of Cold Damage as Extra Chaos Damage']).benefits.length, 0);
  assert.equal(facts(['Supported Skills Gain 40% of Lightning Damage as Extra Chaos Damage']).benefits.length, 1);
  const erased = facts(['Supported Skills deal 25% more Elemental Damage', 'Supported Skills deal no Elemental Damage']);
  assert.equal(erased.benefits.length, 0);
  assert.ok(erased.blocked[0].includes('erased'));
});

test('critical-hit exclusion, conditional targets, penetration and same-scope reductions are handled conservatively', () => {
  const critical = facts(['Supported Skills cannot deal Critical Hits', 'Supported Skills have 40% more chance to Critically Hit']);
  assert.equal(critical.benefits.length, 0);
  assert.ok(critical.blocked.length);
  const execute = ['Supported Skills deal 50% more Damage with Hits against Enemies that are on Low Life'];
  assert.ok(facts(execute).benefits[0].condition);
  assert.equal(facts(execute, profile('Lightning'), { supportCombat: { enemyOnLowLife: false } }).benefits.length, 0);
  assert.equal(facts(execute, profile('Lightning'), { supportCombat: { enemyOnLowLife: true } }).benefits[0].condition, undefined);
  assert.equal(facts(['Supported Skills Penetrate 30% of Enemy Elemental Resistances']).benefits.length, 1);
  assert.equal(facts(['Supported Skills Penetrate 30% of Enemy Elemental Resistances'], profile('Lightning'), { enemy: 0 }).benefits.length, 0);
  assert.equal(facts(['Supported Skills deal 30% more Damage', 'Supported Skills deal 50% less Damage']).benefits.length, 0);
});

test('does not reinterpret alternate mechanics as actual damage multipliers', () => {
  assert.equal(facts(['Hits from Supported Skills Stun Enemies as though dealing more Damage equivalent to the current percentage of your Stun Bar']).benefits.length, 0);
  assert.equal(facts(['Supported Skills deal 30% more non-Ailment Damage over Time']).benefits.length, 0);
  assert.ok(facts(['Supported Skills deal 30% more non-Ailment Damage over Time'], profile('Chaos', { dot: true })).benefits[0].condition);
  assert.equal(facts(['Minions from Supported Skills deal 35% more Damage']).benefits.length, 0);
  assert.equal(facts(['Minions from Supported Skills deal 35% more Damage'], profile('Physical', { minion: true, hit: false, spell: false })).benefits.length, 1);
});

test('resource/state consumption leads require the stated prerequisite and retain their source drawback', () => {
  const frost = ['Supported Skills Consume Freeze on enemies to deal 40% more Damage'];
  const frozen = facts(frost, profile('Cold'), { supportCombat: { targetFrozen: true } });
  assert.ok(frozen.benefits[0].condition?.includes('Freeze'));
  assert.ok(frozen.tradeoffs[0].includes('Consumes'));
  assert.equal(facts(frost, profile('Cold'), { supportCombat: { targetFrozen: false } }).benefits.length, 0);
  const rage = ['Supported Skills spend 10 Rage if possible to deal 35% more Damage'];
  assert.equal(facts(rage, profile('Lightning'), { supportCombat: { rage: 5 } }).benefits.length, 0);
  assert.equal(facts(rage, profile('Lightning'), { supportCombat: { rage: 20 } }).benefits.length, 1);
});
