import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { mapOrdinaryPassiveStatLine as map, deferredPassiveFamily, conditionalDefenceDomains, conditionalOffenceDomains, routingPassiveDomains } from '../poe2/passive-stat-lines.ts';

const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));

test('enemy type and recent combat conditions retain material offence dependencies', () => {
  for (const id of ['6266', '12799', '20008', '5257', '5703']) {
    assert.ok(tree.nodes[id].stats.some((line: string) => {
      const domains = conditionalOffenceDomains(line);
      return domains?.includes('offence');
    }), id);
  }
  assert.equal(conditionalOffenceDomains('20% increased Damage against Demons while moving'), undefined);
});

test('real double-accuracy keystone retains both multiplicative operations', () => {
  const line = tree.nodes['44017'].stats[0];
  assert.deepEqual(map(line, 'keystone')?.map(m => [m.stat, m.kind, m.value]), [
    ['accuracy', 'MORE', 100], ['critChance', 'MORE', -100],
  ]);
  assert.equal(map(line + '\n10% increased Damage', 'keystone'), undefined);
});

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
  assert.equal(deferredPassiveFamily('10% increased Damage while Shapeshifted'), 'conditional-offence');
  assert.equal(deferredPassiveFamily('Damage Penetrates 10% Fire Resistance'), 'penetration');
  assert.equal(deferredPassiveFamily('Damage Penetrates 10% Fire Resistance while moving'), undefined);
  assert.equal(deferredPassiveFamily('12% increased Armour Break Duration'), 'duration');
  assert.equal(deferredPassiveFamily('5% of Physical Damage taken Recouped as Life'), 'recovery');
  assert.equal(deferredPassiveFamily('10% increased Mana Regeneration Rate while stationary'), 'recovery');
  assert.equal(deferredPassiveFamily('10% increased Mana Regeneration Rate while stationary and on Low Life'), undefined);
  assert.equal(deferredPassiveFamily('10% reduced Movement Speed Penalty from using Fire Skills while moving'), 'movement');
});

test('conditional hit modifiers remain material and unknown conditions stay unresolved', () => {
  assert.equal(deferredPassiveFamily("15% increased Spell Damage if you've dealt a [Critical|Critical Hit] Recently"), 'conditional-offence');
  assert.equal(deferredPassiveFamily('12% increased Damage while [Shapeshift|Shapeshifted]'), 'conditional-offence');
  assert.equal(deferredPassiveFamily('12% increased Attack Damage against [Bleeding] Enemies'), 'conditional-offence');
  assert.equal(deferredPassiveFamily('12% increased Damage while your Companion is in your Presence and moving'), undefined);
});

test('conditional defence exposes only the affected domains', () => {
  assert.deepEqual(conditionalDefenceDomains('10% increased Armour, Evasion and Energy Shield while your Companion is in your Presence'),
    ['armour', 'evasion', 'energyShield']);
  assert.deepEqual(conditionalDefenceDomains("15% increased Accuracy Rating if you've consumed a Frenzy Charge in the past 8 seconds"), ['accuracy']);
  assert.equal(conditionalDefenceDomains('10% increased Damage while Surrounded'), undefined);
  assert.equal(conditionalDefenceDomains('10% increased Armour while Surrounded and moving'), undefined);
});

test('life-state conditions remain material and ailment effects stay separate', () => {
  assert.deepEqual(conditionalDefenceDomains('10% increased Evasion Rating when on Full Life'), ['evasion']);
  assert.deepEqual(conditionalOffenceDomains('12% increased Cast Speed when on Low Life'), ['offence']);
  assert.equal(conditionalDefenceDomains('10% increased Evasion Rating when on Full Life and moving'), undefined);
  assert.equal(deferredPassiveFamily('8% reduced Magnitude of Ignite on you'), 'ailment');
  assert.equal(deferredPassiveFamily('8% reduced Magnitude of Ignite on you while moving'), undefined);
});

test('enemy and charge clauses retain their distinct dependencies', () => {
  assert.deepEqual(conditionalOffenceDomains('10% increased Critical Damage Bonus against Enemies that are on Low Life'), ['offence']);
  assert.deepEqual(conditionalOffenceDomains('10% increased Damage with Hits against Enemies affected by Ailments'), ['offence']);
  assert.equal(conditionalOffenceDomains('10% increased Damage against Enemies that are on Low Life and moving'), undefined);
  assert.equal(deferredPassiveFamily('Enemies Blinded by you have 10% reduced Critical Hit Chance'), 'mitigation');
  assert.equal(deferredPassiveFamily('Enemies Frozen by you have -10% to Cold Resistance'), 'penetration');
  assert.equal(deferredPassiveFamily('20% chance when you gain a Power Charge to gain an additional Power Charge'), 'charge');
  assert.equal(deferredPassiveFamily('10% increased Magnitude of Daze'), 'ailment');
  assert.equal(deferredPassiveFamily('10% increased Cost Efficiency of Attacks'), 'cost');
  assert.equal(deferredPassiveFamily('10% increased Cost Efficiency of Attacks while moving'), undefined);
});

test('delivery and actor conditions remain material or independently deferred', () => {
  for (const line of [
    '15% increased Damage if you have used a skill from [ReadyStance|Ready Stance] Recently',
    '4% increased Attack Speed while a Rare or Unique Enemy is in your Presence',
    '8% increased Attack Damage while you have an Ally in your Presence',
    '50% increased Damage against Immobilised Enemies while Shapeshifted',
    "15% increased Melee Damage if you've dealt a Projectile Attack Hit in the past eight seconds",
    '10% increased Melee Damage against Immobilised Enemies',
  ]) assert.deepEqual(conditionalOffenceDomains(line), ['offence'], line);
  assert.equal(deferredPassiveFamily('6% chance for Spell Skills to fire 2 additional Projectiles'), 'projectile');
  assert.equal(deferredPassiveFamily('Projectiles have 10% chance to Chain an additional time from terrain'), 'projectile');
  assert.equal(deferredPassiveFamily('10% increased Stun Threshold while Channelling'), 'stun');
  assert.equal(deferredPassiveFamily('5% of Damage from Hits is taken from your nearest Totem\'s Life before you'), 'routing');
  assert.equal(deferredPassiveFamily('6% chance for Spell Skills to fire 2 additional Projectiles while moving'), undefined);
});

test('secondary mechanics preserve complete source clauses', () => {
  assert.equal(deferredPassiveFamily('10% chance to build an additional Combo on Hit'), 'skill-mechanic');
  assert.equal(deferredPassiveFamily('Critical Hits Break 10% increased Armour'), 'armour-break');
  assert.equal(deferredPassiveFamily('Add 10% of maximum Energy Shield to your Freeze Threshold'), 'ailment');
  assert.equal(deferredPassiveFamily('Damage Penetrates 10% of Enemy Elemental Resistances while Shapeshifted'), 'penetration');
  assert.equal(deferredPassiveFamily('Banner Skills have 10% increased Aura Magnitudes'), 'skill-mechanic');
  assert.deepEqual(conditionalOffenceDomains('10% increased Spell Damage with Spells that cost Life'), ['offence']);
  assert.equal(deferredPassiveFamily('10% chance to build an additional Combo on Hit while moving'), undefined);
});

test('secondary actor, timing and mitigation effects keep separate domains', () => {
  assert.equal(deferredPassiveFamily('10% faster [Curse] Activation'), 'duration');
  assert.equal(deferredPassiveFamily('Allies in your Presence Regenerate 5% of your Maximum Life per second'), 'minion');
  assert.equal(deferredPassiveFamily('10% increased Mana Regeneration Rate while not on Low Mana'), 'recovery');
  assert.equal(deferredPassiveFamily('+5% to maximum Block chance'), 'mitigation');
  assert.equal(deferredPassiveFamily('10% increased effect of Intimidate'), 'skill-mechanic');
  assert.deepEqual(conditionalOffenceDomains("10% increased Fire Damage if you've consumed an Endurance Charge in the past 8 seconds"), ['offence']);
  assert.deepEqual(conditionalOffenceDomains('10% increased Spell Damage while on Full Energy Shield'), ['offence']);
  assert.equal(deferredPassiveFamily('10% faster Curse Activation while moving'), undefined);
});

test('conditional pools and resource routing expose material domains', () => {
  assert.deepEqual(map('Gain Accuracy Rating equal to your [Intelligence]', 'n'), [{
    id: 'n', stat: 'accuracy', kind: 'BASE', value: 1, perAttribute: { attribute: 'intelligence', divisor: 1 },
  }]);
  assert.deepEqual(conditionalDefenceDomains('+5% to [MaximumResistances|Maximum Fire Resistance] if you have at least 3 Red Support Gems Socketed'), ['fireResistance']);
  assert.deepEqual(conditionalDefenceDomains('10% increased Strength if you have consumed a Power Charge Recently'), ['strength']);
  assert.deepEqual(conditionalDefenceDomains('10% increased maximum Energy Shield if you\'ve consumed a Power Charge Recently'), ['energyShield']);
  assert.deepEqual(conditionalDefenceDomains('+5% to Chaos Resistance while you have a Totem'), ['chaosResistance']);
  assert.deepEqual(routingPassiveDomains('20% of Maximum Life Converted to Energy Shield'), ['life', 'energyShield']);
  assert.deepEqual(routingPassiveDomains('10% of Damage taken bypasses Energy Shield'), ['mitigation']);
  assert.deepEqual(routingPassiveDomains("10% of Damage from Hits is taken from your Damageable Companion's Life before you"), ['mitigation']);
  assert.equal(routingPassiveDomains('20% of Maximum Life Converted to Energy Shield while moving'), undefined);
});

test('channelling skill speed requires selected skill evidence', () => {
  const line = '3% increased [SkillSpeed|Skill Speed] with [Channelling] Skills';
  assert.equal(map(line, 'n'), undefined);
  assert.deepEqual(map(line, 'n', { skillId: 'a', skillKind: 'attack', channel: false }), []);
  assert.deepEqual(map(line, 'n', { skillId: 's', skillKind: 'spell', channel: true }), [{
    id: 'n', stat: 'castSpeed', kind: 'INC', value: 3, scope: 'global', skillId: 's', skillKind: 'spell',
  }]);
  assert.equal(map('15% increased Attack Damage while moving', 'n', { movementState: 'moving' })?.[0]?.stat, 'attackDamage');
  assert.equal(map('Attack Skills deal 15% increased Damage while moving', 'n', { movementState: 'moving' })?.[0]?.stat, 'attackDamage');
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
