import {
  accuracyAtDistance,
  armourReduction,
  clamp,
  deriveBaseAccuracy,
  hitChance,
  playerHitChance,
  poe2Rules,
} from './rules.ts';
import { collectActiveModifiers, moreMultiplier, stackModifiers } from './modifiers.ts';
import { resolvePoe2ReservationCosts } from './spirit-reservation.ts';
import { resolveProgression } from './progression.ts';
import { campaignRewardContributions, campaignSpiritStateKnown, validatePoe2CampaignRewardState,
  unknownCampaignRewardIds } from './campaign.ts';
import { evaluatePoe2Phase4Eligibility } from './eligibility.ts';
import type {
  Poe2Attribute,
  Poe2Breakdown,
  Poe2CalculationInput,
  Poe2CalculationResult,
  Poe2Contribution,
  Poe2DamageType,
  Poe2Metric,
  Poe2MetricValidity,
  Poe2Modifier,
  Poe2ModifierSource,
  Poe2Pool,
  Poe2RequirementResult,
  Poe2ReservationGroupInput,
  Poe2ReservationGroupResult,
  Poe2ResistanceResult,
  Poe2ResistanceType,
  Poe2Stat,
  Poe2UnsupportedIssue,
} from './model.ts';
import { poe2DamageTypes, poe2DefenceItemClasses } from './model.ts';

const pools: readonly Poe2Pool[] = ['life', 'mana', 'spirit', 'energyShield', 'armour', 'evasion', 'ward'];
const attributes: readonly Poe2Attribute[] = ['strength', 'dexterity', 'intelligence'];
const resistanceTypes: readonly Poe2ResistanceType[] = ['fire', 'cold', 'lightning', 'chaos'];
const stats: readonly string[] = [
  ...pools, ...attributes, 'damage', 'attackDamage', 'spellDamage', 'elementalDamage',
  'attackSpeed', 'castSpeed', 'actionSpeed', 'critChance', 'critMultiplier', 'accuracy',
  'reservationEfficiency', 'physicalDamageReduction', ...poe2DamageTypes.map(type => `${type}Damage`),
  ...resistanceTypes.flatMap(type => [`${type}Resistance`, `${type}MaximumResistance`]),
];
const issueDomains: readonly string[] = ['strength', 'dexterity', 'intelligence', 'life', 'mana',
  'spirit', 'reservation', 'armour', 'evasion', 'energyShield', 'ward', 'accuracy', 'resistance',
  ...resistanceTypes.map(type => `${type}Resistance`), 'offence', 'mitigation', 'stunThreshold',
  'recovery', 'minion', 'ailment', 'movement', 'duration', 'area', 'projectile'];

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
  if (modifier.kind === 'BASE' && ['attackSpeed', 'castSpeed', 'actionSpeed'].includes(modifier.stat)) {
    throw new TypeError(`PoE2 speed requires an increased or more modifier in source ${source.id}`);
  }
  if (modifier.stat === 'physicalDamageReduction' && modifier.kind !== 'BASE') {
    throw new TypeError(`Physical damage reduction requires flat percentage points in source ${source.id}`);
  }
  if (modifier.weaponSet !== undefined && ![1, 2, 3].includes(modifier.weaponSet)) {
    throw new RangeError(`Invalid weapon-set scope in source ${source.id}`);
  }
  if (modifier.scope !== undefined && modifier.scope !== 'local' && modifier.scope !== 'global') {
    throw new TypeError(`Invalid modifier scope in source ${source.id}`);
  }
  const defencePool = ['armour', 'evasion', 'energyShield'].includes(modifier.stat);
  if (modifier.equipmentDefence !== undefined &&
      (!defencePool || modifier.kind !== 'BASE' || source.kind !== 'equipment' ||
       ![...poe2DefenceItemClasses, 'Other'].includes(modifier.equipmentDefence.itemClass) ||
       typeof modifier.equipmentDefence.itemId !== 'string' || !modifier.equipmentDefence.itemId)) {
    throw new TypeError(`Invalid equipment defence in source ${source.id}`);
  }
  if (modifier.equippedDefenceClass !== undefined &&
      (!defencePool || modifier.kind !== 'INC' || !poe2DefenceItemClasses.includes(modifier.equippedDefenceClass))) {
    throw new TypeError(`Invalid equipped defence scope in source ${source.id}`);
  }
  if (modifier.skillKind !== undefined &&
      (!['attack', 'spell'].includes(modifier.skillKind) ||
       !['damage', 'attackDamage', 'spellDamage', 'elementalDamage', 'attackSpeed', 'castSpeed',
         'actionSpeed', 'critChance', 'critMultiplier', 'accuracy',
         ...poe2DamageTypes.map(type => `${type}Damage`)].includes(modifier.stat))) {
    throw new TypeError(`Invalid skill-kind scope in source ${source.id}`);
  }
  if (modifier.damageRange !== undefined) {
    const range = modifier.damageRange;
    if (!range || modifier.scope === 'local' || modifier.kind !== 'BASE' || modifier.value !== 0 ||
        !poe2DamageTypes.some(type => modifier.stat === `${type}Damage`) ||
        !Number.isFinite(range.min) || !Number.isFinite(range.max) || range.min < 0 || range.max < range.min) {
      throw new TypeError(`Invalid added damage range in source ${source.id}`);
    }
  }
  if (modifier.damageEndpoint !== undefined &&
      (modifier.damageEndpoint !== 'maximum' || modifier.stat !== 'physicalDamage' ||
       modifier.kind !== 'MORE' || modifier.value < 0 || modifier.scope === 'local')) {
    throw new TypeError(`Invalid maximum physical hit modifier in source ${source.id}`);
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
  validatePoe2CampaignRewardState(input.campaignRewards);
  const sourceIds = new Set<string>();
  for (const source of input.sources) {
    if (!source || typeof source.id !== 'string' || !source.id || sourceIds.has(source.id) ||
        !Array.isArray(source.modifiers)) throw new TypeError('Invalid or duplicate PoE2 modifier source');
    sourceIds.add(source.id);
    if (source.unsupportedIssues !== undefined && (!Array.isArray(source.unsupportedIssues) ||
      source.unsupportedIssues.some((issue: Poe2UnsupportedIssue) => !issue || typeof issue.effect !== 'string' ||
        !Array.isArray(issue.domains) || issue.domains.some((domain: string) => !issueDomains.includes(domain))))) {
      throw new TypeError(`Invalid unsupported issue in source ${source.id}`);
    }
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
  const reservationIds = new Set<string>();
  for (const group of input.reservationGroups ?? []) {
    validateReservationGroup(group);
    if (reservationIds.has(group.sourceId)) {
      throw new TypeError(`Duplicate PoE2 reservation source ${group.sourceId}`);
    }
    reservationIds.add(group.sourceId);
  }
  if (input.skill) {
    if (!input.skill.id || !['attack', 'spell'].includes(input.skill.kind)) {
      throw new TypeError('Invalid PoE2 skill input');
    }
    if (input.skill.baseTime !== undefined) assertFiniteNonNegative(input.skill.baseTime, 'PoE2 skill base time');
    if (input.skill.baseTime === 0) throw new RangeError('PoE2 skill base time must be above zero');
    if (input.skill.baseSpeedModifier !== undefined &&
        (!Number.isFinite(input.skill.baseSpeedModifier) || input.skill.baseSpeedModifier < -100)) {
      throw new RangeError('PoE2 skill speed modifier must be finite and at least -100');
    }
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
    const conversion = input.skill.intrinsicPhysicalConversion;
    if (conversion && (input.skill.kind !== 'attack' || !['fire', 'cold', 'lightning', 'chaos'].includes(conversion.destination) ||
        !Number.isFinite(conversion.percent) || conversion.percent < 0 || conversion.percent > 100)) {
      throw new RangeError('Invalid intrinsic physical conversion');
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
    if (support.lifePercentPerSpirit !== undefined)
      assertFiniteNonNegative(support.lifePercentPerSpirit, `${group.sourceId} life reservation conversion`);
    if (support.level !== undefined && (!Number.isInteger(support.level) || support.level < 1)) {
      throw new TypeError(`Invalid support level in ${group.sourceId}`);
    }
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
  const scoped = modifiers.filter(modifier => modifier.stat === pool && modifier.equippedDefenceClass !== undefined);
  const raw = stackModifiers(base, modifiers,
    modifier => modifier.stat === pool && modifier.equippedDefenceClass === undefined, ruleId);
  // Scoped increases join the global increased pool for each matching item's
  // locally resolved property. Global more multipliers still apply to that term.
  const scopedValue = modifiers.reduce((total, property) => {
    if (property.stat !== pool || !property.equipmentDefence) return total;
    const increase = scoped.reduce((sum, modifier) =>
      sum + (modifier.equippedDefenceClass === property.equipmentDefence!.itemClass ? modifier.value : 0), 0);
    return total + property.value * increase / 100 * raw.more;
  }, 0);
  const adjusted = scoped.length ? { ...raw, value: raw.value + scopedValue,
    contributions: [...raw.contributions, ...scoped] } : raw;
  if (!Number.isFinite(adjusted.value)) throw new RangeError('PoE2 calculation overflow');
  const value = Math.max(0, Math.round(adjusted.value));
  return {
    value,
    breakdown: { ...adjusted, value, ...(components ? { components } : {}) },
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
  const value = Math.max(0, Math.round(raw.value + localWeaponAccuracy));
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
  if (input.skill.mechanicProfile?.alwaysHits) return { value: 100 };
  const evasion = input.enemy?.evasion;
  if (playerAccuracy.value === null || evasion === undefined) {
    return { value: null, reason: playerAccuracy.value === null
      ? (playerAccuracy.reason ?? 'Player Accuracy is unavailable.') : 'Target Evasion was not supplied.' };
  }
  const effectiveAccuracy = input.enemy?.distanceMeters === undefined
    ? playerAccuracy.value : accuracyAtDistance(playerAccuracy.value, input.enemy.distanceMeters);
  const chance = hitChance(evasion, effectiveAccuracy);
  return { value: chance, breakdown: {
    base: playerAccuracy.value, increased: 0, more: 1, value: chance,
    contributions: [], ruleId: 'defence.accuracy-evasion',
    components: [
      { id: 'accuracy', label: 'Attacker Accuracy', value: playerAccuracy.value, unit: 'rating' },
      ...(effectiveAccuracy !== playerAccuracy.value ? [{ id: 'distance-adjusted-accuracy',
        label: `Accuracy after the ${input.enemy?.distanceMeters} m range penalty`, value: effectiveAccuracy, unit: 'rating' }] : []),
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
      const uncertain = input.sources.flatMap(source =>
        sourceIssuesAffectingMetric(source, `attributes.${attribute}`, input)
          .map(effect => `${source.id}: ${effect}`));
      if (uncertain.length) {
        reasons.push(`Effective ${attribute} for the requirement is unresolved (${uncertain.join(', ')}).`);
        continue;
      }
      const current = progression.attributes[attribute].value;
      if (current === null) { reasons.push(`Effective ${attribute} is unavailable.`); continue; }
      if (current < required) {
        const unknownRewards = unknownCampaignRewardIds(input, attribute);
        if (unknownRewards.length) {
          reasons.push(`Campaign reward state could change effective ${attribute} for this requirement: ${unknownRewards.join(', ')}.`);
        } else {
          deficits[attribute] = required - current;
        }
      }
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

function reservationResult(
  input: Poe2CalculationInput,
  spiritCapacity: Poe2Metric,
  capacityAuthoritative: boolean,
  life: Poe2Metric,
): Poe2CalculationResult['reservation'] {
  const groups: Poe2ReservationGroupResult[] = [];
  let knownUsed = 0;
  let incomplete = false;
  let lifePercent = 0;
  for (const group of input.reservationGroups ?? []) {
    if (group.weaponSet !== (input.weaponSet ?? 1) || !group.enabled || !group.persistent) continue;
    const row = resolvePoe2ReservationCosts(group);
    if (row.cost === null) incomplete = true;
    else knownUsed += row.cost;
    lifePercent += row.lifePercent ?? 0;
    groups.push({ sourceId: group.sourceId, skillId: group.skillId,
      ...(group.statSetId !== undefined ? { statSetId: group.statSetId } : {}),
      ...(group.partId !== undefined ? { partId: group.partId } : {}),
      ...(group.supports !== undefined ? { supports: group.supports.map(support => ({ ...support })) } : {}),
      ...(group.name ? { name: group.name } : {}), level: group.level, cost: row.cost,
      ...(row.lifePercent ? { lifePercent: row.lifePercent } : {}),
      ...(row.reason ? { reason: row.reason } : {}) });
  }
  const used: Poe2Metric = incomplete
    ? { value: null, reason: 'At least one enabled persistent skill has an unresolved reservation cost.' }
    : { value: knownUsed, breakdown: { base: knownUsed, increased: 0, more: 1, value: knownUsed,
      contributions: [], ruleId: 'resources.spirit-reservation' } };
  const remaining: Poe2Metric = spiritCapacity.value === null || used.value === null || !capacityAuthoritative
    ? { value: null, reason: spiritCapacity.value === null
      ? spiritCapacity.reason ?? 'Spirit capacity is unknown.' : used.value === null
        ? used.reason ?? 'Spirit use is incomplete.'
        : 'Known Spirit subtotal cannot establish remaining capacity while permanent reward state is unknown.' }
    : { value: spiritCapacity.value - used.value,
      breakdown: { base: spiritCapacity.value, increased: -used.value, more: 1,
        value: spiritCapacity.value - used.value, contributions: [], ruleId: 'resources.spirit-reservation',
        components: [
          { id: 'capacity', label: 'Maximum Spirit', value: spiritCapacity.value, unit: 'Spirit' },
          { id: 'used', label: 'Reserved Spirit', value: -used.value, unit: 'Spirit' },
        ] } };
  const lifeKnown = !lifePercent || (life.value !== null &&
    !unknownCampaignRewardIds(input, 'life').length &&
    !input.sources.some(source => sourceIssuesAffectingMetric(source, 'resources.life', input).length));
  const lifeReserved = incomplete || !lifeKnown ? null : Math.ceil((life.value ?? 0) * lifePercent / 100);
  const lifeRemaining = !lifePercent ? 0 : lifeReserved === null || life.value === null ? null : life.value - lifeReserved;
  return {
    capacity: spiritCapacity,
    knownUsed,
    used,
    remaining,
    overReserved: used.value === null || spiritCapacity.value === null || !capacityAuthoritative || lifeRemaining === null
      ? null : used.value > spiritCapacity.value || (lifePercent > 0 && lifeRemaining <= 0),
    ...(lifePercent ? { lifeReserved, lifeRemaining } : {}),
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
  let nonCriticalHitAfterResistance = 0;
  let criticalHitAfterResistance = 0;
  const speedStat = skill.kind === 'attack' ? 'attackSpeed' : 'castSpeed';
  if (modifiers.some(modifier => (modifier.stat === speedStat || modifier.stat === 'actionSpeed') &&
      modifier.kind === 'MORE' && modifier.value < -100)) {
    throw new RangeError('PoE2 more speed factor must be non-negative');
  }
  const speed = stackModifiers(0, modifiers, modifier => modifier.stat === speedStat || modifier.stat === 'actionSpeed',
    'offence.speed-crit');
  if (speed.increased < -100 || !Number.isFinite(speed.more)) {
    throw new RangeError('PoE2 global speed factor must be finite and non-negative');
  }
  const rate = skill.baseTime === undefined ? null : (1 / skill.baseTime) * (1 + (skill.kind === 'attack' ? skill.baseSpeedModifier ?? 0 : 0) / 100) *
    (1 + speed.increased / 100) * speed.more;
  if (rate !== null && (!Number.isFinite(rate) || rate < 0)) throw new RangeError('PoE2 activation rate must be finite and non-negative');
  const criticalBonus = stackModifiers(((skill.critMultiplier ?? poe2Rules.baseCriticalMultiplier) - 1) * 100,
    modifiers, modifier => modifier.stat === 'critMultiplier', 'offence.speed-crit').value;
  const criticalMultiplier = 1 + Math.max(0, criticalBonus) / 100;
  const effectiveAccuracy = playerAccuracy.value !== null && input.enemy?.distanceMeters !== undefined
    ? accuracyAtDistance(playerAccuracy.value, input.enemy.distanceMeters) : playerAccuracy.value;
  const chanceToHit = skill.kind === 'attack' && skill.mechanicProfile?.alwaysHits ? 100
    : skill.kind === 'attack' && effectiveAccuracy !== null && input.enemy?.evasion !== undefined
    ? hitChance(input.enemy.evasion, effectiveAccuracy)
    : null;
  const hitChanceScale = chanceToHit === null ? 1 : chanceToHit / 100;
  const baseCrit = skill.baseCritChance === undefined ? null : clamp(
    stackModifiers(skill.baseCritChance, modifiers, modifier => modifier.stat === 'critChance', 'offence.speed-crit').value,
    poe2Rules.minimumCriticalChance,
    poe2Rules.maximumCriticalChance,
  );
  const criticalChance = baseCrit === null ? null
    : baseCrit * (skill.kind === 'attack' && chanceToHit !== null ? hitChanceScale : 1);
  const criticalScale = criticalMultiplier;
  const unscaled = Object.fromEntries(poe2DamageTypes.map(type => {
    const direct = skill.damage[type];
    const weapon = skill.weaponDamage?.[type];
    const effectiveness = skill.damageEffectiveness ?? 0;
    const flat = modifiers.filter(modifier => modifier.stat === `${type}Damage` && modifier.kind === 'BASE');
    return [type, {
      min: (direct?.min ?? 0) + (weapon?.min ?? 0) * effectiveness +
        flat.reduce((sum, modifier) => sum + (modifier.damageRange?.min ?? modifier.value), 0) * effectiveness,
      max: (direct?.max ?? 0) + (weapon?.max ?? 0) * effectiveness +
        flat.reduce((sum, modifier) => sum + (modifier.damageRange?.max ?? modifier.value), 0) * effectiveness,
    }];
  })) as Record<Poe2DamageType, { min: number; max: number }>;
  const conversion = skill.intrinsicPhysicalConversion;
  if (conversion) {
    const fraction = conversion.percent / 100;
    const physical = unscaled.physical;
    unscaled[conversion.destination].min += physical.min * fraction;
    unscaled[conversion.destination].max += physical.max * fraction;
    physical.min *= (100 - conversion.percent) / 100;
    physical.max *= (100 - conversion.percent) / 100;
  }
  for (const type of poe2DamageTypes) {
    const { min: baseMin, max: baseMax } = unscaled[type];
    const relevantStat = `${type}Damage` as Poe2Stat;
    const scaling = stackModifiers(0, modifiers, modifier => modifier.kind !== 'BASE' && !modifier.damageEndpoint && (
      modifier.stat === relevantStat || modifier.stat === 'damage' ||
      modifier.stat === 'attackDamage' && skill.kind === 'attack' ||
      modifier.stat === 'spellDamage' && skill.kind === 'spell' ||
      modifier.stat === 'elementalDamage' && type !== 'physical' && type !== 'chaos'
    ));
    const scaledMin = Math.max(0, baseMin * (1 + scaling.increased / 100) * scaling.more);
    const maximumScale = type === 'physical'
      ? moreMultiplier(modifiers.filter(modifier => modifier.damageEndpoint === 'maximum')) : 1;
    const scaledMax = Math.max(0, baseMax * (1 + scaling.increased / 100) * scaling.more * maximumScale);
    // PoB2 rounds the final minimum and maximum damage rolls to game integers in calcDamage.
    const min = Math.floor(scaledMin + 0.5);
    const max = Math.floor(scaledMax + 0.5);
    const average = (min + max) / 2;
    const resistanceScale = enemyResistanceScale(type, input);
    const afterResistance = average * resistanceScale;
    const criticalAverage = average * criticalScale;
    rawAverageHit += average;
    nonCriticalHitAfterResistance += afterResistance;
    criticalHitAfterResistance += criticalAverage * resistanceScale;
    damage[type] = { min, max, average, afterResistance };
  }
  const criticalWeight = criticalChance === null ? 0 : criticalChance / 100;
  const expectedLandedHit = nonCriticalHitAfterResistance * (1 - criticalWeight) +
    criticalHitAfterResistance * criticalWeight;
  const averageHit = expectedLandedHit * hitChanceScale;
  const dpsBeforeHitChance = rate === null ? null : expectedLandedHit * rate;
  return {
    skillId: skill.id,
    ...(skill.name !== undefined ? { skillName: skill.name } : {}),
    averageHit,
    rawAverageHit,
    rate,
    dps: rate === null ? null : averageHit * rate,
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
  modifiers: readonly Poe2Contribution[],
): Poe2CalculationResult['incomingHit'] {
  if (!input.incomingHit) return null;
  const armour = resources.armour.value;
  const flatPhysicalReduction = clamp(modifiers.filter(modifier => modifier.stat === 'physicalDamageReduction')
    .reduce((sum, modifier) => sum + modifier.value, 0), 0, poe2Rules.physicalReductionCap);
  const byType = {} as Record<Poe2DamageType, { raw: number; afterDefences: number | null }>;
  let raw = 0;
  let afterDefences = 0;
  let complete = true;
  for (const type of poe2DamageTypes) {
    const amount = input.incomingHit.damage[type] ?? 0;
    const physicalArmourUnknown = type === 'physical' && amount > 0 && armour === null;
    const reduction = type === 'physical' && armour !== null
      ? clamp(armourReduction(armour, amount) + flatPhysicalReduction, 0, poe2Rules.physicalReductionCap) / 100 : 0;
    const playerResistance = type === 'physical' ? 0 : resistances[type].effective;
    const rawTaken = physicalArmourUnknown
      ? null
      : amount * (1 - reduction) * (type === 'physical' ? 1 : 1 - playerResistance / 100);
    const taken = rawTaken === null ? null : Math.round(rawTaken);
    byType[type] = { raw: amount, afterDefences: taken };
    raw += amount;
    if (taken === null) complete = false;
    else afterDefences += taken;
  }
  return { raw, afterDefences: complete ? afterDefences : null, byType };
}

/** Inputs consumed by each metric, including derived inputs. */
function metricDependencies(metricId: string, input: Poe2CalculationInput): Set<string> {
  const dependencies = new Set<string>();
  const add = (...values: string[]) => values.forEach(value => dependencies.add(value));
  if (metricId === 'attributes.strength') add('strength');
  if (metricId === 'attributes.dexterity') add('dexterity');
  if (metricId === 'attributes.intelligence') add('intelligence');
  if (metricId === 'resources.life') add('life', 'strength');
  if (metricId === 'resources.mana') add('mana', 'intelligence');
  if (metricId === 'resources.spirit' || metricId === 'reservation.capacity') add('spirit');
  if (metricId === 'reservation.used') add('reservation');
  if (metricId === 'reservation.remaining') add('spirit', 'reservation');
  if (metricId === 'resources.armour') add('armour');
  if (metricId === 'resources.evasion' || metricId === 'defences.playerEvasion' ||
      metricId === 'defences.incomingChanceToHit' || metricId === 'defences.chanceToEvadeIncomingHit') add('evasion');
  if (metricId === 'resources.energyShield') add('energyShield');
  if (metricId === 'resources.ward') add('ward');
  if (metricId.startsWith('resistances.')) add('resistance', metricId.slice('resistances.'.length) + 'Resistance');
  if (metricId === 'defences.playerAccuracy' || (!input.skill?.mechanicProfile?.alwaysHits &&
      (metricId === 'defences.outgoingChanceToHit' ||
      (metricId.startsWith('offence.') && input.skill?.kind === 'attack')))) add('accuracy', 'dexterity');
  if (metricId.startsWith('offence.')) add('offence');
  if (metricId === 'incomingHit.afterDefences') {
    add('mitigation');
    if ((input.incomingHit?.damage.physical ?? 0) > 0) add('armour');
    for (const type of resistanceTypes) {
      if ((input.incomingHit?.damage[type] ?? 0) > 0) add('resistance', type + 'Resistance');
    }
  }
  return dependencies;
}

function unsupportedAffectsMetric(effect: string, metricId: string, input: Poe2CalculationInput): boolean {
  const text = effect.toLowerCase();
  // Unknown gem quality can change the skill's hit, reservation, or granted
  // effects. A generic quality diagnostic does not identify the affected stat.
  if (/\b(?:skill|support|gem)\b/.test(text) && /quality/.test(text) &&
      /missing|invalid|unresolved|not normalized|unavailable/.test(text)) {
    return metricDependencies(metricId, input).size > 0;
  }
  const calculationText = text.replace(/\bmovement speed\b/g, '');
  const domains = new Set<string>();
  if (/\blife\b/.test(calculationText)) domains.add('life');
  if (/\bstrength\b/.test(calculationText)) domains.add('strength');
  if (/\bmana\b/.test(calculationText)) domains.add('mana');
  if (/\bintelligence\b/.test(calculationText)) domains.add('intelligence');
  if (/\bdexterity\b/.test(calculationText)) domains.add('dexterity');
  if (/\baccuracy\b/.test(calculationText)) domains.add('accuracy');
  if (/\battributes?\b/.test(calculationText)) {
    domains.add('strength'); domains.add('dexterity'); domains.add('intelligence');
  }
  if (/\bspirit\b/.test(calculationText)) domains.add('spirit');
  if (/reservation|\breserv(?:e|es|ed|ing)\b|persistent/.test(calculationText)) domains.add('reservation');
  if (/armou?r|defen[cs]e/.test(calculationText)) domains.add('armour');
  if (/defen[cs]e/.test(calculationText)) { domains.add('evasion'); domains.add('energyShield'); }
  if (/evasion/.test(calculationText)) domains.add('evasion');
  if (/energy shield|\bes\b/.test(calculationText)) domains.add('energyShield');
  if (/resistan|\bresist\b/.test(calculationText)) domains.add('resistance');
  if (/damage[^\n.]*\b(?:taken|recouped)\b|damage (?:from|is taken) as|taken as|damage shifting|\b(?:take|takes|taking|recoup)\b[^\n.]*damage/.test(calculationText)) domains.add('mitigation');
  if (/\b(?:unknown|unresolved) (?:conditional )?damage\b/.test(calculationText)) domains.add('mitigation');
  if (/\bward\b/.test(calculationText)) domains.add('ward');
  if (/damage|conversion|penetration|projectile|\bskill\b|\bsupport\b|\battack\b|\bspell\b|critical|\bcrit\b|\bhit\b|\bspeed\b/.test(calculationText)) {
    domains.add('offence');
  }
  if (/\b(?:skill|support)\b/.test(calculationText) &&
      /no normalized|unresolved (?:skill|support) effect|mechanics (?:are )?unresolved/.test(calculationText)) {
    return metricDependencies(metricId, input).size > 0;
  }
  const dependencies = metricDependencies(metricId, input);
  if (!domains.size) return dependencies.size > 0 && !/^\s*(?:[+-]?\d+(?:\.\d+)?%?\s+)?(?:increased |reduced )?movement speed\s*$/.test(text);
  return [...domains].some(domain => dependencies.has(domain));
}

function sourceIssuesAffectingMetric(source: Poe2ModifierSource, metricId: string, input: Poe2CalculationInput): string[] {
  const dependencies = metricDependencies(metricId, input);
  const structured = (source.unsupportedIssues ?? []).filter(issue => issue.domains.length === 0
    ? dependencies.size > 0 : issue.domains.some(domain => dependencies.has(domain))).map(issue => issue.effect);
  return [...structured, ...(source.unsupported ?? []).filter(effect => unsupportedAffectsMetric(effect, metricId, input))];
}

function requirementAffectsMetric(
  requirement: Poe2RequirementResult,
  metricId: string,
  input: Poe2CalculationInput,
): boolean {
  if (requirement.sourceId.startsWith('skill-group:')) {
    if (requirement.itemId === input.skill?.id &&
        (metricId.startsWith('offence.') || metricId === 'defences.outgoingChanceToHit')) return true;
    return metricId.startsWith('reservation.') &&
      input.reservationGroups?.some(group => group.sourceId === requirement.sourceId && group.persistent) === true;
  }
  if (requirement.sourceId.startsWith('support:')) {
    return metricId.startsWith('offence.') || metricId.startsWith('reservation.');
  }
  const source = input.sources.find(row => row.id === requirement.sourceId);
  if (source && sourceIssuesAffectingMetric(source, metricId, input).length) return true;
  if (source?.modifiers.some(modifier => {
    const stat = modifier.stat;
    const dependencies = metricDependencies(metricId, input);
    if (dependencies.has(stat)) return true;
    if (stat.endsWith('MaximumResistance')) return dependencies.has(stat.replace('MaximumResistance', 'Resistance'));
    if (stat.endsWith('Resistance')) return dependencies.has(stat);
    if (['damage', 'attackDamage', 'spellDamage', 'elementalDamage', 'physicalDamage', 'fireDamage',
      'coldDamage', 'lightningDamage', 'chaosDamage', 'attackSpeed', 'castSpeed', 'actionSpeed',
      'critChance', 'critMultiplier'].includes(stat)) return dependencies.has('offence');
    return false;
  })) return true;
  // Weapon requirements affect an attack's equipped damage even when the base
  // weapon contributes no separately normalized modifier rows.
  return requirement.sourceId.startsWith(`weapon-set-${input.weaponSet ?? 1}:`) &&
    input.skill?.kind === 'attack' &&
    (metricId.startsWith('offence.') || metricId === 'defences.outgoingChanceToHit');
}

function metricValidity(
  input: Poe2CalculationInput,
  modifiers: readonly Poe2Contribution[],
  resolvedAttributes: Poe2CalculationResult['attributes'],
  resources: Poe2CalculationResult['resources'],
  resistances: Poe2CalculationResult['resistances'],
  defences: Poe2CalculationResult['defences'],
  requirements: readonly Poe2RequirementResult[],
  reservation: Poe2CalculationResult['reservation'],
  offenceResult: Poe2CalculationResult['offence'],
  hit: Poe2CalculationResult['incomingHit'],
  diagnostics: Poe2CalculationResult['diagnostics'],
): Readonly<Record<string, Poe2MetricValidity>> {
  const unsupportedFor = (metricId: string) => input.sources.flatMap(source => sourceIssuesAffectingMetric(source, metricId, input)
    .map(effect => `${source.id}: ${effect}`));
  const diagnosticReasons = diagnostics.map(row => `${row.sourceId}: ${row.effect}`);
  const validity: Record<string, Poe2MetricValidity> = {};
  const define = (id: string, value: number | null | undefined, reasons: string[] = []) => {
    if (value === null || value === undefined || !Number.isFinite(value)) {
      validity[id] = { status: 'unavailable', reasons: [...new Set([...reasons, 'No authoritative numeric value is available.'])] };
      return;
    }
    const relevantRequirements = requirements.filter(row => requirementAffectsMetric(row, id, input));
    const illegal = relevantRequirements.filter(row => row.status === 'unmet' || row.status === 'invalid')
      .flatMap(row => row.reasons.length
        ? row.reasons.map(reason => `${row.sourceId}: ${reason}`)
        : [`${row.sourceId}: equipment or skill requirements are ${row.status}.`]);
    const unresolved = relevantRequirements.filter(row => row.status === 'unknown')
      .flatMap(row => row.reasons.length ? row.reasons.map(reason => `${row.sourceId}: ${reason}`)
        : [`${row.sourceId}: equipment or skill requirements are unknown.`]);
    const unsupported = unsupportedFor(id);
    const allReasons = [...new Set([...illegal, ...unsupported, ...unresolved, ...reasons])];
    const status = illegal.length ? 'illegal' : unsupported.length ? 'unsupported'
      : allReasons.length ? 'conditional' : 'verified';
    validity[id] = { status, reasons: allReasons };
  };
  const campaignReasons = (metric: string) => {
    const ids = unknownCampaignRewardIds(input, metric);
    return ids.length ? [`Campaign reward context is unknown for ${metric}: ${ids.join(', ')}.`] : [];
  };

  for (const attribute of attributes) {
    define(`attributes.${attribute}`, resolvedAttributes[attribute].value, campaignReasons(attribute));
  }
  for (const pool of pools) {
    define(`resources.${pool}`, resources[pool].value,
      pool === 'life' || pool === 'mana' || pool === 'spirit' ? campaignReasons(pool) : []);
  }
  for (const type of resistanceTypes) {
    define(`resistances.${type}`, resistances[type].effective, campaignReasons(`${type}Resistance`));
  }
  define('defences.playerAccuracy', defences.playerAccuracy.value,
  campaignReasons('dexterity'));
  define('defences.playerEvasion', defences.playerEvasion.value);
  define('defences.outgoingChanceToHit', defences.outgoingChanceToHit.value, [
    ...(input.skill?.mechanicProfile?.alwaysHits ? [] : campaignReasons('dexterity')),
    ...(defences.outgoingChanceToHit.value === null
      ? ['Player Accuracy, target Evasion, and attack distance context are required for an authoritative outgoing chance to hit.'] : []),
  ]);
  define('defences.incomingChanceToHit', defences.incomingChanceToHit.value,
    defences.incomingChanceToHit.value === null
      ? ['Enemy Accuracy and player Evasion are required for an authoritative incoming chance to hit.'] : []);
  define('defences.chanceToEvadeIncomingHit', defences.chanceToEvadeIncomingHit.value,
    defences.chanceToEvadeIncomingHit.value === null
      ? ['Enemy Accuracy and player Evasion are required for an authoritative incoming chance to evade.'] : []);
  const endpointReasons = input.skill?.intrinsicPhysicalConversion?.percent &&
    modifiers.some(modifier => modifier.damageEndpoint === 'maximum')
    ? ['Maximum physical hit scaling with physical conversion is unverified.'] : [];
  if (input.skill?.kind === 'attack' && offenceResult) {
    const reasons = [...endpointReasons, ...(input.skill?.mechanicProfile?.alwaysHits ? [] : campaignReasons('dexterity'))];
    if (offenceResult.chanceToHit === null) reasons.push('Attacker Accuracy and target Evasion are both required for authoritative attack hit DPS.');
    for (const type of resistanceTypes) {
      if (offenceResult.damage[type].average > 0 && input.enemy?.resistances?.[type] === undefined) {
        reasons.push(`Target ${type} resistance is required for authoritative damage.`);
      }
    }
    if (offenceResult.criticalChance === null ||
        (offenceResult.criticalChance > 0 && offenceResult.criticalMultiplier === null)) {
      reasons.push('Critical chance and multiplier are required for authoritative expected damage.');
    }
    define('offence.averageHit', offenceResult.averageHit, [...reasons, ...(input.skill.mechanicProfile?.hitReasons ?? [])]);
    define('offence.dps', offenceResult.dps, [...reasons, ...(offenceResult.rate === null ? ['Skill activation timing is required for authoritative DPS.'] : []), ...(input.skill.mechanicProfile?.hitReasons ?? []),
      ...(input.skill.mechanicProfile?.dpsReasons ?? [])]);
  } else if (offenceResult) {
    const reasons: string[] = [...endpointReasons];
    for (const type of resistanceTypes) {
      if (offenceResult.damage[type].average > 0 && input.enemy?.resistances?.[type] === undefined) {
        reasons.push(`Target ${type} resistance is required for authoritative damage.`);
      }
    }
    if (offenceResult.criticalChance === null ||
        (offenceResult.criticalChance > 0 && offenceResult.criticalMultiplier === null)) {
      reasons.push('Critical chance and multiplier are required for authoritative expected damage.');
    }
    define('offence.averageHit', offenceResult.averageHit, [...reasons, ...(input.skill?.mechanicProfile?.hitReasons ?? [])]);
    define('offence.dps', offenceResult.dps, [...reasons, ...(offenceResult.rate === null ? ['Skill activation timing is required for authoritative DPS.'] : []), ...(input.skill?.mechanicProfile?.hitReasons ?? []),
      ...(input.skill?.mechanicProfile?.dpsReasons ?? [])]);
  } else {
    define('offence.averageHit', null, diagnosticReasons);
    define('offence.dps', null, diagnosticReasons);
  }
  define('reservation.capacity', reservation.capacity.value, campaignReasons('spirit'));
  define('reservation.used', reservation.used.value, reservation.used.reason ? [reservation.used.reason] : []);
  define('reservation.remaining', reservation.remaining.value, [
    ...campaignReasons('spirit'), ...(reservation.remaining.reason ? [reservation.remaining.reason] : []),
    ...(reservation.lifeReserved && validity['resources.life']?.status !== 'verified'
      ? ['Maximum Life is not verified for the converted reservation.'] : []),
  ]);
  const incomingReasons = hit ? poe2DamageTypes.flatMap(type => {
    if (type === 'physical' || hit.byType[type].raw <= 0) return [];
    return campaignReasons(`${type}Resistance`);
  }) : ['No incoming-hit scenario was supplied.'];
  define('incomingHit.afterDefences', hit?.afterDefences ?? null, incomingReasons);
  return validity;
}

/** Pure PoE2-only normalized calculation entry point. It has no storage or game-data reads. */
function activeModifiers(input: Poe2CalculationInput): Poe2Contribution[] {
  return collectActiveModifiers(input, input.skill?.id)
    .filter(modifier => modifier.skillKind === undefined || modifier.skillKind === input.skill?.kind);
}

export function calculatePoe2(input: Poe2CalculationInput): Poe2CalculationResult {
  validate(input);
  const modifiers = [...activeModifiers(input), ...campaignRewardContributions(input)]
    .sort((left, right) => left.sourceId.localeCompare(right.sourceId) || left.id.localeCompare(right.id));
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
    resistance(type, input.resistances?.[type] ?? 0,
      type === 'chaos' ? 0 : input.resistancePenalty ?? 0, modifiers),
  ])) as Record<Poe2ResistanceType, Poe2ResistanceResult>;
  const playerAccuracy = accuracyRating(input, progression.attributes, modifiers);
  const outgoingChance = outgoingChanceToHit(input, playerAccuracy);
  const incomingAccuracy = incomingChanceToHit(input, resources);
  const reservation = reservationResult(input, resources.spirit, campaignSpiritStateKnown(input), resources.life);
  const requirements = resolveRequirements(input, progression, modifiers);
  const diagnostics: Array<{ sourceId: string; effect: string; domains?: readonly import('./model.ts').Poe2IssueDomain[] }> = [
    ...input.sources.flatMap(source => (source.unsupported ?? []).map(effect => ({ sourceId: source.id, effect }))),
    ...input.sources.flatMap(source => (source.unsupportedIssues ?? []).map(issue => ({ sourceId: source.id, effect: issue.effect, domains: issue.domains }))),
    ...(['strength', 'dexterity', 'intelligence', 'life', 'mana', 'spirit',
      'fireResistance', 'coldResistance', 'lightningResistance'] as const)
      .flatMap(metric => {
        const unknown = unknownCampaignRewardIds(input, metric);
        return unknown.length ? [{ sourceId: 'campaign:rewards',
          effect: `${metric} reward state is unknown (${unknown.join(', ')}); the calculated value is a known subtotal.` }] : [];
      }),
    ...requirements.filter(row => row.status === 'unknown' || row.status === 'unmet' || row.status === 'invalid')
      .flatMap(row => row.reasons.map(effect => ({ sourceId: row.sourceId, effect }))),
    ...reservation.groups.filter(row => row.cost === null)
      .map(row => ({ sourceId: row.sourceId, effect: row.reason ?? 'Spirit reservation is unresolved.' })),
  ];
  const missingAddedEffectiveness = input.skill !== undefined && input.skill.damageEffectiveness === undefined &&
    modifiers.some(modifier => modifier.kind === 'BASE' && poe2DamageTypes.some(type => modifier.stat === `${type}Damage`) &&
      (modifier.damageRange ? modifier.damageRange.max !== 0 : modifier.value !== 0));
  if (missingAddedEffectiveness) diagnostics.push({ sourceId: `skill:${input.skill!.id}`,
    effect: 'Added damage effectiveness is unavailable for the selected skill.' });
  const offenceResult = missingAddedEffectiveness ? null : offence(input, modifiers, playerAccuracy);
  if (input.skill && offenceResult) {
    if (input.skill.baseCritChance === undefined) {
      diagnostics.push({ sourceId: `skill:${input.skill.id}`, effect: 'Base critical chance is unavailable; expected critical damage is not established.' });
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
    resistancePenalty: input.resistancePenalty ?? 0,
    ...(input.skill ? { skillIdentity: { skillId: input.skill.id, skillPart: input.skill.skillPart ?? 1,
      ...(input.skill.mechanicProfile ? { mechanicProfile: input.skill.mechanicProfile } : {}),
      supportMechanicsVerified: input.skill.supportMechanicsVerified === true,
      ...(input.skill.skillDefinitionId === undefined ? {} : { skillDefinitionId: input.skill.skillDefinitionId }),
      ...(input.skill.statSetId === undefined ? {} : { statSetId: input.skill.statSetId }),
      supportIds: input.sources.filter(source => source.id.startsWith('support:'))
        .map(source => source.id.slice('support:'.length)).sort() } } : {}),
    ...(input.character ? { characterIdentity: {
      ...(input.character.className === undefined ? {} : { className: input.character.className }),
      ...(input.character.level === undefined ? {} : { level: input.character.level }),
    } } : {}),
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
    incomingHit: incomingHit(input, resources, resistances, modifiers),
    assumptions: [
      'Only normalized modifiers and the explicitly supported PoE2 subset are calculated.',
      'Class Life/Mana progression uses the pinned class base plus source-backed level and attribute additions; quest rewards are included only when their individual states are explicit.',
      'Omitted campaign reward IDs remain unknown; affected values are known subtotals and are gated from authoritative comparison.',
      'Armour uses armour / (armour + 10 × physical hit), capped at 90%; it applies to physical hit damage only.',
      'Resistance uses a 75% default maximum and 90% modeled hard maximum; campaign penalty is explicit.',
      'Player attack hit chance against monsters uses 6 Accuracy per character level and Dexterity, plus known sources; distance is neutral unless explicitly supplied.',
      'Player Evasion uses the 7-point no-level-scaling base from official 0.3.1 notes; incoming hit chance uses the player/minion formula only when enemy Accuracy is explicit.',
      'Attack offence models a single repeating hit; spell hits do not use attack Accuracy. Unsupported multi-hit and delivery effects are excluded.',
      'Incoming hit output is per landed hit and excludes evasion, block, deflection, damage shifting, guard, Energy Shield routing, Ward, and recovery.',
      `Reference scope: ${poe2Rules.reference}; rules target: ${poe2Rules.snapshotId}.`,
    ],
    validity: {},
  };
  const validity = metricValidity(input, modifiers, result.attributes, result.resources, result.resistances,
    result.defences, result.requirements, result.reservation, result.offence, result.incomingHit, result.diagnostics);
  const completed: Poe2CalculationResult = { ...result, validity };
  const check = (value: unknown): void => {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new RangeError('PoE2 calculation overflow');
    if (value && typeof value === 'object') for (const child of Object.values(value)) check(child);
  };
  check(completed);
  return completed;
}

/** True when runtime inputs are complete for an implemented metric; this is not formula validation. */
export function isPoe2MetricInputComplete(result: Poe2CalculationResult, metricId: string): boolean {
  return result.validity[metricId]?.status === 'verified';
}

/** True only when runtime inputs, independent numerical evidence, and required legality are established. */
export function isPoe2MetricAuthoritative(
  result: Poe2CalculationResult,
  metricId: string,
  legality?: Parameters<typeof evaluatePoe2Phase4Eligibility>[0]['legality'],
  context?: Parameters<typeof evaluatePoe2Phase4Eligibility>[0]['context'],
): boolean {
  return evaluatePoe2Phase4Eligibility({ result, metricId,
    ...(legality ? { legality } : {}), ...(context ? { context } : {}) }).status === 'eligible';
}

/** Resolves only requirements for preview surfaces that evaluate many candidates. */
export function calculatePoe2Requirements(input: Poe2CalculationInput): Poe2RequirementResult[] {
  validate(input);
  const modifiers = activeModifiers(input);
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
