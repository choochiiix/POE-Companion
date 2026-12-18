import { armourReduction, clamp, hitChance, poe2Rules } from './rules.ts';
import type {
  Poe2Breakdown,
  Poe2CalculationInput,
  Poe2CalculationResult,
  Poe2Contribution,
  Poe2DamageType,
  Poe2Modifier,
  Poe2ModifierSource,
  Poe2Pool,
  Poe2ResistanceResult,
  Poe2ResistanceType,
  Poe2Stat,
} from './model.ts';
import { poe2DamageTypes } from './model.ts';

const pools: readonly Poe2Pool[] = ['life', 'mana', 'spirit', 'energyShield', 'armour', 'evasion', 'ward'];
const resistanceTypes: readonly Poe2ResistanceType[] = ['fire', 'cold', 'lightning', 'chaos'];
const stats: readonly string[] = [
  ...pools, 'strength', 'dexterity', 'intelligence', 'damage', 'attackDamage', 'spellDamage',
  'elementalDamage', 'attackSpeed', 'castSpeed', 'actionSpeed', 'critChance', 'critMultiplier',
  'accuracy', ...poe2DamageTypes.map(type => `${type}Damage`),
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
  if (modifier.conditions?.some(condition => typeof condition !== 'string') ||
      modifier.notConditions?.some(condition => typeof condition !== 'string')) {
    throw new TypeError(`Invalid modifier conditions in source ${source.id}`);
  }
}

function validate(input: Poe2CalculationInput): void {
  if (!input || input.version !== 1 || typeof input.ruleset !== 'string') {
    throw new TypeError('Invalid PoE2 calculation input version or ruleset');
  }
  if (!Array.isArray(input.sources)) throw new TypeError('PoE2 calculation sources must be an array');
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
    assertFiniteNonNegative(value as number, `${pool} base`);
  }
  for (const value of Object.values(input.resistances ?? {})) {
    if (!Number.isFinite(value)) throw new RangeError('PoE2 resistance values must be finite');
  }
  if (input.resistancePenalty !== undefined && !Number.isFinite(input.resistancePenalty)) {
    throw new RangeError('PoE2 resistance penalty must be finite');
  }
  if (input.skill) {
    if (!input.skill.id || !['attack', 'spell'].includes(input.skill.kind)) {
      throw new TypeError('Invalid PoE2 skill input');
    }
    assertFiniteNonNegative(input.skill.baseTime, 'PoE2 skill base time');
    if (input.skill.baseTime === 0) throw new RangeError('PoE2 skill base time must be above zero');
    for (const range of [...Object.values(input.skill.damage), ...Object.values(input.skill.weaponDamage ?? {})]) {
      if (!range) continue;
      assertFiniteNonNegative(range.min, 'PoE2 skill minimum damage');
      assertFiniteNonNegative(range.max, 'PoE2 skill maximum damage');
      if (range.max < range.min) throw new RangeError('PoE2 skill damage range is reversed');
    }
    for (const value of [input.skill.baseCritChance, input.skill.critMultiplier, input.skill.accuracy]) {
      if (value !== undefined && !Number.isFinite(value)) throw new RangeError('PoE2 skill values must be finite');
    }
    if (input.skill.baseCritChance !== undefined && (input.skill.baseCritChance < 0 || input.skill.baseCritChance > 100)) {
      throw new RangeError('PoE2 base critical chance must be between 0 and 100');
    }
    if (input.skill.critMultiplier !== undefined && input.skill.critMultiplier < 1) {
      throw new RangeError('PoE2 critical multiplier must be at least 1');
    }
    if (input.skill.accuracy !== undefined && input.skill.accuracy < 0) {
      throw new RangeError('PoE2 accuracy must be non-negative');
    }
    if (input.skill.damageEffectiveness !== undefined &&
        (!Number.isFinite(input.skill.damageEffectiveness) || input.skill.damageEffectiveness < 0)) {
      throw new RangeError('PoE2 damage effectiveness must be finite and non-negative');
    }
  }
  if (input.enemy) {
    for (const value of [input.enemy.accuracy, input.enemy.evasion]) {
      if (value !== undefined) assertFiniteNonNegative(value, 'PoE2 enemy accuracy/evasion');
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

function activeModifiers(input: Poe2CalculationInput, skillId?: string): Poe2Contribution[] {
  const conditions = new Set(input.conditions ?? []);
  return input.sources.flatMap(source => source.modifiers
    .filter(modifier => modifier.conditions?.every(condition => conditions.has(condition)) ?? true)
    .filter(modifier => !modifier.notConditions?.some(condition => conditions.has(condition)))
    .filter(modifier => modifier.skillId === undefined || modifier.skillId === skillId)
    .filter(modifier => modifier.weaponSet === undefined || modifier.weaponSet === input.weaponSet)
    .map(modifier => ({ ...modifier, sourceId: source.id })));
}

function multiplyMore(modifiers: readonly Poe2Contribution[]): number {
  return modifiers.reduce((product, modifier) => product * (1 + modifier.value / 100), 1);
}

function breakdown(
  baseValue: number,
  modifiers: readonly Poe2Contribution[],
  relevant: (modifier: Poe2Contribution) => boolean,
): Poe2Breakdown {
  const matching = modifiers.filter(relevant);
  const flat = matching.filter(modifier => modifier.kind === 'BASE');
  const increased = matching.filter(modifier => modifier.kind === 'INC');
  const more = matching.filter(modifier => modifier.kind === 'MORE');
  const base = baseValue + flat.reduce((sum, modifier) => sum + modifier.value, 0);
  const increasedValue = increased.reduce((sum, modifier) => sum + modifier.value, 0);
  const moreValue = multiplyMore(more);
  const value = base * (1 + increasedValue / 100) * moreValue;
  if (!Number.isFinite(value)) throw new RangeError('PoE2 calculation overflow');
  return { base, increased: increasedValue, more: moreValue, value, contributions: matching };
}

function poolMetric(pool: Poe2Pool, base: number | undefined, modifiers: readonly Poe2Contribution[]) {
  if (base === undefined) return { value: null, reason: `No base ${pool} value was supplied.` } as const;
  const result = breakdown(base, modifiers, modifier => modifier.stat === pool);
  return { value: result.value, breakdown: result } as const;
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

function offence(
  input: Poe2CalculationInput,
  modifiers: readonly Poe2Contribution[],
): Poe2CalculationResult['offence'] {
  const skill = input.skill;
  if (!skill) return null;
  const damage = {} as Record<Poe2DamageType, { min: number; max: number; average: number }>;
  let averageHit = 0;
  for (const type of poe2DamageTypes) {
    const directBase = skill.damage[type] ?? { min: 0, max: 0 };
    const weaponBase = skill.weaponDamage?.[type];
    const effectiveness = skill.damageEffectiveness ?? 0;
    const base = {
      min: directBase.min + (weaponBase ? weaponBase.min * effectiveness : 0),
      max: directBase.max + (weaponBase ? weaponBase.max * effectiveness : 0),
    };
    const relevantStat = `${type}Damage` as Poe2Stat;
    const damageBreakdown = breakdown(0, modifiers, modifier => {
      if (modifier.stat === relevantStat) return true;
      if (modifier.stat === 'damage') return modifier.kind !== 'BASE';
      if (modifier.stat === 'attackDamage') return skill.kind === 'attack' && modifier.kind !== 'BASE';
      if (modifier.stat === 'spellDamage') return skill.kind === 'spell' && modifier.kind !== 'BASE';
      return modifier.stat === 'elementalDamage' && type !== 'physical' && type !== 'chaos' && modifier.kind !== 'BASE';
    });
    const flat = modifiers
      .filter(modifier => modifier.stat === relevantStat && modifier.kind === 'BASE')
      .reduce((sum, modifier) => sum + modifier.value, 0);
    const scale = (1 + damageBreakdown.increased / 100) * damageBreakdown.more;
    const min = (base.min + flat) * scale;
    const max = (base.max + flat) * scale;
    const average = (min + max) / 2;
    const afterResistance = average * enemyResistanceScale(type, input);
    averageHit += afterResistance;
    damage[type] = { min, max, average };
  }

  const speedStat = skill.kind === 'attack' ? 'attackSpeed' : 'castSpeed';
  const speed = breakdown(0, modifiers, modifier =>
    modifier.stat === speedStat || modifier.stat === 'actionSpeed',
  );
  const rate = (1 / skill.baseTime) * (1 + speed.increased / 100) * speed.more;
  let criticalChance: number | null = null;
  let criticalFactor = 1;
  if (skill.baseCritChance !== undefined && skill.critMultiplier !== undefined) {
    const critMods = modifiers.filter(modifier => modifier.stat === 'critChance');
    const flat = critMods.filter(modifier => modifier.kind === 'BASE').reduce((sum, modifier) => sum + modifier.value, 0);
    const increased = critMods.filter(modifier => modifier.kind === 'INC').reduce((sum, modifier) => sum + modifier.value, 0);
    const more = multiplyMore(critMods.filter(modifier => modifier.kind === 'MORE'));
    criticalChance = clamp((skill.baseCritChance + flat) * (1 + increased / 100) * more, 0, 100);
    // PoB's CritMultiplier stat is additive in percentage points (BASE), while
    // skill.critMultiplier is normalized as a factor (e.g. 1.5 = 150%).
    const addedCritMultiplier = modifiers
      .filter(modifier => modifier.stat === 'critMultiplier' && modifier.kind === 'BASE')
      .reduce((sum, modifier) => sum + modifier.value, 0) / 100;
    criticalFactor = 1 + (criticalChance / 100) * (skill.critMultiplier + addedCritMultiplier - 1);
  }

  let chanceToHit: number | null = null;
  if (skill.kind === 'attack') {
    const enemyEvasion = input.enemy?.evasion;
    const accuracyMods = modifiers.filter(modifier => modifier.stat === 'accuracy');
    const flatAccuracy = accuracyMods.filter(modifier => modifier.kind === 'BASE').reduce((sum, modifier) => sum + modifier.value, 0);
    const accuracyIncreased = accuracyMods.filter(modifier => modifier.kind === 'INC').reduce((sum, modifier) => sum + modifier.value, 0);
    const playerAccuracy = skill.accuracy === undefined
      ? undefined
      : Math.max(0, (skill.accuracy + flatAccuracy) * (1 + accuracyIncreased / 100) * multiplyMore(accuracyMods.filter(modifier => modifier.kind === 'MORE')));
    if (enemyEvasion !== undefined && playerAccuracy !== undefined) chanceToHit = hitChance(enemyEvasion, playerAccuracy);
  }
  const hitChanceScale = chanceToHit === null ? 1 : chanceToHit / 100;
  return {
    skillId: skill.id,
    ...(skill.name !== undefined ? { skillName: skill.name } : {}),
    averageHit: averageHit * criticalFactor * hitChanceScale,
    rate,
    dps: averageHit * criticalFactor * hitChanceScale * rate,
    chanceToHit,
    criticalChance,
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
  const modifiers = activeModifiers(input, input.skill?.id);
  const resources: Poe2CalculationResult['resources'] = {
    life: poolMetric('life', input.pools.life, modifiers),
    mana: poolMetric('mana', input.pools.mana, modifiers),
    spirit: poolMetric('spirit', input.pools.spirit, modifiers),
    energyShield: poolMetric('energyShield', input.pools.energyShield, modifiers),
    armour: poolMetric('armour', input.pools.armour, modifiers),
    evasion: poolMetric('evasion', input.pools.evasion, modifiers),
    ward: poolMetric('ward', input.pools.ward, modifiers),
  };
  const resistances = Object.fromEntries(resistanceTypes.map(type => [
    type,
    resistance(type, input.resistances?.[type] ?? 0, input.resistancePenalty ?? 0, modifiers),
  ])) as Record<Poe2ResistanceType, Poe2ResistanceResult>;
  const output: Poe2CalculationResult = {
    version: 1,
    ruleset: input.ruleset,
    status: input.sources.some(source => source.unsupported?.length) ? 'partial' : 'supported-subset',
    diagnostics: input.sources.flatMap(source => (source.unsupported ?? []).map(effect => ({ sourceId: source.id, effect }))),
    resources,
    resistances,
    offence: offence(input, modifiers),
    incomingHit: incomingHit(input, resources, resistances),
    assumptions: [
      'Only normalized modifier records and the explicitly supported PoE2 subset are calculated.',
      'Armour uses armour / (armour + 10 × physical hit), capped at 90%; it applies to physical hit damage only.',
      'Resistance uses a 75% default maximum and 90% hard maximum; the supplied campaign penalty is explicit.',
      'Attack hit chance is shown only when both player accuracy and enemy evasion are supplied; distance and level adjustments are not inferred.',
      'Offence models one repeating hit or spell, independent speed modifiers, average hit damage, and expected critical damage only when crit inputs are supplied.',
      'Incoming hit output excludes evasion, block, deflection, damage shifting, guard, Energy Shield routing, Ward, recovery, ailments, damage over time, and special mechanics.',
      `Reference scope: ${poe2Rules.reference}; rules target: ${poe2Rules.snapshotId}.`,
    ],
  };
  // Guard against invalid intermediate values even when the input was finite.
  const check = (value: unknown): void => {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new RangeError('PoE2 calculation overflow');
    if (value && typeof value === 'object') for (const child of Object.values(value)) check(child);
  };
  check(output);
  return output;
}

export { armourReduction, hitChance, poe2Rules };
export type { Poe2Breakdown, Poe2CalculationInput, Poe2CalculationResult, Poe2Modifier, Poe2Pool, Poe2Stat };
