import type { UniqueNote } from './note-types.ts';

export const lateNotes: Record<string, UniqueNote> = {
  'The Sands of Time': {
    url: 'https://poe2db.tw/us/The_Sands_of_Time',
    lines: [
      'Casting a Spell triggers Suspend in Time.',
      'Cast speed scales with each different Non-Instant Spell cast Recently.',
      'Spell Damage scales with Unreserved Spirit; Mana Regeneration Rate scales with Reserved Spirit.',
    ],
  },
  "Hinekora's Will": {
    url: 'https://poe2db.tw/us/Hinekoras_Will',
    lines: [
      'Skills have a chance to not expend their Cooldowns when used.',
      'Recouped Life or Mana has a chance to recover much faster.',
      'Damage is Recouped as both Life and Mana.',
    ],
  },
  "Zalatl's Ire": {
    url: 'https://poe2db.tw/us/Zalatls_Ire',
    grants: ['Stormhunt'],
    lines: [
      'Grants Stormhunt.',
      'Lightning Damage from Hits contributes to Electrocution Buildup.',
      'Adds a variable amount of Lightning Damage to Hits.',
    ],
  },
  Nightwalker: {
    url: 'https://poe2db.tw/us/Nightwalker',
    lines: [
      'Grants Shadowstep.',
      'Ambushing Skills deal increased Damage.',
      'Movement Speed is increased while in Stealth.',
    ],
  },
  Sorrowshroud: {
    url: 'https://poe2db.tw/us/Sorrowshroud',
    lines: [
      'Shades cannot be damaged by enemies while you have no Equipped Helmet.',
      'Shade duration is infinite.',
      'Ambushing Skills have increased Critical Hit chance.',
    ],
  },
  Fidelio: {
    url: 'https://poe2db.tw/us/Fidelio',
    grants: ['Curtain Call'],
    lines: [
      'Grants Curtain Call and triggers it when your Marks Activate.',
      'Chance to Deflect Hits is Lucky if Stealth has broken Recently.',
      'Breaking Stealth surprises enemies in your Presence.',
    ],
  },
  Spinehail: {
    url: 'https://poe2db.tw/us/Spinehail',
    lines: [
      'Bow Attacks sacrifice a random Reviving Minion to fire additional Arrows.',
      'Bow Attacks that sacrifice a Minion are Pinning and gain extra Physical Damage.',
      'Minions Revive faster.',
    ],
  },
  Screamcatcher: {
    url: 'https://poe2db.tw/us/Screamcatcher',
    grants: ['Eternal Screams'],
    lines: [
      'Grants Unleash and Eternal Screams; Pinning a target triggers Eternal Screams.',
      'Enemies Pinned by you are Pacified, and Pin Buildup is increased.',
      'Deals no Elemental Damage.',
    ],
  },
  'The Celestial Brace': {
    url: 'https://poe2db.tw/us/The_Celestial_Brace',
    lines: [
      'Gain Fortified when you Block a Hit while your Shield is Raised.',
      'Your Armour cannot be Broken.',
      'Adds Physical Damage to Attacks.',
    ],
  },
  Siegebreaker: {
    url: 'https://poe2db.tw/us/Siegebreaker',
    grants: ['Bunkerbuster'],
    lines: [
      'Grants Bunkerbuster.',
      'Minions have increased maximum Life and regenerate Life each second.',
      'Casting Bunkerbuster reduces the Minion Revival timer.',
    ],
  },
  'Aegis Aurora': {
    url: 'https://poe2db.tw/us/Aegis_Aurora',
    grants: ['Raise Shield'],
    lines: [
      'Blocking recovers Energy Shield over time based on your Armour.',
      'Raises Maximum Cold Resistance.',
    ],
  },
  'Edge of Confluence': {
    url: 'https://poe2db.tw/us/Edge_of_Confluence',
    lines: [
      'Hits from your Sand Disks inflict Wind Blades. Hits against Unique targets inflict an additional Wind Blade.',
      'Gain Sand-Ingrained after inflicting many Wind Blades.',
    ],
    weapon: 'Two Hand Sword',
  },
  'Grasp of Undeath': {
    url: 'https://poe2db.tw/us/Grasp_of_Undeath',
    lines: [
      'Spells sacrifice all of your maximum Life from a nearby Minion for more Damage.',
      'If a Minion is killed this way, Raise Husk is triggered.',
      'Minions have reduced maximum Life.',
    ],
  },
  Gatecrasher: {
    url: 'https://poe2db.tw/us/Gatecrasher',
    grants: ['Kinetic Overload'],
    lines: [
      'Loads an additional bolt.',
      'Physical Damage from Hits also contributes to Shock Chance.',
      'Grants Kinetic Overload.',
    ],
  },
  'Dreamer\'s Benediction': {
    url: 'https://poe2db.tw/us/Dreamers_Benediction',
    grants: ["Chayula's Grasp"],
    lines: [
      'Curse Skills have increased Skill Effect Duration and Mana Cost Efficiency.',
      'Grants Chayula\'s Grasp.',
    ],
  },
  "Solerai's Radiance": {
    url: 'https://poe2db.tw/us/Solerais_Radiance',
    grants: ['Blazing Glare'],
    lines: [
      'Ignites you inflict on Blinded targets deal Damage faster.',
      'Grants Blazing Glare.',
    ],
  },
  'Vile Communion': {
    url: 'https://poe2db.tw/us/Vile_Communion',
    lines: [
      'When casting a Spell, a Mana Flask above half its maximum Charges is set to half.',
      'That Spell deals more Chaos Damage over Time per Flask Charge removed this way.',
      'Periodically consumes all Power Charges to grant Mana Flasks Charges per Power Charge consumed.',
    ],
  },
  'The Hallowed Monarch': {
    url: 'https://poe2db.tw/us/The_Hallowed_Monarch',
    grants: ['Holyflame Link'],
    lines: [
      'On killing a Rare monster, a random Linked Minion gains that monster\'s Modifiers for a time.',
      'Grants Holyflame Link.',
    ],
  },
  Benevolence: {
    url: 'https://poe2db.tw/us/Benevolence',
    grants: ['Tear Through Reality'],
    lines: [
      'Grants Parry and Tear Through Reality.',
      'Rallies allies, granting them added Damage based on this weapon.',
      'Ignites inflicted with this weapon have increased Magnitude.',
    ],
    weapon: 'One Hand Sword',
  },
  "Seske's Spoon": {
    url: 'https://poe2db.tw/us/Seskes_Spoon',
    lines: [
      'Ambushing Skills have increased Critical Hit chance.',
      'Hits Daze enemies that are on Full Life.',
      'Critical Hit kills recover Mana.',
    ],
  },
  'Silver Wolves Heirloom': {
    url: 'https://poe2db.tw/us/Silver_Wolves_Heirloom',
    lines: ['Can be tempered in Soulflames to replace its Soulflame-granted modifiers.'],
    weapon: 'One Hand Sword',
  },
  'Torchoak Step': {
    url: 'https://poe2db.tw/us/Torchoak_Step',
    lines: [
      'Totems gain Fire Thorns damage based on their maximum Life.',
      'Totems Ignite nearby Enemies as though dealing Base Fire Damage based on their maximum Life.',
      'Totem Placement speed is increased.',
    ],
  },
};
