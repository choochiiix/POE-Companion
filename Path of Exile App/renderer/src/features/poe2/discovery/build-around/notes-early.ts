import type { UniqueNote } from './note-types.ts';

export const earlyNotes: Record<string, UniqueNote> = {
  'Molten Tenet': {
    url: 'https://poe2db.tw/us/Molten_Tenet',
    lines: [
      'Gain a portion of Physical Damage as Extra Fire Damage.',
      'Enemies in your Presence gain a portion of their Physical Damage as Extra Fire Damage.',
      'Armour also applies to Fire Damage, and prevented Fire Damage is Recouped as Life.',
    ],
  },
  Megalomaniac: {
    url: 'https://poe2db.tw/us/Megalomaniac',
    lines: ['Allocates random Notable Passive Skills. The number varies, and it cannot roll the same notable twice.'],
  },
  'From Nothing': {
    url: 'https://poe2db.tw/us/From_Nothing',
    lines: [
      'Passives in the radius of a Keystone can be allocated without being connected to your tree.',
      'The Keystone itself cannot be allocated with this jewel.',
    ],
  },
  'Prism of Belief': {
    url: 'https://poe2db.tw/us/Prism_of_Belief',
    lines: ['Grants levels to a random Skill. The Skill and amount vary between jewels.'],
  },
  'Against the Darkness': {
    url: 'https://poe2db.tw/us/Against_the_Darkness',
    lines: [
      'Random jewel modifiers change the effects of passives in the jewel radius.',
      'Notables in the radius can grant Spirit. Other effects depend on the jewel’s rolls.',
    ],
  },
  'Heart of the Well': {
    url: 'https://poe2db.tw/us/Heart_of_the_Well',
    lines: [
      'Can have custom Desecrated prefixes and suffixes.',
      'Desecrated modifiers are selected from random modifier pools and vary between jewels.',
    ],
  },
  'Grip of Kulemak': {
    url: 'https://poe2db.tw/us/Grip_of_Kulemak',
    lines: [
      'Inflicts Abyssal Wasting on Hit.',
      'Can gain custom Desecrated modifiers by interacting with petrified Liches in the Vessel of Kulemak encounter.',
    ],
  },
  'Flesh Crucible': {
    url: 'https://poe2db.tw/us/Flesh_Crucible',
    lines: [
      'Grants one random Keystone Passive Skill.',
      'Has one random less modifier affecting Damage, defences, Life, Mana, Movement Speed or Spirit.',
    ],
  },
  Loreweave: {
    url: 'https://poe2db.tw/us/Loreweave',
    lines: [
      'Your Maximum Resistances are set to a rolled value.',
      'The item also rolls physical attack damage, Accuracy, Mana, item Rarity, Skill quality and Cast Speed.',
    ],
  },
  "Oro's Sacrifice": {
    url: 'https://poe2db.tw/us/Oros_Sacrifice',
    grants: ['Infernal Step'],
    weapon: 'Two Hand Sword',
    lines: [
      'Hits with this weapon always Ignite targets that are on Full Life.',
      'Gain Extra Fire Damage per Sacrificial Flame.',
      'Gain a Frenzy Charge each second while at maximum Sacrificial Flame.',
    ],
  },
  "Belmund's Bane": {
    url: 'https://poe2db.tw/us/Belmunds_Bane',
    grants: ['Batwing Brume'],
    lines: [
      'Grants the Batwing Brume skill; Projectile Attacks Chain an additional time.',
      'Hits with this weapon apply multiple Impales.',
      'Extracting Impales recovers Life over time, and targets you extract Impales from cannot recover Life.',
    ],
  },
  "Belmund's Bandolier": {
    url: 'https://poe2db.tw/us/Belmunds_Bandolier',
    lines: [
      'Grenade Skills have an additional Cooldown Use; Ammunition Skills load an increased number of Bolts.',
      'When reloading an empty clip, there is a chance the Crossbow Skill does not expend Ammunition for a duration.',
      'Has a random number of Charm slots.',
    ],
  },
  'Reins of the Lord': {
    url: 'https://poe2db.tw/us/Reins_of_the_Lord',
    lines: [
      'Losing Life causes you to gain that much Corrupted Blood.',
      'When Corrupted Blood reaches half your maximum Life, it is removed and you gain Petrified Blood.',
      'Corrupted Blood causes reduced additional Life Loss based on a rolled value.',
    ],
  },
  Penance: {
    url: 'https://poe2db.tw/us/Penance',
    grants: ['Graven Stakes'],
    lines: [
      'Grants Graven Stakes and allows additional Maximum Impales on targets.',
      'Inactive Ammunition Skills Overload a bolt every second.',
      'Enemies killed with this weapon explode for Physical Damage per Impale on them.',
    ],
  },
  'Sable Edge': {
    url: 'https://poe2db.tw/us/Sable_Edge',
    grants: ['Feasting Blade'],
    weapon: 'Two Hand Sword',
    lines: [
      'Grants the Feasting Blade skill and raises the Level of all Melee Skills.',
      'Life Leech effects are not removed when Unreserved Life is Filled.',
      'Bleeding you inflict deals damage faster; Attack Speed is increased while Leeching.',
    ],
  },
  Makoto: {
    url: 'https://poe2db.tw/us/Makoto',
    grants: ['Perfect Draw'],
    weapon: 'Two Hand Sword',
    lines: [
      'Sword Skills convert Physical Damage to Chaos Damage.',
      "Gain Entropic Wasting over time if you haven't Perfectly Timed a Skill Recently; Perfectly Timing a Skill removes all stacks.",
      'While not on Low Life, take Chaos Damage per second per Entropic Wasting.',
    ],
  },
  Elysium: {
    url: 'https://poe2db.tw/us/Elysium',
    grants: ['Siege of Sands'],
    weapon: 'One Hand Sword',
    lines: [
      'Grants Siege of Sands.',
      'Gain Sand-Ingrained after using a Skill from Ready Stance.',
      'Breaks Armour on Hit.',
    ],
  },
  Requiem: {
    url: 'https://raiddex.com/en/path-of-exile-2/uniques/requiem',
    weapon: 'One Hand Sword',
    baseType: 'Dark Blade',
    lines: [
      'The base weapon grants Rage on hit.',
      'The base weapon adds Chaos damage per Rage.',
    ],
  },
  "Pale Sovereign's Demand": {
    url: 'https://poe2db.tw/us/Pale_Sovereigns_Demand',
    lines: [
      'Grants one random Lesser Affinity and one random Moderate Affinity.',
      'May also grant a random Greater Affinity.',
      'Affinity bonuses depend on equipped items with matching modifier tags.',
    ],
  },
  "Ervig's Cane": {
    url: 'https://poe2db.tw/us/Ervigs_Cane',
    lines: [
      'Raises the Level of all Fire, Cold, Lightning, Chaos and Physical Spell Skills.',
      'Has random rolls for Spell Damage, Flammability Magnitude, Freeze Buildup, chance to Shock, Spell Critical Hit Chance, Cast Speed, and Life and Mana gained per enemy killed.',
    ],
  },
  'Echo of Kalandra': {
    url: 'https://poe2db.tw/us/Echo_of_Kalandra',
    grants: ['Reflection'],
    weapon: 'Two Hand Sword',
    lines: [
      'Grants the Reflection skill and raises the Level of all Sword Skill Gems.',
      'The item page lists the unique, but its availability is disabled due to a reported crash issue.',
    ],
  },
  Redbeak: {
    url: 'https://poe2db.tw/us/Redbeak',
    weapon: 'One Hand Sword',
    lines: [
      'You count as on Low Life for a duration after reaching Low Life.',
      'Deal increased Damage while on Low Life.',
    ],
  },
  Bluetongue: {
    url: 'https://poe2db.tw/us/Bluetongue',
    weapon: 'One Hand Sword',
    lines: [
      "Insufficient Mana doesn't prevent you from using Sword Skills.",
      'Damage is increased while on Low Mana.',
    ],
  },
};
