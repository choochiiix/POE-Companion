import assert from 'node:assert/strict';
import test from 'node:test';
import { deferredActorMechanicDomains } from '../poe2/deferred-actor-mechanics.ts';

test('actor clauses preserve recipient and material enemy effects', () => {
  assert.deepEqual(deferredActorMechanicDomains("[Companion|Companions] gain added [Attack] damage equal to 60% of your main hand Weapon's damage"), ['minion']);
  assert.deepEqual(deferredActorMechanicDomains('Enemies you [Curse] have -3% to Chaos Resistance'), ['offence']);
  assert.deepEqual(deferredActorMechanicDomains('Enemies you [Mark] have 10% reduced Accuracy Rating'), ['mitigation']);
  assert.deepEqual(deferredActorMechanicDomains('Minions Regenerate 2% of maximum Life per second'), ['minion', 'recovery']);
  assert.deepEqual(deferredActorMechanicDomains('Targets can be affected by two of your [Shock]s at the same time'), ['ailment']);
});

test('unknown siblings and similar player effects remain unresolved', () => {
  assert.equal(deferredActorMechanicDomains('You gain 20% increased Damage'), undefined);
  assert.equal(deferredActorMechanicDomains('Enemies you Mark take 10% increased Damage and you gain Life'), undefined);
  assert.equal(deferredActorMechanicDomains('Companions gain your Strength and you gain damage'), undefined);
});

test('conditional enemy and projectile effects retain material dependencies', () => {
  assert.deepEqual(deferredActorMechanicDomains('Projectiles deal 15% increased Damage with Hits against Enemies further than 6m'), ['offence', 'projectile']);
  assert.deepEqual(deferredActorMechanicDomains('Hits ignore non-negative Elemental Resistances of Frozen Enemies'), ['offence']);
  assert.deepEqual(deferredActorMechanicDomains('Enemies standing on Chilled Ground take 10% increased Fire Damage'), ['offence']);
  assert.deepEqual(deferredActorMechanicDomains('Targets Cursed by you have 20% reduced Life Regeneration Rate'), ['recovery']);
  assert.deepEqual(deferredActorMechanicDomains('Enemy Critical Hit Chance against you is Unlucky'), ['mitigation']);
  assert.equal(deferredActorMechanicDomains('Projectiles deal 15% increased Damage with Hits against Enemies further than 6m and you gain Life'), undefined);
});

test('conditional player stats retain their own metric dependencies', () => {
  assert.deepEqual(deferredActorMechanicDomains('30% increased Armour while Ignited'), ['armour']);
  assert.deepEqual(deferredActorMechanicDomains('10% more Armour from Equipped Boots while you have a Totem'), ['armour']);
  assert.deepEqual(deferredActorMechanicDomains('20% increased Damage with Hits against Frozen Enemies'), ['offence']);
  assert.deepEqual(deferredActorMechanicDomains('Immune to Poison'), ['ailment']);
  assert.deepEqual(deferredActorMechanicDomains('Your Hits cannot be Evaded by Heavy Stunned Enemies'), ['accuracy']);
});

test('minion-only source clauses remain scoped to the minion', () => {
  for (const line of [
    '[Minion|Minions] have 25% increased [CooldownRecovery|Cooldown Recovery Rate] for [Command] Skills',
    '[Minion|Minions] have 5% increased [Attack] and Cast Speed',
    '[Minion|Minions] have +3% to [MaximumResistances|Maximum Cold Resistances]',
    '[Minion|Minions] have 12% additional [Physical] Damage Reduction',
    '[Minion|Minions] have 25% increased [Evasion] Rating',
    '[Minion|Minions] gain 20% increased Movement Speed if they have dealt a [Critical|Critical Hit] [Recently]',
    '[Minion|Minions] have 10% chance to inflict [Withered] on [Hit]',
  ]) assert.deepEqual(deferredActorMechanicDomains(line), ['minion'], line);
  assert.equal(deferredActorMechanicDomains('Minions and you have 25% increased Evasion Rating'), undefined);
});

test('granted buffs and enemy mechanics preserve dependent metrics', () => {
  assert.deepEqual(deferredActorMechanicDomains('You have Arcane Surge'), ['offence', 'recovery']);
  assert.deepEqual(deferredActorMechanicDomains('Archon Buffs also grant 10% to all Elemental Resistances'), ['resistance']);
  assert.deepEqual(deferredActorMechanicDomains('Exposure you inflict lowers Resistances by an additional 5%'), ['offence']);
  assert.deepEqual(deferredActorMechanicDomains('Withered you inflict also increases Chaos Hit Damage Taken'), ['offence']);
  assert.deepEqual(deferredActorMechanicDomains('Enemies have an Accuracy Penalty against you based on Distance'), ['mitigation']);
  assert.equal(deferredActorMechanicDomains('You have Arcane Surge and gain Life'), undefined);
});

test('conditional delivery, recovery and resistance remain scoped', () => {
  assert.deepEqual(deferredActorMechanicDomains('Banners also grant 10% to all Elemental Resistances for affected targets'), ['resistance']);
  assert.deepEqual(deferredActorMechanicDomains('Gain 15% of Cold Damage as Extra Fire Damage against Frozen targets'), ['offence']);
  assert.deepEqual(deferredActorMechanicDomains('Regenerate 2% of maximum Life per second while on Low Life'), ['recovery']);
  assert.deepEqual(deferredActorMechanicDomains('Hit damage is taken from Mana before Life if your current Mana is higher than your current Life'), ['mitigation']);
  assert.equal(deferredActorMechanicDomains('Body Armour grants regenerate 2% of maximum Life per second and 10% increased Damage'), undefined);
});

test('special enemy and charge mechanics retain dependencies', () => {
  assert.deepEqual(deferredActorMechanicDomains('Pinned enemies cannot perform actions'), ['mitigation']);
  assert.deepEqual(deferredActorMechanicDomains('Culling Strike against Beasts while your Companion is in your Presence'), ['offence']);
  assert.deepEqual(deferredActorMechanicDomains('If you would gain a Charge, Allies in your Presence gain that Charge instead'), ['offence', 'utility']);
  assert.deepEqual(deferredActorMechanicDomains('Sacrifice 10% of maximum Energy Shield when you Cast a Spell'), ['mitigation']);
  assert.equal(deferredActorMechanicDomains('Pinned enemies cannot perform actions and you gain Life'), undefined);
});
