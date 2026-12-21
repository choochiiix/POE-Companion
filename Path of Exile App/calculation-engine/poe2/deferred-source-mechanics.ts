import type { Poe2IssueDomain } from './model.ts';

// Crystalline Phylactery (17788) grants LocalEffect to the socketed jewel,
// according to the pinned PoB2 ModCache and PassiveTreeView socket handling.
// The Companion tree snapshot lists socket IDs but has no socket-to-item
// assignment. A jewel can grant any supported stat, so every domain remains
// unresolved until both the assignment and the jewel's modifiers are known.
const allJewelDomains: readonly Poe2IssueDomain[] = [
  'strength', 'dexterity', 'intelligence', 'life', 'mana', 'spirit', 'reservation',
  'armour', 'evasion', 'energyShield', 'ward', 'accuracy', 'resistance',
  'fireResistance', 'coldResistance', 'lightningResistance', 'chaosResistance',
  'offence', 'mitigation', 'stunThreshold', 'recovery', 'minion', 'ailment',
  'movement', 'duration', 'area', 'projectile', 'cost', 'thorns', 'utility',
];

/** Separate mechanics with explicit source clauses. Unknown selections and
 * socketed-jewel scaling remain unresolved until their inputs are available. */
export function deferredSourceMechanicDomains(text: string): readonly Poe2IssueDomain[] | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_, key: string, display: string | undefined) => display ?? key)
    .replace(/•\s*/g, '').replace(/\s+/g, ' ').replace(/[.,;]+$/, '');
  const n = '[+-]?\\d+(?:\\.\\d+)?';
  const rules: readonly [RegExp, readonly Poe2IssueDomain[]][] = [
    // The variant selection is validated by the adapter. These grants are
    // separate triggered skills or buffs, whose effects remain explicit.
    [/^Grants Skill: <underline>\{(?:Forge of the Molten One|Tempest of the Snowy Peaks|Conduit of the Stormy Seas|Blades of the Blackguard|Sand of the Dunes)\}$/i, ['offence']],
    [/^Grants Skill: <underline>\{Blood of the Arena\}$/i, ['offence', 'ailment', 'recovery']],
    [/^Can Socket a non-Unique Basic Jewel into the Phylactery$/i, ['utility']],
    [new RegExp(`^${n}% increased Effect of bonuses gained from Socketed Jewel$`, 'i'), allJewelDomains],
    [/^Decimating Strike$/i, ['offence']],
    [/^You infiltrated the forges of Kalguur, and returned with the secrets of Runeforging:$/i, ['utility']],
    [/^Chosen Skill has \d+% increased Runic Ward Cost Efficiency and no Reservation$/i, ['cost', 'reservation']],
    [new RegExp(`^${n}% more Mana Cost of Skills if you have no Energy Shield$`, 'i'), ['cost']],
    [/^\d+% of Damage Converted to Fire Damage Deal no Non-Fire Damage$/i, ['offence']],
    [/^Chance to Evade is Unlucky Chance to Deflect is Lucky$/i, ['evasion', 'mitigation']],
    [new RegExp(`^Grants ${n} additional Skill Slots$`, 'i'), ['utility']],
    [/^Unlocks: Soul Contracts Unique Bosses drop Prospero's Coins when slain You can equip up to \d+ Prospero's Coins$/i, ['utility']],
    [new RegExp(`^Dodging can expend up to ${n} Owl Feathers, granting Primal Bounty ${n}% more Empowerment effect per additional Feather expended$`, 'i'), ['offence']],
    [new RegExp(`^Gain Owl Feathers ${n}% faster$`, 'i'), ['offence']],
    [/^Invocation Skills instead Trigger Spells every \d+(?:\.\d+)? seconds Invocation Skills cannot gain Energy while Triggering Spells Invoked Spells consume \d+% less Energy$/i, ['offence', 'cost']],
    [new RegExp(`^Attacks Gain ${n}% of Damage as extra Chaos Damage$`, 'i'), ['offence']],
    [new RegExp(`^Minions have ${n}% additional Physical Damage Reduction$`, 'i'), ['minion']],
    [new RegExp(`^Minions have \\+${n}% to Chaos Resistance$`, 'i'), ['minion']],
    [new RegExp(`^Empowered Attacks Gain ${n}% of Physical Damage as Extra Fire damage$`, 'i'), ['offence']],
    [/^Collect all Remnants in your Presence when Stealth breaks$/i, ['offence', 'recovery']],
    [new RegExp(`^Remnants you create have ${n}% increased effect$`, 'i'), ['offence', 'recovery']],
    [/^Your Melee Totems can be Overgrown Skills used by Overgrown Totems have: Fissures Branch an additional time Strikes deal Splash Damage Slams have \d+% chance to cause an additional Aftershock$/i, ['minion']],
    [new RegExp(`^Traps Triggered by breaking Stealth grant bonuses to the skills they Trigger based on order Triggered: First Trap: ${n}% chance for Damage with Hits to be Lucky Second Trap: ${n}% chance for Damage with Hits to be Lucky Third Trap: ${n}% chance for Damage with Hits to be Lucky$`, 'i'), ['offence']],
    [/^Gain a Vivid Wisp when Vivid Stampede ends$/i, ['minion']],
    [new RegExp(`^Stags deal ${n}% more damage per leap$`, 'i'), ['minion']],
    [new RegExp(`^Stags have ${n}% more Shock Magnitude per leap$`, 'i'), ['minion', 'ailment']],
    [/^Bear Spirit gains Embrace of the Wild$/i, ['minion', 'offence', 'mitigation']],
    [/^Vivid Stags leap towards enemies$/i, ['minion']],
    [/^Central Projectile of Owl Feather-Empowered Skills leaves a trail of Soaring Ground$/i, ['offence', 'movement']],
    [/^You discovered Maligaro's Workshop and stole the Black Venom, granting:$/i, ['utility']],
    [/^Impales inflicted are Spectral$/i, ['offence']],
    [/^Chaos area damage dealt when Extracting Impales inflicts Neurotoxin$/i, ['offence', 'ailment']],
    [new RegExp(`^Fragments have a ${n}% chance to Detonate a second time$`, 'i'), ['offence']],
    [/^For each colour of Socketed Support Gem that is most numerous, gain: Red: Hits against you have no Critical Damage Bonus Blue: Skills have \d+% less cost Green: \d+% less Movement Speed Penalty from using Skills while Moving$/i, ['mitigation', 'cost', 'movement']],
    [/^You can use Grenade Skills with any Main Hand Martial Weapon Grenade Skills require consuming \d+ Mana Flask charges$/i, ['offence', 'cost']],
  ];
  return rules.find(([pattern]) => pattern.test(line))?.[1];
}
