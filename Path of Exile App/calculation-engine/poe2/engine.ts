import {
  accuracyAtDistance,
  armourReduction,
  clamp,
  deriveBaseAccuracy,
  hitChance,
  playerHitChance,
  poe2Rules,
} from './rules.ts';
import { collectActiveModifiers, stackModifiers } from './modifiers.ts';
import { resolveProgression } from './progression.ts';
import type {
  Poe2Attribute,
  Poe2Breakdown,
  Poe2CalculationInput,
  Poe2CalculationResult,
  Poe2Contribution,
  Poe2DamageType,
  Poe2Metric,
  Poe2Modifier,
  Poe2ModifierSource,
  Poe2Pool,
  Poe2RequirementResult,
  Poe2ReservationGroupInput,
  Poe2ReservationGroupResult,
  Poe2ResistanceResult,
  Poe2ResistanceType,
  Poe2Stat,
} from './model.ts';
import { poe2DamageTypes } from './model.ts';

const pools: readonly Poe2Pool[] = ['life', 'mana', 'spirit', 'energyShield', 'armour', 'evasion', 'ward'];
const attributes: readonly Poe2Attribute[] = ['strength', 'dexterity', 'intelligence'];
const resistanceTypes: readonly Poe2ResistanceType[] = ['fire', 'cold', 'lightning', 'chaos'];
const stats: readonly string[] = [
  ...pools, ...attributes, 'damage', 'attackDamage', 'spellDamage', 'elementalDamage',
  'attackSpeed', 'castSpeed', 'actionSpeed', 'critChance', 'critMultiplier', 'accuracy',
  'reservationEfficiency', ...poe2DamageTypes.map(type => `${type}Damage`),
  ...resistanceTypes.flatMap(type => [`${type}Resistance`, `${type}MaximumResistance`]),
];

function assertFiniteNonNegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${label} must be finite and non-negative`);
}

function assertModifier(source: Poe2ModifierSource, modifier: Poe2Modifier): void {
  if (!modifier || typeof modifier.id !== 'string' || !modifier.id || !stats.includes(modifier.stat)) {
    throw new TypeError(`Invalid PoE2 modifier in source ${source.id}`);
  }
  if (!['BASE', 'INC', 'MORE'].includes(modifier.kind) || !Number.isFinite(modifier.value)) {
    throw new RangeError(`Invalid PoE2 modifier value in source ${source.id}`);
  }
  if (modifier.kind === 'MORE' && modifier.value < -100) {
    throw new RangeError(`PoE2 MORE modifier below -100 in source ${source.id}`);
  }
  if (modifier.weaponSet !== undefined && ![1, 2, 3].includes(modifier.weaponSet)) {
    throw new RangeError(`Invalid weapon-set scope in source ${source.id}`);
  }
  if (modifier.scope !== undefined && modifier.scope !== 'local' && modifier.scope !== 'global') {
    throw new TypeError(`Invalid modifier scope in source ${source.id}`);
  }
  if (modifier.conditions?.some(condition => typeof condition !== 'string') ||
      modifier.notConditions?.some(condition => typeof condition !== 'string')) {
    throw new TypeError(`Invalid modifier conditions in source ${source.id}`);
  }
}

function validate(input: Poe2CalculationInput): void {
  if (!input || input.version !== 1 || typeof input.ruleset !== 'string') {
    throw new TypeError('Invalid PoE2 calculation input version or ruleset');
  }
  if (!Array.isArray(input.sources) || !input.pools || typeof input.pools !== 'object') {
    throw new TypeError('PoE2 calculation sources and pool inputs must be present');
  }
  if (input.weaponSet !== undefined && ![1, 2, 3].includes(input.weaponSet)) {
    throw new RangeError('PoE2 active weapon set must be 1, 2, or 3');
  }
  const sourceIds = new Set<string>();
  for (const source of input.sources) {
    if (!source || typeof source.id !== 'string' || !source.id || sourceIds.has(source.id) ||
        !Array.isArray(source.modifiers)) throw new TypeError('Invalid or duplicate PoE2 modifier source');
    sourceIds.add(source.id);
    const modifierIds = new Set<string>();
    for (const modifier of source.modifiers) {
      assertModifier(source, modifier);
      if (modifierIds.has(modifier.id)) throw new TypeError(`Duplicate modifier ${modifier.id} in ${source.id}`);
      modifierIds.add(modifier.id);
    }
  }
  for (const [pool, value] of Object.entries(input.pools)) {
    if (!pools.includes(pool as Poe2Pool)) throw new TypeError(`Unsupported PoE2 pool ${pool}`);
    if (typeof value !== 'number') throw new TypeError(`${pool} base must be numeric`);
    assertFiniteNonNegative(value, `${pool} base`);
  }
  for (const [type, value] of Object.entries(input.resistances ?? {})) {
    if (!resistanceTypes.includes(type as Poe2ResistanceType) || !Number.isFinite(value)) {
      throw new RangeError('PoE2 resistance values must be finite and use a supported type');
    }
  }
  if (input.resistancePenalty !== undefined && !Number.isFinite(input.resistancePenalty)) {
    throw new RangeError('PoE2 resistance penalty must be finite');
  }
  if (input.character) {
    if (!Number.isInteger(input.character.level) || input.character.level < poe2Rules.minimumLevel ||
        input.character.level > poe2Rules.maximumLevel) {
      throw new RangeError(`PoE2 character level must be from ${poe2Rules.minimumLevel} to ${poe2Rules.maximumLevel}`);
    }
    for (const [attribute, value] of Object.entries(input.character.baseAttributes ?? {})) {
      if (!attributes.includes(attribute as Poe2Attribute)) throw new TypeError(`Unsupported base attribute ${attribute}`);
      assertFiniteNonNegative(value as number, `${attribute} base`);
    }
    for (const [key, value] of Object.entries({
      life: input.character.baseLife,
      mana: input.character.baseMana,
      spirit: input.character.baseSpirit,
      accuracy: input.character.baseAccuracy,
    })) {
      if (value !== undefined) assertFiniteNonNegative(value, `Character ${key} base`);
    }
  }
  for (const item of input.equipment ?? []) {
    if (!item || !item.sourceId || !item.slot || typeof item.requirementsKnown !== 'boolean') {
      throw new TypeError('Invalid PoE2 equipment/gem requirement input');
    }
    if (item.weaponSet !== undefined && ![1, 2, 3].includes(item.weaponSet)) {
      throw new RangeError(`Invalid requirement weapon set for ${item.sourceId}`);
    }
    for (const value of [item.itemLevel, item.requiredLevel]) {
      if (value !== undefined) assertFiniteNonNegative(value, `${item.sourceId} required level`);
    }
    for (const [attribute, value] of Object.entries(item.requiredAttributes ?? {})) {
      if (!attributes.includes(attribute as Poe2Attribute)) throw new TypeError(`Invalid requirement attribute ${attribute}`);
      assertFiniteNonNegative(value as number, `${item.sourceId} ${attribute} requirement`);
    }
    if (item.allowedSlots?.some(slot => typeof slot !== 'string')) {
      throw new TypeError(`Invalid slot restriction for ${item.sourceId}`);
    }
  }
  for (const group of input.reservationGroups ?? []) validateReservationGroup(group);
  if (input.skill) {
    if (!input.skill.id || !['attack', 'spell'].includes(input.skill.kind)) {
      throw new TypeError('Invalid PoE2 skill input');
    }
    assertFiniteNonNegative(input.skill.baseTime, 'PoE2 skill base time');
    if (input.skill.baseTime === 0) throw new RangeError('PoE2 skill base time must be above zero');
    if (input.skill.skillPart !== undefined && (!Number.isInteger(input.skill.skillPart) || input.skill.skillPart < 1)) {
      throw new RangeError('PoE2 skill part must be a positive integer');
    }
    for (const range of [...Object.values(input.skill.damage), ...Object.values(input.skill.weaponDamage ?? {})]) {
      if (!range) continue;
      assertFiniteNonNegative(range.min, 'PoE2 skill minimum damage');
      assertFiniteNonNegative(range.max, 'PoE2 skill maximum damage');
      if (range.max < range.min) throw new RangeError('PoE2 skill damage range is reversed');
    }
    for (const value of [input.skill.baseCritChance, input.skill.critMultiplier, input.skill.accuracy,
      input.skill.damageEffectiveness]) {
      if (value !== undefined && !Number.isFinite(value)) throw new RangeError('PoE2 skill values must be finite');
    }
    if (input.skill.baseCritChance !== undefined &&
        (input.skill.baseCritChance < 0 || input.skill.baseCritChance > 100)) {
      throw new RangeError('PoE2 base critical chance must be between 0 and 100');
    }
    if (input.skill.critMultiplier !== undefined && input.skill.critMultiplier < 1) {
      throw new RangeError('PoE2 critical multiplier must be at least 1');
    }
    if (input.skill.accuracy !== undefined && input.skill.accuracy < 0) {
      throw new RangeError('PoE2 local accuracy must be non-negative');
    }
    if (input.skill.damageEffectiveness !== undefined && input.skill.damageEffectiveness < 0) {
      throw new RangeError('PoE2 damage effectiveness must be non-negative');
    }
  }
  if (input.enemy) {
    for (const value of [input.enemy.accuracy, input.enemy.evasion, input.enemy.distanceMeters]) {
      if (value !== undefined) assertFiniteNonNegative(value, 'PoE2 enemy accuracy, evasion, or distance');
    }
    for (const value of Object.values(input.enemy.resistances ?? {})) {
      if (value !== undefined && !Number.isFinite(value)) throw new RangeError('PoE2 enemy resistance must be finite');
    }
  }
  if (input.incomingHit) {
    for (const [type, value] of Object.entries(input.incomingHit.damage)) {
      if (!poe2DamageTypes.includes(type as Poe2DamageType)) throw new TypeError(`Unsupported PoE2 hit type ${type}`);
      if (value !== undefined) assertFiniteNonNegative(value, 'PoE2 incoming hit');
    }
  }
}

function validateReservationGroup(group: Poe2ReservationGroupInput): void {
  if (!group || !group.sourceId || !group.skillId || !Number.isInteger(group.level) || group.level < 1 ||
      ![1, 2, 3].includes(group.weaponSet) || typeof group.enabled !== 'boolean' ||
      typeof group.persistent !== 'boolean') throw new TypeError('Invalid PoE2 reservation group');
  if (group.baseSpirit !== undefined) assertFiniteNonNegative(group.baseSpirit, `${group.sourceId} Spirit reservation`);
  for (const support of group.supports ?? []) {
    if (!support.id) throw new TypeError(`Invalid support in ${group.sourceId}`);
    if (support.addedSpirit !== undefined) assertFiniteNonNegative(support.addedSpirit, `${support.id} added Spirit`);
    if (support.multiplier !== undefined && (!Number.isFinite(support.multiplier) || support.multiplier < 0)) {
      throw new RangeError(`${support.id} Spirit reservation multiplier must be finite and non-negative`);
    }
  }
}

function poolMetric(
  pool: Poe2Pool,
  base: number | undefined,
  modifiers: readonly Poe2Contribution[],
  components?: Poe2Breakdown['components'],
): Poe2Metric {
  if (base === undefined) return { value: null, reason: `No known base ${pool} value was supplied.` };
  const ruleId = pool === 'life' ? 'progression.life' : pool === 'mana' ? 'progression.mana' :
    pool === 'spirit' ? 'resources.spirit-capacity' : pool === 'armour' ? 'defence.armour-hit' :
    pool === 'evasion' ? 'defence.player-evasion' : pool === 'energyShield' ? 'defence.energy-shield' : undefined;
  const raw = stackModifiers(base, modifiers, modifier => modifier.stat === pool, ruleId);
  const value = Math.max(0, Math.round(raw.value));
  return {
    value,
    breakdown: { ...raw, value, ...(components ? { components } : {}) },
  };
}

function resistance(
  type: Poe2ResistanceType,
  base: number,
  penalty: number,
  modifiers: readonly Poe2Contribution[],
): Poe2ResistanceResult {
  const resistanceMods = modifiers.filter(modifier => modifier.stat === `${type}Resistance`);
  const maxMods = modifiers.filter(modifier => modifier.stat === `${type}MaximumResistance`);
  const invalid = [...resistanceMods, ...maxMods].find(modifier => modifier.kind !== 'BASE');
  if (invalid) throw new TypeError(`${invalid.stat} only supports flat percentage-point modifiers`);
  const total = base + resistanceMods.reduce((sum, modifier) => sum + modifier.value, 0);
  const uncapped = total + penalty;
  const maximum = clamp(
    poe2Rules.baseMaximumResistance + maxMods.reduce((sum, modifier) => sum + modifier.value, 0),
    poe2Rules.baseMaximumResistance,
    poe2Rules.hardMaximumResistance,
  );
  const effective = clamp(uncapped, poe2Rules.minimumResistance, maximum);
  return {
    total,
    maximum,
    effective,
    uncapped,
    damageTakenMultiplier: 1 - effective / 100,
    contributions: [...resistanceMods, ...maxMods],
  };
}

function enemyResistanceScale(type: Poe2DamageType, input: Poe2CalculationInput): number {
  if (type === 'physical') return 1;
  const resistance = input.enemy?.resistances?.[type] ?? 0;
  return Math.max(0, 1 - resistance / 100);
}

function accuracyRating(
  input: Poe2CalculationInput,
  attributes: Poe2CalculationResult['attributes'],
  modifiers: readonly Poe2Contribution[],
): Poe2Metric {
  const character = input.character;
  const dexterity = attributes.dexterity.value;
  const base = character?.baseAccuracy ?? (character && dexterity !== null
    ? deriveBaseAccuracy(character.level, dexterity)
    : undefined);
  if (base === undefined) return { value: null, reason: 'Player Accuracy needs a known character level and Dexterity or an explicit rating.' };
  const raw = stackModifiers(base, modifiers, modifier => modifier.stat === 'accuracy', 'defence.accuracy-evasion');
  const localWeaponAccuracy = input.skill?.kind === 'attack' ? input.skill.accuracy ?? 0 : 0;
  let value = Math.max(0, raw.value + localWeaponAccuracy);
  if (input.enemy?.distanceMeters !== undefined) value = accuracyAtDistance(value, input.enemy.distanceMeters);
  value = Math.round(value);
  return {
    value,
    breakdown: {
      ...raw,
      value,
      components: [
        { id: 'base-accuracy', label: character?.baseAccuracy !== undefined
          ? 'Explicit caller-supplied Accuracy base' : `${character?.level ?? 0} level + ${dexterity ?? 0} Dexterity, at 6 each`,
        value: base, unit: 'rating' },
        ...(localWeaponAccuracy ? [{ id: 'weapon-local-accuracy', label: 'Selected weapon local Accuracy', value: localWeaponAccuracy, unit: 'rating' }] : []),
        ...(input.enemy?.distanceMeters !== undefined
          ? [{ id: 'distance', label: `Distance penalty at ${input.enemy.distanceMeters} m`, value, unit: 'rating' }]
          : []),
      ],
    },
  };
}

function outgoingChanceToHit(
  input: Poe2CalculationInput,
  playerAccuracy: Poe2Metric,
): Poe2Metric {
  if (!input.skill || input.skill.kind !== 'attack') {
    return { value: null, reason: input.skill ? 'Spell hits do not use attack Accuracy.' : 'No selected attack context.' };
  }
  const evasion = input.enemy?.evasion;
  if (playerAccuracy.value === null || evasion === undefined) {
    return { value: null, reason: playerAccuracy.value === null
      ? (playerAccuracy.reason ?? 'Player Accuracy is unavailable.') : 'Target Evasion was not supplied.' };
  }
  return { value: hitChance(evasion, playerAccuracy.value), breakdown: {
    base: playerAccuracy.value, increased: 0, more: 1, value: hitChance(evasion, playerAccuracy.value),
    contributions: [], ruleId: 'defence.accuracy-evasion',
    components: [
      { id: 'accuracy', label: 'Attacker Accuracy', value: playerAccuracy.value, unit: 'rating' },
      { id: 'evasion', label: 'Defender Evasion', value: evasion, unit: 'rating' },
    ],
  } };
}

function incomingChanceToHit(
  input: Poe2CalculationInput,
  resources: Poe2CalculationResult['resources'],
): { readonly chanceToHit: Poe2Metric; readonly chanceToEvade: Poe2Metric } {
  const accuracy = input.enemy?.accuracy;
  const evasion = resources.evasion.value;
  if (accuracy === undefined || evasion === null) {
    const reason = accuracy === undefined ? 'Enemy Accuracy was not supplied.' : resources.evasion.reason ?? 'Player Evasion is unavailable.';
    return { chanceToHit: { value: null, reason }, chanceToEvade: { value: null, reason } };
  }
  const chance = playerHitChance(evasion, accuracy);
  if (chance === null) {
    const reason = 'The player hit formula is undefined when player Evasion and enemy Accuracy are both zero.';
    return { chanceToHit: { value: null, reason }, chanceToEvade: { value: null, reason } };
  }
  const breakdown: Poe2Breakdown = {
    base: accuracy, increased: 0, more: 1, value: chance, contributions: [],
    ruleId: 'defence.player-evasion',
    components: [
      { id: 'enemy-accuracy', label: 'Enemy Accuracy', value: accuracy, unit: 'rating' },
      { id: 'player-evasion', label: 'Player Evasion', value: evasion, unit: 'rating' },
    ],
  };
  return { chanceToHit: { value: chance, breakdown }, chanceToEvade: { value: 100 - chance, breakdown: { ...breakdown, value: 100 - chance } } };
}

function resolveRequirements(
  input: Poe2CalculationInput,
  progression: ReturnType<typeof resolveProgression>,
  modifiers: readonly Poe2Contribution[],
): Poe2RequirementResult[] {
  const level = input.character?.level;
  return (input.equipment ?? []).map(item => {
    const reasons: string[] = [];
    const deficits: Poe2RequirementResult['deficits'] = {};
    if (item.allowedSlots && !item.allowedSlots.includes(item.slot)) {
      return { sourceId: item.sourceId, ...(item.itemId ? { itemId: item.itemId } : {}), slot: item.slot,
        status: 'invalid', deficits, reasons: [`Item is not eligible for slot ${item.slot}.`] };
    }
    if (!item.requirementsKnown) reasons.push('Source requirement data is incomplete.');
    if (item.requiredLevel !== undefined) {
      if (level === undefined) reasons.push('Character level is unavailable.');
      else if (item.requiredLevel > level) deficits.level = item.requiredLevel - level;
    }
    for (const attribute of attributes) {
      const required = item.requiredAttributes?.[attribute];
      if (required === undefined || required === 0) continue;
      const current = progression.attributes[attribute].value;
      if (current === null) { reasons.push(`Effective ${attribute} is unavailable.`); continue; }
      if (current < required) deficits[attribute] = required - current;
      const withoutItem = (() => {
        const base = input.character?.baseAttributes?.[attribute];
        if (base === undefined) return null;
        const without = stackModifiers(base, modifiers.filter(modifier => modifier.sourceId !== item.sourceId),
          modifier => modifier.stat === attribute);
        return Math.max(0, Math.round(without.value));
      })();
      if (withoutItem !== null && withoutItem < required && current >= required) {
        reasons.push(`This item's own ${attribute} modifier may be needed to meet its requirement; self-contribution legality is unresolved.`);
      }
    }
    const hasSelfDependency = reasons.some(reason => reason.includes('own ') && reason.includes('self-contribution'));
    const unmet = Object.keys(deficits).length > 0;
    const unknown = reasons.length > 0;
    const status = unmet ? 'unmet' : unknown || hasSelfDependency ? 'unknown' : 'met';
    return {
      sourceId: item.sourceId,
      ...(item.itemId ? { itemId: item.itemId } : {}),
      slot: item.slot,
      status,
      deficits,
      reasons,
    };
  });
}

function reservationCost(group: Poe2ReservationGroupInput): { cost: number | null; reason?: string } {
  if (!group.persistent || !group.enabled) return { cost: 0 };
  const unresolved = [...(group.unresolved ?? []), ...(group.supports ?? []).flatMap(support => support.unresolved ?? [])];
  if (group.baseSpirit === undefined) unresolved.push('The exact selected skill level has no Spirit reservation value.');
  if (unresolved.length) return { cost: null, reason: [...new Set(unresolved)].join(' ') };
  const flat = (group.supports ?? []).reduce((sum, support) => sum + (support.addedSpirit ?? 0), 0);
  const multiplier = (group.supports ?? []).reduce((product, support) => product * (support.multiplier ?? 1), 1);
  const value = ((group.baseSpirit ?? 0) + flat) * multiplier;
  if (!Number.isFinite(value)) throw new RangeError(`Spirit reservation overflow in ${group.sourceId}`);
  return { cost: value };
}

function reservationResult(
  input: Poe2CalculationInput,
  spiritCapacity: Poe2Metric,
): Poe2CalculationResult['reservation'] {
  const groups: Poe2ReservationGroupResult[] = [];
  let knownUsed = 0;
  let incomplete = false;
  for (const group of input.reservationGroups ?? []) {
    if (group.weaponSet !== (input.weaponSet ?? 1) || !group.enabled || !group.persistent) continue;
    const row = reservationCost(group);
    if (row.cost === null) incomplete = true;
    else knownUsed += row.cost;
    groups.push({ sourceId: group.sourceId, skillId: group.skillId,
      ...(group.name ? { name: group.name } : {}), level: group.level, cost: row.cost,
      ...(row.reason ? { reason: row.reason } : {}) });
  }
  const used: Poe2Metric = incomplete
    ? { value: null, reason: 'At least one enabled persistent skill has an unresolved reservation cost.' }
    : { value: knownUsed, breakdown: { base: knownUsed, increased: 0, more: 1, value: knownUsed,
      contributions: [], ruleId: 'resources.spirit-reservation' } };
  const remaining: Poe2Metric = spiritCapacity.value === null || used.value === null
    ? { value: null, reason: spiritCapacity.value === null
      ? spiritCapacity.reason ?? 'Spirit capacity is unknown.' : used.reason ?? 'Spirit use is incomplete.' }
    : { value: spiritCapacity.value - used.value,
      breakdown: { base: spiritCapacity.value, increased: -used.value, more: 1,
        value: spiritCapacity.value - used.value, contributions: [], ruleId: 'resources.spirit-reservation',
        components: [
          { id: 'capacity', label: 'Maximum Spirit', value: spiritCapacity.value, unit: 'Spirit' },
          { id: 'used', label: 'Reserved Spirit', value: -used.value, unit: 'Spirit' },
        ] } };
  return {
    capacity: spiritCapacity,
    knownUsed,
    used,
    remaining,
    overReserved: used.value === null || spiritCapacity.value === null ? null : used.value > spiritCapacity.value,
    groups,
  };
}

function offence(
  input: Poe2CalculationInput,
  modifiers: readonly Poe2Contribution[],
  playerAccuracy: Poe2Metric,
): Poe2CalculationResult['offence'] {
  const skill = input.skill;
  if (!skill) return null;
  const damage = {} as Record<Poe2DamageType, { min: number; max: number; average: number; afterResistance: number }>;
  let rawAverageHit = 0;
  let mitigatedAverageHit = 0;
  for (const type of poe2DamageTypes) {
    const directBase = skill.damage[type] ?? { min: 0, max: 0 };
    const weaponBase = skill.weaponDamage?.[type];
    const effectiveness = skill.damageEffectiveness ?? 0;
    const baseMin = directBase.min + (weaponBase ? weaponBase.min * effectiveness : 0);
    const baseMax = directBase.max + (weaponBase ? weaponBase.max * effectiveness : 0);
    const relevantStat = `${type}Damage` as Poe2Stat;
    const typed = modifiers.filter(modifier => modifier.stat === relevantStat);
    const flat = typed.filter(modifier => modifier.kind === 'BASE').reduce((sum, modifier) => sum + modifier.value, 0);
    const scaling = stackModifiers(0, modifiers, modifier => modifier.kind !== 'BASE' && (
      modifier.stat === relevantStat || modifier.stat === 'damage' ||
      modifier.stat === 'attackDamage' && skill.kind === 'attack' ||
      modifier.stat === 'spellDamage' && skill.kind === 'spell' ||
      modifier.stat === 'elementalDamage' && type !== 'physical' && type !== 'chaos'
    ));
    const min = Math.max(0, (baseMin + flat) * (1 + scaling.increased / 100) * scaling.more);
    const max = Math.max(0, (baseMax + flat) * (1 + scaling.increased / 100) * scaling.more);
    const average = (min + max) / 2;
    const afterResistance = average * enemyResistanceScale(type, input);
    rawAverageHit += average;
    mitigatedAverageHit += afterResistance;
    damage[type] = { min, max, average, afterResistance };
  }

  const speedStat = skill.kind === 'attack' ? 'attackSpeed' : 'castSpeed';
  const speed = stackModifiers(0, modifiers, modifier => modifier.stat === speedStat || modifier.stat === 'actionSpeed',
    'offence.speed-crit');
  const rate = (1 / skill.baseTime) * (1 + (speed.increased + (skill.baseSpeedModifier ?? 0)) / 100) * speed.more;
  let criticalChance: number | null = null;
  let criticalMultiplier: number | null = skill.critMultiplier ?? null;
  let criticalFactor = 1;
  if (skill.baseCritChance !== undefined) {
    const crit = stackModifiers(skill.baseCritChance, modifiers, modifier => modifier.stat === 'critChance',
      'offence.speed-crit');
    criticalChance = clamp(crit.value, poe2Rules.minimumCriticalChance, poe2Rules.maximumCriticalChance);
    const addedCritMultiplier = modifiers
      .filter(modifier => modifier.stat === 'critMultiplier' && modifier.kind === 'BASE')
      .reduce((sum, modifier) => sum + modifier.value, 0) / 100;
    if (criticalMultiplier !== null) {
      criticalMultiplier = Math.max(1, criticalMultiplier + addedCritMultiplier);
      criticalFactor = 1 + (criticalChance / 100) * (criticalMultiplier - 1);
    }
  }
  const chanceToHit = skill.kind === 'attack' && playerAccuracy.value !== null && input.enemy?.evasion !== undefined
    ? hitChance(input.enemy.evasion, playerAccuracy.value)
    : null;
  const hitChanceScale = chanceToHit === null ? 1 : chanceToHit / 100;
  const expectedBeforeHitChance = mitigatedAverageHit * criticalFactor;
  const averageHit = expectedBeforeHitChance * hitChanceScale;
  const dpsBeforeHitChance = expectedBeforeHitChance * rate;
  return {
    skillId: skill.id,
    ...(skill.name !== undefined ? { skillName: skill.name } : {}),
    averageHit,
    rawAverageHit,
    rate,
    dps: averageHit * rate,
    dpsBeforeHitChance,
    chanceToHit,
    criticalChance,
    criticalMultiplier,
    damage,
  };
}

function incomingHit(
  input: Poe2CalculationInput,
  resources: Poe2CalculationResult['resources'],
  resistances: Poe2CalculationResult['resistances'],
): Poe2CalculationResult['incomingHit'] {
  if (!input.incomingHit) return null;
  const armour = resources.armour.value;
  const byType = {} as Record<Poe2DamageType, { raw: number; afterDefences: number | null }>;
  let raw = 0;
  let afterDefences = 0;
  let complete = true;
  for (const type of poe2DamageTypes) {
    const amount = input.incomingHit.damage[type] ?? 0;
    const physicalArmourUnknown = type === 'physical' && amount > 0 && armour === null;
    const reduction = type === 'physical' && armour !== null ? armourReduction(armour, amount) / 100 : 0;
    const playerResistance = type === 'physical' ? 0 : resistances[type].effective;
    const taken = physicalArmourUnknown
      ? null
      : amount * (1 - reduction) * (type === 'physical' ? 1 : 1 - playerResistance / 100);
    byType[type] = { raw: amount, afterDefences: taken };
    raw += amount;
    if (taken === null) complete = false;
    else afterDefences += taken;
  }
  return { raw, afterDefences: complete ? afterDefences : null, byType };
}

/** Pure PoE2-only normalized calculation entry point. It has no storage or game-data reads. */
export function calculatePoe2(input: Poe2CalculationInput): Poe2CalculationResult {
  validate(input);
  const modifiers = collectActiveModifiers(input, input.skill?.id);
  const progression = resolveProgression(input, modifiers);
  const resourceBases = progression.resourceBases;
  const resources: Poe2CalculationResult['resources'] = {
    life: poolMetric('life', resourceBases.life, modifiers, progression.resourceComponents.life),
    mana: poolMetric('mana', resourceBases.mana, modifiers, progression.resourceComponents.mana),
    spirit: poolMetric('spirit', resourceBases.spirit, modifiers),
    energyShield: poolMetric('energyShield', resourceBases.energyShield, modifiers),
    armour: poolMetric('armour', resourceBases.armour, modifiers),
    evasion: poolMetric('evasion', resourceBases.evasion, modifiers),
    ward: poolMetric('ward', resourceBases.ward, modifiers),
  };
  const resistances = Object.fromEntries(resistanceTypes.map(type => [
    type,
    resistance(type, input.resistances?.[type] ?? 0, input.resistancePenalty ?? 0, modifiers),
  ])) as Record<Poe2ResistanceType, Poe2ResistanceResult>;
  const playerAccuracy = accuracyRating(input, progression.attributes, modifiers);
  const outgoingChance = outgoingChanceToHit(input, playerAccuracy);
  const incomingAccuracy = incomingChanceToHit(input, resources);
  const reservation = reservationResult(input, resources.spirit);
  const requirements = resolveRequirements(input, progression, modifiers);
  const diagnostics = [
    ...input.sources.flatMap(source => (source.unsupported ?? []).map(effect => ({ sourceId: source.id, effect }))),
    ...requirements.filter(row => row.status === 'unknown' || row.status === 'unmet' || row.status === 'invalid')
      .flatMap(row => row.reasons.map(effect => ({ sourceId: row.sourceId, effect }))),
    ...reservation.groups.filter(row => row.cost === null)
      .map(row => ({ sourceId: row.sourceId, effect: row.reason ?? 'Spirit reservation is unresolved.' })),
  ];
  const offenceResult = offence(input, modifiers, playerAccuracy);
  if (input.skill && offenceResult) {
    if (input.skill.baseCritChance === undefined) {
      diagnostics.push({ sourceId: `skill:${input.skill.id}`, effect: 'Base critical chance is unavailable; expected critical damage is not established.' });
    } else if (input.skill.baseCritChance > 0 && input.skill.critMultiplier === undefined) {
      diagnostics.push({ sourceId: `skill:${input.skill.id}`, effect: 'Critical damage multiplier is unavailable; expected critical damage is not established.' });
    }
    if (input.skill.kind === 'attack' && input.enemy?.evasion === undefined) {
      diagnostics.push({ sourceId: `skill:${input.skill.id}`, effect: 'Target Evasion is unavailable; attack DPS is not adjusted for hit chance.' });
    }
    for (const type of resistanceTypes) {
      if (offenceResult.damage[type].average > 0 && input.enemy?.resistances?.[type] === undefined) {
        diagnostics.push({ sourceId: `enemy:${type}`, effect: `Enemy ${type} resistance is unavailable; displayed damage uses an unmitigated assumption.` });
      }
    }
  }
  const result: Poe2CalculationResult = {
    version: 1,
    ruleset: input.ruleset,
    status: diagnostics.length ? 'partial' : 'supported-subset',
    diagnostics,
    attributes: progression.attributes,
    resources,
    resistances,
    requirements,
    reservation,
    defences: {
      playerAccuracy,
      playerEvasion: resources.evasion,
      outgoingChanceToHit: outgoingChance,
      incomingChanceToHit: incomingAccuracy.chanceToHit,
      chanceToEvadeIncomingHit: incomingAccuracy.chanceToEvade,
    },
    offence: offenceResult,
    incomingHit: incomingHit(input, resources, resistances),
    assumptions: [
      'Only normalized modifiers and the explicitly supported PoE2 subset are calculated.',
      'Class Life/Mana progression uses the pinned class base plus source-backed level and attribute additions; quest rewards are not inferred.',
      'Spirit capacity remains unavailable unless a caller supplies a known base; level alone does not imply campaign quest completion.',
      'Armour uses armour / (armour + 10 × physical hit), capped at 90%; it applies to physical hit damage only.',
      'Resistance uses a 75% default maximum and 90% modeled hard maximum; campaign penalty is explicit.',
      'Player attack hit chance against monsters uses 6 Accuracy per character level and Dexterity, plus known sources; distance is neutral unless explicitly supplied.',
      'Player Evasion uses the 7-point no-level-scaling base from official 0.3.1 notes; incoming hit chance uses the player/minion formula only when enemy Accuracy is explicit.',
      'Attack offence models a single repeating hit; spell hits do not use attack Accuracy. Unsupported multi-hit and delivery effects are excluded.',
      'Incoming hit output is per landed hit and excludes evasion, block, deflection, damage shifting, guard, Energy Shield routing, Ward, and recovery.',
      `Reference scope: ${poe2Rules.reference}; rules target: ${poe2Rules.snapshotId}.`,
    ],
  };
  const check = (value: unknown): void => {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new RangeError('PoE2 calculation overflow');
    if (value && typeof value === 'object') for (const child of Object.values(value)) check(child);
  };
  check(result);
  return result;
}

/** Resolves only requirements for preview surfaces that evaluate many candidates. */
export function calculatePoe2Requirements(input: Poe2CalculationInput): Poe2RequirementResult[] {
  validate(input);
  const modifiers = collectActiveModifiers(input, input.skill?.id);
  const progression = resolveProgression(input, modifiers);
  return resolveRequirements(input, progression, modifiers);
}

export { accuracyAtDistance, armourReduction, hitChance, playerHitChance, poe2RuleRegistry, poe2Rules } from './rules.ts';
export type {
  Poe2Breakdown,
  Poe2CalculationInput,
  Poe2CalculationResult,
  Poe2Modifier,
  Poe2Pool,
  Poe2Stat,
} from './model.ts';
