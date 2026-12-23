import type { Candidate } from './types.ts';
import { normalizeSupportCombatContext, type SupportCombatContext } from '../support-combat-context.ts';

export type ConditionResult = { state: 'active' | 'inactive' | 'unknown' | 'none'; reason?: string };
type BooleanKey = {
  [Key in keyof SupportCombatContext]-?: SupportCombatContext[Key] extends boolean | undefined ? Key : never
}[keyof SupportCombatContext];

const unknown = (reason: string): ConditionResult => ({ state: 'unknown', reason });
const known = (active: boolean, reason: string): ConditionResult => ({ state: active ? 'active' : 'inactive', reason });

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function numberState(value: unknown, label: string, predicate: (value: number) => boolean): ConditionResult {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0)
    return unknown(label + ' is unspecified in the encounter.');
  return known(predicate(value), label + ': ' + value + ' in the explicit encounter.');
}

function booleanState(combat: SupportCombatContext, key: BooleanKey, label: string, expected = true): ConditionResult {
  const value = combat[key];
  if (typeof value !== 'boolean') return unknown(label + ' is unspecified in the encounter.');
  return known(value === expected, label + ' is explicitly ' + (value ? 'true' : 'false') + '.');
}

function all(results: ConditionResult[]): ConditionResult {
  if (results.some(result => result.state === 'unknown'))
    return unknown(results.map(result => result.reason).filter(Boolean).join(' '));
  return known(results.every(result => result.state === 'active'), results.map(result => result.reason).filter(Boolean).join(' '));
}

function actor(text: string, candidate: Candidate): ConditionResult | undefined {
  const profile = candidate.profile;
  if (/^(?:supported (?:undead )?minions|minions (?:from|created by) supported skills)\b/.test(text)) {
    if (!profile.minion) return unknown('The selected part has no established supported-minion actor.');
  } else if (/^(?:your minions|allied minions|companions from supported skills|totems created by supported skills)\b/.test(text)) {
    // An arbitrary beneficiary is not established merely by selecting a skill
    // with a related tag (for example a player aura and a separate minion).
    return unknown('The affected ally, companion or totem actor is not established for this selected part.');
  }
  if (/\b(?:on hit|with hits|when hitting|critically hit|always hit|critical hit chance|critical damage bonus)\b/.test(text) && !profile.hit)
    return unknown('Hit delivery is not established for the selected part.');
}

function distance(context: Candidate['encounter']) {
  const direct = context.distanceMeters;
  const other = context.enemyDistanceMeters;
  const valid = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  if (valid(direct) && valid(other) && direct !== other) return undefined;
  return valid(direct) ? direct : valid(other) ? other : undefined;
}

// A condition supported by one recognized clause must not waive other
// event, uptime, resource or recipient conditions in the same source line.
const conditionalWords = /\b(?:if|while|when|whenever|unless|until|after|before|recently|each|every|per|against|within|on killing blow|on kill|on death|on use|on consuming|on blocking|on stunning|on freezing|on shocking|consum(?:e|es|ed|ing)|expended|empowered|low life|full life|low mana|full mana|for each|no more than|up to)\b/;
function cleanPrefix(prefix: string) {
  return !conditionalWords.test(prefix.replace(/\bper second\b/g, '').replace(/\bon hit\b/g, ''));
}

const enemyStates: Record<string, readonly [BooleanKey, string]> = {
  bleeding: ['enemyBleeding', 'Enemy bleeding'],
  ignited: ['enemyIgnited', 'Enemy ignited'],
  burning: ['enemyBurning', 'Enemy burning'],
  blinded: ['enemyBlinded', 'Enemy blinded'],
  shocked: ['targetShocked', 'Target shocked'],
  chilled: ['targetChilled', 'Target chilled'],
  frozen: ['targetFrozen', 'Target frozen'],
  withered: ['targetWithered', 'Target withered'],
  isolated: ['enemyIsolated', 'Enemy isolated'],
  immobilised: ['enemyImmobilised', 'Enemy immobilised'],
  immobilized: ['enemyImmobilised', 'Enemy immobilised'],
  'heavy stunned': ['enemyHeavyStunned', 'Enemy heavy stunned'],
  'heavily stunned': ['enemyHeavyStunned', 'Enemy heavy stunned'],
  parried: ['targetParried', 'Target parried'],
  'fully armour broken': ['targetArmourFullyBroken', 'Target armour fully broken'],
  unique: ['enemyUnique', 'Unique enemy'],
};

/** Classify only source conditions that the supplied independent scenario proves. */
export function conditionFor(line: string, context: Candidate): ConditionResult {
  const text = line.trim().toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ');
  if (!text) return { state: 'none' };
  const combat = normalizeSupportCombatContext(context.encounter.supportCombat);
  const movement = record(context.profile.draft.calculation)?.movementState;
  const scoped = actor(text, context);
  if (scoped) return scoped;
  const b = (key: BooleanKey, label: string, expected?: boolean) => booleanState(combat, key, label, expected);
  const n = (value: unknown, label: string, predicate: (value: number) => boolean) => numberState(value, label, predicate);
  const validLife = combat.enemyOnLowLife !== true || combat.targetOnFullLife !== true;
  const life = (state: 'low' | 'full') => !validLife
    ? unknown('The encounter specifies contradictory enemy Low Life and Full Life states.')
    : state === 'low' ? b('enemyOnLowLife', 'Enemy on Low Life') : b('targetOnFullLife', 'Target on Full Life');
  const rarity = (state: string) => {
    if (state === 'unique') return b('enemyUnique', 'Unique enemy');
    if (state === 'rare or unique') return combat.enemyUnique === true
      ? known(true, 'Unique enemy explicitly satisfies the Rare-or-Unique condition.')
      : unknown('The encounter has no independent Rare enemy state.');
    return combat.enemyUnique === true
      ? known(false, 'The encounter explicitly identifies a Unique enemy.')
      : unknown('The encounter has no independent Rare enemy state.');
  };
  const enemy = (state: string): ConditionResult => {
    if (state === 'rare' || state === 'unique' || state === 'rare or unique') return rarity(state);
    if (state === 'poisoned') return n(combat.enemyPoisonStacks, 'Enemy Poison stacks', value => value > 0);
    const field = enemyStates[state];
    return field ? b(...field) : unknown('Enemy ' + state + ' is not independently represented in the encounter.');
  };

  // Compound clauses are accepted only when every condition is explicitly
  // represented. Generic ailment presence does not prove the source of it.
  if (/^hits from supported skills are considered crushing blows against ignited and fully armour broken enemies$/.test(text))
    return all([b('enemyIgnited', 'Enemy ignited'), b('targetArmourFullyBroken', 'Target armour fully broken')]);
  if (/^supported skills have culling strike against rare or unique enemies$/.test(text)) {
    const id = context.encounter.targetInCullingRange;
    return all([rarity('rare or unique'), typeof id === 'boolean'
      ? known(id, 'Culling range is explicitly ' + (id ? 'true' : 'false') + '.')
      : unknown('Culling range is unspecified.')]);
  }
  if (/^supported skills can only damage low life enemies$/.test(text)) return life('low');
  if (/^supported skills always hit enemies on full life$/.test(text) ||
      /^supported skills blind full life enemies on hit$/.test(text) ||
      /^supported skills daze when hitting enemies that are on full life$/.test(text)) return life('full');
  if (/^supported skills have \d+(?:\.\d+)?% more chance to critically hit blinded enemies$/.test(text))
    return b('enemyBlinded', 'Enemy blinded');
  if (/^supported skills break armour on hit against parried enemies equal to \d+(?:\.\d+)?% physical damage dealt$/.test(text))
    return b('targetParried', 'Target parried');

  let match = text.match(/^(.*?) (?:against|to|on) (?:enemies|enemy|targets|target)(?: that are| which are)? on (low|full) life(?: with supported skills)?$/);
  if (match && cleanPrefix(match[1]!)) return life(match[2] as 'low' | 'full');
  match = text.match(/^(.*?) (?:against|to|on) (low|full) life (?:enemies|enemy|targets|target)(?: with supported skills)?$/);
  if (match && cleanPrefix(match[1]!)) return life(match[2] as 'low' | 'full');
  match = text.match(/^(.*?) (?:against|to|on) (rare or unique|[a-z]+(?: [a-z]+){0,2}) (?:enemies|enemy|targets|target|monsters|monster)(?: with supported skills)?$/);
  if (match && cleanPrefix(match[1]!)) return enemy(match[2]!);
  match = text.match(/^(.*?) (?:while|if) you are on low life$/);
  if (match && cleanPrefix(match[1]!)) return b('playerOnLowLife', 'Player on Low Life');

  // Exact supported distance wording. The scaling outer boundary determines
  // whether any bonus remains. Nearness to a different ally or object is not
  // the enemy-player distance field.
  match = text.match(/^supported skills deal \d+(?:\.\d+)?% more attack damage to enemies within 1 metre of you, scaling down to no bonus at (\d+(?:\.\d+)?) metres or further$/);
  if (match) return n(distance(context.encounter), 'Enemy distance (metres)', value => value < Number(match![1]));
  match = text.match(/^supported skills have \d+(?:\.\d+)?% more pin buildup against enemies within 2 metres of you, scaling to no change at (\d+(?:\.\d+)?) metres$/);
  if (match) return n(distance(context.encounter), 'Enemy distance (metres)', value => value < Number(match![1]));
  match = text.match(/^(.*?) (?:against|to) enemies within (two|2) metres(?: of you)?$/);
  if (match && cleanPrefix(match[1]!)) {
    const metres = distance(context.encounter);
    if (typeof context.encounter.distanceMeters === 'number' && typeof context.encounter.enemyDistanceMeters === 'number' &&
        context.encounter.distanceMeters !== context.encounter.enemyDistanceMeters) return unknown('Independent enemy distance inputs disagree.');
    if (typeof metres === 'number' && typeof combat.enemyWithinTwoMetres === 'boolean' &&
        combat.enemyWithinTwoMetres !== (metres <= 2)) return unknown('Enemy distance and within-two-metres condition disagree.');
    return typeof metres === 'number' ? n(metres, 'Enemy distance (metres)', value => value <= 2)
      : b('enemyWithinTwoMetres', 'Enemy within two metres');
  }

  match = text.match(/^(.*?) if you have a charge$/);
  if (match && cleanPrefix(match[1]!)) return b('hasAnyCharge', 'Player has a Charge');
  if (/^supported skills consume a power charge on use supported skills have \d+(?:\.\d+)?% more duration when consuming a power charge$/.test(text) ||
      /^supported skills will consume a power charge on use if possible supported skills have \d+(?:\.\d+)?% more chance to critically hit when consuming power charges$/.test(text))
    return b('consumedPowerCharge', 'Power Charge consumed on this use');
  match = text.match(/^(.*?) when consuming (?:a )?power charges?$/);
  if (match && cleanPrefix(match[1]!)) return b('consumedPowerCharge', 'Power Charge consumed on this use');

  match = text.match(/^(.*?) if you've used a mana flask in the past 8 seconds$/);
  if (match && cleanPrefix(match[1]!)) return b('usedManaFlaskInPast8Seconds', 'Mana Flask used in the past eight seconds');
  match = text.match(/^(.*?) if you have damaged an enemy with a projectile attack hit (in the past 8 seconds|recently)$/);
  if (match && cleanPrefix(match[1]!)) return match[2] === 'recently'
    ? b('projectileAttackHitRecently', 'Projectile Attack Hit Recently')
    : b('projectileAttackHitPast8s', 'Projectile Attack Hit in the past eight seconds');
  match = text.match(/^(.*?) if you have damaged an enemy with a melee hit (in the past 8 seconds|recently)$/);
  if (match && cleanPrefix(match[1]!)) return match[2] === 'recently'
    ? b('meleeHitRecently', 'Melee Hit Recently')
    : b('meleeHitPast8s', 'Melee Hit in the past eight seconds');
  match = text.match(/^(.*?) (?:if used while|if|while) (?:(?:you are|they are) )?empowered$/);
  if (match && cleanPrefix(match[1]!)) return b('empowered', 'Skill empowered');
  match = text.match(/^(.*?) while you are (not )?at maximum rage$/);
  if (match && cleanPrefix(match[1]!)) return b('atMaximumRage', 'Player at maximum Rage', !match[2]);
  match = text.match(/^(.*?) while you have stun buildup$/);
  if (match && cleanPrefix(match[1]!)) return n(combat.stunBuildup, 'Player Stun Buildup', value => value > 0);
  match = text.match(/^(.*?) while (you are )?(moving|stationary)$/);
  if (match && cleanPrefix(match[1]!)) {
    if (!match[2] && (!context.profile.manual || context.profile.minion))
      return unknown('The moving actor is not independently established as the player.');
    if (movement !== 'moving' && movement !== 'stationary') return unknown('Player movement state is unspecified.');
    return known(movement === match[3], 'Player movement is explicitly ' + movement + '.');
  }
  match = text.match(/^(.*?) while you are (above|below) (\d+(?:\.\d+)?)% of your maximum mana$/);
  if (match && cleanPrefix(match[1]!)) return n(combat.manaPercent, 'Player Mana percentage', value =>
    match![2] === 'above' ? value > Number(match![3]) : value < Number(match![3]));

  match = text.match(/^(.*?) for each elemental ailment on enemies they hit$/);
  if (match && cleanPrefix(match[1]!) && context.profile.hit) return n(combat.elementalAilmentCount, 'Enemy Elemental Ailment count', value => value > 0);
  match = text.match(/^(.*?) for each poison on the enemy, up to \d+(?:\.\d+)?%$/);
  if (match && cleanPrefix(match[1]!)) return n(combat.enemyPoisonStacks, 'Enemy Poison stacks', value => value > 0);
  match = text.match(/^(.*?) for each different spell you've cast in the last eight seconds$/);
  if (match && cleanPrefix(match[1]!)) return n(combat.distinctSpellsCastInPast8Seconds, 'Distinct Spells cast in the past eight seconds', value => value > 0);
  match = text.match(/^(.*?) for each different skill with a cooldown you have used in the past 8 seconds$/);
  if (match && cleanPrefix(match[1]!)) return n(combat.distinctCooldownSkillsInPast8Seconds, 'Distinct cooldown skills used in the past eight seconds', value => value > 0);
  match = text.match(/^(.*?) (?:per (\d+) rage|per rage)$/);
  if (match && cleanPrefix(match[1]!)) return n(combat.rage, 'Player Rage', value => value >= Number(match![2] ?? 1));
  match = text.match(/^supported skills spend (\d+) rage if possible to deal \d+(?:\.\d+)?% more damage$/);
  if (match) return !context.profile.manual || context.profile.minion
    ? unknown('Player skill use is not established for the Rage expenditure.')
    : n(combat.rage, 'Player Rage before this use', value => value >= Number(match![1]));
  match = text.match(/^(.*?) (?:if consuming a corpse|for each corpse consumed this way)$/);
  if (match && cleanPrefix(match[1]!)) return n(combat.corpsesConsumedOnUse, 'Corpses consumed on this use', value => value > 0);
  match = text.match(/^(.*?) (?:after chaining|for each enemy they chain)$/);
  if (match && cleanPrefix(match[1]!)) return n(combat.priorChains, 'Prior chains', value => value > 0);
  match = text.match(/^(.*?) (?:if they've pierced an enemy|for each enemy they pierce)$/);
  if (match && cleanPrefix(match[1]!)) return n(combat.priorPierces, 'Prior pierces', value => value > 0);
  match = text.match(/^(.*?) after forking$/);
  if (match && cleanPrefix(match[1]!)) return b('projectileForked', 'Projectile has forked');
  if (/^supported skills deal \d+(?:\.\d+)?% more damage with hits for each quarter second you have been stationary, up to \d+(?:\.\d+)?% this damage bonus resets when you move$/.test(text))
    return movement === 'moving' && (combat.stationaryMs ?? 0) > 0
      ? unknown('Player movement and stationary duration disagree.')
      : n(combat.stationaryMs, 'Player stationary milliseconds', value => value >= 250);
  if (/^supported skills gain \d+(?:\.\d+)?% more damage every second, up to \d+(?:\.\d+)?% this damage bonus resets if you dodge roll or use a travel skill$/.test(text))
    return n(combat.secondsSinceDodgeOrTravel, 'Seconds since Dodge Roll or Travel skill', value => value >= 1);

  match = text.match(/^(.*?) if used in weapon set (i|ii|iii)$/);
  if (match && cleanPrefix(match[1]!)) {
    const groupSet = context.profile.group.weaponSet;
    const activeSet = context.profile.draft.weaponSet;
    if (typeof groupSet === 'number' && typeof activeSet === 'number' && groupSet !== activeSet)
      return unknown('Selected skill group and active build specify different weapon sets.');
    const set = groupSet ?? activeSet;
    if (set !== 1 && set !== 2 && set !== 3) return unknown('Weapon set is unspecified for this skill.');
    return n(set, 'Configured weapon set', value => value === ({ i: 1, ii: 2, iii: 3 } as Record<string, number>)[match![2]!]);
  }

  // Do not infer uptime, kill timing, supported-skill-specific ailment source,
  // minion life, other actor state, or unmodeled conditions from a related flag.
  const fallback = text.replace(/\bper second\b/g, '').replace(/\bon hit\b/g, '');
  if (conditionalWords.test(fallback) || /\b(?:killing blow|kills?|killed|reviv(?:e|ed)|perfect timing|steadfast|surrounded|dazed|pinned|cull(?:ing)?|conditional|retaliat|trigger(?:ed)? when|depleted|in your presence|during|only if|has no|(?:rare|unique|bleeding|ignited|shocked|frozen|chilled|poisoned|blinded|withered) (?:enemies|targets|monsters))\b/.test(fallback))
    return unknown('This source condition or event is not completely established by the current encounter.');
  return { state: 'none' };
}
