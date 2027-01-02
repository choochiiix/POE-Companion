import { calculatePoe2UpfrontManaCost } from './upfront-mana-cost.ts';
import { groundEquipmentRequirements } from './equipment-dependencies.ts';
import { initialContagion } from './initial-contagion.ts';
import { hitDelivery } from './delivery.ts';
import { roundCriticalChancePercent } from './critical-chance-rounding.ts';
import { combineDualWieldHands } from './dual-wield-aggregation.ts';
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
import { resolveAttackBlockChance } from './shield-block-scaling.ts';
import { isPoe2ReservationInWeaponSet, resolvePoe2ReservationCosts } from './spirit-reservation.ts';
import { resolveProgression } from './progression.ts';
import { resistanceTransformStats, resistanceTransformsFromModifiers, transformResistanceModifiers } from './resistance-passive-transforms.ts';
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
  'blockChance', 'blockChanceMax', 'blockChanceMaxOverride',
  ...resistanceTransformStats,
  'projectileSpeed', 'bowProjectileSpeedConversion',
  ...pools, ...attributes, 'damage', 'attackDamage', 'spellDamage', 'elementalDamage',
  'accuracyPenalty',
  'evadeChanceMax', 'physicalDamageReductionMax',
  'nonMinionReservationEfficiency',
  'physicalPreventedLifeRecoup', 'damageGainAs', 'elementalPenetration', ...resistanceTypes.map(type => `${type}Penetration`),
  'evasionGainAsArmour', 'armourDefense', 'armourAppliesToElemental', 'armourAppliesToChaos', 'evasionAppliesToPhysical',
  'elementalDamageTaken',
  'maximumLifeOverride', 'spellBaseCritChanceOverride', 'cannotGainSpiritFromEquipment', 'noSpiritOverride',
  'chaosDamageImmunity', 'bleedingImmunity',
  'doubledInherentAttributeBonuses',
  'halvedLifeFromStrength', 'noManaOverride',
  'excessAttackHitCriticalChance',
  'gemRequirementsUseHighestAttribute',
  'attackSpeed', 'castSpeed', 'actionSpeed', 'critChance', 'critMultiplier', 'cannotCrit', 'accuracy',
  'quiverEffect', 'jewelleryEffect', 'reservationEfficiency', 'spiritReservationEfficiency', 'scopedReservationEfficiencyMore', 'heraldReservationEfficiency', 'physicalDamageReduction', 'attributeRequirements', 'itemAttributeRequirements', 'weaponAttributeRequirements',
  ...poe2DamageTypes.map(type => `${type}Damage`),
  ...resistanceTypes.flatMap(type => [`${type}Resistance`, `${type}MaximumResistance`]),
];
const issueDomains: readonly string[] = ['strength', 'dexterity', 'intelligence', 'life', 'mana',
  'spirit', 'reservation', 'armour', 'evasion', 'energyShield', 'ward', 'accuracy', 'resistance',
  ...resistanceTypes.map(type => `${type}Resistance`), 'offence', 'mitigation', 'stunThreshold',
  'recovery', 'minion', 'ailment', 'movement', 'duration', 'area', 'projectile', 'cost', 'thorns', 'utility'];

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
  if (modifier.stat === 'physicalPreventedLifeRecoup' && (modifier.kind !== 'BASE' || modifier.value < 0))
    throw new RangeError('Invalid physical prevention recoup percentage');
  if (modifier.stat === 'damageGainAs' || modifier.gainAs !== undefined) {
    const gain = modifier.gainAs;
    if (modifier.stat !== 'damageGainAs' || modifier.kind !== 'BASE' || !gain ||
        !(gain.from === 'all' || poe2DamageTypes.includes(gain.from)) ||
        !poe2DamageTypes.includes(gain.to) || modifier.value < 0) {
      throw new TypeError(`Invalid damage gain in source ${source.id}`);
    }
  }
  if ((modifier.stat === 'elementalPenetration' || resistanceTypes.some(type => modifier.stat === `${type}Penetration`)) &&
      (modifier.kind !== 'BASE' || modifier.value < 0)) {
    throw new TypeError(`Invalid penetration in source ${source.id}`);
  }
  if (modifier.stat === 'bowProjectileSpeedConversion' && (modifier.kind !== 'BASE' || modifier.value !== 1 ||
      modifier.perAttribute || modifier.perResource || modifier.perEquippedDefence || modifier.lowestAttribute)) {
    throw new TypeError('Bow projectile speed conversion requires an unscaled flag.');
  }
  if (modifier.stat === 'projectileSpeed' && modifier.kind === 'BASE') {
    throw new TypeError('Projectile speed requires increased or more modifiers.');
  }
  if (['blockChanceMax', 'blockChanceMaxOverride'].includes(modifier.stat) && modifier.kind !== 'BASE') {
    throw new TypeError('Block chance maximum requires a flat value.');
  }
  if (modifier.perBlockChance && (modifier.stat !== 'damage' || modifier.kind !== 'INC' ||
      !Number.isFinite(modifier.perBlockChance.divisor) || modifier.perBlockChance.divisor <= 0 ||
      modifier.perAttribute || modifier.perResource || modifier.perEquippedDefence || modifier.lowestAttribute)) {
    throw new TypeError('Invalid block chance damage scaling.');
  }
  if (modifier.stat === 'doubledInherentAttributeBonuses' &&
      (modifier.kind !== 'BASE' || modifier.value !== 1)) {
    throw new TypeError('Doubled inherent attribute bonuses require a flag value of 1.');
  }
  if (modifier.stat === 'gemRequirementsUseHighestAttribute' &&
      (modifier.kind !== 'BASE' || modifier.value !== 1)) {
    throw new TypeError('Highest-attribute gem requirements require a flag value of 1.');
  }
  if (modifier.stat === 'excessAttackHitCriticalChance' &&
      (modifier.kind !== 'BASE' || modifier.value < 0 || modifier.value > 100)) {
    throw new TypeError('Excess attack hit critical chance requires a percentage from 0 to 100.');
  }
  if (['evadeChanceMax', 'physicalDamageReductionMax'].includes(modifier.stat) &&
      (modifier.kind !== 'BASE' || modifier.value < 0 || modifier.value > 100)) {
    throw new RangeError(`Invalid defence cap in source ${source.id}`);
  }
  if (modifier.stat === 'armourDefense' &&
      (modifier.kind !== 'BASE' || modifier.value < -100 || modifier.value > 900 ||
       modifier.perAttribute || modifier.perResource || modifier.perEquippedDefence || modifier.lowestAttribute)) {
    throw new RangeError(`Invalid Armour defense multiplier in source ${source.id}`);
  }
  if (['armourAppliesToElemental', 'armourAppliesToChaos', 'evasionAppliesToPhysical'].includes(modifier.stat) &&
      (modifier.kind !== 'BASE' || modifier.value < 0 || modifier.value > 1000 ||
       modifier.perAttribute || modifier.perResource || modifier.perEquippedDefence || modifier.lowestAttribute)) {
    throw new RangeError(`Invalid Armour application in source ${source.id}`);
  }
  if (modifier.stat === 'elementalDamageTaken' &&
      (modifier.kind !== 'MORE' || modifier.value < -100 || modifier.value > 0 ||
       modifier.perAttribute || modifier.perResource || modifier.perEquippedDefence || modifier.lowestAttribute)) {
    throw new RangeError(`Invalid elemental damage taken multiplier in source ${source.id}`);
  }
  if (modifier.stat === 'accuracyPenalty' && modifier.kind !== 'INC') {
    throw new TypeError('Accuracy penalty requires increased/reduced modifiers.');
  }
  if (modifier.stat === 'spellBaseCritChanceOverride' &&
      (modifier.kind !== 'BASE' || modifier.value < 0 || modifier.value > 100 ||
       modifier.perAttribute || modifier.perResource || modifier.perEquippedDefence || modifier.lowestAttribute)) {
    throw new TypeError(`Invalid spell base critical chance override in source ${source.id}`);
  }
  if (['maximumLifeOverride', 'cannotGainSpiritFromEquipment', 'noSpiritOverride',
       'halvedLifeFromStrength', 'noManaOverride',
       'chaosDamageImmunity', 'bleedingImmunity'].includes(modifier.stat) &&
      (modifier.kind !== 'BASE' || modifier.value !== 1 || modifier.perAttribute || modifier.perResource ||
       modifier.perEquippedDefence || modifier.lowestAttribute)) {
    throw new TypeError(`Invalid keystone override in source ${source.id}`);
  }
  if (modifier.stat === 'evasionGainAsArmour' &&
      (modifier.kind !== 'BASE' || modifier.value < 0 || modifier.equipmentDefence ||
       modifier.equippedDefenceClass || modifier.perAttribute || modifier.perResource ||
       modifier.perEquippedDefence || modifier.lowestAttribute)) {
    throw new TypeError(`Invalid Evasion gain as Armour in source ${source.id}`);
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
  if (['attributeRequirements', 'itemAttributeRequirements', 'weaponAttributeRequirements'].includes(modifier.stat) && modifier.kind !== 'INC') {
    throw new TypeError('Attribute requirements require increased/reduced modifiers.');
  }
  if (['quiverEffect', 'jewelleryEffect'].includes(modifier.stat) && modifier.kind !== 'INC') {
    throw new TypeError('Item bonus effect requires increased/reduced modifiers.');
  }
  if (['reservationEfficiency', 'spiritReservationEfficiency', 'heraldReservationEfficiency'].includes(modifier.stat) && modifier.kind !== 'INC') {
    throw new TypeError('Reservation efficiency requires increased/reduced modifiers.');
  }
  if (modifier.stat === 'scopedReservationEfficiencyMore' &&
      (modifier.kind !== 'MORE' || !modifier.reservationSkillType)) {
    throw new TypeError('Scoped reservation efficiency requires more/less modifiers.');
  }
  if (modifier.reservationSkillType && (!['reservationEfficiency', 'scopedReservationEfficiencyMore'].includes(modifier.stat) ||
      !['Minion', 'CreatesUndeadMinion', 'CreatesCompanion', 'Herald', 'Meta'].includes(modifier.reservationSkillType))) {
    throw new TypeError('Invalid reservation skill type.');
  }
  if (modifier.stat === 'nonMinionReservationEfficiency' && modifier.kind !== 'MORE') {
    throw new TypeError('Non-Minion reservation efficiency requires more/less modifiers.');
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
      (!defencePool || !['INC', 'MORE'].includes(modifier.kind) || !poe2DefenceItemClasses.includes(modifier.equippedDefenceClass))) {
    throw new TypeError(`Invalid equipped defence scope in source ${source.id}`);
  }
  if (modifier.perEquippedDefence !== undefined) {
    const scale = modifier.perEquippedDefence;
    if (!['BASE', 'INC'].includes(modifier.kind) || !poe2DefenceItemClasses.includes(scale.itemClass) ||
        !Number.isFinite(scale.divisor) || scale.divisor <= 0 || !scale.pools.length ||
        (scale.percent !== undefined && (scale.divisor !== 1 || modifier.kind !== 'BASE' ||
          !Number.isFinite(scale.percent) || scale.percent < 0)) ||
        new Set(scale.pools).size !== scale.pools.length ||
        !scale.pools.every(pool => ['armour', 'evasion', 'energyShield'].includes(pool))) {
      throw new TypeError(`Invalid equipped defence scaling in source ${source.id}`);
    }
  }
  if (modifier.perAttribute !== undefined) {
    const scale = modifier.perAttribute;
    if (!attributes.includes(scale.attribute) || !Number.isFinite(scale.divisor) || scale.divisor <= 0 ||
        modifier.kind === 'MORE' || !['life', 'mana', 'energyShield', 'armour', 'evasion', 'damage',
          'attackDamage', 'spellDamage', 'attackSpeed', 'castSpeed', 'accuracy'].includes(modifier.stat) ||
        (scale.maximum !== undefined && (modifier.kind !== 'INC' || modifier.value < 0 ||
          !Number.isFinite(scale.maximum) || scale.maximum < 0))) {
      throw new TypeError(`Invalid attribute scaling in source ${source.id}`);
    }
  }
  if (modifier.perResource !== undefined || modifier.lowestAttribute !== undefined) {
    const divisor = modifier.perResource?.divisor ?? modifier.lowestAttribute?.divisor;
    const lifeScaling = modifier.perResource?.resource === 'life';
    if ((modifier.perResource && !['mana', 'life'].includes(modifier.perResource.resource)) ||
        (modifier.perResource && modifier.lowestAttribute) || modifier.perAttribute || modifier.perEquippedDefence ||
        (lifeScaling
          ? modifier.kind !== 'BASE' || !['mana', 'spirit', 'energyShield'].includes(modifier.stat)
          : modifier.kind !== 'INC' || !['damage', 'spellDamage', 'attackDamage'].includes(modifier.stat)) ||
        divisor === undefined || !Number.isFinite(divisor) || divisor <= 0) {
      throw new TypeError(`Invalid resource or lowest-attribute scaling in source ${source.id}`);
    }
  }
  if (modifier.skillKind !== undefined &&
      (!['attack', 'spell'].includes(modifier.skillKind) ||
       !['damage', 'attackDamage', 'spellDamage', 'elementalDamage', 'attackSpeed', 'castSpeed',
         'actionSpeed', 'critChance', 'critMultiplier', 'accuracy', 'damageGainAs', 'elementalPenetration',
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
  if (modifier.weaponAccuracyPercent !== undefined &&
      (!Number.isFinite(modifier.weaponAccuracyPercent) || modifier.weaponAccuracyPercent < 0 ||
       modifier.stat !== 'physicalDamage' || modifier.kind !== 'BASE' || modifier.value !== 0 ||
       modifier.skillKind !== 'attack' || modifier.damageRange || modifier.perAttribute ||
       modifier.perResource || modifier.perEquippedDefence || modifier.lowestAttribute)) {
    throw new TypeError(`Invalid weapon Accuracy scaling in source ${source.id}`);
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
    if (input.skill.hitsPerUse !== undefined &&
        (!Number.isSafeInteger(input.skill.hitsPerUse) || input.skill.hitsPerUse < 1)) {
      throw new RangeError('PoE2 hits per use must be a positive safe integer');
    }
    if (input.skill.verifiedSupportIds !== undefined &&
        (!Array.isArray(input.skill.verifiedSupportIds) ||
         input.skill.verifiedSupportIds.some(id => typeof id !== 'string' || !id.trim()) ||
         new Set(input.skill.verifiedSupportIds).size !== input.skill.verifiedSupportIds.length)) {
      throw new TypeError('PoE2 verified support identities must be unique nonempty strings');
    }
    if (input.skill.dualWield) {
      if (input.skill.kind !== 'attack' ||
          !['alternating', 'separate-hits'].includes(input.skill.dualWield.mode)) {
        throw new TypeError('Invalid PoE2 dual-wield mode');
      }
      for (const hand of [input.skill.dualWield.mainHand, input.skill.dualWield.offHand]) {
        if (!hand || !hand.weaponDamage) throw new TypeError('PoE2 dual-wield hand damage is required');
        for (const range of Object.values(hand.weaponDamage)) {
          if (!range) continue;
          assertFiniteNonNegative(range.min, 'PoE2 hand minimum damage');
          assertFiniteNonNegative(range.max, 'PoE2 hand maximum damage');
          if (range.max < range.min) throw new RangeError('PoE2 hand damage range is reversed');
        }
        for (const value of [hand.baseTime, hand.baseSpeedModifier, hand.baseCritChance,
          hand.critMultiplier, hand.accuracy, hand.weaponBaseAccuracy]) {
          if (value !== undefined && !Number.isFinite(value)) throw new RangeError('PoE2 hand values must be finite');
        }
        if ((hand.baseTime !== undefined && hand.baseTime <= 0) ||
            (hand.baseSpeedModifier !== undefined && hand.baseSpeedModifier < -100) ||
            (hand.baseCritChance !== undefined && (hand.baseCritChance < 0 || hand.baseCritChance > 100)) ||
            (hand.critMultiplier !== undefined && hand.critMultiplier < 1) ||
            (hand.accuracy !== undefined && hand.accuracy < 0) ||
            (hand.weaponBaseAccuracy !== undefined && hand.weaponBaseAccuracy < 0))
          throw new RangeError('Invalid PoE2 dual-wield hand values');
      }
    }
    if (input.skill.baseTime !== undefined) assertFiniteNonNegative(input.skill.baseTime, 'PoE2 skill base time');
    if (input.skill.baseTime === 0) throw new RangeError('PoE2 skill base time must be above zero');
    if (input.skill.cooldownSeconds !== undefined &&
        (!Number.isFinite(input.skill.cooldownSeconds) || input.skill.cooldownSeconds <= 0))
      throw new RangeError('PoE2 skill cooldown must be positive and finite');
    if (input.skill.attackSequence) {
      if (input.skill.kind !== 'attack' || input.skill.dualWield || input.skill.cooldownSeconds || !input.skill.attackSequence.length)
        throw new RangeError('Invalid PoE2 attack sequence');
      for (const step of input.skill.attackSequence) {
        if (!step.statSetId || ![step.uses, step.hitsPerUse].every(value => Number.isSafeInteger(value) && value > 0) ||
            !Number.isFinite(step.baseTime) || step.baseTime <= 0 || !Number.isFinite(step.damageEffectiveness) ||
            step.damageEffectiveness <= 0 || (step.damageMore !== undefined && (!Number.isFinite(step.damageMore) || step.damageMore < -100)) || (step.baseSpeedModifier !== undefined &&
              (!Number.isFinite(step.baseSpeedModifier) || step.baseSpeedModifier <= -100)))
          throw new RangeError('Invalid PoE2 attack sequence step');
      }
    }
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
      input.skill.damageEffectiveness, input.skill.weaponBaseAccuracy]) {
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
    if (input.skill.weaponBaseAccuracy !== undefined && input.skill.weaponBaseAccuracy < 0) {
      throw new RangeError('PoE2 weapon base Accuracy must be non-negative');
    }
    const single = input.skill.intrinsicPhysicalConversion;
    const splits = input.skill.intrinsicPhysicalSplits;
    const pool = splits ?? (single ? [single] : []);
    if ((splits && (single || splits.length < 2 || input.skill.attackSequence)) ||
        pool.some(part => input.skill?.kind !== 'attack' || !['fire','cold','lightning','chaos'].includes(part.destination) ||
          !Number.isFinite(part.percent) || part.percent < 0) ||
        new Set(pool.map(part => part.destination)).size !== pool.length ||
        pool.reduce((sum, part) => sum + part.percent, 0) > 100) {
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
  if (pool === 'mana') {
    const override = modifiers.find(modifier => modifier.stat === 'noManaOverride');
    if (override) return { value: 0, breakdown: {
      ...stackModifiers(0, [override], () => true, 'resources.no-mana-override'),
      base: 0, value: 0,
    } };
  }
  if (pool === 'spirit') {
    const override = modifiers.find(modifier => modifier.stat === 'noSpiritOverride');
    if (override) return { value: 0, breakdown: {
      ...stackModifiers(0, [override], () => true, 'resources.no-spirit-override'),
      base: 0, value: 0,
    } };
  }
  if (pool === 'life') {
    const override = modifiers.find(modifier => modifier.stat === 'maximumLifeOverride');
    if (override) return { value: 1, breakdown: {
      ...stackModifiers(0, [override], () => true, 'resources.maximum-life-override'),
      components: [{ id: 'override', label: 'Maximum Life override', value: 1, unit: 'points' }],
    } };
  }
  if (base === undefined) return { value: null, reason: `No known base ${pool} value was supplied.` };
  const ruleId = pool === 'life' ? 'progression.life' : pool === 'mana' ? 'progression.mana' :
    pool === 'spirit' ? 'resources.spirit-capacity' : pool === 'armour' ? 'defence.armour-hit' :
    pool === 'evasion' ? 'defence.player-evasion' : pool === 'energyShield' ? 'defence.energy-shield' : undefined;
  const scoped = modifiers.filter(modifier => modifier.stat === pool && modifier.equippedDefenceClass !== undefined);
  const stack = stackModifiers(base, modifiers,
    modifier => modifier.stat === pool && modifier.equippedDefenceClass === undefined, ruleId);
  // Global Evasion multipliers combine at percentage-point precision before
  // scaling the rating. Leave local item quality and other stat families alone.
  const multiplier = pool === 'evasion' ? Math.round(Math.round(stack.more * 1e10) / 1e8) / 100 : stack.more;
  const raw = multiplier === stack.more ? stack : { ...stack, more: multiplier,
    value: stack.base * (1 + stack.increased / 100) * multiplier };
  // Slot increases join the global increased pool. Slot more modifiers
  // multiply that item's entire scaled term independently.
  const scopedValue = modifiers.reduce((total, property) => {
    if (property.stat !== pool || !property.equipmentDefence) return total;
    const matching = scoped.filter(modifier => modifier.equippedDefenceClass === property.equipmentDefence!.itemClass);
    const increase = matching.reduce((sum, modifier) => sum + (modifier.kind === 'INC' ? modifier.value : 0), 0);
    const more = moreMultiplier(matching.filter(modifier => modifier.kind === 'MORE'));
    return total + property.value * raw.more *
      ((1 + (raw.increased + increase) / 100) * more - (1 + raw.increased / 100));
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

/** The calculation and the on-demand trace share the same pre-cap arithmetic. */
export function resistanceStages(
  type: Poe2ResistanceType,
  base: number,
  penalty: number,
  modifiers: readonly Poe2Contribution[],
) {
  const resistanceMods = modifiers.filter(modifier => modifier.stat === `${type}Resistance`);
  const maxMods = modifiers.filter(modifier => modifier.stat === `${type}MaximumResistance`);
  const invalid = maxMods.find(modifier => modifier.kind !== 'BASE');
  if (invalid) throw new TypeError(`${invalid.stat} only supports flat percentage-point modifiers`);
  const flat = base + resistanceMods.filter(mod => mod.kind === 'BASE').reduce((sum, mod) => sum + mod.value, 0);
  const increased = Math.max(0, 1 + resistanceMods.filter(mod => mod.kind === 'INC')
    .reduce((sum, mod) => sum + mod.value, 0) / 100);
  const scale = increased * moreMultiplier(resistanceMods.filter(mod => mod.kind === 'MORE'));
  return { flat, penalty, scale, beforeTruncation: (flat + penalty) * scale, resistanceMods, maxMods };
}

function resistance(
  type: Poe2ResistanceType,
  base: number,
  penalty: number,
  modifiers: readonly Poe2Contribution[],
): Poe2ResistanceResult {
  const { flat, scale, beforeTruncation, resistanceMods, maxMods } = resistanceStages(type, base, penalty, modifiers);
  const total = Math.trunc(flat * scale);
  const uncapped = Math.trunc(beforeTruncation);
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

function enemyResistanceScale(type: Poe2DamageType, input: Poe2CalculationInput, modifiers: readonly Poe2Contribution[]): number {
  if (type === 'physical') return 1;
  const resistance = input.enemy?.resistances?.[type] ?? 0;
  const penetration = modifiers.filter(modifier => modifier.stat === `${type}Penetration` ||
    modifier.stat === 'elementalPenetration' && type !== 'chaos')
    .reduce((sum, modifier) => sum + modifier.value, 0);
  // PoB2 CalcOffence.lua calcPenResist defaults the penetration floor to zero.
  const effective = resistance > 0 ? Math.max(0, resistance - penetration) : resistance;
  return Math.max(0, 1 - effective / 100);
}

function accuracyRating(
  input: Poe2CalculationInput,
  attributes: Poe2CalculationResult['attributes'],
  modifiers: readonly Poe2Contribution[],
  handAccuracy?: number,
): Poe2Metric {
  if (input.skill?.dualWield && handAccuracy === undefined) {
    const hands = [input.skill.dualWield.mainHand, input.skill.dualWield.offHand]
      .map(hand => accuracyRating(input, attributes, modifiers, hand.accuracy ?? 0));
    if (hands[0]!.value === null || hands[1]!.value === null)
      return { value: null, reason: 'Both hand Accuracy values are required.' };
    return { value: (hands[0]!.value + hands[1]!.value) / 2 };
  }
  const character = input.character;
  const dexterity = attributes.dexterity.value;
  const inherentMultiplier = modifiers.some(modifier => modifier.stat === 'doubledInherentAttributeBonuses') ? 2 : 1;
  const base = character?.baseAccuracy ?? (character && dexterity !== null
    ? deriveBaseAccuracy(character.level, dexterity) + (inherentMultiplier - 1) * poe2Rules.accuracyPerDexterity * dexterity
    : undefined);
  if (base === undefined) return { value: null, reason: 'Player Accuracy needs a known character level and Dexterity or an explicit rating.' };
  const localWeaponAccuracy = handAccuracy ?? (input.skill?.kind === 'attack' ? input.skill.accuracy ?? 0 : 0);
  const raw = stackModifiers(base + localWeaponAccuracy, modifiers, modifier => modifier.stat === 'accuracy', 'defence.accuracy-evasion');
  const value = Math.max(0, Math.round(raw.value));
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

/** AccuracyPenalty modifies the maximum distance penalty before interpolation.
 * The pinned reference floors that maximum and treats negative effective
 * Accuracy as a minimum hit chance.
 */
function adjustedAccuracyAtDistance(accuracy: number, distance: number, modifiers: readonly Poe2Contribution[]): number {
  const penalties = modifiers.filter(mod => mod.stat === 'accuracyPenalty');
  if (!penalties.length) return accuracyAtDistance(accuracy, distance);
  const increased = penalties.reduce((sum, mod) => sum + mod.value, 0);
  const maximum = Math.floor(poe2Rules.maximumPlayerAccuracyPenalty * (1 + increased / 100));
  const progress = clamp((distance - poe2Rules.noAccuracyPenaltyDistanceMeters) /
    (poe2Rules.maximumAccuracyPenaltyDistanceMeters - poe2Rules.noAccuracyPenaltyDistanceMeters), 0, 1);
  return Math.max(0, Math.floor(accuracy * (1 - progress * maximum / 100)));
}

function outgoingChanceToHit(
  input: Poe2CalculationInput,
  playerAccuracy: Poe2Metric,
  modifiers: readonly Poe2Contribution[],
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
    ? playerAccuracy.value : adjustedAccuracyAtDistance(playerAccuracy.value, input.enemy.distanceMeters, modifiers);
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
  modifiers: readonly Poe2Contribution[],
): { readonly chanceToHit: Poe2Metric; readonly chanceToEvade: Poe2Metric } {
  const accuracy = input.enemy?.accuracy;
  const evasion = resources.evasion.value;
  if (accuracy === undefined || evasion === null) {
    const reason = accuracy === undefined ? 'Enemy Accuracy was not supplied.' : resources.evasion.reason ?? 'Player Evasion is unavailable.';
    return { chanceToHit: { value: null, reason }, chanceToEvade: { value: null, reason } };
  }
  const rawChance = playerHitChance(evasion, accuracy);
  if (rawChance === null) {
    const reason = 'The player hit formula is undefined when player Evasion and enemy Accuracy are both zero.';
    return { chanceToHit: { value: null, reason }, chanceToEvade: { value: null, reason } };
  }
  const caps = modifiers.filter(mod => mod.stat === 'evadeChanceMax').map(mod => mod.value);
  const cap = caps.length ? Math.max(...caps) : 100 - poe2Rules.minimumHitChance;
  const chance = Math.max(rawChance, 100 - cap);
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
  const highestForGems = modifiers.some(mod => mod.stat === 'gemRequirementsUseHighestAttribute');
  const requirements = (input.equipment ?? []).map((item): Poe2RequirementResult => {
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
    // Support gems have no global attribute requirement multiplier in the
    // pinned reference. Level requirements are unaffected.
    const requirementIncrease = item.kind === 'support-gem' ? 0 : modifiers.reduce((sum, mod) =>
      sum + (mod.stat === 'attributeRequirements' ||
        (mod.stat === 'itemAttributeRequirements' && item.kind !== 'active-gem') ||
        (mod.stat === 'weaponAttributeRequirements' && item.kind !== 'active-gem' && item.weapon === true) ? mod.value : 0), 0);
    if (item.kind !== 'active-gem' && item.kind !== 'support-gem' && item.weapon === undefined &&
        modifiers.some(mod => mod.stat === 'weaponAttributeRequirements')) {
      reasons.push('Weapon classification is needed to resolve attribute requirements.');
    }
    for (const attribute of attributes) {
      const baseRequired = item.requiredAttributes?.[attribute];
      const required = baseRequired === undefined ? undefined :
        Math.max(0, Math.floor(baseRequired * (1 + requirementIncrease / 100)));
      if (required === undefined || required === 0) continue;
      const highest = highestForGems && item.kind === 'active-gem';
      const relevantAttributes = highest ? attributes : [attribute];
      const uncertain = input.sources.flatMap(source => relevantAttributes.flatMap(attr =>
        sourceIssuesAffectingMetric(source, `attributes.${attr}`, input)
          .map(effect => `${source.id}: ${effect}`)));
      if (uncertain.length) {
        reasons.push(`Effective ${attribute} for the requirement is unresolved (${uncertain.join(', ')}).`);
        continue;
      }
      const values = relevantAttributes.map(attr => progression.attributes[attr].value);
      const current = values.some(value => value === null) ? null : Math.max(...values as number[]);
      if (current === null) { reasons.push(`Effective ${attribute} is unavailable.`); continue; }
      if (current < required) {
        const unknownRewards = relevantAttributes.flatMap(attr => unknownCampaignRewardIds(input, attr));
        if (unknownRewards.length) {
          reasons.push(`Campaign reward state could change effective ${attribute} for this requirement: ${unknownRewards.join(', ')}.`);
        } else {
          deficits[attribute] = required - current;
        }
      }
      const withoutItem = (() => {
        const values = relevantAttributes.map(attr => {
          const base = input.character?.baseAttributes?.[attr];
          if (base === undefined) return null;
          const without = stackModifiers(base, modifiers.filter(modifier => modifier.sourceId !== item.sourceId),
            modifier => modifier.stat === attr);
          return Math.max(0, Math.round(without.value));
        });
        return values.some(value => value === null) ? null : Math.max(...values as number[]);
      })();
      if (withoutItem !== null && withoutItem < required && current >= required) {
        reasons.push(`This item's own ${attribute} modifier may be needed to meet its requirement; self-contribution legality is unresolved.`);
      }
    }
    const unmet = Object.keys(deficits).length > 0;
    const unknown = reasons.length > 0;
    const status = unmet ? 'unmet' : unknown ? 'unknown' : 'met';
    return {
      sourceId: item.sourceId,
      ...(item.itemId ? { itemId: item.itemId } : {}),
      slot: item.slot,
      status,
      deficits,
      reasons,
    };
  });
  return groundEquipmentRequirements(input, modifiers, requirements);
}

function reservationResult(
  input: Poe2CalculationInput,
  modifiers: readonly Poe2Contribution[],
  spiritCapacity: Poe2Metric,
  capacityAuthoritative: boolean,
  life: Poe2Metric,
): Poe2CalculationResult['reservation'] {
  const groups: Poe2ReservationGroupResult[] = [];
  let knownUsed = 0;
  let incomplete = false;
  let lifePercent = 0;
  for (const group of input.reservationGroups ?? []) {
    if (!isPoe2ReservationInWeaponSet(group.weaponSet, input.weaponSet ?? 1, group.skillTypes) || !group.enabled || !group.persistent) continue;
    const globalEfficiency = modifiers.reduce((sum, mod) => sum +
      (mod.stat === 'reservationEfficiency' && (!mod.reservationSkillType ||
        (group.skillTypes?.includes(mod.reservationSkillType) !== !!mod.reservationSkillTypeNegated)) ? mod.value :
        mod.stat === 'heraldReservationEfficiency' && group.skillTypes?.includes('Herald') ? mod.value : 0), 0);
    const unknownHerald = !group.skillTypes?.length && modifiers.some(mod =>
      mod.stat === 'heraldReservationEfficiency' || !!mod.reservationSkillType);
    const spiritEfficiency = modifiers.reduce((sum, mod) =>
      sum + (mod.stat === 'spiritReservationEfficiency' ? mod.value : 0), 0);
    const nonMinion = modifiers.filter(mod => mod.stat === 'nonMinionReservationEfficiency');
    const unknownMinion = !group.skillTypes?.length && nonMinion.length > 0;
    const isMinion = group.skillTypes?.some(type => type.toLowerCase() === 'minion');
    const efficiency = (group.reservationEfficiency ?? 0) + globalEfficiency;
    // More/less multiplies the efficiency factor after increased/reduced.
    const scopedMore = modifiers.filter(mod => mod.stat === 'scopedReservationEfficiencyMore' &&
      mod.reservationSkillType && (group.skillTypes?.includes(mod.reservationSkillType) !== !!mod.reservationSkillTypeNegated));
    const efficiencyMore = (isMinion || !nonMinion.length ? 1 : moreMultiplier(nonMinion)) * moreMultiplier(scopedMore);
    const row = unknownHerald || unknownMinion ? { cost: null, lifePercent: null,
      reason: 'Scoped reservation efficiency requires a known skill type.' } :
      resolvePoe2ReservationCosts({ ...group, reservationEfficiency: efficiency,
        spiritReservationEfficiency: (group.spiritReservationEfficiency ?? 0) + spiritEfficiency,
        reservationEfficiencyMore: efficiencyMore });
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
  attributes: Poe2CalculationResult['attributes'],
): Poe2CalculationResult['offence'] {
  const skill = input.skill;
  if (!skill) return null;
  if (skill.attackSequence) {
    const { attackSequence, attackSequenceSharesActivation, ...selected } = skill;
    const { baseSpeedModifier: _selectedSpeed, intrinsicPhysicalConversion: _selectedConversion,
      ...commonStepInput } = selected;
    const withStepModifier = (damageMore: number | undefined): Poe2Contribution[] => damageMore
      ? [...modifiers, { id: 'sequence-part-more', stat: 'damage', kind: 'MORE', value: damageMore,
          sourceId: 'skill:' + skill.id }] : [...modifiers];
    const baseline = offence({ ...input, skill: selected },
      withStepModifier(attackSequence.find(step => step.statSetId === selected.statSetId)?.damageMore), playerAccuracy, attributes);
    if (!baseline) return null;
    // A selected part’s delivery is not a description of the aggregate sequence.
    const { delivery: _partDelivery, ...sequenceBaseline } = baseline;
    let seconds = 0, damage = 0, beforeHitChance = 0, uses = 0;
    for (const step of attackSequence) {
      const stepModifiers = withStepModifier(step.damageMore);
      const result = offence({ ...input, skill: { ...commonStepInput, ...step } }, stepModifiers, playerAccuracy, attributes);
      if (!result || !result.rate || result.dpsBeforeHitChance === null)
        return { ...sequenceBaseline, dps: null, dpsBeforeHitChance: null };
      seconds = attackSequenceSharesActivation ? Math.max(seconds, step.uses / result.rate) : seconds + step.uses / result.rate;
      damage += step.uses * step.hitsPerUse * result.averageHit;
      beforeHitChance += step.uses * result.dpsBeforeHitChance / result.rate;
      uses = attackSequenceSharesActivation ? Math.max(uses, step.uses) : uses + step.uses;
    }
    return { ...sequenceBaseline, rate: uses / seconds, dps: damage / seconds, dpsBeforeHitChance: beforeHitChance / seconds };
  }
  if (skill.dualWield) {
    const { dualWield, hitsPerUse, baseTime: _time, baseSpeedModifier: _speed, baseCritChance: _crit,
      critMultiplier: _multiplier, accuracy: _accuracy, weaponBaseAccuracy: _baseAccuracy,
      weaponClass: _class, ...common } = skill;
    const calculateHand = (hand: typeof dualWield.mainHand) => {
      const handSkill = { ...common, ...hand };
      const handInput = { ...input, skill: handSkill };
      const handModifiers = modifiers.map(modifier => modifier.weaponAccuracyPercent === undefined
        ? modifier : { ...modifier, value: Math.ceil((hand.weaponBaseAccuracy ?? 0) * modifier.weaponAccuracyPercent / 100) });
      return offence(handInput, handModifiers, accuracyRating(handInput, attributes, handModifiers), attributes);
    };
    const main = calculateHand(dualWield.mainHand);
    const off = calculateHand(dualWield.offHand);
    if (!main || !off) return null;
    const combined = main.rate !== null && off.rate !== null && main.rate > 0 && off.rate > 0
      ? combineDualWieldHands({ time: 1 / main.rate, averageDamage: main.averageHit },
        { time: 1 / off.rate, averageDamage: off.averageHit }, dualWield.mode) : undefined;
    const mean = (a: number | null, b: number | null) => a === null || b === null ? null : (a + b) / 2;
    const damage = Object.fromEntries(poe2DamageTypes.map(type => [type, {
      min: (main.damage[type].min + off.damage[type].min) / 2,
      max: (main.damage[type].max + off.damage[type].max) / 2,
      average: (main.damage[type].average + off.damage[type].average) / 2,
      afterResistance: (main.damage[type].afterResistance + off.damage[type].afterResistance) / 2,
    }])) as NonNullable<Poe2CalculationResult['offence']>['damage'];
    const before = main.dpsBeforeHitChance !== null && off.dpsBeforeHitChance !== null &&
      main.rate !== null && off.rate !== null && main.rate > 0 && off.rate > 0
      ? ((main.dpsBeforeHitChance / main.rate + off.dpsBeforeHitChance / off.rate) / 2) *
        (combined?.speed ?? 0) * (dualWield.mode === 'separate-hits' ? 2 : 1) : null;
    return { skillId: skill.id, ...(skill.name === undefined ? {} : { skillName: skill.name }),
      averageHit: combined?.averageDamage ?? (main.averageHit + off.averageHit) / 2,
      rawAverageHit: (main.rawAverageHit + off.rawAverageHit) / 2,
      rate: combined?.speed ?? null,
      dps: combined?.dps == null ? null : combined.dps * (hitsPerUse ?? 1),
      dpsBeforeHitChance: before === null ? null : before * (hitsPerUse ?? 1),
      chanceToHit: mean(main.chanceToHit, off.chanceToHit),
      criticalChance: mean(main.criticalChance, off.criticalChance),
      criticalMultiplier: mean(main.criticalMultiplier, off.criticalMultiplier), damage };
  }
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
  const actionRate = skill.baseTime === undefined ? null : (1 / skill.baseTime) * (1 + (skill.kind === 'attack' ? skill.baseSpeedModifier ?? 0 : 0) / 100) *
    (1 + speed.increased / 100) * speed.more;
  const rate = actionRate === null || skill.cooldownSeconds === undefined ? actionRate
    : Math.min(actionRate, 1 / skill.cooldownSeconds);
  if (rate !== null && (!Number.isFinite(rate) || rate < 0)) throw new RangeError('PoE2 activation rate must be finite and non-negative');
  const criticalBonus = stackModifiers(((skill.critMultiplier ?? poe2Rules.baseCriticalMultiplier) - 1) * 100,
    modifiers, modifier => modifier.stat === 'critMultiplier', 'offence.speed-crit').value;
  const cannotCrit = modifiers.some(modifier => modifier.stat === 'cannotCrit' && modifier.value > 0);
  const criticalMultiplier = cannotCrit ? 0 : 1 + Math.max(0, criticalBonus) / 100;
  const effectiveAccuracy = playerAccuracy.value !== null && input.enemy?.distanceMeters !== undefined
    ? adjustedAccuracyAtDistance(playerAccuracy.value, input.enemy.distanceMeters, modifiers) : playerAccuracy.value;
  const chanceToHit = skill.kind === 'attack' && skill.mechanicProfile?.alwaysHits ? 100
    : skill.kind === 'attack' && effectiveAccuracy !== null && input.enemy?.evasion !== undefined
    ? hitChance(input.enemy.evasion, effectiveAccuracy)
    : null;
  const hitChanceScale = chanceToHit === null ? 1 : chanceToHit / 100;
  const spellCritOverrides = skill.kind === 'spell'
    ? modifiers.filter(modifier => modifier.stat === 'spellBaseCritChanceOverride').map(modifier => modifier.value) : [];
  const critBase = spellCritOverrides.length ? Math.max(...spellCritOverrides) : skill.baseCritChance;
  // PoB2 uses the uncapped attack hit chance to add a BASE critical chance
  // modifier before increased/more critical chance. The displayed hit chance
  // remains capped at 100%.
  const excessCritPercent = skill.kind === 'attack' ? modifiers
    .filter(modifier => modifier.stat === 'excessAttackHitCriticalChance')
    .reduce((sum, modifier) => sum + modifier.value, 0) : 0;
  const uncappedHitChance = effectiveAccuracy !== null && effectiveAccuracy > 0 && input.enemy?.evasion !== undefined
    ? Math.max(5, Math.round(125 * effectiveAccuracy / (effectiveAccuracy + 0.3 * input.enemy.evasion))) : 0;
  const excessCrit = Math.max(0, uncappedHitChance - 100) * excessCritPercent / 100;
  const baseCrit = cannotCrit ? 0 : critBase === undefined ? null : clamp(
    roundCriticalChancePercent(stackModifiers(critBase + excessCrit, modifiers, modifier => modifier.stat === 'critChance', 'offence.speed-crit').value),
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
  const conversions = skill.intrinsicPhysicalSplits ??
    (skill.intrinsicPhysicalConversion ? [skill.intrinsicPhysicalConversion] : []);
  if (conversions.length) {
    const physical = unscaled.physical;
    let spent = 0;
    for (const { destination, percent } of conversions) {
      unscaled[destination].min += physical.min * (percent / 100);
      unscaled[destination].max += physical.max * (percent / 100);
      spent += percent;
    }
    physical.min *= (100 - spent) / 100;
    physical.max *= (100 - spent) / 100;
  }
  // Gain from the post-conversion base. Snapshot prevents gained damage from
  // recursively granting additional damage to itself or another type.
  const gainBase = Object.fromEntries(poe2DamageTypes.map(type => [type, { ...unscaled[type] }])) as typeof unscaled;
  for (const modifier of modifiers) {
    if (modifier.stat !== 'damageGainAs' || !modifier.gainAs) continue;
    const { from, to } = modifier.gainAs;
    for (const source of from === 'all' ? poe2DamageTypes : [from]) {
      unscaled[to].min += gainBase[source].min * modifier.value / 100;
      unscaled[to].max += gainBase[source].max * modifier.value / 100;
    }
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
    const resistanceScale = enemyResistanceScale(type, input, modifiers);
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
  const hitsPerUse = skill.hitsPerUse ?? 1;
  const eventRate = skill.mechanicProfile?.singleEventOnly ? null : rate;
  const delivery = hitDelivery(averageHit, eventRate, hitsPerUse);
  if (!delivery) throw new RangeError('Invalid or overflowing hit delivery');
  const dpsBeforeHitChance = eventRate === null ? null : expectedLandedHit * eventRate * hitsPerUse;
  return {
    skillId: skill.id,
    ...(skill.name !== undefined ? { skillName: skill.name } : {}),
    averageHit,
    rawAverageHit,
    rate: eventRate,
    dps: delivery.scenarioDps,
    ...(skill.hitsPerUse !== undefined && !skill.mechanicProfile?.dpsReasons.length ? { delivery } : {}),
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
  const caps = modifiers.filter(mod => mod.stat === 'physicalDamageReductionMax').map(mod => mod.value);
  // The type-specific maximum is bounded by the generic damage-reduction maximum.
  const physicalCap = caps.length ? Math.min(Math.max(...caps), poe2Rules.physicalReductionCap) : poe2Rules.physicalReductionCap;
  const flatPhysicalReduction = clamp(modifiers.filter(modifier => modifier.stat === 'physicalDamageReduction')
    .reduce((sum, modifier) => sum + modifier.value, 0), 0, physicalCap);
  const armourDefense = modifiers.filter(modifier => modifier.stat === 'armourDefense').map(modifier => modifier.value);
  // PoB uses a MAX modifier, with 100% as the default when none is present.
  const effectiveArmour = armour === null ? null : armour * (1 + (armourDefense.length ? Math.max(...armourDefense) : 0) / 100);
  const elementalArmour = modifiers.filter(mod => mod.stat === 'armourAppliesToElemental').reduce((sum, mod) => sum + mod.value, 0);
  const chaosArmour = modifiers.filter(mod => mod.stat === 'armourAppliesToChaos').reduce((sum, mod) => sum + mod.value, 0);
  const physicalEvasion = modifiers.filter(mod => mod.stat === 'evasionAppliesToPhysical').reduce((sum, mod) => sum + mod.value, 0) / 100;
  const elementalTaken = moreMultiplier(modifiers.filter(mod => mod.stat === 'elementalDamageTaken'));
  const evasion = resources.evasion.value;
  const byType = {} as Record<Poe2DamageType, NonNullable<Poe2CalculationResult['incomingHit']>['byType'][Poe2DamageType]>;
  let raw = 0;
  let afterDefences = 0;
  let complete = true;
  const chaosImmune = modifiers.some(modifier => modifier.stat === 'chaosDamageImmunity');
  for (const type of poe2DamageTypes) {
    const amount = input.incomingHit.damage[type] ?? 0;
    const armourFraction = type === 'physical' ? 1 : type === 'chaos' ? chaosArmour / 100 : elementalArmour / 100;
    const evasionFraction = type === 'physical' ? physicalEvasion : 0;
    const physicalArmourUnknown = amount > 0 && ((armourFraction > 0 && armour === null) ||
      (evasionFraction > 0 && evasion === null));
    const appliedDefence = (effectiveArmour ?? 0) * armourFraction + (evasion ?? 0) * evasionFraction;
    const armourPercent = appliedDefence > 0 ? armourReduction(appliedDefence, amount) : 0;
    const reduction = clamp(armourPercent + (type === 'physical' ? flatPhysicalReduction : 0),
      0, type === 'physical' ? physicalCap : poe2Rules.physicalReductionCap) / 100;
    const playerResistance = type === 'physical' ? 0 : resistances[type].effective;
    const takenMultiplier = type === 'fire' || type === 'cold' || type === 'lightning' ? elementalTaken : 1;
    const rawTaken = type === 'chaos' && chaosImmune ? 0 : physicalArmourUnknown
      ? null
      : amount * (1 - reduction) * (type === 'physical' ? 1 : 1 - playerResistance / 100) * takenMultiplier;
    const taken = rawTaken === null ? null : Math.round(rawTaken);
    byType[type] = { raw: amount, afterDefences: taken,
      ...(amount > 0 && rawTaken !== null ? { stages: {
        appliedDefence, armourPercent, flatReduction: type === 'physical' ? flatPhysicalReduction : 0,
        reductionCap: type === 'physical' ? physicalCap : poe2Rules.physicalReductionCap,
        reductionPercent: reduction * 100, resistance: playerResistance, takenMultiplier,
        immune: type === 'chaos' && chaosImmune, beforeRounding: rawTaken,
      } } : {}) };
    raw += amount;
    if (taken === null) complete = false;
    else afterDefences += taken;
  }
  const percent = modifiers.filter(m => m.stat === 'physicalPreventedLifeRecoup')
    .reduce((total, mod) => total + mod.value, 0);
  const physical = byType.physical;
  const prevented = physical.afterDefences === null ? null : Math.max(0, physical.raw - physical.afterDefences);
  return { raw, afterDefences: complete ? afterDefences : null, byType,
    ...(percent > 0 ? { lifeRecoup: { percent, prevented,
      amount: prevented === null ? null : prevented * percent / 100 } } : {}) };
}

// Scope this index to one synchronous evaluation. The caller can reuse or edit the
// same input object between calls without retaining a prior set of contributions.
const selectedIndex = Symbol('selected modifiers');
function selectedModifiers(input: Poe2CalculationInput & { [selectedIndex]?: Poe2Contribution[] }) {
  return input[selectedIndex] ?? collectActiveModifiers(input, input.skill?.id);
}

function indexEvaluation(input: Poe2CalculationInput) {
  const inSet = (row: { weaponSet?: number }) =>
    row.weaponSet === undefined || row.weaponSet === (input.weaponSet ?? 1);
  const selected = { ...input, sources: input.sources.filter(source => source.kind !== 'equipment' || inSet(source)),
    equipment: (input.equipment ?? []).filter(item => item.kind === 'active-gem' || item.kind === 'support-gem' || inSet(item)) };
  return { ...selected, [selectedIndex]: collectActiveModifiers(selected, selected.skill?.id) };
}

/** Inputs consumed by each metric, including derived inputs. */
export function metricDependencies(metricId: string, input: Poe2CalculationInput): Set<string> {
  const dependencies = new Set<string>();
  const add = (...values: string[]) => values.forEach(value => dependencies.add(value));
  if (metricId === 'skillManaCost') add('cost');
  if (metricId === 'attributes.strength') add('strength');
  if (metricId === 'attributes.dexterity') add('dexterity');
  if (metricId === 'attributes.intelligence') add('intelligence');
  if (metricId === 'resources.life') {
    if (selectedModifiers(input).some(mod => mod.stat === 'maximumLifeOverride')) add('lifeOverride');
    else add('life', 'strength');
  }
  if (metricId === 'resources.mana' &&
      !selectedModifiers(input).some(mod => mod.stat === 'noManaOverride')) add('mana', 'intelligence');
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
    const chaosImmune = selectedModifiers(input).some(mod => mod.stat === 'chaosDamageImmunity');
    if (poe2DamageTypes.some(type => (input.incomingHit?.damage[type] ?? 0) > 0 && !(type === 'chaos' && chaosImmune))) add('mitigation');
    const active = selectedModifiers(input);
    const elementalArmour = active.some(mod => mod.stat === 'armourAppliesToElemental' && mod.value > 0);
    const chaosArmour = active.some(mod => mod.stat === 'armourAppliesToChaos' && mod.value > 0);
    if ((input.incomingHit?.damage.physical ?? 0) > 0 ||
        (elementalArmour && ['fire', 'cold', 'lightning'].some(type =>
          (input.incomingHit?.damage[type as Poe2DamageType] ?? 0) > 0)) ||
        (chaosArmour && (input.incomingHit?.damage.chaos ?? 0) > 0 && !chaosImmune)) add('armour');
    if ((input.incomingHit?.damage.physical ?? 0) > 0 &&
        active.some(mod => mod.stat === 'evasionAppliesToPhysical' && mod.value > 0)) add('evasion');
    for (const type of resistanceTypes) {
      if ((input.incomingHit?.damage[type] ?? 0) > 0 && !(type === 'chaos' && chaosImmune)) add('resistance', type + 'Resistance');
    }
  }
  // Converted modifiers retain the uncertainty of their original fire source.
  const transforms = resistanceTransformsFromModifiers(selectedModifiers(input));
  if ((transforms.includes('fireGrantsColdLightningHalf') ||
       transforms.includes('maximumFireGrantsColdLightning')) &&
      (dependencies.has('coldResistance') || dependencies.has('lightningResistance'))) {
    add('fireResistance');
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
  if (/\bcost\b|\bcost efficiency\b/.test(calculationText)) domains.add('cost');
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
  if (!source.unsupportedIssues?.length && !source.unsupported?.length) return [];
  const dependencies = metricDependencies(metricId, input);
  const structured = (source.unsupportedIssues ?? []).filter(issue => issue.domains.length === 0
    ? dependencies.size > 0 : issue.domains.some(domain => dependencies.has(domain))).map(issue => issue.effect);
  return [...structured, ...(source.unsupported ?? []).filter(effect => unsupportedAffectsMetric(effect, metricId, input))];
}

function equippedDefenceSources(input: Poe2CalculationInput, itemClass: string): readonly Poe2ModifierSource[] {
  return input.sources.filter(source => source.kind === 'equipment' && source.equipmentClass === itemClass &&
    (source.weaponSet === undefined || source.weaponSet === (input.weaponSet ?? 1)));
}

function requirementAffectsMetric(
  requirement: Poe2RequirementResult,
  metricId: string,
  input: Poe2CalculationInput,
): boolean {
  const reservationGroups = (input.reservationGroups ?? []).filter(group =>
    group.enabled && group.persistent &&
    isPoe2ReservationInWeaponSet(group.weaponSet, input.weaponSet ?? 1, group.skillTypes));
  const affectsReservedCost = metricId === 'reservation.used' || metricId === 'reservation.remaining';
  if (requirement.sourceId.startsWith('skill-group:')) {
    if ((input.skill?.groupSourceId ? requirement.sourceId === input.skill.groupSourceId : requirement.itemId === input.skill?.id) &&
        (metricId.startsWith('offence.') || metricId === 'defences.outgoingChanceToHit' || metricId === 'skillManaCost')) return true;
    return affectsReservedCost && reservationGroups.some(group => group.sourceId === requirement.sourceId);
  }
  if (requirement.sourceId.startsWith('support:')) {
    const belongsTo = (groupId: string) => requirement.sourceId === `support:${requirement.itemId}:${groupId.slice('skill-group:'.length)}`;
    if (affectsReservedCost) return reservationGroups.some(group => belongsTo(group.sourceId));
    return (!input.skill?.groupSourceId || belongsTo(input.skill.groupSourceId)) &&
      (metricId.startsWith('offence.') || metricId === 'defences.outgoingChanceToHit' || metricId === 'skillManaCost');
  }
  const source = input.sources.find(row => row.id === requirement.sourceId);
  if (source && sourceIssuesAffectingMetric(source, metricId, input).length) return true;
  if (source?.modifiers.some(modifier => {
    const stat = modifier.stat;
    const dependencies = metricDependencies(metricId, input);
    if (dependencies.has(stat)) return true;
    if (affectsReservedCost && ['reservationEfficiency', 'spiritReservationEfficiency',
      'scopedReservationEfficiencyMore', 'heraldReservationEfficiency', 'nonMinionReservationEfficiency'].includes(stat)) {
      return reservationGroups.some(group => {
        if (stat === 'spiritReservationEfficiency' && group.supports?.some(support =>
          (support.lifePercentPerSpirit ?? 0) > 0)) return false;
        if (!group.skillTypes?.length) return true;
        if (stat === 'heraldReservationEfficiency') return group.skillTypes.includes('Herald');
        if (stat === 'nonMinionReservationEfficiency') return !group.skillTypes.some(type => type.toLowerCase() === 'minion');
        if (modifier.reservationSkillType)
          return group.skillTypes.includes(modifier.reservationSkillType) !== !!modifier.reservationSkillTypeNegated;
        return true;
      });
    }
    if (stat.endsWith('MaximumResistance')) return dependencies.has(stat.replace('MaximumResistance', 'Resistance'));
    if (stat.endsWith('Resistance')) return dependencies.has(stat);
    if (['damage', 'attackDamage', 'spellDamage', 'elementalDamage', 'physicalDamage', 'fireDamage',
      'coldDamage', 'lightningDamage', 'chaosDamage', 'attackSpeed', 'castSpeed', 'actionSpeed',
      'critChance', 'critMultiplier', 'cannotCrit', 'spellBaseCritChanceOverride'].includes(stat)) return dependencies.has('offence');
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
  const active = selectedModifiers(input);
  const lifeOverride = active.some(mod => mod.stat === 'maximumLifeOverride');
  const noSpirit = active.some(mod => mod.stat === 'noSpiritOverride');
  const chaosImmune = active.some(mod => mod.stat === 'chaosDamageImmunity');
  const lifeScaled = active.filter(mod => mod.perResource?.resource === 'life');
  const lifeUnknown = () => !lifeOverride && (resolveProgression(input, active).resourceBases.life === undefined ||
    input.sources.some(source => sourceIssuesAffectingMetric(source, 'resources.life', input).length > 0) ||
    unknownCampaignRewardIds(input, 'life').length > 0);
  const evasionGain = active.some(mod => mod.stat === 'evasionGainAsArmour' && mod.value > 0);
  const evasionBaseUnknown = () => resolveProgression(input, active).resourceBases.evasion === undefined ||
    input.sources.some(source => sourceIssuesAffectingMetric(source, 'resources.evasion', input).length > 0 ||
      (source.kind === 'equipment' && source.equipmentClass !== undefined &&
       source.equipmentClass !== 'Other' && source.defenceKnown !== true &&
       (source.weaponSet === undefined || source.weaponSet === (input.weaponSet ?? 1))));
  const unsupportedFor = (metricId: string) => [
    ...(metricId.startsWith('offence.') && input.skill?.kind === 'attack' &&
      modifiers.some(mod => mod.stat === 'excessAttackHitCriticalChance') &&
      (input.enemy?.evasion === undefined || defences.playerAccuracy.value === null)
      ? ['Excess attack hit critical chance requires attacker Accuracy and target Evasion.'] : []),
    ...itemBonusScalingProblems(input, metricId),
    ...(evasionGain && metricDependencies(metricId, input).has('armour') && evasionBaseUnknown()
      ? ['Evasion base is unknown for gained Armour.'] : []),
    ...(metricId.startsWith('offence.') && input.skill?.kind === 'attack'
      ? active.filter(mod => mod.weaponAccuracyPercent !== undefined &&
        (!input.skill?.mechanicProfile || (input.skill.mechanicProfile.formula === 'weapon' &&
          (input.skill.dualWield
            ? input.skill.dualWield.mainHand.weaponBaseAccuracy === undefined ||
              input.skill.dualWield.offHand.weaponBaseAccuracy === undefined
            : input.skill.weaponBaseAccuracy === undefined))))
        .map(mod => `${mod.sourceId}: weapon base Accuracy or weapon attack scope is unknown.`)
      : []),
    ...lifeScaled.flatMap(mod => {
      const dependencies = metricDependencies(metricId, input);
      const affectsTarget = dependencies.has(mod.stat) ||
        (mod.stat === 'mana' && dependencies.has('offence') && active.some(m => m.perResource?.resource === 'mana'));
      return affectsTarget && lifeUnknown() ? [`${mod.sourceId}: life is unknown for scaling.`] : [];
    }),
    ...(metricId.startsWith('offence.') ? selectedModifiers(input).flatMap(mod => {
      if ((mod.perResource?.resource !== 'mana' && !mod.lowestAttribute) || (mod.skillKind && mod.skillKind !== input.skill?.kind)) return [];
      const dependencies = mod.perResource ? ['resources.mana'] :
        ['attributes.strength', 'attributes.dexterity', 'attributes.intelligence'];
      const unknown = mod.perResource
        ? resolveProgression(input, selectedModifiers(input)).resourceBases.mana === undefined
        : dependencies.some(id => input.character?.baseAttributes?.[id.slice(11) as Poe2Attribute] === undefined);
      const uncertain = dependencies.some(id => input.sources.some(source => sourceIssuesAffectingMetric(source, id, input).length) ||
        unknownCampaignRewardIds(input, id.replace('attributes.', '').replace('resources.', '')).length > 0);
      return unknown || uncertain ? [`${mod.sourceId}: scaling input is unknown.`] : [];
    }) : []),
    ...input.sources.flatMap(source => sourceIssuesAffectingMetric(source, metricId, input)
      .map(effect => `${source.id}: ${effect}`)),
    ...active.flatMap(modifier => {
      if (!modifier.equippedDefenceClass || !metricDependencies(metricId, input).has(modifier.stat)) return [];
      return equippedDefenceSources(input, modifier.equippedDefenceClass)
        .filter(source => source.defenceKnown !== true)
        .map(source => `${modifier.sourceId}: ${source.id} has unknown local defence.`);
    }),
    ...selectedModifiers(input).flatMap(modifier => {
      const scale = modifier.perEquippedDefence;
      const domain = ['damage', 'attackDamage', 'spellDamage'].includes(modifier.stat) ? 'offence' : modifier.stat;
      if (!scale || !metricDependencies(metricId, input).has(domain) ||
          (modifier.skillKind && modifier.skillKind !== input.skill?.kind)) return [];
      return equippedDefenceSources(input, scale.itemClass).filter(source => source.defenceKnown !== true)
        .map(source => `${modifier.sourceId}: ${source.id} has unknown local defence.`);
    }),
    ...selectedModifiers(input).flatMap(modifier => {
      const scale = modifier.perAttribute;
      const stat = modifier.stat;
      const domain = ['damage', 'attackDamage', 'spellDamage', 'attackSpeed', 'castSpeed'].includes(stat)
        ? 'offence' : stat;
      if (!scale || !metricDependencies(metricId, input).has(domain)) return [];
      const unknown = input.character?.baseAttributes?.[scale.attribute] === undefined || input.sources.some(source =>
        sourceIssuesAffectingMetric(source, `attributes.${scale.attribute}`, input).length > 0);
      return unknown ? [`${modifier.sourceId}: ${scale.attribute} is unknown for scaling.`] : [];
    }),
  ];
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
    const fireConversion = (metric === 'coldResistance' || metric === 'lightningResistance') &&
      resistanceTransformsFromModifiers(active).includes('fireGrantsColdLightningHalf');
    const ids = [...new Set([...unknownCampaignRewardIds(input, metric),
      ...(fireConversion ? unknownCampaignRewardIds(input, 'fireResistance') : [])])];
    return ids.length ? [`Campaign reward context is unknown for ${metric}: ${ids.join(', ')}.`] : [];
  };
  const distanceReasons = input.skill?.kind === 'attack' && !input.skill.mechanicProfile?.alwaysHits &&
    input.enemy?.distanceMeters === undefined &&
    active.some(mod => mod.stat === 'accuracyPenalty' && mod.value !== 0)
    ? ['Target distance is required for the modified Accuracy penalty.'] : [];

  for (const attribute of attributes) {
    define(`attributes.${attribute}`, resolvedAttributes[attribute].value, campaignReasons(attribute));
  }
  for (const pool of pools) {
    define(`resources.${pool}`, resources[pool].value,
      (pool === 'life' && lifeOverride) || (pool === 'spirit' && noSpirit) ||
      (pool === 'mana' && active.some(mod => mod.stat === 'noManaOverride')) ? [] :
        pool === 'life' || pool === 'mana' || pool === 'spirit' ? campaignReasons(pool) : []);
  }
  for (const type of resistanceTypes) {
    define(`resistances.${type}`, resistances[type].effective, campaignReasons(`${type}Resistance`));
  }
  define('defences.playerAccuracy', defences.playerAccuracy.value,
  campaignReasons('dexterity'));
  define('defences.playerEvasion', defences.playerEvasion.value);
  define('defences.outgoingChanceToHit', defences.outgoingChanceToHit.value, [
    ...distanceReasons,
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
  const endpointReasons = (input.skill?.intrinsicPhysicalConversion?.percent || input.skill?.intrinsicPhysicalSplits?.some(part => part.percent)) &&
    modifiers.some(modifier => modifier.damageEndpoint === 'maximum')
    ? ['Maximum physical hit scaling with physical conversion is unverified.'] : [];
  if (modifiers.some(modifier => modifier.perBlockChance)) {
    const blockChanceIssue = (effect: string) => /\bblock\b|block_chance|blockchance/i.test(effect);
    const unresolvedBlock = input.sources.some(source =>
      source.unsupported?.some(blockChanceIssue) || source.unsupportedIssues?.some(issue => blockChanceIssue(issue.effect)));
    if (input.baseBlockChance === undefined || unresolvedBlock) {
      endpointReasons.push('An authoritative attack block chance is required for block-scaled shield damage.');
    }
  }
  if (input.skill?.kind === 'attack' && (input.skill.dualWield
      ? !input.skill.dualWield.mainHand.weaponClass || !input.skill.dualWield.offHand.weaponClass
      : !input.skill.weaponClass) &&
      modifiers.some(modifier => modifier.stat === 'bowProjectileSpeedConversion') &&
      modifiers.some(modifier => modifier.stat === 'projectileSpeed' && modifier.kind === 'INC')) {
    endpointReasons.push('The selected weapon class is required for projectile speed conversion to bow damage.');
  }
  if (input.skill?.kind === 'attack' && offenceResult) {
    const reasons = [...endpointReasons, ...distanceReasons, ...(input.skill?.mechanicProfile?.alwaysHits ? [] : campaignReasons('dexterity'))];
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
  define('skillManaCost', input.skill?.upfrontManaCost ? calculatePoe2UpfrontManaCost(input.skill.upfrontManaCost) ?? null : null);
  define('reservation.capacity', reservation.capacity.value, noSpirit ? [] : campaignReasons('spirit'));
  define('reservation.used', reservation.used.value, reservation.used.reason ? [reservation.used.reason] : []);
  define('reservation.remaining', reservation.remaining.value, [
    ...(noSpirit ? [] : campaignReasons('spirit')), ...(reservation.remaining.reason ? [reservation.remaining.reason] : []),
    ...(reservation.lifeReserved && validity['resources.life']?.status !== 'verified'
      ? ['Maximum Life is not verified for the converted reservation.'] : []),
  ]);
  const incomingReasons = hit ? poe2DamageTypes.flatMap(type => {
    if (type === 'physical' || (type === 'chaos' && chaosImmune) || hit.byType[type].raw <= 0) return [];
    return campaignReasons(`${type}Resistance`);
  }) : ['No incoming-hit scenario was supplied.'];
  define('incomingHit.afterDefences', hit?.afterDefences ?? null, incomingReasons);
  return validity;
}

/** Extra item bonuses follow the pinned ModStore ScaleAddMod precision rules. */
function scaleItemBonusValue(value: number, scale: number, precision?: number): number {
  const digits = precision ?? (Number.isInteger(value) ? undefined : 1);
  if (digits !== undefined) {
    const power = 10 ** digits;
    return Math.floor(value * scale * power + 1e-9) / power;
  }
  const product = value * scale;
  const rounded = Math.sign(product) * Math.round(Math.abs(product) * 100 + 1e-9) / 100;
  return Math.trunc(rounded);
}

function itemBonusScale(input: Poe2CalculationInput, stat: 'quiverEffect' | 'jewelleryEffect'): number {
  return selectedModifiers(input)
    .filter(mod => mod.stat === stat && (!mod.skillKind || mod.skillKind === input.skill?.kind))
    .reduce((sum, mod) => sum + mod.value, 0) / 100;
}

/** Gain-as uses pre-global Evasion bases. Preserve each item's slot identity
 * so Armour-specific slot increases apply to its gained Armour exactly once.
 */
function gainedArmourModifiers(
  modifiers: readonly Poe2Contribution[],
  baseEvasion: number | undefined,
): Poe2Contribution[] {
  const gains = modifiers.filter(mod => mod.stat === 'evasionGainAsArmour' && mod.value > 0);
  if (!gains.length) return [];
  const bases: Poe2Contribution[] = modifiers.filter(mod => mod.stat === 'evasion' && mod.kind === 'BASE');
  if (baseEvasion !== undefined && baseEvasion !== 0) {
    bases.push({ id: 'base-evasion', sourceId: 'character:base-evasion', stat: 'evasion', kind: 'BASE', value: baseEvasion });
  }
  return gains.flatMap(gain => bases.map(base => ({
    id: `gain-armour:${gain.sourceId}:${gain.id}:${base.id}`,
    sourceId: base.sourceId,
    stat: 'armour' as const, kind: 'BASE' as const, value: base.value * gain.value / 100,
    ...(base.equipmentDefence ? { equipmentDefence: base.equipmentDefence } : {}),
  })));
}

function unsupportedItemBonusModifier(mod: Poe2Modifier): boolean {
  return !!(mod.perAttribute || mod.perResource || mod.lowestAttribute || mod.perEquippedDefence || mod.equipmentDefence ||
    mod.equippedDefenceClass || mod.damageEndpoint || mod.weaponAccuracyPercent ||
    ['doubledInherentAttributeBonuses', 'halvedLifeFromStrength', 'noManaOverride',
      'gemRequirementsUseHighestAttribute', 'excessAttackHitCriticalChance',
      'quiverEffect', 'jewelleryEffect', 'maximumLifeOverride', 'spellBaseCritChanceOverride',
      'cannotGainSpiritFromEquipment', 'noSpiritOverride', 'chaosDamageImmunity', 'bleedingImmunity'].includes(mod.stat));
}

function itemBonusScalingProblems(input: Poe2CalculationInput, metricId: string): string[] {
  if (!itemBonusScale(input, 'quiverEffect') && !itemBonusScale(input, 'jewelleryEffect')) return [];
  const dependencies = metricDependencies(metricId, input);
  const domain = (stat: Poe2Stat): string => {
    if (stat === 'maximumLifeOverride') return 'life';
    if (stat === 'noManaOverride') return 'mana';
    if (stat === 'halvedLifeFromStrength') return 'life';
    if (stat === 'noSpiritOverride' || stat === 'cannotGainSpiritFromEquipment') return 'spirit';
    if (stat === 'chaosDamageImmunity') return 'mitigation';
    if (stat === 'bleedingImmunity') return 'ailment';
    if (stat.endsWith('Resistance')) return stat.endsWith('MaximumResistance')
      ? stat.replace('MaximumResistance', 'Resistance') : stat;
    if (['damage', 'attackDamage', 'spellDamage', 'elementalDamage', 'physicalDamage',
      'fireDamage', 'coldDamage', 'lightningDamage', 'chaosDamage', 'attackSpeed',
      'castSpeed', 'actionSpeed', 'critChance', 'critMultiplier', 'cannotCrit', 'spellBaseCritChanceOverride'].includes(stat)) return 'offence';
    return stat;
  };
  return input.sources.filter(source => source.kind === 'equipment' &&
    ((source.equipmentBaseClass === 'Quiver' && itemBonusScale(input, 'quiverEffect') !== 0) ||
     (['Ring', 'Amulet'].includes(source.equipmentBaseClass ?? '') && itemBonusScale(input, 'jewelleryEffect') !== 0)))
    .flatMap(source => ((source.quiverScalingUnresolved &&
      (dependencies.has('offence') || dependencies.has('reservation'))) ||
      source.modifiers.some(mod => unsupportedItemBonusModifier(mod) &&
        (dependencies.has(domain(mod.stat)) ||
         (domain(mod.stat).endsWith('Resistance') && dependencies.has('resistance')))))
      ? [`${source.id}: some item bonuses cannot be scaled authoritatively.`] : []);
}

/** Pure PoE2-only normalized calculation entry point. It has no storage or game-data reads. */
function activeModifiers(input: Poe2CalculationInput): Poe2Contribution[] {
  const collectedOriginal = selectedModifiers(input)
    .filter(modifier => modifier.skillKind === undefined || modifier.skillKind === input.skill?.kind);
  const equipmentIds = new Set(input.sources.filter(source => source.kind === 'equipment').map(source => source.id));
  const suppressEquipmentSpirit = collectedOriginal.some(modifier => modifier.stat === 'cannotGainSpiritFromEquipment');
  const original = suppressEquipmentSpirit ? collectedOriginal.filter(modifier =>
    !(equipmentIds.has(modifier.sourceId) && modifier.stat === 'spirit' && modifier.kind === 'BASE')) : collectedOriginal;
  const quiverScale = itemBonusScale(input, 'quiverEffect');
  const jewelleryScale = itemBonusScale(input, 'jewelleryEffect');
  const sourceScales = new Map(input.sources.filter(source => source.kind === 'equipment').map(source => [
    source.id, source.equipmentBaseClass === 'Quiver' ? quiverScale :
      ['Amulet', 'Ring'].includes(source.equipmentBaseClass ?? '') ? jewelleryScale : 0,
  ]));
  const extra = original.filter(mod => sourceScales.get(mod.sourceId) && !unsupportedItemBonusModifier(mod))
    .map(mod => {
      const scale = sourceScales.get(mod.sourceId)!;
      const precision = mod.stat === 'critChance' && mod.kind === 'BASE' ? 2 : undefined;
      return { ...mod, id: `${mod.id}:item-bonus-effect`,
        value: scaleItemBonusValue(mod.value, scale, precision),
        ...(mod.damageRange ? { damageRange: {
          min: scaleItemBonusValue(mod.damageRange.min, scale),
          max: scaleItemBonusValue(mod.damageRange.max, scale),
        } } : {}) };
    });
  const collected = [...original, ...extra];
  const blockChance = input.baseBlockChance === undefined ? undefined : resolveAttackBlockChance(input.baseBlockChance, collected);
  const convertBowSpeed = collected.some(modifier => modifier.stat === 'bowProjectileSpeedConversion');
  if (convertBowSpeed && input.skill?.kind === 'attack' && input.skill.weaponClass?.toLowerCase() === 'bow') {
    const converted = collected.filter(modifier => modifier.stat === 'projectileSpeed' && modifier.kind === 'INC')
      .map(modifier => ({ ...modifier, id: `${modifier.id}:bow-projectile-speed`, stat: 'damage' as const,
        skillId: input.skill!.id, skillKind: 'attack' as const }));
    collected.push(...converted);
  }
  const attributes = collected.some(modifier => modifier.perAttribute || modifier.lowestAttribute)
    ? resolveProgression(input, [...collected, ...campaignRewardContributions(input)]).attributes : undefined;
  let resolved = collected
    .map(modifier => {
      if (modifier.perBlockChance) {
        return { ...modifier, value: modifier.value * Math.floor((blockChance ?? 0) /
          modifier.perBlockChance.divisor + 0.0001) };
      }
      if (modifier.weaponAccuracyPercent !== undefined) {
        const skill = input.skill;
        const accuracy = skill?.kind === 'attack' && skill.mechanicProfile?.formula === 'weapon'
          ? skill.weaponBaseAccuracy ?? 0 : 0;
        return { ...modifier, value: Math.ceil(accuracy * modifier.weaponAccuracyPercent / 100) };
      }
      const attribute = modifier.perAttribute;
      if (attribute) {
        const value = modifier.value * Math.floor((attributes?.[attribute.attribute].value ?? 0) / attribute.divisor);
        return { ...modifier, value: attribute.maximum === undefined ? value : Math.min(attribute.maximum, value) };
      }
      const scale = modifier.perEquippedDefence;
      if (!scale) return modifier;
      const matching = new Set(equippedDefenceSources(input, scale.itemClass).map(source => source.id));
      const rating = input.sources.filter(source => matching.has(source.id)).reduce((sum, source) => sum +
        source.modifiers.reduce((subtotal, property) => subtotal +
          (property.equipmentDefence?.itemId === source.id && property.equipmentDefence.itemClass === scale.itemClass &&
           scale.pools.some(pool => pool === property.stat) ? property.value : 0), 0), 0);
      return { ...modifier, value: scale.percent === undefined
        ? modifier.value * Math.floor(rating / scale.divisor)
        : Math.ceil(modifier.value * rating * scale.percent / 100) };
    });
  if (!resolved.some(mod => mod.perResource || mod.lowestAttribute)) return resolved;
  const progressionModifiers = [...resolved, ...campaignRewardContributions(input)];
  const progression = resolveProgression(input, progressionModifiers);
  // Life is a root resource here. Validation only permits life scaling into
  // mana, spirit or ES, so no target can feed back into life.
  const life = poolMetric('life', progression.resourceBases.life, progressionModifiers).value;
  resolved = resolved.map(mod => mod.perResource?.resource === 'life'
    ? { ...mod, value: mod.value * Math.floor((life ?? 0) / mod.perResource.divisor) } : mod);
  const mana = poolMetric('mana', progression.resourceBases.mana,
    [...resolved, ...campaignRewardContributions(input)]).value;
  const values = Object.values(progression.attributes).map(attribute => attribute.value);
  const lowest = values.some(value => value === null) ? null : Math.min(...values as number[]);
  return resolved.map(mod => {
    const scaling = (mod.perResource?.resource === 'mana' ? mod.perResource : undefined) ?? mod.lowestAttribute;
    if (!scaling) return mod;
    const value = mod.perResource?.resource === 'mana' ? mana : lowest;
    return { ...mod, value: mod.value * Math.floor((value ?? 0) / scaling.divisor + 0.0001) };
  });
}

export function calculatePoe2(input: Poe2CalculationInput): Poe2CalculationResult {
  if (input.baseBlockChance !== undefined && (!Number.isFinite(input.baseBlockChance) ||
      input.baseBlockChance < 0 || input.baseBlockChance > 90)) throw new RangeError('Invalid attack block chance.');
  validate(input);
  input = indexEvaluation(input);
  const modifiers = [...activeModifiers(input), ...campaignRewardContributions(input)]
    .sort((left, right) => left.sourceId.localeCompare(right.sourceId) || left.id.localeCompare(right.id));
  const progression = resolveProgression(input, modifiers);
  const resourceBases = progression.resourceBases;
  modifiers.push(...gainedArmourModifiers(modifiers, resourceBases.evasion));
  const resources: Poe2CalculationResult['resources'] = {
    life: poolMetric('life', resourceBases.life, modifiers, progression.resourceComponents.life),
    mana: poolMetric('mana', resourceBases.mana, modifiers, progression.resourceComponents.mana),
    spirit: poolMetric('spirit', resourceBases.spirit, modifiers),
    energyShield: poolMetric('energyShield', resourceBases.energyShield, modifiers),
    armour: poolMetric('armour', resourceBases.armour, modifiers),
    evasion: poolMetric('evasion', resourceBases.evasion, modifiers),
    ward: poolMetric('ward', resourceBases.ward, modifiers),
  };
  const resistanceModifiers = transformResistanceModifiers(modifiers,
    resistanceTransformsFromModifiers(modifiers),
    mod => !mod.resistanceGroup &&
      !('sourceId' in mod && mod.sourceId === 'campaign:endgame.vorana.elemental-resistance')).map(mod => ({
      ...mod,
      sourceId: 'sourceId' in mod ? String(mod.sourceId) :
        modifiers.find(source => source.stat === 'chaosResistanceDoubled')?.sourceId ?? 'resistance-transform',
    }));
  const resistances = Object.fromEntries(resistanceTypes.map(type => [
    type,
    resistance(type, input.resistances?.[type] ?? 0,
      type === 'chaos' ? 0 : input.resistancePenalty ?? 0, resistanceModifiers),
  ])) as Record<Poe2ResistanceType, Poe2ResistanceResult>;
  const playerAccuracy = accuracyRating(input, progression.attributes, modifiers);
  const handChances = input.skill?.dualWield
    ? [input.skill.dualWield.mainHand, input.skill.dualWield.offHand].map(hand =>
      outgoingChanceToHit(input, accuracyRating(input, progression.attributes, modifiers, hand.accuracy ?? 0), modifiers))
    : undefined;
  const outgoingChance = handChances
    ? handChances.every(chance => chance.value !== null)
      ? { value: (handChances[0]!.value! + handChances[1]!.value!) / 2 }
      : { value: null, reason: 'Both hand Accuracy values and target Evasion are required.' }
    : outgoingChanceToHit(input, playerAccuracy, modifiers);
  const incomingAccuracy = incomingChanceToHit(input, resources, modifiers);
  const noSpirit = modifiers.some(modifier => modifier.stat === 'noSpiritOverride');
  const reservation = reservationResult(input, modifiers, resources.spirit,
    noSpirit || campaignSpiritStateKnown(input), resources.life);
  const requirements = resolveRequirements(input, progression, modifiers);
  const diagnostics: Array<{ sourceId: string; effect: string; domains?: readonly import('./model.ts').Poe2IssueDomain[] }> = [
    ...input.sources.flatMap(source => (source.unsupported ?? []).map(effect => ({ sourceId: source.id, effect }))),
    ...input.sources.flatMap(source => (source.unsupportedIssues ?? []).map(issue => ({ sourceId: source.id, effect: issue.effect, domains: issue.domains }))),
    ...(['strength', 'dexterity', 'intelligence', 'life', 'mana', 'spirit',
      'fireResistance', 'coldResistance', 'lightningResistance'] as const)
      .flatMap(metric => {
        if (metric === 'spirit' && noSpirit) return [];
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
  const offenceResult = missingAddedEffectiveness ? null : offence(input, modifiers, playerAccuracy, progression.attributes);
  if (input.skill && offenceResult) {
    if (!modifiers.some(modifier => modifier.stat === 'cannotCrit' && modifier.value > 0) &&
        (input.skill.dualWield
          ? input.skill.dualWield.mainHand.baseCritChance === undefined || input.skill.dualWield.offHand.baseCritChance === undefined
          : input.skill.baseCritChance === undefined) && !(input.skill.kind === 'spell' &&
        modifiers.some(modifier => modifier.stat === 'spellBaseCritChanceOverride'))) {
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
  const manaCost = input.skill?.upfrontManaCost ? calculatePoe2UpfrontManaCost(input.skill.upfrontManaCost) : undefined;
  const application = initialContagion(input, modifiers);
  const result: Poe2CalculationResult = {
    ...(application?.dot ? { dot: application.dot } : {}),
    version: 1,
    ruleset: input.ruleset,
    resistancePenalty: input.resistancePenalty ?? 0,
    ...(input.skill ? { skillIdentity: { skillId: input.skill.id, skillPart: input.skill.skillPart ?? 1,
      ...(input.skill.mechanicProfile ? { mechanicProfile: input.skill.mechanicProfile } : {}),
      supportMechanicsVerified: input.skill.supportMechanicsVerified === true,
      ...(input.skill.skillDefinitionId === undefined ? {} : { skillDefinitionId: input.skill.skillDefinitionId }),
      ...(input.skill.statSetId === undefined ? {} : { statSetId: input.skill.statSetId }),
      supportIds: input.skill.verifiedSupportIds !== undefined ? [...input.skill.verifiedSupportIds].sort()
        : input.sources.filter(source => source.id.startsWith('support:'))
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
    skillManaCost: manaCost === undefined ? { value: null, reason: 'Verified flat upfront Mana cost inputs are unavailable.' } : { value: manaCost },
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
  const completed: Poe2CalculationResult = { ...result, validity: application
    ? { ...validity, 'offence.dotPerSecond': application.validity } : validity };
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
  input = indexEvaluation(input);
  const modifiers = [...activeModifiers(input), ...campaignRewardContributions(input)];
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


