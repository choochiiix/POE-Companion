import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { deferredExtraTreeMechanicDomains, mapExtraScopedStatLine } from '../poe2/scoped-extra-mechanics.ts';

test('flat critical bonus requires the selected two-handed melee attack', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const line = Object.values(tree.nodes as Record<string, { stats?: string[] }>)
    .flatMap(node => node.stats ?? []).find(stat => stat.includes('+30% to') && stat.includes('Two Handed') && stat.includes('Weapons'));
  assert.ok(line);
  const context = { skillId: 'hit', kind: 'attack' as const, weaponHands: 2 as const, meleeWeapon: true };
  assert.deepEqual(mapExtraScopedStatLine(line, 'n', context), [{
    id: 'n', stat: 'critMultiplier', kind: 'BASE', value: 30,
    scope: 'global', skillId: 'hit', skillKind: 'attack',
  }]);
  assert.deepEqual(mapExtraScopedStatLine(line, 'n', { ...context, meleeWeapon: false }), []);
  assert.deepEqual(mapExtraScopedStatLine(line, 'n', { ...context, kind: 'spell' }), []);
  assert.equal(mapExtraScopedStatLine(line, 'n', { skillId: 'hit', kind: 'attack' }), undefined);
});

test('deferred mechanics use complete clauses and specific domains', () => {
  assert.deepEqual(deferredExtraTreeMechanicDomains('25% chance for [Projectiles] to Pierce Enemies within 3m distance of you'), ['projectile']);
  assert.deepEqual(deferredExtraTreeMechanicDomains('Temporary Minion Skills have +2 to Limit of Minions summoned'), ['minion']);
  assert.deepEqual(deferredExtraTreeMechanicDomains('+1 to Stun Threshold per Dexterity'), ['stunThreshold']);
  assert.equal(deferredExtraTreeMechanicDomains('25% chance for Projectiles to Pierce Enemies within 3m distance of you while moving'), undefined);
  assert.equal(deferredExtraTreeMechanicDomains('12% increased Damage'), undefined);
});

test('detonator damage requires source skill types', () => {
  const skill = { skillId: 'selected', kind: 'spell' as const };
  const damage = '[Detonator] skills have 80% reduced Damage';
  assert.equal(mapExtraScopedStatLine(damage, 'n', skill), undefined);
  assert.deepEqual(mapExtraScopedStatLine(damage, 'n', { ...skill, skillTypes: ['Spell'] }), []);
  assert.deepEqual(mapExtraScopedStatLine(damage, 'n', { ...skill, skillTypes: ['Spell', 'Detonator'] }), [{
    id: 'n', stat: 'damage', kind: 'INC', value: -80, scope: 'global', skillId: 'selected',
  }]);
  const critical = '[Invocation] Spells have 20% increased [Critical Damage Bonus]';
  assert.equal(mapExtraScopedStatLine(critical, 'n', { ...skill, skillTypes: ['Spell', 'Invocation'] }), undefined);
  assert.deepEqual(deferredExtraTreeMechanicDomains(critical), ['offence']);
});

test('separate mechanics retain precise affected domains', () => {
  assert.deepEqual(deferredExtraTreeMechanicDomains('Converts all Evasion Rating to Armour'), ['evasion', 'armour']);
  assert.deepEqual(deferredExtraTreeMechanicDomains('+1 to Maximum Energy Shield per 8 Maximum Life'), ['energyShield']);
  assert.deepEqual(deferredExtraTreeMechanicDomains('Take 30% less Damage'), ['mitigation']);
  assert.equal(deferredExtraTreeMechanicDomains('Take 30% less Damage while moving'), undefined);
});

test('pinned herald critical chance and shield skill damage retain skill scope', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const herald = tree.nodes['38398'].stats[1];
  const shield = tree.nodes['45751'].stats[1];
  const skill = { skillId: 'selected', kind: 'attack' as const };
  assert.equal(mapExtraScopedStatLine(herald, 'n', skill), undefined);
  assert.deepEqual(mapExtraScopedStatLine(herald, 'n', { ...skill, herald: false }), []);
  assert.deepEqual(mapExtraScopedStatLine(herald, 'n', { ...skill, herald: true }), [{
    id: 'n', stat: 'critChance', kind: 'BASE', value: 8, scope: 'global', skillId: 'selected', skillKind: 'attack',
  }]);
  assert.equal(mapExtraScopedStatLine(shield, 'n', skill), undefined);
  assert.deepEqual(mapExtraScopedStatLine(shield, 'n', { ...skill, skillTypes: ['Attack'] }), []);
  assert.deepEqual(mapExtraScopedStatLine(shield, 'n', { ...skill, skillTypes: ['Attack', 'ShieldSkill'] }), [{
    id: 'n', stat: 'damage', kind: 'INC', value: 50, scope: 'global', skillId: 'selected',
  }]);
});
