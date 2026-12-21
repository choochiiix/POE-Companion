import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { mapScopedStatLine } from '../poe2/scoped-stat-lines.ts';

test('tree weapon clauses retain skill scope and ignore inapplicable weapon sets', () => {
  const bow = { skillId: 'selected', kind: 'attack' as const, weaponClass: 'Bow', weaponHands: 2 as const };
  assert.deepEqual(mapScopedStatLine('20% increased Physical Damage with Bows', 'node', bow), [{
    id: 'node', stat: 'physicalDamage', value: 20, kind: 'INC', scope: 'global',
    skillId: 'selected', skillKind: 'attack',
  }]);
  assert.deepEqual(mapScopedStatLine('10% increased Damage with One Handed [Melee] Weapons', 'node', bow), []);
  assert.deepEqual(mapScopedStatLine('10% increased Damage with Two Handed Weapons', 'node', bow)?.[0]?.stat, 'damage');
  assert.deepEqual(mapScopedStatLine('12% increased Damage with Swords', 'node', bow), []);
  assert.equal(mapScopedStatLine('12% increased Damage with Swords', 'node', { skillId: 'selected', kind: 'attack' }), undefined);
  assert.deepEqual(mapScopedStatLine('12% increased Damage with Swords', 'node', { skillId: 'selected', kind: 'spell' }), []);
});

test('actual area nodes distinguish attack, spell and unknown delivery', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const attackLine = tree.nodes['1170'].stats[0];
  const spellLine = tree.nodes['8483'].stats[0];
  const attack = { skillId: 'slam', kind: 'attack' as const, attackArea: true };
  assert.equal(mapScopedStatLine(attackLine, 'n', attack)?.[0]?.value, 10);
  assert.deepEqual(mapScopedStatLine(attackLine, 'n', { ...attack, attackArea: false }), []);
  assert.equal(mapScopedStatLine(attackLine, 'n', { skillId: 'slam', kind: 'attack' }), undefined);
  assert.deepEqual(mapScopedStatLine(attackLine, 'n', { skillId: 'spell', kind: 'spell', spellArea: true }), []);
  assert.equal(mapScopedStatLine(spellLine, 'n', { skillId: 'spell', kind: 'spell', spellArea: true })?.[0]?.value, 35);
  assert.equal(mapScopedStatLine('8% increased [Critical Damage Bonus] for [Attack] Damage', 'n', attack)?.[0]?.stat, 'critMultiplier');
});

test('delivery clauses preserve type and do not consume conditional effects', () => {
  const context = { skillId: 'hit', melee: true, projectile: false };
  assert.equal(mapScopedStatLine('15% reduced Melee Physical Damage', 'n', context)?.[0]?.value, -15);
  assert.deepEqual(mapScopedStatLine('10% increased Projectile Damage', 'n', context), []);
  assert.equal(mapScopedStatLine('10% increased Melee Damage while Holding a Shield', 'n', context), undefined);
  assert.equal(mapScopedStatLine('10% increased Melee Damage', 'n', { skillId: 'hit' }), undefined);
});

test('weapon accuracy and critical clauses use the selected attack weapon', () => {
  const bow = { skillId: 'shot', kind: 'attack' as const, weaponClass: 'bows', weaponHands: 2 as const };
  const accuracy = '20% increased [Accuracy] Rating with Bows';
  assert.deepEqual(mapScopedStatLine(accuracy, 'n', bow), [{
    id: 'n', stat: 'accuracy', value: 20, kind: 'INC', scope: 'global',
    skillId: 'shot', skillKind: 'attack',
  }]);
  assert.deepEqual(mapScopedStatLine(accuracy, 'n', { ...bow, weaponClass: 'spears' }), []);
  assert.deepEqual(mapScopedStatLine(accuracy, 'n', { ...bow, kind: 'spell' }), []);
  assert.equal(mapScopedStatLine(accuracy, 'n', { skillId: 'shot', kind: 'attack' }), undefined);
  assert.equal(mapScopedStatLine('12% increased Critical Damage Bonus with Bows', 'n', bow)?.[0]?.stat, 'critMultiplier');
  assert.equal(mapScopedStatLine('10% less Critical Strike Chance with Bows', 'n', bow)?.[0]?.value, -10);
  assert.equal(mapScopedStatLine('10% less Critical Strike Chance with Bows while moving', 'n', bow), undefined);
});

test('martial weapon condition requires equipped weapon evidence even for spells', () => {
  const line = '12% increased [Spell] Damage while wielding a [MartialWeapon|Martial Weapon]';
  const spell = { skillId: 'spell', kind: 'spell' as const };
  assert.equal(mapScopedStatLine(line, 'n', spell), undefined);
  assert.deepEqual(mapScopedStatLine(line, 'n', { ...spell, martialWeapon: false }), []);
  assert.equal(mapScopedStatLine(line, 'n', { ...spell, martialWeapon: true })?.[0]?.stat, 'spellDamage');
  assert.deepEqual(mapScopedStatLine(line, 'n', { skillId: 'attack', kind: 'attack' }), []);
});

test('shield and dual wield clauses require the selected equipment state', () => {
  const shield = 'Attack Skills deal 12% increased Damage while holding a [Shield|Shield]';
  const attack = { skillId: 'hit', kind: 'attack' as const, holdingShield: true, dualWielding: false };
  assert.equal(mapScopedStatLine(shield, 'n', attack)?.[0]?.stat, 'attackDamage');
  assert.deepEqual(mapScopedStatLine(shield, 'n', { ...attack, holdingShield: false }), []);
  assert.equal(mapScopedStatLine(shield, 'n', { skillId: 'hit', kind: 'attack' }), undefined);
  assert.deepEqual(mapScopedStatLine(shield, 'n', { ...attack, kind: 'spell' }), []);
  assert.deepEqual(mapScopedStatLine('10% increased [Attack] Speed while [DualWield|Dual Wielding]', 'n', attack), []);
  assert.equal(mapScopedStatLine('10% increased [Accuracy] Rating while [DualWield|Dual Wielding]', 'n',
    { ...attack, dualWielding: true })?.[0]?.stat, 'accuracy');
  assert.equal(mapScopedStatLine('10% increased Attack Damage while moving', 'n', attack), undefined);
});

test('melee attack speed requires an established melee attack', () => {
  const line = '10% increased [Melee] [Attack] Speed';
  const attack = { skillId: 'strike', kind: 'attack' as const, melee: true };
  assert.equal(mapScopedStatLine(line, 'n', attack)?.[0]?.stat, 'attackSpeed');
  assert.deepEqual(mapScopedStatLine(line, 'n', { ...attack, melee: false }), []);
  assert.deepEqual(mapScopedStatLine(line, 'n', { ...attack, kind: 'spell' }), []);
  assert.equal(mapScopedStatLine(line, 'n', { skillId: 'strike', kind: 'attack' }), undefined);
});
