import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { mapScopedStatLine } from '../poe2/scoped-stat-lines.ts';
import { deferredPassiveFamily } from '../poe2/passive-stat-lines.ts';

test('real connected bow nodes apply only to the selected weapon attack', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const node = tree.nodes['8573'];
  assert.ok(node.links.includes('11526'));
  const context = { skillId: 'bow-hit', kind: 'attack' as const, weaponClass: 'Bow', weaponHands: 2 as const };
  assert.equal(mapScopedStatLine(node.stats[0], 'passive:8573:line:0', context)?.[0]?.value, 12);
  assert.deepEqual(mapScopedStatLine(node.stats[0], 'passive:8573:line:0', { ...context, weaponClass: 'Spear' }), []);
  assert.deepEqual(mapScopedStatLine(node.stats[0], 'passive:8573:line:0', { ...context, kind: 'spell' }), []);
  assert.equal(mapScopedStatLine(node.stats[0], 'passive:8573:line:0',
    { skillId: context.skillId, kind: context.kind, weaponHands: context.weaponHands }), undefined);
  const elemental = mapScopedStatLine(tree.nodes['8697'].stats[0], 'passive:8697:line:0', context);
  assert.equal(elemental?.[0]?.stat, 'elementalDamage');
  assert.equal(elemental?.[0]?.skillKind, 'attack');
});

test('spell critical bonus and attack area do not leak to other delivery types', () => {
  const spell = { skillId: 'spell', kind: 'spell' as const };
  assert.equal(mapScopedStatLine('15% increased [CriticalDamageBonus|Critical Spell Damage Bonus]', 'n', spell)?.[0]?.stat, 'critMultiplier');
  assert.deepEqual(mapScopedStatLine('15% increased Critical Spell Damage Bonus', 'n', { skillId: 'a', kind: 'attack' }), []);
  assert.deepEqual(mapScopedStatLine('10% increased Area Damage for Attacks', 'n', { skillId: 'a', kind: 'attack', attackArea: false }), []);
  assert.equal(mapScopedStatLine('10% increased Area Damage for Attacks', 'n', { skillId: 'a', kind: 'attack' }), undefined);
  assert.equal(mapScopedStatLine('10% increased Spell Area Damage', 'n', { ...spell, spellArea: true })?.[0]?.stat, 'spellDamage');
  assert.deepEqual(mapScopedStatLine('10% increased Spell Area Damage', 'n', { ...spell, spellArea: false }), []);
  assert.equal(mapScopedStatLine('10% increased Spell Area Damage', 'n', spell), undefined);
});

test('deferred source families require complete clauses', () => {
  assert.equal(deferredPassiveFamily('Gain [Deflect|Deflection Rating] equal to 20% of [Evasion|Evasion Rating]'), 'mitigation');
  assert.equal(deferredPassiveFamily('15% of [Armour|Armour] also applies to [ElementalDamage|Elemental Damage]'), 'mitigation');
  assert.equal(deferredPassiveFamily('[ArmourBreak|Break] 20% increased [Armour|Armour]'), 'armour-break');
  assert.equal(deferredPassiveFamily('Add 10% of maximum [EnergyShield|Energy Shield] to your [AilmentThreshold|Ailment Threshold]'), 'ailment');
  assert.equal(deferredPassiveFamily('20% increased Mana Regeneration Rate'), 'recovery');
  assert.equal(deferredPassiveFamily('[Minion|Minions] deal 15% increased Damage'), 'minion');
  assert.equal(deferredPassiveFamily('15% increased chance to [Shock]'), 'ailment');
  assert.equal(deferredPassiveFamily('15% increased Damage while you have a Minion'), undefined);
  assert.equal(deferredPassiveFamily('15% increased Damage'), undefined);
  assert.equal(deferredPassiveFamily('8% increased amount of Life [LifeLeech|Leeched]'), 'recovery');
  assert.equal(deferredPassiveFamily('12% increased amount of Mana [ManaLeech|Leeched]'), 'recovery');
  assert.equal(deferredPassiveFamily('Recover 5% of maximum Life on Kill'), 'recovery');
  assert.equal(deferredPassiveFamily('8% increased amount of Life Leeched if you have a Shield'), undefined);
});

test('weapon speed requires matching attack weapon', () => {
  const line = '10% increased [Attack] Speed with Bows';
  const context = { skillId: 'bow', kind: 'attack' as const, weaponClass: 'Bow' };
  assert.equal(mapScopedStatLine(line, 'n', context)?.[0]?.stat, 'attackSpeed');
  assert.deepEqual(mapScopedStatLine(line, 'n', { ...context, weaponClass: 'Spear' }), []);
  assert.equal(mapScopedStatLine(line, 'n', { skillId: context.skillId, kind: context.kind }), undefined);
  assert.equal(mapScopedStatLine('10% increased Attack Speed with Quarterstaves', 'n',
    { ...context, weaponClass: 'Warstaff' })?.[0]?.stat, 'attackSpeed');
  assert.equal(mapScopedStatLine('10% increased Attack Speed with One Handed Melee Weapons', 'n',
    { ...context, weaponHands: 1, meleeWeapon: true })?.[0]?.stat, 'attackSpeed');
  assert.equal(mapScopedStatLine('10% increased Damage with Swords', 'n',
    { ...context, weaponClass: 'Two Hand Sword' })?.[0]?.stat, 'damage');
});
