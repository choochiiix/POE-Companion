import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { conditionFor } from './conditions.ts';
import type { Candidate, Encounter } from './types.ts';
import type { SkillRecord } from '../theory-data.ts';

const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const skill = data.gems.find((row: SkillRecord) => row.kind === 'active') as SkillRecord;
const support = data.gems.find((row: SkillRecord) => row.kind === 'support') as SkillRecord;

function candidate(encounter: Partial<Encounter> = {}, overrides: Partial<Candidate['profile']> = {}): Candidate {
  return {
    profile: {
      skill, group: { skillId: skill.id, weaponSet: 1, supports: [] }, draft: { weaponSet: 1 },
      types: new Set(['Attack', 'Melee', 'Hit']), components: new Set(['Physical']),
      attack: true, spell: false, hit: true, dot: false, minion: false, manual: true,
      blocked: [], unknown: [], ...overrides,
    },
    support, linked: [], lines: [], encounter: { penalty: 0, enemy: 0, ...encounter },
  };
}

function state(line: string, encounter: Partial<Encounter> = {}, overrides: Partial<Candidate['profile']> = {}) {
  return conditionFor(line, candidate(encounter, overrides)).state;
}

test('unconditional wording remains distinct from unproven condition or actor', () => {
  assert.equal(state('Supported Skills deal 20% more Damage'), 'none');
  assert.equal(state('Deals 9.7 Cold damage per second'), 'none');
  assert.equal(state('Supported Skills deal 30% more Damage when released with Perfect Timing'), 'unknown');
  assert.equal(state('Minions from Supported Skills have 20% more maximum Life'), 'unknown');
  assert.equal(state('Minions from Supported Skills have 20% more maximum Life', {}, { minion: true }), 'none');
  assert.equal(state('Supported Minions deal 40% more Damage if they have Revived Recently', {}, { minion: true }), 'unknown');
});

test('player and enemy life conditions require matching independent fields', () => {
  const enemy = 'Supported Skills deal 40% more Damage with Hits against Enemies that are on Low Life';
  const player = 'Supported Skills deal 30% more Damage with Hits while you are on Low Life';
  assert.equal(state(enemy, { supportCombat: { playerOnLowLife: true } }), 'unknown');
  assert.equal(state(player, { supportCombat: { enemyOnLowLife: true } }), 'unknown');
  assert.equal(state(enemy, { supportCombat: { enemyOnLowLife: true } }), 'active');
  assert.equal(state(enemy, { supportCombat: { enemyOnLowLife: false } }), 'inactive');
  assert.equal(state(player, { supportCombat: { playerOnLowLife: false } }), 'inactive');
  assert.equal(state(enemy, { supportCombat: { enemyOnLowLife: true, targetOnFullLife: true } }), 'unknown');
  assert.equal(state('Supported Skills Always Hit Enemies on full Life', { supportCombat: { targetOnFullLife: true } }), 'active');
  assert.equal(state('Deal 50% increased Attack Damage while on Low Life while a Supported Skill is active',
    { supportCombat: { playerOnLowLife: true } }), 'unknown');
});

test('rarity and ailment conditions never invent source or event attribution', () => {
  assert.equal(state('50% more damage against Unique enemies', { supportCombat: { enemyUnique: true } }), 'active');
  assert.equal(state('50% more damage against Rare enemies', { supportCombat: { enemyUnique: true } }), 'inactive');
  assert.equal(state('50% more damage against Rare enemies', { supportCombat: { enemyUnique: false } }), 'unknown');
  assert.equal(state('Supported Skills have Culling Strike against Rare or Unique Enemies',
    { supportCombat: { enemyUnique: true } }), 'unknown');
  assert.equal(state('Supported Skills have Culling Strike against Rare or Unique Enemies',
    { supportCombat: { enemyUnique: true }, targetInCullingRange: true }), 'active');
  const burning = 'Supported Attacks Gain 30% of Damage as extra Fire Damage against Ignited enemies';
  assert.equal(state(burning, { supportCombat: { enemyBurning: true } }), 'unknown');
  assert.equal(state(burning, { supportCombat: { enemyIgnited: true } }), 'active');
  assert.equal(state('Targets take 15% increased Physical Damage while they are Bleeding from Supported Skills',
    { supportCombat: { enemyBleeding: true } }), 'unknown');
  const compound = 'Hits from Supported Skills are considered Crushing Blows against Ignited and Fully Armour Broken Enemies';
  assert.equal(state(compound, { supportCombat: { enemyIgnited: true } }), 'unknown');
  assert.equal(state(compound, { supportCombat: { enemyIgnited: true, targetArmourFullyBroken: true } }), 'active');
  assert.equal(state('Supported Skills deal 30% more Melee Physical Damage while moving against Bleeding enemies',
    { supportCombat: { enemyBleeding: true } }), 'unknown');
});

test('explicit distance, resource and count thresholds preserve strict boundary behavior', () => {
  const close = 'Supported Skills deal 30% more Attack Damage to enemies within 1 metre of you, scaling down to no bonus at 3.5 metres or further';
  assert.equal(state(close, { distanceMeters: 3.49 }), 'active');
  assert.equal(state(close, { distanceMeters: 3.5 }), 'inactive');
  assert.equal(state(close, { supportCombat: { enemyWithinTwoMetres: true } }), 'unknown');
  assert.equal(state('Supported Skills have 80% less Accuracy Rating against Enemies within two metres',
    { distanceMeters: 3, supportCombat: { enemyWithinTwoMetres: true } }), 'unknown');
  const zenith = 'Supported Spells deal 30% more Damage while you are above 90% of your Maximum Mana';
  assert.equal(state(zenith, { supportCombat: { manaPercent: 90 } }), 'inactive');
  assert.equal(state(zenith, { supportCombat: { manaPercent: 90.01 } }), 'active');
  assert.equal(state(zenith, { supportCombat: { manaPercent: 105 } }), 'unknown');
  const poison = 'Supported Skills deal 8% more Damage with Hits for each Poison on the Enemy, up to 40%';
  assert.equal(state(poison, { supportCombat: { enemyPoisonStacks: 0 } }), 'inactive');
  assert.equal(state(poison, { supportCombat: { enemyPoisonStacks: 2 } }), 'active');
  const rage = 'Supported Skills spend 10 Rage if possible to deal 35% more Damage';
  assert.equal(state(rage, { supportCombat: { rage: 9 } }), 'inactive');
  assert.equal(state(rage, { supportCombat: { rage: 10 } }), 'active');
  assert.equal(state(rage, { supportCombat: { rage: 10 } }, { manual: false }), 'unknown');
});
