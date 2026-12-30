import type { UniqueNote } from './note-types.ts';

export const middleNotes: Record<string, UniqueNote> = {
  Greentusk: {
    url: 'https://poe2db.tw/us/Greentusk',
    weapon: 'One Hand Sword',
    lines: [
      'In the main hand, hits count as consuming Parried, while hits do not remove the Parried debuff.',
      'When held in the off hand, Engage applies Parried on hit.',
      'Grants Parry and extends the Parried debuff duration.',
    ],
  },
  'Shattered Moon': {
    url: 'https://poe2db.tw/us/Shattered_Moon',
    grants: ["Arohongui's Bloodmoon", 'Bloodmoon Crystals'],
    lines: [
      'Hitting a target that is both Bleeding and Frozen triggers Blood Moon Crystals.',
      'Cold damage contributes to Bleeding magnitude, and freezing targets aggravates their Bleeding.',
      'Spell critical hits can inflict Bleeding. This chance varies by roll.',
    ],
  },
  Ashcaller: {
    url: 'https://poe2db.tw/us/Ashcaller',
    lines: [
      'After gaining a Fire Infusion, the next few Fire Spells are Ancestrally Boosted.',
      "Ancestral Boost has increased effect per summoned Spirit of Ngamahu. The roll values vary.",
      'Gain a portion of damage as extra Fire damage and more Spell Fire damage.',
    ],
  },
  Windripper: {
    url: 'https://poe2db.tw/us/Windripper',
    grants: ['Perfect Squall'],
    lines: [
      'Grants Perfect Squall and increases maximum Quality.',
      'Adds extra Lightning and Cold damage based on damage dealt. Both rolls vary.',
      'Projectile Range is reduced.',
    ],
  },
  'The Flame of Hope': {
    url: 'https://poe2db.tw/us/The_Flame_of_Hope',
    grants: ['Blazing Vortex'],
    lines: [
      'Grants Blazing Vortex and allows targets to have another Poison from you at the same time.',
      'Ignites inflicted with this weapon spread to nearby enemies that remain within the spread radius for its delay.',
      'Ignites you inflict deal damage faster. This value varies by roll.',
    ],
  },
  "Winter's Bite": {
    url: 'https://poe2db.tw/us/Winters_Bite',
    lines: [
      'Hits with this weapon Impale Frozen enemies repeatedly, and Cold damage counts toward Impale magnitude.',
      'Opening Blows Freeze targets, at most once per enemy.',
      'Has no Physical damage and deals Cold damage instead.',
    ],
  },
  "Viper's Pledge": {
    url: 'https://poe2db.tw/us/Vipers_Pledge',
    grants: ['Blood Sacrifice'],
    lines: [
      'Ambushing hits with this weapon inflict Corrupted Blood based on damage dealt. The portion varies by roll.',
      'Projectiles from Dagger skills can chain from any number of Bleeding targets.',
      'Hits can inflict Bleeding, and recently removing Corrupted Blood with hits grants Life regeneration.',
    ],
  },
  'The Thaumic Draw': {
    url: 'https://poe2db.tw/us/The_Thaumic_Draw',
    grants: ['Archmage', 'Mana Tempest'],
    lines: [
      'Can only be equipped while wielding a Bow. Grants Archmage and Mana Tempest.',
      'Benefits granted by Archmage and Mana Tempest also apply to Attacks.',
      'Mana Leech can recover from Lightning damage as well as Physical damage.',
    ],
  },
  Abyssus: {
    url: 'https://poe2db.tw/us/Abyssus',
    lines: [
      'Every Rage grants added Physical damage to Melee Attacks and increased Physical damage taken.',
      'Every Rage also grants Life gained per enemy killed.',
      'Its added damage per Rage varies by roll.',
    ],
  },
  'The Wanderer': {
    url: 'https://poe2db.tw/us/The_Wanderer',
    lines: [
      'Ignores Movement penalties from Armour.',
      'Grants the Wayfarer Keystone and increased Experience gain, reduced as your player level rises.',
      'Item Rarity cannot be increased.',
    ],
  },
  'Ancestral Arbalest': {
    url: 'https://poe2db.tw/us/Ancestral_Arbalest',
    lines: [
      'Bolts Pierce an additional target and Totem Skills have increased Reservation Efficiency.',
      'Hits with this weapon gain added Physical damage based on your Spirit. The added damage roll varies.',
      'Totems have increased Life.',
    ],
  },
  "Daresso's Defiance": {
    url: 'https://poe2db.tw/Daressos_Defiance',
    lines: [
      "Gain Daresso's Dance when you consume a Frenzy Charge. Lose a stack when you take damage from a Hit.",
      'Being hit by an enemy generates Glory.',
      'Armour also applies to Elemental Damage based on the Chance to Deflect the hit.',
    ],
  },
  'Graveturn Bell': {
    url: 'https://mobalytics.gg/poe-2/database/weapons/graveturn-bell',
    baseType: 'Torture Wand',
    grants: ['Chaos Bolt'],
    lines: ['The Torture Wand base grants Chaos Bolt.'],
  },
  'The Honoured Dead': {
    url: 'https://poe2db.tw/us/The_Honoured_Dead',
    lines: [
      'Targets you Fully Armour Break count as being on Full Life.',
      'Critical Hits Break Armour. The amount varies by roll.',
    ],
  },
  'Seven-League Step': {
    url: 'https://poe2db.tw/Seven-League_Step',
    lines: [
      'Provides increased Movement Speed.',
    ],
  },
  'Stalwart Ode': {
    url: 'https://poe2db.tw/us/Stalwart_Ode',
    lines: [
      'Inflicting Parried grants a Magic Barrier.',
      'While you have a Magic Barrier, a portion of damage from Deflected Hits is prevented. The value varies by roll.',
      'Grants Parry.',
    ],
  },
  'The Leviathan': {
    url: 'https://poe2db.tw/The_Leviathan',
    lines: [
      'Gain a Leviathan Scale over time and gain more when you consume an Endurance Charge.',
      'You have no Lightning Resistance.',
      'Provides Spirit and Fire and Cold Resistances. The resistance roll varies.',
    ],
  },
  'The Watcher in the Dark': {
    url: 'https://poe2db.tw/The_Watcher_in_the_Dark',
    grants: ['Lightless Stalker'],
    lines: [
      'Grants Lightless Stalker and adds Spirit.',
      'Minions deal increased damage and explode on death, dealing Physical damage based on their maximum Life.',
      'Grants levels to Minion Skills. The Spirit and Minion damage rolls vary.',
    ],
  },
  "Death's Hand": {
    url: 'https://poe2db.tw/Deaths_Hand',
    grants: ['Heart of Ice'],
    lines: [
      'When your Minions revive, you and your Minions gain Unholy Might for a duration.',
      'All damage dealt by Minions contributes to Freeze Buildup.',
      'Minions have reduced maximum Life, with the amount varying by roll.',
    ],
  },
  Riptide: {
    url: 'https://poe2db.tw/Riptide',
    grants: ["Tasalio's Charge"],
    lines: [
      'Strikes are Ancestrally Boosted at most once per cooldown interval.',
      'Against Frozen targets, gain extra Cold damage based on damage dealt. The roll varies.',
      'Freeze Buildup is increased against Parried targets.',
    ],
  },
  "Kaom's Roots": {
    url: 'https://poe2db.tw/Kaoms_Roots',
    lines: [
      "Builds Crushing Pressure while stationary, then consumes it while moving to trigger Mountain's Wake.",
      'Your speed is unaffected by Slows, and you cannot be Knocked Back or Light Stunned.',
      'Grants maximum Life. The value varies by roll.',
    ],
  },
  Duskblight: {
    url: 'https://poe2db.tw/Duskblight',
    grants: ['Impurity'],
    lines: [
      'A portion of Armour also applies to Chaos Damage, and a portion of Evasion Rating grants Chaos Damage reduction.',
      'Grants Impurity and increased Movement Speed.',
      'The Armour and Evasion based Chaos defenses vary by roll.',
    ],
  },
  'Hand of Weeping Black': {
    url: 'https://poe2db.tw/Hand_of_Weeping_Black',
    grants: ['Skeletal Warrior'],
    lines: [
      'Raise Zombie does not consume a Corpse or Power Charge, and raised Zombies are always empowered.',
      'Raising a Zombie deals Physical damage to you based on your maximum Life and Energy Shield.',
      'Raised Zombies have infinite Duration.',
    ],
  },
  Nighthowl: {
    url: 'https://poe2db.tw/us/Nighthowl',
    grants: ['Shred'],
    lines: [
      'Hits that Freeze targets always inflict Bleeding.',
      'Every Rage grants increased Freeze Buildup.',
      'Grants Shred and increased Movement Speed while Sprinting.',
    ],
  },
  Dreadroar: {
    url: 'https://poe2db.tw/Dreadroar',
    grants: ['Maul'],
    lines: [
      'A Warcry at maximum Rage recovers Life over time based on maximum Rage.',
      'A Warcry spends all Rage to empower additional Attacks, with more Rage lost granting more empowered Attacks.',
      'Grants Maul and increased Stun Buildup. The Stun Buildup roll varies.',
    ],
  },
  Fellflight: {
    url: 'https://poe2db.tw/Fellflight',
    grants: ['Rend'],
    lines: [
      'While Sprinting, gain Rage over time and a Power Charge periodically.',
      'Grants Rend and adds Fire and Lightning damage to Attacks.',
      'Increases Flammability Magnitude and chance to Shock. Both rolls vary.',
    ],
  },
};
