import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { mapOrdinaryPassiveStatLine as map, deferredPassiveFamily } from '../poe2/passive-stat-lines.ts';

const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));

test('ordinary connected tree nodes retain all components and signed operations', () => {
  const elemental = tree.nodes['3823'];
  assert.ok(elemental.links.length);
  assert.deepEqual(map(elemental.stats[0], 'passive:3823:line:0')?.map(m => [m.stat, m.kind, m.value]),
    [['fireResistance', 'BASE', 3], ['coldResistance', 'BASE', 3], ['lightningResistance', 'BASE', 3]]);
  assert.deepEqual(map(elemental.stats[1], 'passive:3823:line:1')?.map(m => [m.stat, m.kind, m.value]),
    [['elementalDamage', 'INC', 20]]);
  const attributes = tree.nodes['1442'];
  assert.deepEqual(map(attributes.stats[0], 'passive:1442:line:0')?.map(m => m.stat),
    ['strength', 'dexterity', 'intelligence']);
  assert.equal(map('4% reduced maximum Life', 'n')?.[0]?.value, -4);
  assert.equal(map('15% more Maximum Life', 'n')?.[0]?.kind, 'MORE');
});

test('ordinary parser rejects incomplete context and unrelated actors', () => {
  assert.equal(map('10% increased Damage while you have a Minion', 'n'), undefined);
  assert.equal(map('10% increased Accuracy Rating with Bows', 'n'), undefined);
  assert.equal(map('+5 to any Attribute', 'n'), undefined);
  assert.equal(map('Minions deal 10% increased Damage', 'n'), undefined);
  assert.equal(map('+5 to all Attributes', 'n')?.length, 3);
  assert.equal(map('+5 to maximum Energy Shield', 'n')?.[0]?.stat, 'energyShield');
});

test('independent defensive and ailment clauses retain complete boundaries', () => {
  assert.equal(deferredPassiveFamily('10% increased Block chance'), 'mitigation');
  assert.equal(deferredPassiveFamily('12% increased Stun Threshold'), 'stun');
  assert.equal(deferredPassiveFamily('10% increased Freeze Buildup'), 'ailment');
  assert.equal(deferredPassiveFamily('10% increased Block chance while moving'), undefined);
  assert.equal(deferredPassiveFamily('12% increased Cooldown Recovery Rate'), 'duration');
  assert.equal(deferredPassiveFamily('10% increased Movement Speed Penalty from using Skills while moving'), 'movement');
  assert.equal(deferredPassiveFamily('Spell Skills have 10% increased Area of Effect'), 'area');
  assert.equal(deferredPassiveFamily('10% increased Damage while Shapeshifted'), undefined);
  assert.equal(deferredPassiveFamily('Damage Penetrates 10% Fire Resistance'), undefined);
  assert.equal(deferredPassiveFamily('12% increased Armour Break Duration'), 'duration');
  assert.equal(deferredPassiveFamily('5% of Physical Damage taken Recouped as Life'), 'recovery');
  assert.equal(deferredPassiveFamily('10% increased Mana Regeneration Rate while stationary'), 'recovery');
  assert.equal(deferredPassiveFamily('10% increased Mana Regeneration Rate while stationary and on Low Life'), undefined);
  assert.equal(deferredPassiveFamily('10% reduced Movement Speed Penalty from using Fire Skills while moving'), 'movement');
});

test('equipped shield rating increases retain their item class', () => {
  const mapped = map('20% increased Armour, Evasion and Energy Shield from Equipped Shield', 'shield');
  assert.deepEqual(mapped?.map(m => [m.stat, m.equippedDefenceClass, m.value]),
    [['armour', 'Shield', 20], ['evasion', 'Shield', 20], ['energyShield', 'Shield', 20]]);
  assert.equal(map('20% increased Armour while your Companion is in your Presence', 'n'), undefined);
});

test('movement conditions require explicit state and preserve ordinary stat scope', () => {
  const line = '10% increased Attack Damage while moving';
  assert.equal(map(line, 'n'), undefined);
  assert.equal(map(line, 'n', { movementState: 'moving' })?.[0]?.stat, 'attackDamage');
  assert.deepEqual(map(line, 'n', { movementState: 'stationary' }), []);
  assert.equal(map('8% increased Armour while stationary', 'a', { movementState: 'stationary' })?.[0]?.value, 8);
  assert.equal(map('10% increased Damage while on Low Life while moving', 'n', { movementState: 'moving' }), undefined);
  assert.equal(map('10% increased Mana Regeneration Rate while moving', 'n', { movementState: 'moving' }), undefined);
});

test('equipped shield and focus passive lines retain their item-local scope', () => {
  const shield = map(tree.nodes['1214'].stats.find((line: string) => line.includes('from Equipped [Shield]')), 'shield')!;
  assert.deepEqual(shield.map(m => [m.stat, m.value, m.equippedDefenceClass]), [
    ['armour', 15, 'Shield'], ['evasion', 15, 'Shield'], ['energyShield', 15, 'Shield'],
  ]);
  const focus = map(tree.nodes['10881'].stats.find((line: string) => line.includes('from Equipped [Focus]')), 'focus')!;
  assert.deepEqual(focus.map(m => [m.stat, m.value, m.equippedDefenceClass]), [['energyShield', 40, 'Focus']]);
  assert.equal(map('15% more Armour from Equipped Shield', 'unsupported'), undefined);
});
