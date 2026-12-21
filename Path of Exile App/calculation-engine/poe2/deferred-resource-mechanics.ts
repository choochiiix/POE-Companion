import type { Poe2IssueDomain } from './model.ts';

export interface DeferredResourceMechanic {
  readonly family: 'charge' | 'rage' | 'duration' | 'movement' | 'area' | 'recovery' |
    'cost' | 'reservation' | 'skill-mechanic';
  readonly domains: readonly Poe2IssueDomain[];
}

// Exact normalized lines. A whole-line match preserves independent clauses.
// These effects concern separate resource, delivery, or utility mechanics.
const lines: readonly [DeferredResourceMechanic['family'], readonly Poe2IssueDomain[], readonly string[]][] = [
  ['charge', ['offence'], [
    '# to Maximum Endurance Charges', '# to Maximum Frenzy Charges', '# to Maximum Power Charges',
    'Skills have # percent chance to not remove Charges but still count as consuming them',
    'Quarterstaff Skills that consume Power Charges count as consuming an additional Power Charge',
    'Benefits from consuming Frenzy Charges for your Skills have # percent chance to be doubled',
    'Gain Power Charges instead of Frenzy Charges\nGain Frenzy Charges instead of Endurance Charges\nGain Endurance Charges instead of Power Charges',
    'Skills that have consumed a Frenzy Charge Gain # percent of Damage as Extra Cold Damage',
    'Spells which do not already consume Power Charges consume a Power Charge if able to deal # percent more Damage',
    'Gain an Endurance Charge when you Heavy Stun a Rare or Unique Enemy',
    'If you would gain a Charge, Allies in your Presence gain that Charge instead',
    'When you create a Shade consume all your Power Charges to create an additional Shade per Power Charge consumed',
  ]],
  ['rage', ['offence'], [
    'No Inherent loss of Rage', 'Regenerate # percent of your maximum Rage per second',
    'Increases and Reductions to Mana Regeneration Rate also apply to Rage Regeneration Rate',
    'Skills have # to Rage cost', '# percent faster start of inherent Rage loss',
    '# maximum Rage if you\'ve used a Skill that Requires Glory in the past # seconds',
    '# to Maximum Rage while wielding an Axe',
    '# percent chance that if you would gain Rage on Hit, you instead gain up to your maximum Rage',
    '# percent more Maximum Rage\nRegenerate # Rage per second per # Rage spent Recently\nNo Rage effect',
    '# percent increased Rage effect per Buried Blade in your Presence',
  ]],
  ['duration', ['duration'], [
    'Offering Skills have # percent increased Duration', 'Offering Skills have # percent reduced Duration',
    'Archon recovery period expires # percent slower',
    'Adaptations have a duration of # seconds',
    '# percent increased Duration of each Puppet Master stack',
    '# percent increased Electrocution Duration',
    '# seconds to current Energy Shield Recharge delay per Combo expended when using Skills',
  ]],
  ['movement', ['movement'], [
    '# percent increased Movement Speed if you have at least # Green Support Gems Socketed',
    '# percent increased Movement Speed if you have used a Mark Recently',
    '# percent increased Movement Speed while Dual Wielding',
    '# percent increased Movement Speed while you have Energy Shield',
    '# percent increased Movement Speed while you have an active Charm',
    '# percent increased Movement Speed if you have Pinned an Enemy Recently',
    '# percent increased Movement Speed if you have successfully Parried Recently',
    'Ignore all Armour Movement Penalties from Armour',
    '# metres to Dodge Roll distance while Surrounded',
    '# metres to Melee Strike Range with One Handed Weapons',
    '# metres to Melee Strike Range with Two Handed Weapons',
    '# metres to Melee Strike Range with Daggers',
    '# metres to Melee Strike Range if you have dealt a Projectile Attack Hit in the past eight seconds',
    'Enemies within # metres have # percent reduced Stealth detection range',
    'Unique Tamed Beasts have # percent increased movement speed',
  ]],
  ['area', ['area'], [
    'Echoed Spells have # percent increased Area of Effect',
    '# percent more Area of Effect of Ground Surfaces you create',
    'Sand Disks have # percent reduced Area of Effect',
    'Herald Skills have # percent increased Area of Effect',
    'Surrounded Area of Effect',
    '# percent increased Surrounded Area of Effect',
    'Fragment Skills have # percent increased Area of Effect per second of Detonation Time',
    'Sword Skills have # percent increased Area of Effect per Enemy killed Recently, up to a maximum of # percent',
  ]],
  ['recovery', ['recovery'], [
    '# percent increased Flask Life Recovery rate',
    'Life Flask Effects are not removed when Unreserved Life is Filled\nLife Flask Effects do not Queue',
    'Life Flasks also recover Mana\nMana Flasks also recover Life',
    'Remove a Curse on you when you use a Mana Flask',
    'When a Banner expires, recover # percent of the Glory required for that Banner',
    'Excess Life Recovery from Regeneration is applied to Energy Shield\nEnergy Shield does not Recharge',
    'Life Recharges instead of Energy Shield\n# percent less Life Recovery from Flasks',
    '# percent increased Life Recovery rate per # percent missing Unreserved Life',
    'Cannot use Charms\n# percent more Recovery from Flasks',
    '# percent chance for Charms you use to not consume Charges',
  ]],
  ['cost', ['cost'], [
    'Skill Mana Costs Converted to Life Costs',
    'Skills have a # percent chance to not consume Glory',
    'Skills can store up to double their maximum Glory',
    '# to maximum number of Elemental Infusions',
    '# to maximum Elemental Infusions',
    '# to maximum Lightning Infusions', '# to maximum Cold Infusions', '# to maximum Fire Infusions',
    'Gain a stack of Jade every second',
    'Generate # Glory when you kill an enemy',
    'Skills gain # Glory when you use a Boosted Skill',
    'Body Armour grants # percent increased Glory generation',
    'Banners gain # Glory per second',
    'Gain # Valour per # Glory consumed',
    '# percent chance for Trigger skills to refund half of Energy Spent',
    'Meta Skills gain # percent more Energy',
    'Invocated skills have # percent increased Maximum Energy',
    'Invocated Spell Spells have # percent chance to consume half as much Energy',
  ]],
  ['reservation', ['reservation'], [
    'Persistent Buffs have # percent less Reservation',
    '# percent increased Reservation Efficiency of non-Minion Skills',
    '# percent increased Reservation Efficiency of Skills per Idol in your Equipment',
    'Targets Cursed by you have at least # percent of Life Reserved',
  ]],
  ['skill-mechanic', ['offence'], [
    'Every # Slam Skill you use yourself is Ancestrally Boosted',
    'The next Fire Spell you cast yourself after using a Warcry is Ancestrally Boosted',
    'Your next Strike Skill is Vampirically Boosted after using a Life Flask',
    'Skills fire an additional Projectile',
    'Fragment Skills fire # additional Projectiles',
    'Grenade Skills Fire an additional Projectile',
    'Projectile Damage builds Pin',
    'Arrows Pierce an additional Target',
    'Successfully Parrying a Melee Hit grants # percent increased damage to your next Projectile Attack',
    'Successfully Parrying a Projectile Hit grants # percent increased Damage to your next Melee Attack',
    'Projectile Damage builds Pin',
    'Dagger Skills have # percent chance to double number of Projectiles fired',
    'Projectile Attacks have a # percent chance to fire two additional Projectiles while moving',
    'Increases and Reductions to Projectile Speed also apply to Damage with Bows',
  ]],
];

function normalize(text: string): string {
  return text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_, key, display) => display ?? key)
    .replace(/([+-]?\d+(?:\.\d+)?)%/g, (_, value: string) =>
      value.startsWith('-') ? '-# percent' : '# percent')
    .replace(/[+-]?\d+(?:\.\d+)?/g, value => value.startsWith('-') ? '-#' : '#')
    .trim().toLowerCase();
}

const byLine = new Map(lines.flatMap(([family, domains, texts]) =>
  texts.map(text => [normalize(text), { family, domains }] as const)));

export function deferredResourceMechanic(text: string): DeferredResourceMechanic | undefined {
  return byLine.get(normalize(text));
}
