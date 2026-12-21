import assert from 'node:assert/strict';
import test from 'node:test';
import { deferredTreeMechanicDomains } from '../poe2/deferred-tree-mechanics.ts';

test('recognizes complete deferred tree mechanics with specific domains', () => {
  const cases = [
    ['[Bleeding] you inflict is [Aggravate|Aggravated]\nBase [Bleeding] Duration is 1 second\n50% more [BuffMagnitude|Magnitude] of [Bleeding] you inflict', ['ailment']],
    ['Cannot be [LightStun|Light Stunned]\n[Hit|Hits] taken while [Sprint|Sprinting] only cause 35% [HeavyStunPlayer|Heavy Stun] buildup\nMovement Speed bonus from [Sprint|Sprinting] is halved', ['stunThreshold', 'mitigation', 'movement']],
    ['30% more [Reservation] [Efficiency] of [Companion] Skills', ['reservation']],
    ['[Totem|Totems] reserve 75 [Spirit] each', ['reservation', 'minion']],
    ['[Bleeding] you inflict is [Aggravate|Aggravated]', ['ailment']],
    ['50% more [BuffMagnitude|Magnitude] of [Bleeding] you inflict', ['ailment']],
    ['Gain [Deflect|Deflection Rating] equal to 8% of [Evasion|Evasion Rating]', ['mitigation']],
    ['Cannot Recover Life other than from [LifeLeech|Leech]', ['recovery']],
    ['[Deflect|Deflected] [Hit|Hits] cannot inflict [Maim] on you', ['ailment']],
    ['5% of [Physical|Physical] Damage taken as [Fire|Fire] Damage', ['mitigation']],
    ['Double [Adaptation] Effect', ['mitigation']],
    ['[Sacrifice] 5% of maximum [EnergyShield|Energy Shield] when you Cast a [Spell]', ['offence', 'energyShield']],
    ['+1 maximum stacks of [PuppetMaster|Puppet Master]', ['offence']],
    ['[InevitableCriticalHits|Inevitable Critical Hits]', ['offence']],
    ['Take -150 Physical Damage from Hits while you have [Defiler]', ['mitigation']],
    ['Lose 1 [Defiler] when you take [Physical] Damage from a [Hit]', ['mitigation']],
    ['7% chance to Avoid Death from [Hit|Hits]', ['mitigation']],
    ['-5% to amount of [Hit|Damage] Prevented by [Deflect|Deflection]', ['mitigation']],
    ['20% increased [Deflect|Deflection Rating]', ['mitigation']],
    ['25% reduced [ArmourBreak|Armour Break] taken', ['mitigation']],
    ['Take 50% more Damage over Time if you haven\'t started taking Damage over Time in the past second', ['mitigation']],
    ['[StatConversion|Convert] 100% of maximum [EnergyShield|Energy Shield] to maximum Mana', ['energyShield', 'mana']],
    ['Gain immunity to an [ElementalAilments|Elemental Ailment] if you have more socketed Support Gems of one colour than any other:', ['ailment']],
    ['• Red: [Ignite]', ['ailment']],
    ["Bolts fired by [Crossbow|Crossbow] [Attack|Attacks] have 30% chance to not expend [Ammunition] if you've [Reload|Reloaded] [Recently]", ['offence']],
    ['Sorcery Ward\'s Barrier can also take [Physical] and [Chaos] Damage from [Hit|Hits]', ['mitigation']],
    ['You cannot Recover [EnergyShield|Energy Shield] to above [Armour]', ['recovery']],
    ['[ArmourBreak|Fully Broken Armour] you inflict also increases [Cold] and [Lightning] Damage Taken from [Hit|Hits]', ['offence']],
    ['Skills deal 20% increased Damage per [ConnectedGem|Connected] Red [SupportGem|Support Gem]', ['offence']],
    ['[Trap|Traps] [Trigger|Triggered] by breaking [Stealth] grant bonuses to the skills they [Trigger] based on order [Trigger|Triggered]:', ['offence']],
    ['•First [Trap]: 50% increased Damage', ['offence', 'ailment']],
    ['You have no Mana', ['mana']],
    ['Skill Mana Costs [StatConversion|Converted] to Life Costs', ['cost', 'life', 'mana']],
    ['Skills have 5% chance to not remove Elemental Infusions but still count as consuming them', ['offence']],
    ['Inherent [Rage] loss starts 1 second later', ['offence']],
    ['Skills which create Fissures have 10% increased Duration', ['duration']],
    ['Sealed Skills have 25% increased Seal gain frequency', ['offence']],
    ['Offering Skills have 20% increased Area of Effect', ['area']],
    ['Mark Skills have 25% increased Skill Effect Duration', ['duration']],
    ['Offering Skills have 15% increased Buff effect', ['offence', 'mitigation']],
    ['Traps have 5% Surpassing Chance to Rearm', ['offence']],
    ['Gain 1 Rage on Melee Hit while a Buried Blade is in your Presence', ['offence']],
    ['When you Consume a Charge, Trigger Elemental Surge to gain 1 Fire Surge', ['offence']],
    ['20% increased Damage for each type of Elemental Ailment on Enemy', ['offence']],
    ['Slam Skills have 8% increased Area of Effect', ['area']],
    ['+3 to maximum Rage while Shapeshifted', ['offence']],
    ['+1 to Shade Limit', ['minion']],
    ['Strikes deal Splash Damage', ['offence', 'area']],
    ['5% increased maximum Runic Ward', ['ward']],
  ] as const;
  for (const [line, domains] of cases) assert.deepEqual(deferredTreeMechanicDomains(line), domains, line);
});

test('does not consume unknown clauses or partial matches', () => {
  for (const line of [
    'Offering Skills have 20% increased Area of Effect while moving',
    '10% increased Damage',
    'Inherent Rage loss starts 1 second later while moving',
    'Skills have 5% chance to not remove Elemental Infusions',
    '50% increased Damage with Shield Skills',
    '10% increased Damage while moving',
    '10% less Elemental Damage taken while moving',
    '20% increased Cold Damage\n[Bleeding] you inflict is [Aggravate|Aggravated]',
    '10% increased Physical Damage\n30% reduced Sand Disk Travel Distance',
  ]) assert.equal(deferredTreeMechanicDomains(line), undefined, line);
});
