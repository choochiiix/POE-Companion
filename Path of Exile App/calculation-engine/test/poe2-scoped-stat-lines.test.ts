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

test('scoped movement and equipment conditions require established state', () => {
  const attack = { skillId: 'strike', kind: 'attack' as const, melee: true, movementState: 'moving' as const };
  assert.equal(mapScopedStatLine('10% increased Melee Damage while moving', 'n', attack)?.[0]?.stat, 'damage');
  assert.deepEqual(mapScopedStatLine('10% increased Melee Damage while stationary', 'n', attack), []);
  assert.equal(mapScopedStatLine('10% increased Armour while holding a Shield', 'n',
    { ...attack, holdingShield: true })?.[0]?.stat, 'armour');
  assert.deepEqual(mapScopedStatLine('10% increased Armour while holding a Shield', 'n',
    { ...attack, holdingShield: false }), []);
  assert.equal(mapScopedStatLine('10% increased Armour while holding a Shield', 'n', attack), undefined);
  assert.equal(mapScopedStatLine('10% increased Damage while holding a Shield and moving', 'n', attack), undefined);
});

test('herald damage requires selected herald source identity', () => {
  const line = '[Herald] Skills deal 20% increased Damage';
  const skill = { skillId: 'herald', kind: 'spell' as const };
  assert.equal(mapScopedStatLine(line, 'n', skill), undefined);
  assert.deepEqual(mapScopedStatLine(line, 'n', { ...skill, herald: false }), []);
  assert.equal(mapScopedStatLine(line, 'n', { ...skill, herald: true })?.[0]?.skillId, 'herald');
});

test('fragment skill damage uses the selected source type', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const line = Object.values(tree.nodes as Record<string, { stats?: string[] }>)
    .flatMap(node => node.stats ?? []).find(stat => /Fragment.*Skills deal/i.test(stat));
  assert.ok(line);
  const skill = { skillId: 'fragment', kind: 'attack' as const };
  assert.equal(mapScopedStatLine(line, 'n', skill), undefined);
  assert.deepEqual(mapScopedStatLine(line, 'n', { ...skill, skillTypes: ['Attack'] }), []);
  assert.equal(mapScopedStatLine(line, 'n', { ...skill, skillTypes: ['Attack', 'Fragment'] })?.[0]?.value, 10);
  assert.equal(mapScopedStatLine('10% increased Damage with Fragment Skills', 'n',
    { ...skill, skillTypes: ['Fragment'] })?.[0]?.value, 10);
});

test('melee weapon modifiers are inapplicable to spells without weapon evidence', () => {
  assert.deepEqual(mapScopedStatLine('10% increased Attack Speed with Melee Weapons', 'n',
    { skillId: 'spell', kind: 'spell' }), []);
});

test('distance-gated hit modifiers require delivery and explicit distance', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const lines = Object.values(tree.nodes as Record<string, { stats?: string[] }>).flatMap(node => node.stats ?? []);
  const projectile = lines.find(line => /deal 15% increased Damage with Hits against Enemies further than 6m/i.test(line));
  const melee = lines.find(line => /15% increased \[Melee\] Damage with \[Hit\|Hits\] on targets within 2 metres/i.test(line));
  assert.ok(projectile);
  assert.ok(melee);
  const skill = { skillId: 'shot', kind: 'attack' as const, projectile: true };
  assert.equal(mapScopedStatLine(projectile, 'n', skill), undefined);
  assert.deepEqual(mapScopedStatLine(projectile, 'n', { ...skill, enemyDistanceMeters: 6 }), []);
  assert.equal(mapScopedStatLine(projectile, 'n', { ...skill, enemyDistanceMeters: 6.1 })?.[0]?.value, 15);
  assert.deepEqual(mapScopedStatLine(projectile, 'n', { ...skill, projectile: false }), []);
  assert.equal(mapScopedStatLine(melee, 'n', { ...skill, melee: true, enemyDistanceMeters: 2 })?.[0]?.value, 15);
  assert.deepEqual(mapScopedStatLine(melee, 'n', { ...skill, melee: true, enemyDistanceMeters: 2.1 }), []);
  assert.equal(mapScopedStatLine(melee, 'n', { ...skill, melee: true, enemyDistanceMeters: NaN }), undefined);
  const critical = '[Projectile|Projectiles] have 25% increased [CriticalDamageBonus|Critical Damage Bonus] against Enemies further than 6m';
  assert.equal(mapScopedStatLine(critical, 'n', { ...skill, enemyDistanceMeters: 7 })?.[0]?.stat, 'critMultiplier');
  assert.deepEqual(mapScopedStatLine(critical, 'n', { ...skill, enemyDistanceMeters: 6 }), []);
  assert.equal(mapScopedStatLine(critical, 'n', skill), undefined);
  const close = '[Projectile|Projectiles] deal 15% increased Damage with Hits against Enemies within 2m';
  const closeCritical = '[Projectile|Projectiles] have 50% increased [Critical Damage Bonus] against Enemies within 2m';
  assert.equal(mapScopedStatLine(close, 'n', { ...skill, enemyDistanceMeters: 2 })?.[0]?.value, 15);
  assert.deepEqual(mapScopedStatLine(close, 'n', { ...skill, enemyDistanceMeters: 2.1 }), []);
  assert.equal(mapScopedStatLine(closeCritical, 'n', { ...skill, enemyDistanceMeters: 1 })?.[0]?.stat, 'critMultiplier');
  assert.equal(mapScopedStatLine(closeCritical, 'n', skill), undefined);
});

test('accuracy equal to intelligence uses flat attribute scaling', () => {
  assert.deepEqual(mapScopedStatLine('Gain [Accuracy|Accuracy Rating] equal to your [Intelligence]', 'n', undefined), [{
    id: 'n', stat: 'accuracy', kind: 'BASE', value: 1,
    perAttribute: { attribute: 'intelligence', divisor: 1 },
  }]);
  assert.equal(mapScopedStatLine('Gain Accuracy Rating equal to your Intelligence while moving', 'n', undefined), undefined);
});
