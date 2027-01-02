import { hasWindDancer } from './interop/encounter.ts';
import { AUGMENT_RULES } from '../../../../crafting-engine/poe2/augment-rules.ts';
import { specialRolls } from './interop/special-rolls.ts';
import { martialPassive, placementReview } from './interop/placements.ts';
import { abyssalSkills } from './tree-positions.generated.ts';
import { rollingSlamSequence } from './phase33-rolling-slam-profile.ts';
import { reviewedDelayedArrowSequence, reviewedStrikeSequence } from './phase33-strike-sequence.ts';
import { disengageCooldown } from './phase33-disengage-profile.ts';
import { grenadeCooldownQuality, singleGrenadeCooldown } from './phase33-grenade-profile.ts';
import { groundImpactCooldown } from './phase33-ground-impact-cooldown.ts';
import { resolveConditionalSupportState } from './phase33-conditional-support-state.ts';
import { reviewedFrostDartsHits } from './phase33-frost-darts-scenario.ts';
import { hexblastQualityBonus, reviewedHexblastHit } from './phase33-hexblast-scenario.ts';
import { resolveExciseLine } from './phase33-excise-support.ts';
import { resolveConstellationSupport } from './phase33-constellation-support.ts';
import { resolveFullLifeSupportAlwaysHit } from './phase33-full-life-accuracy.ts';
import { resolveSelectedSkillGroup, resolveSkillGroupDefinition, skillGroupApplies, skillGroupPersistent, skillGroupWeaponSet } from './selected-skill-group.ts';
import { calculatePoe2Requirements, poe2Rules } from '../../../../calculation-engine/poe2/index.ts';
import { evaluatePoe2 } from '../../../../calculation-engine/poe2/provider.ts';
import { poe2DefenceItemClasses } from '../../../../calculation-engine/poe2/model.ts';
import type {
  Poe2CharacterInput,
  Poe2CalculationInput,
  Poe2CalculationResult,
  Poe2CampaignRewardState,
  Poe2DamageRange,
  Poe2DamageType,
  Poe2ItemRequirementInput,
  Poe2Modifier,
  Poe2ModifierSource,
  Poe2Pool,
  Poe2RequirementResult,
  Poe2ReservationGroupInput,
  Poe2Stat,
  Poe2IssueDomain,
  Poe2UnsupportedIssue,
} from '../../../../calculation-engine/poe2/index.ts';
import { contextualItemStat, globalItemStat, itemStatDeferredFamily } from '../../../../calculation-engine/poe2/item-stat-mapping.ts';
import { equippedDefenceIncrease } from '../../../../calculation-engine/poe2/equipped-defence-mapping.ts';
import { mapScopedStatLine } from '../../../../calculation-engine/poe2/scoped-stat-lines.ts';
import { isScopedCriticalTravelLine, mapScopedCriticalTravel } from '../../../../calculation-engine/poe2/scoped-critical-travel.ts';
import { conditionalDefenceDomains, conditionalOffenceDomains, deferredPassiveFamily, mapOrdinaryPassiveStatLine, routingPassiveDomains } from '../../../../calculation-engine/poe2/passive-stat-lines.ts';
import { deferredTreeMechanicDomains } from '../../../../calculation-engine/poe2/deferred-tree-mechanics.ts';
import { deferredTriggerDomains } from '../../../../calculation-engine/poe2/deferred-trigger-mechanics.ts';
import { deferredActorMechanicDomains } from '../../../../calculation-engine/poe2/deferred-actor-mechanics.ts';
import { deferredExtraDomains } from '../../../../calculation-engine/poe2/deferred-extra-mechanics.ts';
import { deferredExtraTreeMechanicDomains, mapExtraScopedStatLine } from '../../../../calculation-engine/poe2/scoped-extra-mechanics.ts';
import { mapProjectileSpeedSource } from '../../../../calculation-engine/poe2/bow-projectile-speed.ts';
import { mapShieldBlockDamage, mapBlockChanceSource, resolveLocalShieldBlock } from '../../../../calculation-engine/poe2/shield-block-scaling.ts';
import { mapKeystoneOverrides } from '../../../../calculation-engine/poe2/keystone-overrides.ts';
import { isSmallPassiveForEffect, parseSmallPassiveSkillEffect, resolveSmallPassiveSkillEffect, scaleSmallPassiveModifier } from '../../../../calculation-engine/poe2/small-passive-effect.ts';
import { mapNormalBodyArmourBonus } from '../../../../calculation-engine/poe2/normal-body-armour-bonuses.ts';
import { mapSlotDefenceModifiers } from '../../../../calculation-engine/poe2/slot-defence-multipliers.ts';
import { mapBodyArmourApplication } from '../../../../calculation-engine/poe2/body-armour-application.ts';
import { mapCombinedDefenceReduction } from '../../../../calculation-engine/poe2/combined-defence-reduction.ts';
import { mapWildsurgeIncantation } from '../../../../calculation-engine/poe2/wildsurge-incantation.ts';
import { deferredSourceMechanicDomains } from '../../../../calculation-engine/poe2/deferred-source-mechanics.ts';
import { isPassiveVariantInstruction } from '../../../../calculation-engine/poe2/passive-variant-instructions.ts';
import { deferredResourceMechanic } from '../../../../calculation-engine/poe2/deferred-resource-mechanics.ts';
import { implantedRequirement, parsePassiveGemLevelLine, resolvePassiveGemLevels } from '../../../../calculation-engine/poe2/passive-gem-levels.ts';
import { countSocketedSupports, mapSocketedSupportResistance } from '../../../../calculation-engine/poe2/socketed-support-resistances.ts';
import { countNonIdolEquipmentAugments, mapNonIdolAugmentResistance } from '../../../../calculation-engine/poe2/equipment-augment-count.ts';
import { attributeAlternativeModifiers, hasTravellersWisdom, isTravellersWisdomDescription } from '../../../../calculation-engine/poe2/attribute-alternatives.ts';
import { mapRuneforgingWard } from '../../../../calculation-engine/poe2/runeforging-scaling.ts';
import { resolvePoe2ChargeableMinionCount } from '../../../../calculation-engine/poe2/minion-reservation.ts';
import { resolvePoe2SpiritSupportLines } from '../../../../calculation-engine/poe2/spirit-reservation.ts';
import { skillMechanicProfile } from './active-mechanic-profile.ts';
import { readHitTerm, resolveConditionalHits } from '../../../../calculation-engine/poe2/conditional-hit.ts';
import { componentTiming } from '../../../../calculation-engine/poe2/delivery.ts';
import { actionLimits } from '../../../../calculation-engine/poe2/action-limits.ts';
import { breakOnHit, breakSupport, withBreakSupport } from '../../../../calculation-engine/poe2/armour-break.ts';
import { windowSource } from '../../../../calculation-engine/poe2/effect-window.ts';
import { persistentComponent, componentStat } from '../../../../calculation-engine/poe2/persistent-components.ts';
import { activeSpellDamage } from './active-spell-damage.ts';
import { resolveShieldPhysicalDamage, shieldDamageRule } from './shield-attack-profile.ts';
import { combineAttackSpeedFactors, selectedSupplementaryAttackSpeed } from './selected-attack-speed.ts';
import { defaultProjectileAttack, isDefaultMeleeStrike, isSingleMeleeStrike, resolveAttackTiming, selectedPhysicalConversions } from './attack-profile.ts';
import { additiveSpellCastTimeSeconds } from './spell-delivery-profile.ts';
import { isDeferredSupportChildDefinition } from './phase33-support-child-actor.ts';
export { skillMechanicProfile } from './active-mechanic-profile.ts';
import { mapAddedDamageStats } from '../../../../calculation-engine/poe2/added-damage-mapping.ts';
import { isNonHitSupportEffect, resolveSupportDamageEffect, resolveSupportGainEffect } from './support-damage-effects.ts';
import { isReviewedSupportNonHitClause } from './phase33-support-non-hit-clauses.ts';
import { resolveSupportEffect } from './support-effects.ts';
import { resolveConditionalSupportedGemLevelBonus, resolveQualityHitEffect, resolveQualityReservationEfficiency, resolveSupportedGemQualityBonus } from './support-quality-effects.ts';
export { globalItemStat } from '../../../../calculation-engine/poe2/item-stat-mapping.ts';
import { handWrapsBase, resolvePoe2Item, resolvePoe2ItemGrantedSkills } from '../../../../calculation-engine/poe2/equipment.ts';
import { resolvePoe2EquipmentGrant } from '../../../../calculation-engine/poe2/gem-requirements.ts';
import { poe2DamageTypes } from '../../../../calculation-engine/poe2/model.ts';
import { validatePoe2CampaignRewardState } from '../../../../calculation-engine/poe2/campaign.ts';
import {
  availableEquipmentSlots,
  activeEquipmentBuild,
  replacementPatch,
  normalizeCharacterIdentity,
  type Poe2CharacterClass,
  type Poe2EquipmentSlot,
  type Poe2ItemRecord,
} from './character-model.ts';
import { supportCompatibility as baseSupportCompatibility, socketedSkillKind } from './skills-model.ts';
import { isReviewedSupportTypeAddition, selectedSupportCompatibility } from './phase33-support-compatibility.ts';
import { socketedSpiritReservation } from './spirit-socket-reservation.ts';
import { isActiveQualityHitNeutral, resolveActiveQualityGainAsClauses, resolveIceNovaChilledQuality, iceNovaChilledQualityValue } from './phase33-active-quality-rules.ts';
import { resolveAdditionalActiveQuality, resolveAdditionalReservationQuality } from './phase33-additional-quality.ts';
import { resolveTypedSupportedGemLevel } from './phase33-support-utility-rules.ts';
import { resolvePhase33SupportDamage } from './phase33-support-damage-rules.ts';
import { resolveSupportCriticalProhibition } from './phase33-support-speed-rules.ts';
import { buildSelectedManaCost } from './build-mana-cost.ts';
import { arcInfusionMoreDamage } from './phase33-spell-rules.ts';
import type { Phase33EvaluationContext } from './support-combat-context.ts';
import { normalizeSupportCombatContext } from './support-combat-context.ts';
import { resolveConditionalSupportSpeedRule } from './phase33-support-speed-rules.ts';
import { resolveCriticalSupportContext } from './phase33-critical-context.ts';
import { resolveGroupSupports } from './phase33-group-support-resolution.ts';
import { resolveSupportedCostEffect, resolveConditionalSupportedCostEffect } from './phase33-support-utility-rules.ts';
import { isPostHitRageLoss } from './phase33-resource-effects.ts';
import { resolveExtraSupportDamage } from './phase33-support-extra-rules.ts';
import { resolveConditionalDeliveryDamage } from './phase33-conditional-delivery-rules.ts';
import { resolveBlindedSupportCritical } from './phase33-blinded-critical-support.ts';
import { resolveAssaultSupportDamage } from './phase33-assault-support.ts';
import { resolvePoisonCountSupportDamage, resolveStationarySupportDamage } from './phase33-poison-count-support.ts';
import { resolveResourceConditionalDamage, isRetaliateStunOnly } from './phase33-resource-conditional-damage.ts';
import { resolveCloseCombat } from './phase33-close-combat-rules.ts';
import { reviewedUnchargedSpearThrow, reviewedUnchargedFlickerStrike, reviewedUnchargedLightningSpear,
  reviewedUnchargedGlacialLance } from './phase33-attack-context-rules.ts';
import { reviewedRepeatedStrike } from './phase33-melee-rules.ts';
import { reviewedFreezingShardsHits } from './phase33-freezing-shards-scenario.ts';
import { reviewedUnsealedSalvo } from './phase33-sealed-attack-scenario.ts';
import { reviewedMultiHitProjectiles } from './phase33-multihit-projectile-scenario.ts';
import { resolveConditionalHitSupport } from './phase33-conditional-hit-support.ts';
import { resolveConditionalSupportGain } from './phase33-conditional-gain.ts';
import { isProfanityCorpseConsumption, resolveCorpseConditionalDamage } from './phase33-corpse-conditional-damage.ts';
import { resolveAilmentCountDamage } from './phase33-ailment-count-damage.ts';
import { ballisticsDamage, resolveBallisticsLine } from './phase33-support-projectile-rules.ts';
import { resolveProjectileEventSupport } from './phase33-projectile-event-support.ts';
import { resolveAdditionalProjectiles } from './phase33-projectile-count-support.ts';
import { selectedDualWieldProfile, selectedDualWieldDamageMore, type DualWeaponProfile } from './dual-wield-profile.ts';

function supportCompatibility(...args: Parameters<typeof baseSupportCompatibility>) {
  return args[0] && args[3] ? selectedSupportCompatibility(args[0], args[1], args[2], args[3])
    : baseSupportCompatibility(...args);
}
import type { SkillGem } from './skills-types.ts';
import { weaponSetsFor } from './weaponSets.ts';
import type { Build } from './platform.ts';

type JsonRecord = Record<string, unknown>;

export interface Poe2CalculationData {
  readonly tree?: unknown;
  readonly skills?: unknown;
  readonly items?: unknown;
  readonly characters?: unknown;
  readonly augments?: unknown;
  readonly snapshotId?: string;
  readonly patch?: string;
}

export interface Poe2CalculationBuild extends JsonRecord {
  className?: string;
  ascendancy?: string;
  level?: number;
  equipment?: Record<string, unknown>;
  weaponSets?: Record<string, unknown>;
  weaponSet?: number;
  baseStats?: Record<string, unknown>;
  stats?: Record<string, unknown>;
  attributes?: Record<string, unknown>;
  tree?: Record<string, unknown>;
  poe2Skills?: unknown[];
  calculation?: Record<string, unknown>;
}

const poolAliases: Readonly<Record<string, Poe2Pool>> = {
  life: 'life', maxLife: 'life', maximumLife: 'life', maximum_life: 'life',
  mana: 'mana', maxMana: 'mana', maximumMana: 'mana', maximum_mana: 'mana',
  spirit: 'spirit', energyShield: 'energyShield', energy_shield: 'energyShield',
  armour: 'armour', armor: 'armour', evasion: 'evasion', ward: 'ward',
};

const statAliases: Readonly<Record<string, Poe2Stat>> = {
  ...poolAliases,
  strength: 'strength', dexterity: 'dexterity', intelligence: 'intelligence',
  damage: 'damage', attackDamage: 'attackDamage', spellDamage: 'spellDamage',
  elementalDamage: 'elementalDamage', attackSpeed: 'attackSpeed', castSpeed: 'castSpeed',
  actionSpeed: 'actionSpeed', critChance: 'critChance', criticalStrikeChance: 'critChance',
  critMultiplier: 'critMultiplier', accuracy: 'accuracy',
  physicalDamage: 'physicalDamage', fireDamage: 'fireDamage', coldDamage: 'coldDamage',
  lightningDamage: 'lightningDamage', chaosDamage: 'chaosDamage',
  fireResistance: 'fireResistance', coldResistance: 'coldResistance',
  lightningResistance: 'lightningResistance', chaosResistance: 'chaosResistance',
  fireMaximumResistance: 'fireMaximumResistance', coldMaximumResistance: 'coldMaximumResistance',
  lightningMaximumResistance: 'lightningMaximumResistance', chaosMaximumResistance: 'chaosMaximumResistance',
  fireMaxResistance: 'fireMaximumResistance', coldMaxResistance: 'coldMaximumResistance',
  lightningMaxResistance: 'lightningMaximumResistance', chaosMaxResistance: 'chaosMaximumResistance',
};

function record(value: unknown): JsonRecord | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : undefined;
}

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function numberFrom(source: JsonRecord | undefined, keys: readonly string[]): number | undefined {
  if (!source) return undefined;
  for (const key of keys) {
    const value = finite(source[key]);
    if (value !== undefined) return value;
  }
  return undefined;
}

function asRows(value: unknown): JsonRecord[] {
  if (Array.isArray(value)) return value.map(record).filter((row): row is JsonRecord => Boolean(row));
  const source = record(value);
  if (!source) return [];
  return Object.entries(source).map(([key, row]) => ({ id: key, ...(record(row) ?? {}) }));
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.length ? value : undefined;
}

function normalizeStat(value: unknown): Poe2Stat | undefined {
  if (typeof value !== 'string') return undefined;
  return statAliases[value] ?? statAliases[value.replaceAll('_', '')] ?? statAliases[value.replaceAll('_', '')[0]?.toLowerCase() + value.replaceAll('_', '').slice(1)];
}

function makeModifier(id: string, stat: Poe2Stat, kind: 'BASE' | 'INC' | 'MORE', value: number): Poe2Modifier {
  return { id, stat, kind, value };
}

function plainStatText(text: string): string {
  return text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key);
}

/** Translate only simple, unambiguous source lines; everything else is reported. */
export function parsePoe2StatLine(text: string, id: string): Poe2Modifier[] {
  const line = plainStatText(text.trim())
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const value = '([+-]?\\d+(?:\\.\\d+)?)';
  const attackRange = line.match(/^Adds (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?) (Physical|Fire|Cold|Lightning|Chaos) Damage to (Attacks)$/i);
  if (attackRange && Number(attackRange[2]) >= Number(attackRange[1])) {
    return [{ ...makeModifier(id, `${attackRange[3]!.toLowerCase()}Damage` as Poe2Stat, 'BASE', 0),
      scope: 'global', skillKind: attackRange[4]!.toLowerCase() === 'attacks' ? 'attack' : 'spell',
      damageRange: { min: Number(attackRange[1]), max: Number(attackRange[2]) } }];
  }
  const scopedIncrease = line.match(new RegExp(`^${value}%\\s+(increased|reduced|more|less) (Elemental Damage with Attacks|Critical (?:Hit|Strike) Chance for (?:Spells|Attacks)|Critical Spell Damage Bonus|Critical Damage Bonus for Attack Damage)$`, 'i'));
  if (scopedIncrease) {
    const label = scopedIncrease[3]!.toLowerCase();
    const stat = label.startsWith('elemental') ? 'elementalDamage' : label.includes('chance') ? 'critChance' : 'critMultiplier';
    const direction = scopedIncrease[2]!.toLowerCase();
    return [{ ...makeModifier(id, stat, direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      (direction === 'less' || direction === 'reduced' ? -1 : 1) * Math.abs(Number(scopedIncrease[1]))),
      scope: 'global', skillKind: /attacks|attack damage/.test(label) ? 'attack' : 'spell' }];
  }
  const allAttributes = line.match(new RegExp(`^${value}\\s+to\\s+all Attributes$`, 'i'));
  if (allAttributes) return (['strength', 'dexterity', 'intelligence'] as const)
    .map(stat => makeModifier(`${id}:${stat}`, stat, 'BASE', Number(allAttributes[1])));
  const pairedAttributes = line.match(new RegExp(`^${value}\\s+to\\s+(Strength|Dexterity|Intelligence) and (Strength|Dexterity|Intelligence)$`, 'i'));
  if (pairedAttributes && pairedAttributes[2]!.toLowerCase() !== pairedAttributes[3]!.toLowerCase()) {
    return [pairedAttributes[2]!, pairedAttributes[3]!].map(attribute => {
      const stat = attribute.toLowerCase() as 'strength' | 'dexterity' | 'intelligence';
      return makeModifier(`${id}:${stat}`, stat, 'BASE', Number(pairedAttributes[1]));
    });
  }
  // Source translations also use one roll for multiple maximum resources.
  // Require the complete line so recovery, cost and conditional effects stay unresolved.
  const pairedPools = line.match(new RegExp(`^${value}\\s+to\\s+maximum (Life|Mana|Energy Shield) and (Life|Mana|Energy Shield)$`, 'i'));
  if (pairedPools && pairedPools[2]!.toLowerCase() !== pairedPools[3]!.toLowerCase()) {
    return [pairedPools[2]!, pairedPools[3]!].map(label => {
      const stat = label.toLowerCase() === 'energy shield' ? 'energyShield' : label.toLowerCase() as 'life' | 'mana';
      return makeModifier(`${id}:${stat}`, stat, 'BASE', Number(pairedPools[1]));
    });
  }
  const flatCriticalChance = line.match(/^([+-]?\d+(?:\.\d+)?)% to Critical (?:Hit|Strike) Chance$/i);
  if (flatCriticalChance) return [makeModifier(id, 'critChance', 'BASE', Number(flatCriticalChance[1]))];
  const flat = line.match(new RegExp(`^${value}\\s+(?:to\\s+)?(Maximum )?(Life|Mana|Spirit|Energy Shield|Armour|Armor|Evasion(?: Rating)?|Ward|Strength|Dexterity|Intelligence|Accuracy Rating)$`, 'i'));
  if (flat) {
    const key = flat[3]!.toLowerCase().replaceAll(' ', '');
    const stat = normalizeStat(key === 'energyshield' ? 'energyShield' : key === 'accuracyrating' ? 'accuracy' : key === 'evasionrating' ? 'evasion' : key);
    return stat ? [makeModifier(id, stat, 'BASE', Number(flat[1]))] : [];
  }

  const allElements = line.match(/^([+-]?\d+)% to all (maximum )?elemental resistances$/i);
  if (allElements) {
    return ['fire', 'cold', 'lightning'].map(element => {
      const stat = normalizeStat(element + (allElements[2] ? 'Maximum' : '') + 'Resistance')!;
      return makeModifier(id + ':' + element, stat, 'BASE', Number(allElements[1]));
    });
  }
  const allResistances = line.match(/^([+-]?\d+)% to all (maximum )?resistances$/i);
  if (allResistances) {
    return ['fire', 'cold', 'lightning', 'chaos'].map(element => {
      const stat = normalizeStat(element + (allResistances[2] ? 'Maximum' : '') + 'Resistance')!;
      return makeModifier(`${id}:${element}`, stat, 'BASE', Number(allResistances[1]));
    });
  }

  const resistance = line.match(new RegExp(`^${value}%?\\s+to\\s+(?:Maximum )?(Fire|Cold|Lightning|Chaos) Resistance$`, 'i'));
  if (resistance) {
    const element = resistance[2]!.toLowerCase();
    const isMaximum = /maximum/i.test(line);
    const stat = normalizeStat(`${element}${isMaximum ? 'Maximum' : ''}Resistance`);
    return stat ? [makeModifier(id, stat, 'BASE', Number(resistance[1]))] : [];
  }

  const increase = line.match(new RegExp(`^${value}%\\s+(increased|reduced|more|less)\\s+(.+)$`, 'i'));
  if (!increase) return [];
  const direction = increase[2]!.toLowerCase();
  const kind = direction === 'more' || direction === 'less' ? 'MORE' : 'INC';
  const amount = Number(increase[1]);
  const modifierValue = direction === 'less' || direction === 'reduced' ? -Math.abs(amount) : amount;
  const description = increase[3]!.toLowerCase().replace(/^maximum /, '').replace(/\s+$/, '');
  if (description === 'global physical damage') return [{ ...makeModifier(id, 'physicalDamage', kind, modifierValue), scope: 'global' }];
  // Match the complete clause so conditional damage and recovery never inflate global totals.
  const simple: Record<string, Poe2Stat[]> = {
    life: ['life'], mana: ['mana'], spirit: ['spirit'], 'energy shield': ['energyShield'],
    armour: ['armour'], armor: ['armour'], evasion: ['evasion'], 'evasion rating': ['evasion'],
    'armour and evasion rating': ['armour', 'evasion'], 'armour and energy shield': ['armour', 'energyShield'],
    'armour and evasion': ['armour', 'evasion'],
    'armour, evasion and energy shield': ['armour', 'evasion', 'energyShield'],
    'life, mana and energy shield': ['life', 'mana', 'energyShield'],
    'life and mana': ['life', 'mana'], 'life and energy shield': ['life', 'energyShield'],
    'mana and energy shield': ['mana', 'energyShield'],
    'evasion rating and energy shield': ['evasion', 'energyShield'],
    'evasion and energy shield': ['evasion', 'energyShield'], ward: ['ward'],
    'attack speed': ['attackSpeed'], 'cast speed': ['castSpeed'], 'action speed': ['actionSpeed'],
    'attack and cast speed': ['attackSpeed', 'castSpeed'], 'critical hit chance': ['critChance'],
    // PoB's Speed stat contributes to both player attack and cast rates.
    'skill speed': ['attackSpeed', 'castSpeed'],
    'critical strike chance': ['critChance'], 'critical damage bonus': ['critMultiplier'], 'accuracy rating': ['accuracy'],
    damage: ['damage'], 'attack damage': ['attackDamage'], 'spell damage': ['spellDamage'],
    'elemental damage': ['elementalDamage'], 'physical damage': ['physicalDamage'],
    // Support normalization checks delivery before applying this stat.
    'melee physical damage': ['physicalDamage'],
    'fire damage': ['fireDamage'], 'cold damage': ['coldDamage'],
    'lightning damage': ['lightningDamage'], 'chaos damage': ['chaosDamage'],
    strength: ['strength'], dexterity: ['dexterity'], intelligence: ['intelligence'],
    attributes: ['strength', 'dexterity', 'intelligence'],
  };
  const candidates = Object.hasOwn(simple, description) ? simple[description]! : [];
  return candidates.map((stat, index) => makeModifier(`${id}:${index}`, stat, kind, modifierValue));
}

function issueDomainForStat(stat: Poe2Stat): Poe2IssueDomain | undefined {
  if (stat === 'physicalDamageReduction') return 'mitigation';
  if (['strength', 'dexterity', 'intelligence', 'life', 'mana', 'spirit', 'armour', 'evasion',
    'energyShield', 'ward', 'accuracy'].includes(stat)) return stat as Poe2IssueDomain;
  if (/^(fire|cold|lightning|chaos)(?:Maximum)?Resistance$/.test(stat))
    return stat.replace('MaximumResistance', 'Resistance') as Poe2IssueDomain;
  if (stat === 'reservationEfficiency') return 'reservation';
  if (/Damage$|^damage$|Speed$|^critChance$|^critMultiplier$/.test(stat)) return 'offence';
  return undefined;
}

function normalizedModifiers(value: unknown, sourceId: string, unsupported: string[], issues?: Poe2UnsupportedIssue[]): Poe2Modifier[] {
  if (!Array.isArray(value)) return [];
  const modifiers: Poe2Modifier[] = [];
  for (const [index, rowValue] of value.entries()) {
    const row = record(rowValue);
    const stat = normalizeStat(row?.stat);
    const kind = row?.kind;
    const amount = finite(row?.value);
    const id = stringValue(row?.id) ?? `${sourceId}:${index}`;
    if (!row || !stat || !['BASE', 'INC', 'MORE'].includes(String(kind)) || amount === undefined) {
      const domain = stat && issueDomainForStat(stat);
      if (domain && issues) {
        issues.push({ effect: `Unresolved normalized modifier at ${sourceId} #${index + 1}`, domains: [domain] });
        continue;
      }
      if (!stringValue(row?.text) && !stringValue(row?.description)) {
        unsupported.push(`Unresolved normalized modifier at ${sourceId} #${index + 1}`);
      }
      continue;
    }
    const modifier: Poe2Modifier = {
      id,
      stat,
      kind: kind as Poe2Modifier['kind'],
      value: amount,
      ...(row.resistanceGroup === 'elemental' || row.resistanceGroup === 'all'
        ? { resistanceGroup: row.resistanceGroup } : {}),
      ...(typeof row.weaponSet === 'number' ? { weaponSet: row.weaponSet } : {}),
      ...(typeof row.skillId === 'string' ? { skillId: row.skillId } : {}),
      ...(row.scope === 'global' || row.local === false ? { scope: 'global' as const } : row.scope === 'local' || row.local === true ? { scope: 'local' as const } : {}),
      ...(Array.isArray(row.conditions) ? { conditions: row.conditions.filter((item): item is string => typeof item === 'string') } : {}),
      ...(Array.isArray(row.notConditions) ? { notConditions: row.notConditions.filter((item): item is string => typeof item === 'string') } : {}),
    };
    modifiers.push(modifier);
  }
  return modifiers;
}

function lines(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (!Array.isArray(value)) return [];
  return value.flatMap(entry => {
    if (typeof entry === 'string') return [entry];
    const row = record(entry);
    return [row?.text, row?.description, row?.line].filter((text): text is string => typeof text === 'string');
  });
}

const weaponPhysicalRangePattern = /^Adds?\s+(\d+(?:\.\d+)?)\s+to\s+(\d+(?:\.\d+)?)\s+Physical Damage$/i;

type SelectedSkillContext = { id: string; kind?: 'attack' | 'spell'; bow: boolean; herald?: boolean; skillTypes?: readonly string[]; triggeredSpell?: boolean; channel?: boolean; melee?: boolean; projectile?: boolean; spellArea?: boolean; enemyDistanceMeters?: number; weaponHands?: 1 | 2;
  weaponClass?: string; meleeWeapon?: boolean; martialWeapon?: boolean; attackArea?: boolean; holdingShield?: boolean; dualWielding?: boolean };

function contextualItemApplies(id: string, context: SelectedSkillContext | undefined): boolean | undefined {
  const mapping = contextualItemStat(id);
  if (!mapping || !context?.kind) return undefined;
  if (mapping.skillKind && mapping.skillKind !== context.kind) return false;
  const scope = mapping.scope;
  if ('skillTag' in scope) return scope.skillTag === 'bow' ? context.bow
    : scope.skillTag === 'herald' ? context.herald : context.triggeredSpell;
  if ('delivery' in scope) return scope.delivery === 'melee' ? context.melee : context.projectile;
  if (context.kind === 'spell') return false;
  if (!context.weaponClass) return undefined;
  const weapon = context.weaponClass.toLowerCase().replace(/s$/, '');
  return weapon === scope.weapon || (scope.weapon === 'quarterstaff' && weapon === 'warstaff');
}

export function addLineModifiers(
  target: Poe2Modifier[],
  unsupported: string[],
  value: unknown,
  sourceId: string,
  skillContext?: SelectedSkillContext,
  issues?: Poe2UnsupportedIssue[],
  movementState?: 'moving' | 'stationary',
  normalBodyArmour?: boolean | null,
  usingQuarterstaff?: boolean,
): void {
  // Tree descriptions can contain several independent effects in one source
  // string. Keep each clause visible even when a sibling is understood.
  // The pinned descriptions also wrap sentences before lowercase continuations.
  // Preserve line breaks that introduce independent clauses.
  const values = lines(value).map(text => text.replace(/\r?\n[ \t]*(?=[a-z])/g, ' ')).flatMap(text =>
    deferredSourceMechanicDomains(text) || isScopedCriticalTravelLine(text) || mapOrdinaryPassiveStatLine(text, 'compound-check') !== undefined || deferredResourceMechanic(text) ||
      mapWildsurgeIncantation(text, 'compound-check', undefined)
      ? [text] : text.split(/\r?\n/)).filter(text => text.trim());
  for (const [index, text] of values.entries()) {
    const runeforging = mapRuneforgingWard(text, `${sourceId}:line:${index}`);
    if (runeforging) { target.push(...runeforging); continue; }
    const wildsurge = mapWildsurgeIncantation(text, `${sourceId}:line:${index}`, skillContext ? {
      skillId: skillContext.id, ...(skillContext.kind ? { kind: skillContext.kind } : {}),
      ...(skillContext.skillTypes ? { skillTypes: skillContext.skillTypes } : {}),
    } : undefined);
    if (wildsurge) {
      target.push(...wildsurge.modifiers);
      if (issues) issues.push(...wildsurge.issues);
      else unsupported.push(...wildsurge.issues.map(issue => issue.effect));
      continue;
    }
    const block = mapBlockChanceSource(text, `${sourceId}:line:${index}`);
    if (block) { target.push(...block); continue; }
    // This effect scales ordinary tree nodes during tree adaptation.
    if (parseSmallPassiveSkillEffect(text) !== undefined) continue;
    const projectileSpeed = mapProjectileSpeedSource(text, `${sourceId}:line:${index}`);
    if (projectileSpeed) { target.push(...projectileSpeed); continue; }
    if (/^Can only use a Normal Body Armour$/i.test(plainStatText(text).trim().replace(/[.,;]+$/, ''))) {
      if (normalBodyArmour !== true && normalBodyArmour !== null) {
        if (issues) issues.push({ effect: `Normal Body Armour restriction is not satisfied or its rarity is unknown: ${text}`, domains: [] });
        else unsupported.push(`Unresolved equipment restriction: ${text}`);
      }
      continue;
    }
    const quarterstaff = /^(.+) while wielding a Quarterstaff$/i.exec(plainStatText(text).trim().replace(/[.,;]+$/, ''));
    if (quarterstaff) {
      const mapped = mapOrdinaryPassiveStatLine(quarterstaff[1]!, `${sourceId}:line:${index}`);
      if (mapped?.length && mapped.every(mod => ['armour', 'evasion', 'energyShield', 'spellDamage',
        'attackSpeed', 'castSpeed'].includes(mod.stat))) {
        if (usingQuarterstaff === true) target.push(...mapped);
        else if (usingQuarterstaff === undefined) {
          if (issues) issues.push({ effect: `Unknown equipped weapon class: ${text}`,
            domains: mapped.map(mod => mod.stat === 'spellDamage' || mod.stat === 'attackSpeed' ||
              mod.stat === 'castSpeed' ? 'offence' : mod.stat as Poe2IssueDomain) });
          else unsupported.push(`Unresolved modifier: ${text}`);
        }
        continue;
      }
    }
    const overrides = mapKeystoneOverrides(text, `${sourceId}:line:${index}`);
    if (overrides) { target.push(...overrides); continue; }
    const slotDefence = mapSlotDefenceModifiers(text, `${sourceId}:line:${index}`);
    if (slotDefence) { target.push(...slotDefence); continue; }
    const combinedDefence = mapCombinedDefenceReduction(text, `${sourceId}:line:${index}`);
    if (combinedDefence) { target.push(...combinedDefence); continue; }
    const bodyApplication = mapBodyArmourApplication(text, `${sourceId}:line:${index}`);
    if (bodyApplication) {
      if (normalBodyArmour === true) target.push(...bodyApplication);
      else if (normalBodyArmour === undefined) {
        if (issues) issues.push({ effect: `Unknown body armour rarity: ${text}`, domains: ['mitigation'] });
        else unsupported.push(`Unresolved modifier: ${text}`);
      }
      continue;
    }
    const bodyBonus = mapNormalBodyArmourBonus(text, `${sourceId}:line:${index}`);
    if (bodyBonus) {
      if (normalBodyArmour === true) target.push(bodyBonus);
      else if (normalBodyArmour === undefined) {
        if (issues) issues.push({ effect: `Unknown body armour rarity: ${text}`, domains: [bodyBonus.stat as Poe2IssueDomain] });
        else unsupported.push(`Unresolved modifier: ${text}`);
      }
      continue;
    }
    const scopedContext = skillContext && {
      skillId: skillContext.id, kind: skillContext.kind, melee: skillContext.melee,
      ...(skillContext.projectile !== undefined ? { projectile: skillContext.projectile } : {}), attackArea: skillContext.attackArea,
      spellArea: skillContext.spellArea,
      ...(skillContext.enemyDistanceMeters !== undefined ? { enemyDistanceMeters: skillContext.enemyDistanceMeters } : {}),
      ...(skillContext.herald !== undefined ? { herald: skillContext.herald } : {}),
      ...(skillContext.skillTypes ? { skillTypes: skillContext.skillTypes } : {}),
      ...(movementState ? { movementState } : {}),
      weaponHands: skillContext.weaponHands, meleeWeapon: skillContext.meleeWeapon,
      weaponClass: skillContext.weaponClass, martialWeapon: skillContext.martialWeapon,
      ...(skillContext.holdingShield !== undefined ? { holdingShield: skillContext.holdingShield } : {}),
      ...(skillContext.dualWielding !== undefined ? { dualWielding: skillContext.dualWielding } : {}),
    };
    const scoped = mapScopedCriticalTravel(text, `${sourceId}:line:${index}`, scopedContext) ??
      mapShieldBlockDamage(text, `${sourceId}:line:${index}`, scopedContext) ??
      mapScopedStatLine(text, `${sourceId}:line:${index}`, scopedContext) ??
      mapExtraScopedStatLine(text, `${sourceId}:line:${index}`, scopedContext);
    if (scoped !== undefined) { target.push(...scoped); continue; }
    if (isScopedCriticalTravelLine(text)) {
      const effect = `Critical bonus requires an explicit Arrow or Ambushing skill flag and applicable distance: ${text}`;
      if (issues) issues.push({ effect, domains: ['offence'] });
      else unsupported.push(effect);
      continue;
    }
    const ordinary = mapOrdinaryPassiveStatLine(text, `${sourceId}:line:${index}`, {
      ...(movementState ? { movementState } : {}),
      ...(skillContext?.kind ? { skillId: skillContext.id, skillKind: skillContext.kind } : {}),
      ...(skillContext?.channel !== undefined ? { channel: skillContext.channel } : {}),
      ...(skillContext?.triggeredSpell !== undefined ? { triggered: skillContext.triggeredSpell } : {}),
    });
    if (ordinary !== undefined) { target.push(...ordinary); continue; }
    const deferred = deferredPassiveFamily(text);
    const conditionalDomains = deferredSourceMechanicDomains(text) ?? routingPassiveDomains(text) ?? conditionalDefenceDomains(text) ??
      conditionalOffenceDomains(text) ?? deferredTreeMechanicDomains(text) ??
      deferredActorMechanicDomains(text) ?? deferredTriggerDomains(text) ??
      deferredExtraDomains(text) ?? deferredExtraTreeMechanicDomains(text) ?? deferredResourceMechanic(text)?.domains;
    if (conditionalDomains && issues) {
      issues.push({ effect: `Unresolved condition: ${text}`, domains: conditionalDomains });
      continue;
    }
    if (deferred && issues) {
      const domain: Poe2IssueDomain = deferred === 'conversion' || deferred === 'penetration' ||
        deferred === 'armour-break' || deferred === 'conditional-offence' ||
        deferred === 'rage' || deferred === 'charge' || deferred === 'skill-mechanic' ? 'offence'
        : deferred === 'routing' ? 'mitigation'
          : deferred === 'stun' ? 'stunThreshold' : deferred === 'flask' ? 'recovery'
            : deferred === 'other-actor' ? 'minion' : deferred;
      issues.push({ effect: `Deferred ${deferred}: ${text}`, domains: [domain] });
      continue;
    }
    // Scoped clauses require an established selected-skill context.
    if (/\b(?:Melee|Projectile|Attack Area) (?:Physical |Fire |Cold |Lightning |Chaos |Elemental )?Damage\b|\bDamage with (?:One|Two) Handed|\bDamage with (?:Bows|Spears|Swords|Daggers|Crossbows|Axes|Maces|Flails|Claws|Warstaves|Staves|Wands)\b/i.test(plainStatText(text))) {
      unsupported.push('Unresolved modifier: ' + text.slice(0, 240));
      continue;
    }
    const parsed = parsePoe2StatLine(text, `${sourceId}:line:${index}`);
    if (parsed.length) target.push(...parsed);
    else if (text.trim()) unsupported.push(`Unresolved modifier: ${text.slice(0, 240)}`);
  }
}

function poolValues(build: Poe2CalculationBuild): { pools: Partial<Record<Poe2Pool, number>>; baseResistances: Record<string, number> } {
  // Only the explicit baseStats contract may override class/source bases.
  // Imported/current `stats` and `attributes` are computed totals and stay inert.
  const base = record(build.baseStats) ?? {};
  const pools: Partial<Record<Poe2Pool, number>> = {};
  for (const [key, value] of Object.entries(base)) {
    const pool = poolAliases[key];
    const number = finite(value);
    if (pool && number !== undefined && number >= 0) pools[pool] = number;
  }
  const baseResistances: Record<string, number> = {};
  for (const type of ['fire', 'cold', 'lightning', 'chaos']) {
    const value = numberFrom(base, [`${type}Resistance`, `${type}_resistance`]);
    if (value !== undefined) baseResistances[type] = value;
  }
  return { pools, baseResistances };
}

function characterInput(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
): Poe2CharacterInput {
  const classes = characterClasses(data);
  const identity = normalizeCharacterIdentity(build, classes);
  const characterClass = classes.find(row => row.name === identity.className);
  const baseStats = record(characterClass?.baseStats) ?? {};
  const supplied = record(build.baseStats) ?? {};
  const baseAttributes = Object.fromEntries((['strength', 'dexterity', 'intelligence'] as const).flatMap(attribute => {
    const value = numberFrom(supplied, [attribute]) ?? numberFrom(baseStats, [attribute]);
    return value === undefined ? [] : [[attribute, value]];
  })) as Poe2CharacterInput['baseAttributes'];
  return {
    className: identity.className,
    level: identity.level,
    ...(baseAttributes ? { baseAttributes } : {}),
    ...(numberFrom(baseStats, ['life']) !== undefined ? { baseLife: numberFrom(baseStats, ['life']) } : {}),
    ...(numberFrom(baseStats, ['mana']) !== undefined ? { baseMana: numberFrom(baseStats, ['mana']) } : {}),
    ...(numberFrom(supplied, ['baseSpirit', 'base_spirit']) !== undefined
      ? { baseSpirit: numberFrom(supplied, ['baseSpirit', 'base_spirit']) } : {}),
    ...(numberFrom(supplied, ['baseAccuracy', 'base_accuracy']) !== undefined
      ? { baseAccuracy: numberFrom(supplied, ['baseAccuracy', 'base_accuracy']) } : {}),
  };
}

function characterClasses(data: Poe2CalculationData | undefined): Poe2CharacterClass[] {
  const root = record(data?.characters);
  return Array.isArray(root?.classes)
    ? root.classes.map(record).filter((row): row is JsonRecord => row !== undefined && typeof row.name === 'string')
      .map(row => row as unknown as Poe2CharacterClass)
    : [];
}

function dataRows(data: unknown, keys: readonly string[]): JsonRecord[] {
  const object = record(data);
  for (const key of keys) {
    const rows = object?.[key];
    if (rows) return asRows(rows);
  }
  return asRows(data);
}

function lookupRows(data: unknown, keys: readonly string[], id: string): JsonRecord | undefined {
  const object = record(data);
  for (const key of keys) {
    const collection = object?.[key];
    const direct = record(collection)?.[id];
    if (direct) return record(direct);
    const found = asRows(collection).find(row => row.id === id || row.key === id || row.baseId === id);
    if (found) return found;
  }
  return record(object?.[id]);
}

function itemCatalogRecord(item: JsonRecord, data: Poe2CalculationData | undefined): JsonRecord {
  const itemId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id) ?? '';
  const catalog = lookupRows(data?.items, ['bases', 'items'], itemId);
  return { ...(record(catalog?.baseStats) ?? {}), ...(record(item.baseStats) ?? {}),
    ...(record(item.weapon) ?? {}), ...(record(item.fields) ?? {}) };
}

function itemBaseStats(item: JsonRecord, data: Poe2CalculationData | undefined): Partial<Record<Poe2Pool, number>> {
  const source = { ...itemCatalogRecord(item, data), ...item };
  const output: Partial<Record<Poe2Pool, number>> = {};
  const fields: Record<string, readonly string[]> = {
    armour: ['armour', 'armor', 'armourRating', 'armour_rating'],
    evasion: ['evasion', 'evasionRating', 'evasion_rating'],
    energyShield: ['energyShield', 'energy_shield', 'energyShieldRating', 'energy_shield_rating'],
    spirit: ['spirit'],
    ward: ['ward'],
  };
  for (const [pool, keys] of Object.entries(fields)) {
    const value = numberFrom(source, keys);
    if (value !== undefined && value >= 0) output[pool as Poe2Pool] = value;
  }
  return output;
}

function ordinaryItemQuality(item: JsonRecord): number | undefined {
  if (item.qualityType || record(record(item.pobReference)?.typedQuality)) return undefined;
  const quality = finite(item.quality);
  return quality !== undefined && quality >= 0 && quality <= 100 ? quality : undefined;
}

function itemModifierLines(value: unknown): Array<{ id?: string; text: string; stats?: Array<{ id: string; value: number }> }> {
  const values = typeof value === 'string' ? [value] : Array.isArray(value) ? value : [];
  return values.flatMap((entry, index) => {
    if (typeof entry === 'string') return [{ text: entry, id: `line:${index}` }];
    const row = record(entry);
    if (!row) return [];
    const statRows = Array.isArray(row.stats) ? row.stats.flatMap(statValue => {
      const stat = record(statValue);
      const low = finite(stat?.min);
      const high = finite(stat?.max);
      // Keep malformed local endpoints visible to the range validator. Dropping both
      // would let display text replace invalid structured rolls.
      if (typeof stat?.id === 'string' && /^local_(?:minimum|maximum)_added_(physical|fire|cold|lightning|chaos)_damage$/.test(stat.id)) {
        const roll = Object.hasOwn(stat, 'value') ? finite(stat.value) : low === high ? low : undefined;
        return [{ id: stat.id, value: roll ?? NaN }];
      }
      const value = finite(stat?.value) ?? (low !== undefined && high === low ? low : undefined);
      return typeof stat?.id === 'string' && value !== undefined ? [{ id: stat.id, value }] : [];
    }) : [];
    return [{ id: stringValue(row.id) ?? `line:${index}`, text: stringValue(row.text) ?? '',
      ...(statRows.length ? { stats: statRows } : {}) }];
  });
}

const spearThrowGem = 'Metadata/Items/Gem/SkillGemPlayerDefaultSpearThrow';

// This exact display-only implicit is a skill grant, never a generic item modifier.
// A saved copy must agree with the catalog when supplied, including its statless shape.
function hasSpearThrowGrant(item: JsonRecord, base: JsonRecord | undefined, gem: JsonRecord | undefined): boolean {
  if (base?.itemClass !== 'Spear' || gem?.id !== spearThrowGem ||
      !Array.isArray(gem.grantIds) || gem.grantIds.length !== 1 || gem.grantIds[0] !== 'SpearThrowPlayer') return false;
  const isDisplayGrant = (value: unknown) => {
    const lines = Array.isArray(value) ? value.map(record).filter(row => row?.id === 'SpearImplicitDisplaySpearThrow1') : [];
    const row = lines[0];
    return lines.length === 1 && !!row && (row.stats === undefined || Array.isArray(row.stats) && row.stats.length === 0) &&
      resolvePoe2ItemGrantedSkills(itemModifierLines(lines)).includes(spearThrowGem);
  };
  if (!isDisplayGrant(base.implicit)) return false;
  const expected = itemModifierLines(base.implicit).find(line => line.id === 'SpearImplicitDisplaySpearThrow1');
  const matches = (value: unknown) => value === undefined || isDisplayGrant(value) &&
    itemModifierLines(value).some(line => line.id === expected?.id && line.text === expected?.text);
  return matches(item.implicit) && matches(item.implicitMods);
}

function localShieldBlockIncrease(line: ReturnType<typeof itemModifierLines>[number]): number | undefined {
  const match = /^(\d+(?:\.\d+)?)% (increased|reduced) Block chance$/i.exec(line.text.trim());
  const value = match ? Number(match[1]) * (match[2]!.toLowerCase() === 'reduced' ? -1 : 1) : undefined;
  if (line.stats?.length) {
    return line.stats.length === 1 && line.stats[0]!.id === 'local_block_chance_+%' &&
      (!line.text || value === line.stats[0]!.value)
      ? line.stats[0]!.value : undefined;
  }
  return value;
}

function filterItemLineOccurrences(
  value: unknown,
  excludedRows: readonly { text: string }[],
): string[] {
  const remaining = new Map<string, number>();
  for (const row of new Set(excludedRows)) {
    if (row.text) remaining.set(row.text, (remaining.get(row.text) ?? 0) + 1);
  }
  return lines(value).filter(text => {
    const count = remaining.get(text) ?? 0;
    if (count === 0) return true;
    remaining.set(text, count - 1);
    return false;
  });
}

function isLocalItemText(text: string, weapon: boolean, bases: Partial<Record<Poe2Pool, number>>): boolean {
  if (weapon && /^(?:Adds \d+(?:\.\d+)? to \d+(?:\.\d+)? (?:Physical|Fire|Cold|Lightning|Chaos) Damage|\d+(?:\.\d+)?% increased (?:Physical Damage|Attack Speed|Critical (?:Hit|Strike) Chance|Accuracy Rating)|\+\d+(?:\.\d+)? to Accuracy Rating)$/i.test(text)) return true;
  const defence = /^\d+(?:\.\d+)?% increased (Armour|Armor|Evasion(?: Rating)?|Energy Shield|Spirit)$/i.exec(text);
  if (!defence) return false;
  const name = defence[1]!.toLowerCase();
  const pool = name === 'armour' || name === 'armor' ? 'armour' : name.startsWith('evasion') ? 'evasion'
    : name === 'energy shield' ? 'energyShield' : 'spirit';
  return bases[pool] !== undefined;
}

export function structuredAttackRange(stats: readonly { id: string; value: number }[]):
  { stat: Poe2Stat; range: Poe2DamageRange } | undefined {
  return structuredAddedRange(stats, 'attack');
}

export function structuredAddedRange(
  stats: readonly { id: string; value: number }[], actor: 'attack' | 'spell',
): { stat: Poe2Stat; range: Poe2DamageRange } | undefined {
  if (stats.length !== 2) return undefined;
  const minimum = stats.find(stat => new RegExp(`^${actor}_minimum_added_(physical|fire|cold|lightning|chaos)_damage$`).test(stat.id));
  const maximum = stats.find(stat => new RegExp(`^${actor}_maximum_added_(physical|fire|cold|lightning|chaos)_damage$`).test(stat.id));
  if (!minimum || !maximum || !Number.isFinite(minimum.value) || !Number.isFinite(maximum.value) ||
      minimum.value < 0 || minimum.value > maximum.value ||
      minimum.id.replace('_minimum_', '_maximum_') !== maximum.id) return undefined;
  const type = minimum.id.split('_')[3];
  return { stat: `${type}Damage` as Poe2Stat, range: { min: minimum.value, max: maximum.value } };
}

// RePoE gem-level IDs are exact scopes, not generic character modifiers.
export const poe2GemLevelStatScopes: Readonly<Record<string, {
  label: string;
  types?: readonly string[];
  gemTag?: string;
  requirementAttribute?: 'strength' | 'dexterity' | 'intelligence';
}>> = {
  'trap_skill_gem_level_+': { label: 'Trap', gemTag: 'trap' },
  'spell_skill_gem_level_+': { label: 'Spell', types: ['Spell'] },
  'attack_skill_gem_level_+': { label: 'Attack', types: ['Attack'] },
  'melee_skill_gem_level_+': { label: 'Melee', types: ['Melee'] },
  'projectile_skill_gem_level_+': { label: 'Projectile', types: ['Projectile'] },
  'fire_spell_skill_gem_level_+': { label: 'Fire Spell', types: ['Fire', 'Spell'] },
  'cold_spell_skill_gem_level_+': { label: 'Cold Spell', types: ['Cold', 'Spell'] },
  'lightning_spell_skill_gem_level_+': { label: 'Lightning Spell', types: ['Lightning', 'Spell'] },
  'chaos_spell_skill_gem_level_+': { label: 'Chaos Spell', types: ['Chaos', 'Spell'] },
  'physical_spell_skill_gem_level_+': { label: 'Physical Spell', types: ['Physical', 'Spell'] },
  'strength_skill_gem_level_+': { label: 'Skills with a Strength requirement', requirementAttribute: 'strength' },
  'dexterity_skill_gem_level_+': { label: 'Skills with a Dexterity requirement', requirementAttribute: 'dexterity' },
  'intelligence_skill_gem_level_+': { label: 'Skills with an Intelligence requirement', requirementAttribute: 'intelligence' },
};

function gemLevelEffect(line: { text: string; stats?: Array<{ id: string; value: number }> }):
  { value: number; types?: readonly string[]; gemTag?: string; requirementAttribute?: 'strength' | 'dexterity' | 'intelligence' } | undefined {
  const exactScopeLabel = (scope: (typeof poe2GemLevelStatScopes)[string]) =>
    scope.requirementAttribute ? scope.label : `${scope.label} Skills`;
  if (line.stats?.length === 1) {
    const stat = line.stats[0]!;
    const scope = poe2GemLevelStatScopes[stat.id];
    if (!scope || !Number.isInteger(stat.value) || stat.value < 0) return undefined;
    if (line.text && line.text.trim() !== `+${stat.value} to Level of all ${exactScopeLabel(scope)}`) return undefined;
    return { value: stat.value, ...(scope.types ? { types: scope.types } : {}),
      ...(scope.gemTag ? { gemTag: scope.gemTag } : {}),
      ...(scope.requirementAttribute ? { requirementAttribute: scope.requirementAttribute } : {}) };
  }
  if (line.stats?.length) return undefined;
  const match = line.text.trim().match(/^\+(\d+) to Level of all (.+)$/);
  const scope = match && Object.values(poe2GemLevelStatScopes).find(row => row.label !== 'Attack' && exactScopeLabel(row) === match[2]);
  return match && scope ? { value: Number(match[1]), ...(scope.types ? { types: scope.types } : {}),
    ...(scope.gemTag ? { gemTag: scope.gemTag } : {}),
    ...(scope.requirementAttribute ? { requirementAttribute: scope.requirementAttribute } : {}) } : undefined;
}

function equippedGemLevelBonus(build: Poe2CalculationBuild, weaponSet: number, definition: JsonRecord | undefined,
  requirementWeights: JsonRecord | undefined, gem: JsonRecord | undefined, data: Poe2CalculationData | undefined):
  { bonus: number; known: boolean } {
  const types = Array.isArray(definition?.types) && definition.types.length &&
    definition.types.every(type => typeof type === 'string') ? definition.types : undefined;
  const weapons = selectedWeaponItems(build, weaponSet);
  const equipment = Object.entries(record(build.equipment) ?? {}).flatMap(([slot, value]) => {
    const item = record(value);
    return item && (!['main-hand', 'off-hand'].includes(slot) || !weapons.some(([activeSlot]) => activeSlot === slot)) ? [item] : [];
  });
  let bonus = types?.includes('Melee') ? transformedGloveBonus(build, data)?.melee ?? 0 : 0;
  let known = true;
  for (const item of [...equipment, ...weapons.map(([, item]) => item)]) {
    // These fields are alternate representations of the same item rolls.
    // Prefer the split representation when available, retaining equal distinct
    // rolls within each field.
    const split = ['implicit', 'explicit', 'implicitMods', 'explicitMods'].some(key => item[key] !== undefined);
    const fields = split
      ? [item.implicit ?? item.implicitMods, item.explicit ?? item.explicitMods]
      : [item.modifiers ?? item.modLines ?? item.lines];
    for (const field of fields) {
      for (const line of itemModifierLines(field)) {
        const effect = gemLevelEffect(line);
        if (!effect) {
          if (line.stats?.some(stat => /(?:skill|gem).*gem_level|gem_level/i.test(stat.id)) ||
              /(?:level of .*(?:skills|gems)|(?:skills|gems).*levels?)/i.test(line.text)) known = false;
          continue;
        }
        if (effect.gemTag) {
          if (!Array.isArray(gem?.tags)) known = false;
          else if (gem.tags.includes(effect.gemTag)) bonus += effect.value;
        } else if (effect.requirementAttribute) {
          const weight = finite(requirementWeights?.[effect.requirementAttribute]);
          if (weight === undefined) known = false;
          else if (weight > 0) bonus += effect.value;
        } else if (!types || !effect.types) known = false;
        else if (effect.types.every(type => types.includes(type))) bonus += effect.value;
      }
    }
  }
  return { bonus, known };
}

function passiveGemLevelBonus(build: Poe2CalculationBuild, data: Poe2CalculationData | undefined,
  weaponSet: number, gem: JsonRecord | undefined): { bonus: number; known: boolean } {
  const tags = Array.isArray(gem?.tags) && gem.tags.every(tag => typeof tag === 'string')
    ? gem.tags as string[] : undefined;
  return resolvePassiveGemLevels({ tree: build.tree, treeData: data?.tree, weaponSet,
    ...(record(gem?.requirementWeights) ? { requirementWeights: record(gem?.requirementWeights)! } : {}),
    className: normalizeCharacterIdentity(build, characterClasses(data)).className, ...(tags ? { gemTags: tags } : {}) });
}

function socketedSupportCounts(build: Poe2CalculationBuild, data: Poe2CalculationData | undefined, weaponSet: number) {
  const groups = (Array.isArray(build.poe2Skills) ? build.poe2Skills : []).map(record)
    .filter((group): group is JsonRecord => !!group).map(group => {
      const metadata = record(group.supportMetadata) ?? {};
      return {
        weaponSet: finite(group.weaponSet) ?? 1, enabled: group.enabled !== false,
        ...(Array.isArray(group.supports) && group.supports.every(id => typeof id === 'string')
          ? { supports: group.supports as string[] } : {}),
        supportMetadata: Object.fromEntries(Object.entries(metadata).map(([id, value]) =>
          [id, { enabled: record(value)?.enabled !== false }])),
      };
    });
  const gems = dataRows(data?.skills, ['gems']).flatMap(gem => {
    const id = stringValue(gem.id), kind = stringValue(gem.gemType), color = stringValue(gem.color);
    return id && kind ? [{ id, kind, ...(color ? { color } : {}) }] : [];
  });
  return countSocketedSupports(groups, gems, weaponSet);
}

export function resolvedLocalItemStat(id: string, weapon: boolean, bases: Partial<Record<Poe2Pool, number>>): boolean {
  const flat = localFlatDefence(id);
  if (flat) return bases[flat] !== undefined;
  if (id === 'local_spirit_+%') return bases.spirit !== undefined;
  if (id === 'local_ward_+%') return bases.ward !== undefined;
  if (id === 'local_physical_damage_reduction_rating_+%') return bases.armour !== undefined;
  const defence = id.match(/^local_(armour|evasion_rating|energy_shield)_\+%$/);
  if (defence) {
    const pool = defence[1] === 'armour' ? 'armour' : defence[1] === 'evasion_rating' ? 'evasion' : 'energyShield';
    return bases[pool] !== undefined;
  }
  if (/^local_(?:armour|evasion|energy_shield)(?:_and_(?:armour|evasion|energy_shield|stun_threshold))+(?:_rating)?_\+%$/.test(id)) {
    const pools = [...new Set(id.match(/armour|evasion|energy_shield/g) ?? [])];
    return pools.some(pool => bases[pool === 'energy_shield' ? 'energyShield' : pool as Poe2Pool] !== undefined);
  }
  return weapon && (
    /^local_(?:minimum|maximum)_added_(?:physical|fire|cold|lightning|chaos)_damage$/.test(id) ||
    /^local_(?:physical|fire|cold|lightning|chaos)_damage_\+%$/.test(id) ||
    ['local_attack_speed_+%', 'local_critical_strike_chance_+%', 'local_accuracy_rating', 'local_accuracy_rating_+%'].includes(id)
  );
}

function localFlatDefence(id: string): 'armour' | 'evasion' | 'energyShield' | undefined {
  if (id === 'local_base_physical_damage_reduction_rating') return 'armour';
  if (id === 'local_base_evasion_rating') return 'evasion';
  if (id === 'local_energy_shield') return 'energyShield';
  return undefined;
}

function addSource(
  sources: Poe2ModifierSource[],
  id: string,
  kind: Poe2ModifierSource['kind'],
  modifiers: Poe2Modifier[],
  unsupported: string[],
  issues: readonly Poe2UnsupportedIssue[] = [],
): void {
  const ids = new Map<string, Poe2Modifier>();
  const unique = modifiers.filter(modifier => {
    const previous = ids.get(modifier.id);
    if (previous) {
      if (JSON.stringify(previous) !== JSON.stringify(modifier)) unsupported.push(`Conflicting modifier identifier ${modifier.id}`);
      return false;
    }
    ids.set(modifier.id, modifier);
    return true;
  });
  sources.push({ id, kind, modifiers: unique, ...(unsupported.length ? { unsupported } : {}),
    ...(issues.length ? { unsupportedIssues: issues } : {}) });
}

function addSimplePropertyModifiers(
  modifiers: Poe2Modifier[],
  stats: Partial<Record<Poe2Pool, number>>,
  id: string,
): void {
  for (const [pool, value] of Object.entries(stats)) {
    if (value !== undefined) modifiers.push(makeModifier(`${id}:${pool}`, pool as Poe2Pool, 'BASE', value));
  }
}

function selectedWeaponItems(build: Poe2CalculationBuild, set: number): [string, JsonRecord][] {
  const selectedSet = record(build.weaponSets)?.[String(set)];
  const weapons = record(selectedSet);
  if (weapons) return Object.entries(weapons)
    .map(([slot, item]) => [slot, record(item)] as const)
    .filter((row): row is [string, JsonRecord] => Boolean(row[1]));
  return Object.entries(record(build.equipment) ?? {})
    .filter(([slot]) => ['main-hand', 'off-hand'].includes(slot))
    .map(([slot, item]) => [slot, record(item)] as const)
    .filter((row): row is [string, JsonRecord] => Boolean(row[1]));
}

/** A focus or shield occupies the off hand without being a second weapon. */
export function singleWeaponForProfile(items: readonly [string, JsonRecord][], data?: Poe2CalculationData): boolean | undefined {
  const offHand = items.find(([slot]) => slot === 'off-hand')?.[1];
  if (!offHand) return true;
  const baseId = stringValue(offHand.baseId) ?? stringValue(offHand.itemId) ?? stringValue(offHand.id);
  const base = baseId ? lookupRows(data?.items, ['bases', 'items'], baseId) : undefined;
  const itemClass = stringValue(base?.itemClass) ?? stringValue(offHand.itemClass);
  if (!itemClass) return undefined;
  if (['Focus', 'Buckler', 'CrestShield', 'Targe', 'TowerShield', 'Quiver'].includes(itemClass)) return true;
  if (['One Hand Axe', 'One Hand Mace', 'One Hand Sword', 'Two Hand Axe', 'Two Hand Mace',
    'Two Hand Sword', 'Bow', 'Crossbow', 'Claw', 'Dagger', 'Flail', 'Sceptre', 'Spear',
    'Staff', 'Warstaff', 'Wand'].includes(itemClass)) return false;
  return undefined;
}

function resolveStatSet(sets: JsonRecord[], setId: string | undefined, part: number | undefined): JsonRecord | undefined {
  if (part !== undefined && (!Number.isInteger(part) || part < 1 || part > sets.length)) return undefined;
  const byId = setId ? sets.find(row => row.id === setId) : undefined;
  if (setId && !byId) return undefined;
  if (byId && part !== undefined && sets[part - 1] !== byId) return undefined;
  return byId ?? (part !== undefined ? sets[part - 1] : sets.length === 1 ? sets[0] : undefined);
}

function requirementsForBuild(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
  activeWeaponSet: number,
): Poe2ItemRequirementInput[] {
  const activeSlots = new Set(availableEquipmentSlots(build));
  const equipment = Object.entries(record(build.equipment) ?? {})
    .map(([slot, value]) => [slot, record(value)] as const)
    .filter((row): row is readonly [string, JsonRecord] => Boolean(row[1]) && activeSlots.has(row[0] as Poe2EquipmentSlot));
  const selectedWeapons = selectedWeaponItems(build, activeWeaponSet);
  const all = [...equipment.filter(([slot]) => !['main-hand', 'off-hand'].includes(slot)), ...selectedWeapons];
  const gearRequirements = all.map(([slot, item]) => {
    const id = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id) ?? '';
    const base = lookupRows(data?.items, ['bases', 'items'], id);
    const suppliedRequirements = record(item.requirements);
    const baseRequirements = record(base?.requirements);
    const requirementLines = ['implicit', 'explicit', 'implicitMods', 'explicitMods']
      .flatMap(field => itemModifierLines(item[field]));
    const localRequirementChange = requirementLines.flatMap(line => line.stats ?? [])
      .filter(stat => stat.id === 'local_attribute_requirements_+%');
    const requirementPercent = localRequirementChange.reduce((sum, stat) => sum + stat.value, 0);
    const requirements = localRequirementChange.length ? baseRequirements : suppliedRequirements ?? baseRequirements;
    // Imported items may already contain the adjusted requirements. Accept either
    // the pinned base or its calculated result, and reject conflicting values.
    const requirementValuesAgree = !localRequirementChange.length || !!baseRequirements &&
      Number.isFinite(requirementPercent) && requirementPercent >= -100 &&
      (['strength', 'dexterity', 'intelligence'] as const).every(attribute => {
        const baseValue = numberFrom(baseRequirements, [attribute]);
        const supplied = numberFrom(suppliedRequirements, [attribute]);
        return baseValue !== undefined && (supplied === undefined || supplied === baseValue ||
          supplied === Math.floor(baseValue * (1 + requirementPercent / 100)));
      });
    const attributes = Object.fromEntries((['strength', 'dexterity', 'intelligence'] as const).flatMap(attribute => {
      const value = numberFrom(requirements, [attribute]);
      return value === undefined ? [] : [[attribute, localRequirementChange.length
        ? Math.max(0, Math.floor(value * (1 + requirementPercent / 100))) : value]];
    })) as Poe2ItemRequirementInput['requiredAttributes'];
    const weaponSet = selectedWeapons.some(([activeSlot, active]) => activeSlot === slot && active === item) ? activeWeaponSet : undefined;
    const itemClass = (stringValue(item.itemClass) ?? stringValue(base?.itemClass) ?? '').toLowerCase();
    const classSlots = itemClass.includes('ring') ? ['ring-one', 'ring-two', 'ring-three']
      : itemClass.includes('amulet') ? ['amulet']
      : itemClass.includes('belt') ? ['belt']
      : itemClass.includes('helmet') || itemClass.includes('helm') ? ['helmet']
      : itemClass.includes('body armour') || itemClass.includes('body armor') ? ['body-armour']
      : itemClass.includes('glove') ? ['gloves']
      : itemClass.includes('boot') ? ['boots']
      : /shield|focus|quiver/.test(itemClass) ? ['off-hand']
      : /two hand|bow|staff|crossbow|quarterstaff|spear/.test(itemClass) ? ['main-hand']
      : /one hand|wand|mace|sword|axe|flail/.test(itemClass) ? ['main-hand', 'off-hand']
      : undefined;
    const allowed = Array.isArray(item.allowedSlots) ? [
      ...item.allowedSlots.filter((value): value is string => typeof value === 'string'),
      ...(itemClass.includes('ring') && item.allowedSlots.some(value => value === 'ring-one' || value === 'ring-two')
        ? ['ring-three'] : []),
    ]
      : Array.isArray(base?.allowedSlots) ? base!.allowedSlots as string[] : classSlots;
    return {
      sourceId: weaponSet === undefined ? `equipment:${slot}` : `weapon-set-${weaponSet}:${slot}`,
      ...(id ? { itemId: id } : {}), slot,
      ...(weaponSet !== undefined ? { weaponSet } : {}),
      ...(Array.isArray(base?.tags) ? { weapon: base.tags.includes('weapon') } : {}),
      ...(numberFrom(requirements, ['level']) !== undefined ? { requiredLevel: numberFrom(requirements, ['level']) } : {}),
      ...(slot === 'gloves' && martialPassive(build, data?.tree, '39595')
        ? { requiredAttributes: {} } : attributes ? { requiredAttributes: attributes } : {}),
      ...(allowed ? { allowedSlots: allowed } : {}),
      requirementsKnown: requirements !== undefined && requirementValuesAgree && allowed !== undefined && allowed.length > 0,
    };
  });
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills.map(record).filter((row): row is JsonRecord => !!row) : [];
  const gems = dataRows(data?.skills, ['gems']);
  const gemRequirements: Poe2ItemRequirementInput[] = [];
  for (const [index, group] of groups.entries()) {
    if (group.enabled === false || !skillGroupApplies(group, activeWeaponSet, data?.skills)) continue;
    const skillId = stringValue(group.skillId);
    if (!skillId) continue;
    const gem = gems.find(row => row.id === skillId);
    const defs = Array.isArray(gem?.skillDefinitions) ? gem!.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
    const requestedDefinition = stringValue(group.skillDefinitionId);
    const primaries = defs.filter(row => row.primary === true);
    const primary = requestedDefinition ? defs.find(row => row.id === requestedDefinition)
      : primaries.length === 1 ? primaries[0] : defs.length === 1 ? defs[0] : undefined;
    const part = finite(group.skillPart);
    const sets = Array.isArray(primary?.statSets) ? primary!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const set = resolveStatSet(sets, stringValue(group.statSetId), part);
    const level = finite(group.level);
    // Equipment requirements use the socketed gem's saved level. PoB's
    // sourceGem.reqLevel is read from grantedEffect.levels[level].
    const levelRow = Array.isArray(set?.levels)
      ? set!.levels.map(record).find(row => row?.level === level) : undefined;
    const weights = record(gem?.requirementWeights) ?? {};
    const sourceRequiredLevel = finite(record(levelRow)?.requiredLevel);
    const grantIds = Array.isArray(gem?.grantIds)
      ? gem.grantIds.filter((id): id is string => typeof id === 'string') : [];
    const innateDefault = !!levelRow && /^Metadata\/Items\/Gem\/SkillGemPlayerDefault[A-Za-z0-9]+$/.test(skillId) &&
      ['strength', 'dexterity', 'intelligence'].every(attribute => weights[attribute] === 0);
    const granted = innateDefault && selectedWeapons.some(([, item]) => {
      const baseId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id);
      const itemId = stringValue(item.id) ?? baseId;
      const base = baseId ? lookupRows(data?.items, ['bases'], baseId) : undefined;
      // Default attacks can also be established by the pinned gem card's
      // weapon requirements and the exact equipped base's item class.
      const cardWeapons = stringValue(record(gem?.card)?.weapons)?.split(',').map(value => value.trim().toLowerCase()) ?? [];
      const baseClass = stringValue(base?.itemClass)?.toLowerCase();
      const matchingClass = !!baseId && base?.id === baseId && !!baseClass && cardWeapons.includes(baseClass) &&
        selectedWeapons.filter(([, weapon]) => !!weapon).length === 1;
      if (matchingClass && !!primary && skillId !== 'Metadata/Items/Gem/SkillGemPlayerDefaultSpearThrow') return true;
      // A single source grant and a single normalized definition establish the
      // correspondence without guessing between multiple granted skills.
      return !!baseId && !!itemId && !!primary && defs.length === 1 && grantIds.length === 1 && !!resolvePoe2EquipmentGrant({
        itemId, baseId, active: true,
        base: base && stringValue(base.id) ? {
          id: String(base.id),
          skillsGranted: Array.isArray(base.skillsGranted)
            ? base.skillsGranted.filter((id): id is string => typeof id === 'string') : [],
        } : undefined,
        gemId: skillId, gemGrantIds: grantIds, selectedSkillId: grantIds[0]!,
      });
    });
    const exactItemGrant = skillId === spearThrowGem && !!primary && !!levelRow &&
      selectedWeapons.some(([, item]) => {
        const baseId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id);
        const base = baseId ? lookupRows(data?.items, ['bases'], baseId) : undefined;
        return !!baseId && base?.id === baseId && hasSpearThrowGrant(item, base, gem);
      });
    const requiredLevel = sourceRequiredLevel ?? (granted || exactItemGrant ? 1 : undefined);
    const activeRequiredAttributes = gemAttributeRequirements(weights, requiredLevel, false);
    gemRequirements.push({
      sourceId: `skill-group:${stringValue(group.groupId) ?? index}`,
      kind: 'active-gem', itemId: skillId, slot: 'active-gem', weaponSet: skillGroupWeaponSet(group),
      ...(requiredLevel !== undefined ? { requiredLevel } : {}),
      ...(activeRequiredAttributes ? { requiredAttributes: activeRequiredAttributes } : {}),
      requirementsKnown: Boolean(gem && levelRow && activeRequiredAttributes && (!innateDefault || granted || exactItemGrant)),
    });
    const supportIds = Array.isArray(group.supports) ? group.supports.filter((value): value is string => typeof value === 'string') : [];
    const metadata = record(group.supportMetadata) ?? {};
    for (const supportId of supportIds) {
      if (record(metadata[supportId])?.enabled === false) continue;
      const support = gems.find(row => row.id === supportId);
      const supportDefs = Array.isArray(support?.skillDefinitions)
        ? support!.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
      const supportDef = supportDefs.find(row => record(row.supportRules)) ?? supportDefs[0];
      const supportLevel = finite(record(metadata[supportId])?.level);
      const supportSets = Array.isArray(supportDef?.statSets)
        ? supportDef!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
      const supportSet = resolveStatSet(supportSets, stringValue(record(metadata[supportId])?.statSetId), undefined);
      const supportLevelRow = Array.isArray(supportSet?.levels)
        ? supportSet!.levels.map(record).find(row => row?.level === supportLevel) : undefined;
      const supportWeights = record(support?.requirementWeights) ?? {};
      const supportRequiredAttributes = gemAttributeRequirements(
        supportWeights, finite(record(supportLevelRow)?.requiredLevel), true,
      );
      gemRequirements.push({
        sourceId: `support:${supportId}:${stringValue(group.groupId) ?? index}`,
        kind: 'support-gem', itemId: supportId, slot: 'support-gem', weaponSet: skillGroupWeaponSet(group),
        ...(finite(record(supportLevelRow)?.requiredLevel) !== undefined
          ? { requiredLevel: finite(record(supportLevelRow)?.requiredLevel) } : {}),
        ...(supportRequiredAttributes ? { requiredAttributes: supportRequiredAttributes } : {}),
        requirementsKnown: Boolean(support && supportLevelRow && supportRequiredAttributes),
      });
    }
  }
  return [...gearRequirements, ...gemRequirements];
}

/**
 * Pinned PoB2's in-game gem requirement equation maps gem attribute weights and the level row's
 * required character level to exact attribute thresholds. Support gems have no attribute reqs.
 */
function gemAttributeRequirements(
  weights: JsonRecord,
  requiredLevel: number | undefined,
  isSupport: boolean,
): Poe2ItemRequirementInput['requiredAttributes'] | undefined {
  if (isSupport) return { strength: 0, dexterity: 0, intelligence: 0 };
  if (requiredLevel === undefined) return undefined;
  const result: NonNullable<Poe2ItemRequirementInput['requiredAttributes']> = {};
  for (const attribute of ['strength', 'dexterity', 'intelligence'] as const) {
    const weight = finite(weights[attribute]);
    if (weight === undefined || weight < 0 || weight > 100) return undefined;
    if (weight === 0) {
      result[attribute] = 0;
      continue;
    }
    const raw = (5 + (requiredLevel - 3) * 1.7) * (weight / 100) ** 0.9;
    const requirement = Math.floor(raw + 0.5) + 4;
    result[attribute] = requirement < 8 ? 0 : requirement;
  }
  return result;
}

/** Runs the canonical requirement stage for one preview item without recalculating offence/defence. */
export function candidatePoe2Requirement(
  input: Poe2CalculationInput,
  build: Record<string, unknown>,
  data: Poe2CalculationData | undefined,
  item: Poe2ItemRecord,
  slot: Poe2EquipmentSlot,
): Poe2RequirementResult | undefined {
  const weaponSet = input.weaponSet ?? 1;
  const proposal = replacementPatch(build, slot, weaponSet as 1 | 2 | 3, item);
  const changedBuild = { ...build, ...proposal.changes };
  const sourceId = slot === 'main-hand' || slot === 'off-hand'
    ? `weapon-set-${weaponSet}:${slot}`
    : `equipment:${slot}`;
  // A two-slot change invalidates the off-hand sources and any conditions they enabled.
  if (proposal.removed) {
    const next = adaptPoe2Build(changedBuild, data);
    return calculatePoe2Requirements(next).find(row => row.sourceId === sourceId);
  }
  const sourceItem = record(item);
  if (!sourceItem) return undefined;
  const candidateSources: Poe2ModifierSource[] = [];
  addItemSource(candidateSources, sourceId, sourceItem, data,
    slot === 'main-hand' || slot === 'off-hand' ? weaponSet : undefined);
  const requirements = requirementsForBuild(changedBuild, data, weaponSet);
  const candidateInput: Poe2CalculationInput = {
    ...input,
    sources: [...input.sources.filter(source => source.id !== sourceId), ...candidateSources],
    equipment: requirements,
  };
  return calculatePoe2Requirements(candidateInput).find(row => row.sourceId === sourceId);
}

function addItemSource(
  sources: Poe2ModifierSource[],
  sourceId: string,
  item: JsonRecord,
  data: Poe2CalculationData | undefined,
  weaponSet?: number,
  bowContext?: SelectedSkillContext,
): void {
  const unsupported: string[] = [];
  const issues: Poe2UnsupportedIssue[] = [];
  const modifiers = normalizedModifiers(item.modifiers, sourceId, unsupported, issues);
  const weaponItem = weaponSet !== undefined;
  const unscaledBase = ["Armourer's Scrap", "Blacksmith's Whetstone"].includes(String(item.qualityType)) &&
    Array.isArray(item.rawExplicitRolls) && lookupRows(data?.items, ['bases'], stringValue(item.baseId) ?? '');
  // Native snapshots carry quality-scaled display bases. Resolve structured equipment from
  // the pinned unscaled base so final quality rounding happens once, after local rolls.
  const localItem = unscaledBase ? { ...item, baseStats: unscaledBase.baseStats, qualityType: '' } : item;
  const baseStats = itemBaseStats(localItem, data);
  if (localItem.qualityType || record(record(item.pobReference)?.typedQuality)) {
    unsupported.push('Alternate item quality effects are unresolved.');
  } else if (item.quality !== undefined && ordinaryItemQuality(localItem) === undefined) {
    unsupported.push('Item quality is invalid.');
  }
  const baseId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id) ?? '';
  const pinnedBase = lookupRows(data?.items, ['bases'], baseId);
  const isShieldBase = ['Shield', 'TowerShield', 'CrestShield', 'Targe', 'Buckler'].includes(stringValue(pinnedBase?.itemClass) ?? '');
  if ((stringValue(pinnedBase?.itemClass) ?? stringValue(item.itemClass))?.toLowerCase() === 'sceptre' &&
      baseStats.spirit === undefined) {
    issues.push({ effect: `Equipped sceptre ${baseId || '(unknown base)'} has unresolved intrinsic Spirit in the pinned game data.`,
      domains: ['spirit'] });
  }
  const splitModLines = item.implicit !== undefined || item.explicit !== undefined ||
    item.implicitMods !== undefined || item.explicitMods !== undefined;
  const lineFields = ['implicit', 'explicit', 'implicitMods', 'explicitMods', 'modLines', 'lines'];
  if (!splitModLines) lineFields.unshift('modifiers');
  let quiverScalingUnresolved = false;
  for (const field of lineFields) {
    const itemLinesForField = itemModifierLines(item[field]);
    const localBlockLines = isShieldBase ? itemLinesForField.filter(line => localShieldBlockIncrease(line) !== undefined) : [];
    const localStatLines = itemLinesForField.filter(line =>
      line.stats?.length ? line.stats.every(stat =>
        resolvedLocalItemStat(stat.id, weaponItem, baseStats) || stat.id === 'local_spirit_+%')
        : isLocalItemText(line.text, weaponItem, baseStats));
    const mixedLines = itemLinesForField.filter(line => line.stats?.some(stat =>
      resolvedLocalItemStat(stat.id, weaponItem, baseStats)) && line.stats.some(stat =>
      !resolvedLocalItemStat(stat.id, weaponItem, baseStats) || stat.id.includes('stun_threshold')));
    // PoB attaches unflagged local critical bonus to the attacking hand.
    // The current single-weapon profile resolves the main hand only.
    const localCritLines = weaponItem && sourceId.endsWith(':main-hand')
      ? itemLinesForField.filter(line => {
        if (line.stats?.length !== 1 || line.stats[0]!.id !== 'local_critical_strike_multiplier_+') return false;
        if (!line.text) return true;
        const translation = line.text.trim().match(/^\+(\d+(?:\.\d+)?)% to Critical Damage Bonus$/i);
        return !!translation && Number(translation[1]) === line.stats[0]!.value;
      }) : [];
    const bowLines = bowContext ? itemLinesForField.filter(line => {
      if (line.stats?.length !== 1 || line.stats[0]!.id !== 'damage_+%_with_bow_skills') return false;
      if (!line.text) return true;
      const translation = line.text.trim().match(/^(\d+(?:\.\d+)?)% increased Damage with Bow Skills$/i);
      return !!translation && Number(translation[1]) === line.stats[0]!.value;
    }) : [];
    const gemLevelLines = itemLinesForField.filter(line => !!gemLevelEffect(line));
    if (gemLevelLines.length) quiverScalingUnresolved = true;
    const structuredStatLines = itemLinesForField.filter(line => line.stats?.some(stat =>
      stat.id.startsWith('local_') || !!globalItemStat(stat.id) || !!contextualItemStat(stat.id) || !!itemStatDeferredFamily(stat.id) ||
      !!equippedDefenceIncrease(stat.id, stat.value) ||
      ['stun_threshold_+', 'stun_threshold_+%'].includes(stat.id)) ||
      line.stats?.some(stat => /^(?:global|spell|attack|spell_and_attack)_(?:minimum|maximum)_added_(?:physical|fire|cold|lightning|chaos)_damage$/.test(stat.id)));
    const displayGrants = weaponItem && (field === 'implicit' || field === 'implicitMods') &&
      pinnedBase?.itemClass === 'Spear' && hasSpearThrowGrant(item, pinnedBase,
        dataRows(data?.skills, ['gems']).find(gem => gem.id === spearThrowGem))
      ? itemLinesForField.filter(line => resolvePoe2ItemGrantedSkills([line]).includes(spearThrowGem)) : [];
    const filteredLines = filterItemLineOccurrences(item[field], [
      ...displayGrants,
      ...localStatLines, ...structuredStatLines, ...bowLines, ...gemLevelLines, ...mixedLines,
      ...localBlockLines,
      ...(weaponItem ? localCritLines : []),
    ]).filter(line => !weaponItem ||
      !/^Adds \d+(?:\.\d+)? to \d+(?:\.\d+)? (?:Physical|Fire|Cold|Lightning|Chaos) Damage$/i.test(line));
    addLineModifiers(modifiers, unsupported, filteredLines, `${sourceId}:${field}`, bowContext, issues);
    if (bowContext?.bow) for (const [index, line] of bowLines.entries()) {
      modifiers.push({ ...makeModifier(`${sourceId}:${field}:bow-damage:${index}`, 'damage', 'INC', line.stats![0]!.value),
        scope: 'global', skillId: bowContext.id });
    }
    for (const [index, line] of localCritLines.entries()) {
      modifiers.push({ ...makeModifier(`${sourceId}:${field}:local-crit:${index}`, 'critMultiplier', 'BASE', line.stats![0]!.value),
        scope: 'global', skillKind: 'attack' });
    }
    // Structured imported rolls can lack display text. Only accept complete
    // globally scoped stat identities with exact rolled values.
    for (const [index, line] of itemLinesForField.entries()) {
      if (localCritLines.includes(line) || bowLines.includes(line) || gemLevelLines.includes(line) || localBlockLines.includes(line)) continue;
      const hasTypedIdentity = line.stats?.some(stat => stat.id.startsWith('local_') || !!globalItemStat(stat.id) || !!contextualItemStat(stat.id) || !!itemStatDeferredFamily(stat.id) ||
        !!equippedDefenceIncrease(stat.id, stat.value) ||
        ['stun_threshold_+', 'stun_threshold_+%'].includes(stat.id)) ||
        line.stats?.some(stat => /^(?:global|spell|attack|spell_and_attack)_(?:minimum|maximum)_added_(?:physical|fire|cold|lightning|chaos)_damage$/.test(stat.id));
      if (!line.stats?.length || (line.text && !mixedLines.includes(line) && !hasTypedIdentity)) continue;
      if (line.stats.every(stat => stat.id !== 'block_chance_+%' && !!itemStatDeferredFamily(stat.id))) {
        for (const stat of line.stats) {
          const deferred = itemStatDeferredFamily(stat.id)!;
          issues.push({ effect: `${sourceId}:${field}:${index}: ${deferred.family} ${stat.id}`, domains: deferred.domains });
        }
        continue;
      }
      if (/\b(?:if|while|when|unless|per|recently|during)\b/i.test(line.text)) {
        unsupported.push('Conditional structured item effect: ' + sourceId + ':' + field + ':' + index);
        continue;
      }
      const baseId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id);
      const base = baseId ? lookupRows(data?.items, ['bases'], baseId) : undefined;
      const linked = !!line.id && Array.isArray(base?.modPool) && base.modPool.includes(line.id);
      // Non-attack pairs in raw unique records need verified base linkage.
      const eligibleStats = linked ? line.stats : line.stats.map(stat => stat.id.startsWith('attack_')
        ? stat : { ...stat, id: `unlinked:${stat.id}` });
      const added = mapAddedDamageStats(eligibleStats, `${sourceId}:${field}:${index}:added`);
      modifiers.push(...added.modifiers);
      const consumed = new Set(added.consumed);
      const remaining = line.stats.filter((_, statIndex) => !consumed.has(statIndex));
      if (remaining.every(stat => resolvedLocalItemStat(stat.id, weaponItem, baseStats))) continue;
      const mapped = remaining.filter(stat => !resolvedLocalItemStat(stat.id, weaponItem, baseStats))
        .map(stat => {
          if (stat.id === 'block_chance_+%') {
            return { stat, mapping: { stats: ['blockChance'] as Poe2Stat[], kind: 'INC' as const } };
          }
          if (stat.id === 'local_attribute_requirements_+%') {
            return { stat, mapping: { stats: [] as Poe2Stat[], kind: 'INC' as const } };
          }
          const deferred = itemStatDeferredFamily(stat.id);
          if (deferred) {
            issues.push({ effect: `${sourceId}:${field}:${index}: ${deferred.family} ${stat.id}`, domains: deferred.domains });
            return { stat, mapping: { stats: [] as Poe2Stat[], kind: 'INC' as const } };
          }
          const defence = equippedDefenceIncrease(stat.id, stat.value);
          if (defence) {
            for (const pool of defence.pools) modifiers.push({ id: `${sourceId}:${field}:${index}:${stat.id}:${pool}`,
              stat: pool, kind: 'INC', value: defence.value, scope: 'global', equippedDefenceClass: defence.itemClass });
            return { stat, mapping: { stats: [] as Poe2Stat[], kind: 'INC' as const } };
          }
          const contextual = contextualItemStat(stat.id);
          if (contextual) {
            const applies = contextualItemApplies(stat.id, bowContext);
            if (applies === undefined) {
              if ('skillTag' in contextual.scope) unsupported.push(`Unresolved item scope: ${sourceId}:${stat.id}`);
              else issues.push({ effect: `Unresolved item scope: ${sourceId}:${stat.id}`,
                domains: contextual.stats.includes('accuracy') ? ['accuracy'] : ['offence'] });
              return { stat, mapping: { ...contextual, stats: [] as Poe2Stat[] } };
            }
            return { stat, mapping: { ...contextual, stats: applies ? contextual.stats : [] as Poe2Stat[] },
              scoped: bowContext };
          }
          return { stat, mapping: globalItemStat(stat.id) };
        });
      if (mapped.some(entry => !entry.mapping && !['stun_threshold_+', 'stun_threshold_+%'].includes(entry.stat.id))) {
        unsupported.push(`Unresolved structured item effect: ${sourceId}:${field}:${index}`);
      }
      for (const [statIndex, entry] of mapped.entries()) {
        if (!entry.mapping) {
          if (['stun_threshold_+', 'stun_threshold_+%'].includes(entry.stat.id)) issues.push({ effect: `${sourceId}:${field}:${index}: stun threshold`, domains: ['stunThreshold'] });
          continue;
        }
        for (const stat of entry.mapping!.stats) {
          const resistanceGroup = entry.stat.id === 'base_resist_all_elements_%' ||
            entry.stat.id === 'additional_maximum_all_elemental_resistances_%' ? 'elemental'
            : entry.stat.id === 'additional_maximum_all_resistances_%' ? 'all' : undefined;
          modifiers.push({ id: `${sourceId}:${field}:${index}:${statIndex}:${stat}`,
            stat, kind: entry.mapping!.kind, value: entry.stat.value, scope: 'global',
            ...(resistanceGroup ? { resistanceGroup } : {}),
            ...('skillKind' in entry.mapping! && entry.mapping!.skillKind ? { skillKind: entry.mapping!.skillKind } : {}),
            ...('reservationSkillType' in entry.mapping! && entry.mapping!.reservationSkillType
              ? { reservationSkillType: entry.mapping!.reservationSkillType } : {}),
            ...('scoped' in entry && entry.scoped ? { skillId: entry.scoped.id } : {}) });
        }
      }
    }
  }
  if(Array.isArray(item.sockets)){
    for(const [index,socket] of item.sockets.entries()){
      const aug=record(socket)
      if(!aug||!Array.isArray(aug.effects))continue
      const id=sourceId+':socket:'+index
      for(const [line,text] of aug.effects.entries()){
        if(typeof text!=='string')continue
        const defence = /^(\d+)% increased Armour, Evasion and Energy Shield$/.exec(text)
        if (defence && !weaponItem) {
          const pools = (['armour', 'evasion', 'energyShield'] as const).filter(pool => baseStats[pool] !== undefined)
          for (const pool of pools) modifiers.push({ ...makeModifier(id+':'+line+':'+pool, pool, 'INC', Number(defence[1])), scope: 'local' })
          if (pools.length) continue
        }
        if (sourceId.endsWith(':main-hand') && pinnedBase?.itemClass === 'Warstaff' &&
            aug.effects.length === 1 && typeof aug.id === 'string' &&
            ['Metadata/Items/SoulCores/SoulCoreElemental', 'Metadata/Items/SoulCores/RuneSpecial6'].includes(aug.id)) {
          const target = AUGMENT_RULES[aug.id]?.targets.find(t => t.category === 'Martial Weapon');
          if (target?.effects[0] === text && text === 'Attacks with this Weapon Penetrate 25% Elemental Resistances') {
            modifiers.push({ ...makeModifier(id, 'elementalPenetration', 'BASE', 25), skillKind: 'attack' });
            continue;
          }
          if (target?.effects[0] === text && text === 'Gain 5% of Damage as Extra Damage of all Elements') {
            for (const to of ['fire', 'cold', 'lightning'] as const)
              modifiers.push({ ...makeModifier(id + ':' + to, 'damageGainAs', 'BASE', 5), gainAs: {from: 'all', to} });
            continue;
          }
        }
        const parsed=parsePoe2StatLine(text,id+':'+line)
        if (aug.id === 'Metadata/Items/SoulCores/RuneSpecial24' && sourceId === 'equipment:gloves' &&
            text === 'Adds 5 to 12 Physical Damage to Attacks' && parsed.length === 1 && parsed[0].skillKind === 'attack') modifiers.push(...parsed)
        else if(parsed.length&&parsed.every(m=>/Resistance$|^(life|mana|spirit)$/.test(m.stat)))modifiers.push(...parsed)
        else unsupported.push('Socket '+(index+1)+' · '+text)
      }
    }
  }
  const itemLines = [...itemModifierLines(item.implicit), ...itemModifierLines(item.explicit),
    ...itemModifierLines(item.implicitMods), ...itemModifierLines(item.explicitMods)];
  const localPoolModifiers = modifiers.filter(modifier =>
    ['armour', 'evasion', 'energyShield', 'spirit'].includes(modifier.stat) &&
    baseStats[modifier.stat as Poe2Pool] !== undefined && modifier.scope !== 'global');
  const localLines = itemLines.filter(line => !/\b(?:if|while|when|unless|per|recently|during)\b/i.test(line.text)).filter(line =>
    line.stats?.length ? line.stats.some(stat => resolvedLocalItemStat(stat.id, weaponItem, baseStats)) :
    isLocalItemText(line.text, weaponItem, baseStats));
  const resolved = resolvePoe2Item({
    sourceId,
    slot: sourceId.split(':').at(-1) ?? 'unknown',
    ...(weaponSet !== undefined ? { weaponSet } : {}),
    itemId: stringValue(item.itemId) ?? stringValue(item.id),
    baseId: stringValue(item.baseId),
    alreadyRolled: item.alreadyRolled === true || item.rolled === true || record(item.weapon)?.alreadyRolled === true,
    quality: ordinaryItemQuality(localItem),
    baseStats: baseStats as Readonly<Record<string, unknown>>,
    modifiers: localPoolModifiers.map(modifier => ({ ...modifier, scope: 'local' as const })),
    explicit: localLines.map(line => ({ ...line, ...(line.stats ? { stats: line.stats.filter(stat => resolvedLocalItemStat(stat.id, weaponItem, baseStats)).map(stat =>
        stat.id === 'local_physical_damage_reduction_rating_+%'
          ? { ...stat, id: 'local_armour_+%' } : stat) } : {}) })),
  });
  for (const diagnostic of resolved.diagnostics) {
    // The selected attack's weapon profile reports range issues only for hands it uses.
    if (resolved.damageIssues?.includes(diagnostic)) continue;
    if (diagnostic.endsWith(': unsupported stun threshold')) {
      issues.push({ effect: diagnostic, domains: ['stunThreshold'] });
    } else unsupported.push(diagnostic);
  }
  const itemClass = stringValue(pinnedBase?.itemClass) ?? stringValue(item.itemClass);
  const shieldClass = itemClass === 'Shield' || ['TowerShield', 'CrestShield', 'Targe', 'Buckler'].includes(itemClass ?? '') ||
    (Array.isArray(pinnedBase?.tags) && pinnedBase.tags.includes('shield'));
  const defenceClass = shieldClass ? 'Shield' : poe2DefenceItemClasses.find(value => value === itemClass) ?? 'Other';
  const resolvedProperties: Poe2Modifier[] = Object.entries(resolved.properties).flatMap(([pool, value]) =>
    value === undefined ? [] : [{ ...makeModifier(`${sourceId}:resolved:${pool}`, pool as Poe2Pool, 'BASE', value),
      ...(['armour', 'evasion', 'energyShield'].includes(pool) && itemClass ? {
        equipmentDefence: { itemId: sourceId, itemClass: defenceClass },
      } as const : {}) }]);
  const localPropertyIds = new Set(modifiers.filter(modifier =>
    ['armour', 'evasion', 'energyShield', 'spirit'].includes(modifier.stat) &&
    baseStats[modifier.stat as Poe2Pool] !== undefined && modifier.scope !== 'global')
    .map(modifier => modifier.id));
  // Weapon Accuracy rolls apply to attacks with the selected hand. Keep their
  // increased values in the character stack so they add to global increases.
  const alreadyRolled = item.alreadyRolled === true || item.rolled === true || record(item.weapon)?.alreadyRolled === true;
  const handAccuracy = weaponItem && sourceId.endsWith(':main-hand') && !alreadyRolled
    ? [...modifiers, ...resolved.modifiers].filter(modifier =>
      modifier.stat === 'accuracy' && modifier.scope !== 'global')
      .map(modifier => ({ ...modifier, scope: 'global' as const, skillKind: 'attack' as const }))
    : [];
  const effectiveModifiers = modifiers.filter(modifier => {
    if (modifier.scope === 'global') return true;
    if (localPropertyIds.has(modifier.id)) return false;
    if (weaponItem && ['physicalDamage', 'attackSpeed', 'critChance', 'accuracy'].includes(modifier.stat) &&
        !modifier.conditions?.length && !modifier.skillId) return false;
    return true;
  }).concat(resolvedProperties, handAccuracy);
  const scoped = weaponSet === undefined ? effectiveModifiers : effectiveModifiers.map(modifier => ({ ...modifier, weaponSet }));
  addSource(sources, sourceId, 'equipment', scoped, unsupported, issues);
  const source = sources.at(-1);
  if (source?.id === sourceId) sources[sources.length - 1] = {
    ...source, equipmentClass: defenceClass,
    ...(itemClass ? { equipmentBaseClass: itemClass } : {}),
    ...(itemClass === 'Quiver' && quiverScalingUnresolved ? { quiverScalingUnresolved: true } : {}),
    ...(weaponSet !== undefined ? { weaponSet } : {}),
    defenceKnown: !!pinnedBase || Object.keys(baseStats).length > 0,
  };
}

/** The two pinned Gemling small passives apply to all skills on their active set. */
function pinnedPassiveSkillQuality(build: Poe2CalculationBuild, data: Poe2CalculationData | undefined,
  weaponSet: number, id: string): number {
  const expected: Record<string, string> = { '34882': 'AscendancyMercenary3Small1',
    '55582': 'AscendancyMercenary3Small2', '45248': 'AscendancyMercenary3Small4' };
  const tree = record(build.tree);
  const node = record(record(record(data?.tree)?.nodes)?.[id]);
  const ascendancy = stringValue(tree?.ascendancy);
  if (!Object.hasOwn(expected, id) || build.className !== 'Mercenary' ||
      !['Gemling Legionnaire', 'Mercenary3'].includes(ascendancy ?? '') ||
      (build.ascendancy !== undefined && !['Gemling Legionnaire', 'Mercenary3'].includes(build.ascendancy)) ||
      node?.sourceId !== expected[id] || !Array.isArray(node.stats) || node.stats.length !== 1 ||
      node.stats[0] !== '+2% to [Quality] of all Skills' ||
      !Array.isArray(tree?.allocatedNodeIds) || !tree.allocatedNodeIds.includes(id)) return 0;
  const assigned = record(tree.nodeWeaponSets)?.[id];
  return Array.isArray(assigned) && assigned.length && !assigned.includes(weaponSet) ? 0 : 2;
}

function effectiveHandWraps(item: JsonRecord, build: Poe2CalculationBuild, data?: Poe2CalculationData) {
  const ref = record(item.pobReference);
  if (item.baseId !== 'Metadata/Items/Armours/Gloves/FourGlovesDexIntAscendancy' ||
      !martialPassive(build, data?.tree, '39595') || !Array.isArray(ref?.implicit) ||
      !Array.isArray(ref.properties) || item.alreadyRolled || item.rolled) return item;
  const inherent = ref.implicit.filter(line => typeof line === 'string' && !line.startsWith('{enchant}{rune}'));
  const scaled = inherent.length === 2 &&
    inherent.includes('{unscalable}Has +3 to Evasion Rating per 2 player levels') &&
    inherent.includes('{unscalable}Has +1 to maximum Energy Shield per 2 player levels')
    ? handWrapsBase(finite(build.level) ?? 0) : undefined;
  const rune = AUGMENT_RULES['Metadata/Items/SoulCores/RuneSpecial24'];
  const target = rune.targets.find(row => row.category === 'Gloves');
  const enchants = ref.implicit.filter(line => typeof line === 'string' && line.startsWith('{enchant}{rune}'));
  const verified = target && rune.level !== undefined && (finite(build.level) ?? 0) >= rune.level && ref.properties.includes('Sockets: S') &&
    ref.properties.filter(line => typeof line === 'string' && line.startsWith('Rune:')).length === 1 &&
    ref.properties.includes('Rune: ' + rune.name) && enchants.length === 2 &&
    enchants.includes('{enchant}{rune}' + target.effects[0]) &&
    enchants.includes('{enchant}{rune}Bonded: ' + target.bonded?.[0]);
  return { ...item, ...(scaled ? { baseStats: scaled } : {}),
    ...(verified ? { sockets: [{ id: rune.id, effects: target.effects }] } : {}) };
}

function transformedRolls(build: Poe2CalculationBuild, data: Poe2CalculationData | undefined) {
  const gloves = record(record(build.equipment)?.gloves);
  const ref = record(gloves?.pobReference);
  if (gloves?.baseType !== 'Fists of Stone' || gloves.baseId !== 'Metadata/Items/Armours/Gloves/FourGlovesDexIntAscendancy' || !martialPassive(build, data?.tree, '39595') ||
      !Array.isArray(ref?.properties) || !Array.isArray(ref.explicit) ||
      ![...ref.properties, ...ref.explicit].every(line => typeof line === 'string')) return [];
  const properties = ref.properties as string[];
  for (const side of ['Prefix:', 'Suffix:']) {
    const rows = properties.filter(line => line.startsWith(side));
    if (rows.length > 3 || new Set(rows.map(line => line.split('}').at(-1))).size !== rows.length) return [];
  }
  return specialRolls(properties, ref.explicit, gloves.baseType, finite(gloves.itemLevel) ?? 0);
}

function transformedGloveBonus(build: Poe2CalculationBuild, data: Poe2CalculationData | undefined) {
  const special = transformedRolls(build, data);
  const rows = special.filter(row => row.id === 'HandWrapsGlobalMeleeSkillGemLevel2');
  if (rows.length !== 1) return;
  const effects = rows[0].effects;
  const quality = effects.find(entry => entry.id === 'all_skill_gem_quality_+')?.value;
  if (quality === undefined || !Number.isInteger(quality) || quality < 10 || quality > 12 ||
      !effects.some(entry => entry.id === 'melee_skill_gem_level_+' && entry.value === 1)) return;
  return { quality: Number(quality), melee: 1 };
}

function effectiveSkillQuality(quality: number, supportQuality: number, build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined, weaponSet: number): number {
  return quality + supportQuality + (transformedGloveBonus(build, data)?.quality ?? 0) + pinnedPassiveSkillQuality(build, data, weaponSet, '34882') +
    pinnedPassiveSkillQuality(build, data, weaponSet, '55582') +
    pinnedPassiveSkillQuality(build, data, weaponSet, '45248');
}

/** The source flag applies to socketed skills on the effective weapon set. */
function advancedQualityAllocated(
  build: Poe2CalculationBuild, data: Poe2CalculationData | undefined, weaponSet: number,
): boolean {
  const tree = record(build.tree);
  const node = record(record(record(data?.tree)?.nodes)?.['14429']);
  const ascendancy = stringValue(tree?.ascendancy);
  if (build.className !== 'Mercenary' || !['Gemling Legionnaire', 'Mercenary3'].includes(ascendancy ?? '') ||
      (build.ascendancy !== undefined && !['Gemling Legionnaire', 'Mercenary3'].includes(build.ascendancy)) ||
      node?.sourceId !== 'AscendancyMercenary3Notable4' ||
      !Array.isArray(tree?.allocatedNodeIds) || !tree.allocatedNodeIds.includes('14429')) return false;
  const assigned = record(tree.nodeWeaponSets)?.['14429'];
  return !(Array.isArray(assigned) && assigned.length && !assigned.includes(weaponSet));
}

function advancedQualitySet(
  build: Poe2CalculationBuild, data: Poe2CalculationData | undefined, weaponSet: number,
): JsonRecord | undefined {
  if (!advancedQualityAllocated(build, data, weaponSet)) return undefined;
  const group = resolveSelectedSkillGroup(build.poe2Skills, weaponSet);
  if (!group) return undefined;
  const quality = finite(group.quality);
  if (quality === undefined || !Number.isSafeInteger(quality) || quality < 0 || quality > 100) return undefined;
  const gem = dataRows(data?.skills, ['gems']).find(row => row.id === group.skillId);
  if (gem?.kind !== 'active' || gem.selectable === false) return undefined;
  const definitions = Array.isArray(gem.skillDefinitions) ? gem.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
  const requested = stringValue(group.skillDefinitionId);
  const definition = requested ? definitions.find(row => row.id === requested)
    : definitions.find(row => row.primary === true) ?? (definitions.length === 1 ? definitions[0] : undefined);
  const types = Array.isArray(definition?.types) ? definition.types : [];
  if (!selectedGroupSupportIds(group, gem, definition, data)) return undefined;
  const effectiveQuality = effectiveSkillQuality(quality, supportedGemBonuses(group, gem, definition, data).quality, build, data, weaponSet);
  if (!types.includes('Hit') || types.some(type => ['Persistent','HasReservation','OngoingSkill','ReserveInAllSets'].includes(String(type)))) return undefined;
  const sets = Array.isArray(definition?.statSets) ? definition.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
  if (sets.some(set => Array.isArray(set.levels) && set.levels.some(level => record(record(level)?.reservations)?.spirit !== undefined))) return undefined;
  const set = resolveStatSet(sets, stringValue(group.statSetId), finite(group.skillPart));
  if (!set || !Array.isArray(set.levels) || set.levels.filter(level => record(level)?.level === group.level).length !== 1 ||
      resolveAdditionalActiveQuality(otherAdditionalLines(set.alternateQualityLines), effectiveQuality,
        { skillId: stringValue(group.skillId), recognizeOnly: true }).unresolved) return undefined;
  return set;
}

function otherAdditionalLines(lines: unknown) {
  return Array.isArray(lines) ? lines.filter(line => !readHitTerm(line, 'alternate-quality')) : lines;
}

function treeNodes(data: Poe2CalculationData | undefined): Pick<Map<string, JsonRecord>, 'get'> {
  const tree = record(data?.tree);
  const keyed = record(tree?.nodes);
  if (keyed) return { get(id) {
    const node = Object.hasOwn(keyed, id) ? record(keyed[id]) : undefined;
    return node && (node.id === undefined || node.id === id) ? { id, ...node } : undefined;
  } };
  const entries = dataRows(tree?.nodes ? tree : data?.tree, ['nodes'])
    .map(node => [stringValue(node.id) ?? stringValue(node.key) ?? '', node] as const)
    .filter(([id]) => Boolean(id));
  return new Map(entries);
}

function adaptTree(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
  sources: Poe2ModifierSource[],
  warnings: string[],
  weaponSet: number,
  skillContext?: SelectedSkillContext,
  combat?: Phase33EvaluationContext['supportCombat'],
): void {
  const tree = record(build.tree);
  if (!tree) return;
  const configuredMovement = record(build.calculation)?.movementState;
  const movementState = configuredMovement === 'moving' || configuredMovement === 'stationary'
    ? configuredMovement : undefined;
  const bodyArmour = record(record(build.equipment)?.['body-armour']);
  const rarity = stringValue(bodyArmour?.rarity)?.toLowerCase();
  const normalBodyArmour = !bodyArmour ? null : rarity === 'normal' ? true
    : rarity && ['magic', 'rare', 'unique'].includes(rarity) ? false : undefined;
  const weaponClasses = selectedWeaponItems(build, weaponSet).map(([, item]) => {
    const baseId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id);
    return stringValue(baseId ? lookupRows(data?.items, ['bases', 'items'], baseId)?.itemClass : undefined)
      ?? stringValue(item.itemClass);
  });
  const usingQuarterstaff = weaponClasses.some(type => type === 'Warstaff') ? true
    : weaponClasses.some(type => !type) ? undefined : false;
  let supportCounts: ReturnType<typeof socketedSupportCounts> | undefined;
  const activeItems = [
    ...Object.entries(record(build.equipment) ?? {}).filter(([slot]) => !['main-hand', 'off-hand'].includes(slot) &&
      availableEquipmentSlots(build).includes(slot as Poe2EquipmentSlot))
      .map(([, item]) => item).filter(item => !!record(item)),
    ...selectedWeaponItems(build, weaponSet).map(([, item]) => item),
  ];
  const augmentCatalog = record(data?.augments)?.entries;
  const augmentCounts = countNonIdolEquipmentAugments(activeItems,
    Array.isArray(augmentCatalog) ? augmentCatalog : undefined);
  // Point evidence belongs to passive legality. Do not turn a UI budget into
  // a global unsupported modifier or mistake a local plan for an imported tree.
  const allocated = Array.isArray(tree.allocatedNodeIds)
    ? tree.allocatedNodeIds.filter((id): id is string => typeof id === 'string')
    : [];
  const nodeSets = record(tree.nodeWeaponSets);
  const nodes = treeNodes(data);
  const className = normalizeCharacterIdentity(build, characterClasses(data)).className;
  const smallPassiveEffect = resolveSmallPassiveSkillEffect({ tree, treeData: data?.tree, className, weaponSet });
  for (const id of new Set(allocated)) {
    const assignedSets = Array.isArray(nodeSets?.[id]) ? nodeSets[id] as unknown[] : undefined;
    if (assignedSets?.length && !assignedSets.includes(weaponSet)) continue;
    const node = nodes.get(id);
    const nodeId = `passive:${id}`;
    if (!node) {
      warnings.push(`Allocated passive ${id} is absent from the loaded tree snapshot.`);
      continue;
    }
    if (pinnedPassiveSkillQuality(build, data, weaponSet, id)) continue;
    // The pinned grant is consumed by the shared slot model. Keep changed text unresolved.
    if (id === '34785' && node.sourceId === 'AscendancyHuntress3Notable2' &&
        Array.isArray(node.stats) && node.stats.length === 1 && node.stats[0] === '+1 Ring Slot' &&
        availableEquipmentSlots(build).includes('ring-three')) continue;
    // Advanced Thaumaturgy enables additional gem-quality stats globally.
    // Their per-skill effects are currently unmapped and may span domains.
    if (id === '14429') {
      if (advancedQualityAllocated(build, data, weaponSet) &&
          (!resolveSelectedSkillGroup(build.poe2Skills, weaponSet) || advancedQualitySet(build, data, weaponSet)) &&
          !reservationGroupsForBuild(build, data, weaponSet).some(group => group.enabled && group.persistent &&
            group.unresolved?.includes('Additional gem quality reservation effects are unresolved.'))) continue;
      addSource(sources, nodeId, 'passive', [], [], [{
        effect: 'Advanced Thaumaturgy additional gem quality effects are not normalized.',
        domains: [],
      }]);
      continue;
    }
    const unsupported: string[] = [];
    const issues: Poe2UnsupportedIssue[] = [];
    const dataTree = record(data?.tree);
    const classOverrides = record(dataTree?.classNodeOverrides) ?? record(dataTree?.classOverrides);
    const classRows = record(classOverrides?.[className]);
    const alternate = tree.ascendancy === 'Abyssal Lich' && node.ascendancyId === 'Witch3'
      ? abyssalSkills[id] : undefined;
    const effectiveNode: Record<string, unknown> = { ...node, ...record(classRows?.[id]), ...alternate };
    const modifiers = normalizedModifiers(effectiveNode.modifiers, nodeId, unsupported, issues);
    if (effectiveNode.isGenericAttribute === true) {
      const choice = record(tree.attributeSelections)?.[id];
      const stat = choice === 'strength' || choice === 'dexterity' || choice === 'intelligence' ? choice : undefined;
      const attributeLines = lines(effectiveNode.stats);
      const match = attributeLines.length === 1 ? /^\+(\d+) to any \[Attributes\|Attribute\]$/.exec(attributeLines[0]) : null;
      const alternative = attributeAlternativeModifiers(choice, nodeId, hasTravellersWisdom(tree, weaponSet));
      if (alternative && match && Number(match[1]) === 5) {
        modifiers.push(...alternative);
        if (choice === 'costEfficiency') issues.push({ effect: `Passive ${id}: skill cost efficiency is outside the supported calculation scope.`, domains: ['cost'] });
      }
      else if (stat && match) modifiers.push(makeModifier(`${nodeId}:attribute`, stat, 'BASE', Number(match[1])));
      else issues.push({ effect: `Passive ${id} needs a verified attribute selection.`,
        domains: ['strength', 'dexterity', 'intelligence'] });
    } else {
      // Direct gem-level passives are resolved against each selected gem's tags
      // before its level table is read.
      let nodeStats = lines(effectiveNode.stats).filter(text =>
        !parsePassiveGemLevelLine(text) && !isTravellersWisdomDescription(text, id));
      nodeStats = nodeStats.filter((text, lineIndex) => {
        const recentCrit = /^(\d+)% increased (Spell Damage|Cast Speed|Critical Damage Bonus) if you('ve| haven't) dealt a Critical Hit Recently$/.exec(plainStatText(text));
        if (recentCrit) {
          const [, amount, label, polarity] = recentCrit;
          if (combat?.critRecently === undefined) issues.push({ effect: 'Unspecified condition: ' + plainStatText(text), domains: ['offence'] });
          else if (combat.critRecently === (polarity === "'ve")) modifiers.push(makeModifier(
            nodeId + ':recent-crit:' + lineIndex, label === 'Spell Damage' ? 'spellDamage' :
              label === 'Cast Speed' ? 'castSpeed' : 'critMultiplier', 'INC', Number(amount)));
          return false;
        }
        const conditional = /^(\d+)% increased Evasion Rating (.+)$/.exec(plainStatText(text));
        if (conditional) {
          const conditions = new Map<string, boolean | undefined>([
            ['while you have Energy Shield', combat?.hasEnergyShield],
            ["if you haven't been Hit Recently", combat?.wasHitRecently === undefined ? undefined : !combat.wasHitRecently],
            ['if you have Hit an Enemy Recently', combat?.hitEnemyRecently],
            ['if Energy Shield Recharge has started in the past 2 seconds', combat?.startedRechargePast2s],
          ]);
          if (conditions.has(conditional[2])) {
            const on = conditions.get(conditional[2]);
            if (on === undefined) issues.push({ effect: 'Unspecified condition: ' + plainStatText(text), domains: ['evasion'] });
            else if (on) modifiers.push(makeModifier(nodeId + ':evasion-condition:' + lineIndex, 'evasion', 'INC', Number(conditional[1])));
            return false;
          }
        }
        const runeforging = id === '15622' ? mapRuneforgingWard(text, `${nodeId}:runeforging:${lineIndex}`) : undefined;
        if (runeforging) {
          modifiers.push(...runeforging);
          return false;
        }
        const augmentRule = mapNonIdolAugmentResistance(text, nodeId, 0);
        if (augmentRule) {
          const mapped = mapNonIdolAugmentResistance(text, `${nodeId}:augment-count:${lineIndex}`,
            augmentCounts.known ? augmentCounts.count : null);
          if (mapped) modifiers.push(...mapped);
          else issues.push({ effect: `Equipped augment types are unknown: ${text}`,
            domains: ['fireResistance', 'coldResistance', 'lightningResistance'] });
          return false;
        }
        const recognized = mapSocketedSupportResistance(text, nodeId, { r: 0, g: 0, b: 0 });
        if (recognized === undefined) return true;
        supportCounts ??= socketedSupportCounts(build, data, weaponSet);
        const mapped = mapSocketedSupportResistance(text, `${nodeId}:socket-count:${lineIndex}`, supportCounts.counts);
        if (mapped) modifiers.push(...mapped);
        else {
          const plain = plainStatText(text);
          const domains: Poe2IssueDomain[] = /all Maximum Elemental Resistances/i.test(plain)
            ? ['fireResistance', 'coldResistance', 'lightningResistance']
            : /Maximum Fire Resistance/i.test(plain) ? ['fireResistance']
              : /Maximum Cold Resistance/i.test(plain) ? ['coldResistance'] : ['lightningResistance'];
          issues.push({ effect: `Socketed support colours are unknown: ${text}. ${supportCounts.reasons.join(' ')}`, domains });
        }
        return false;
      });
      if (effectiveNode.type === 'choiceParent') {
        const choices = [...new Set(allocated)].filter(childId =>
          nodes.get(childId)?.multipleChoiceParent === id &&
          (!Array.isArray(nodeSets?.[childId]) || !(nodeSets[childId] as unknown[]).length ||
            (nodeSets[childId] as unknown[]).includes(weaponSet)));
        if (choices.length !== 1) unsupported.push(`Passive ${id} requires exactly one allocated choice option.`);
        // The source instruction describes selection UI, not a stat effect.
        if (choices.length === 1) nodeStats = nodeStats.filter(text =>
          text !== 'Choose a culture from which to learn and unlock passive benefits');
      }
      if (effectiveNode.isMultipleChoiceVariant === true &&
          typeof record(tree.variantSelections)?.[id] === 'number' &&
          asRows(effectiveNode.variantEffects ?? effectiveNode.variants).some(row =>
            row.effectId === record(tree.variantSelections)?.[id])) {
        nodeStats = nodeStats.filter(text => !isPassiveVariantInstruction(text, effectiveNode));
      }
      addLineModifiers(modifiers, unsupported, nodeStats, nodeId, skillContext, issues, movementState, normalBodyArmour, usingQuarterstaff);
    }
    const selectedVariant = record(tree.variantSelections)?.[id];
    if (effectiveNode.isMultipleChoiceVariant === true && selectedVariant === undefined) {
      unsupported.push(`Passive ${id} requires a selected variant effect.`);
    }
    if (selectedVariant !== undefined && (typeof selectedVariant !== 'number' || !Number.isInteger(selectedVariant))) {
      unsupported.push(`Passive ${id} has an invalid variant selection.`);
    }
    if (typeof selectedVariant === 'number' && Number.isInteger(selectedVariant)) {
      const variant = asRows(effectiveNode.variantEffects ?? effectiveNode.variants).find(row => row.effectId === selectedVariant);
      if (!variant || (id === '60287' && !implantedRequirement(effectiveNode, selectedVariant))) {
        unsupported.push(`Selected passive variant ${selectedVariant} has no normalized effect record.`);
      } else if (id !== '60287') {
        // Implanted Gems is applied per active and persistent group by resolvePassiveGemLevels.
        addLineModifiers(modifiers, unsupported, variant.stats ?? variant.effects,
          `${nodeId}:variant:${selectedVariant}`, skillContext, issues, movementState, normalBodyArmour, usingQuarterstaff);
      }
    }
    const mastery = record(tree.masterySelections)?.[id];
    if (effectiveNode.isMastery === true && mastery === undefined) {
      unsupported.push(`Passive ${id} requires a selected mastery effect.`);
    }
    if (mastery !== undefined && typeof mastery !== 'string') {
      unsupported.push(`Passive ${id} has an invalid mastery selection.`);
    }
    if (typeof mastery === 'string') {
      const masteryMap = record(effectiveNode.masteryEffects) ?? record(effectiveNode.masteries);
      const masteryRow = record(masteryMap?.[mastery]) ?? asRows(effectiveNode.masteryEffects ?? effectiveNode.masteries).find(row => row.id === mastery);
      if (masteryRow) addLineModifiers(modifiers, unsupported, masteryRow.stats ?? masteryRow.effects, `${nodeId}:mastery:${mastery}`, skillContext, issues, movementState, normalBodyArmour, usingQuarterstaff);
      else unsupported.push(`Selected mastery ${mastery} has no normalized effect record.`);
    }
    const scaledModifiers = isSmallPassiveForEffect(effectiveNode)
      ? modifiers.map(modifier => scaleSmallPassiveModifier(modifier, smallPassiveEffect)) : modifiers;
    addSource(sources, nodeId, 'passive', scaledModifiers, unsupported, issues);
  }
}

function skillDefinitions(data: Poe2CalculationData | undefined, requested: Set<string>): Map<string, JsonRecord> {
  const rows = dataRows(data?.skills, ['gems', 'skills', 'activeSkills']);
  // Preserve last-definition precedence without materializing every unrelated
  // grant and support. The index lives for only this selection.
  const entries = new Map<string, JsonRecord>();
  function include(row: JsonRecord | undefined) {
    const id = stringValue(row?.id) ?? stringValue(row?.skillId);
    if (row && id && requested.has(id)) entries.set(id, row);
  }
  for (const row of rows) {
    include(row);
    if (Array.isArray(row.skillDefinitions)) for (const child of row.skillDefinitions) include(record(child));
  }
  return entries;
}

function numericRanges(value: unknown): Partial<Record<Poe2DamageType, Poe2DamageRange>> | undefined {
  const object = record(value);
  if (!object) return undefined;
  const result: Partial<Record<Poe2DamageType, Poe2DamageRange>> = {};
  for (const type of ['physical', 'fire', 'cold', 'lightning', 'chaos'] as const) {
    const raw = record(object[type]);
    if (!raw) continue;
    const min = finite(raw.min);
    const max = finite(raw.max);
    if (min !== undefined && max !== undefined && min >= 0 && max >= min) result[type] = { min, max };
  }
  return result;
}

function skillDamageFromLines(linesValue: unknown, selectedLevel: number): Partial<Record<Poe2DamageType, Poe2DamageRange>> {
  const damage: Partial<Record<Poe2DamageType, Poe2DamageRange>> = {};
  const rows = Array.isArray(linesValue) ? linesValue : [];
  for (const rowValue of rows) {
    const row = record(rowValue);
    const text = stringValue(row?.text) ?? stringValue(row?.description) ?? '';
    const values = Array.isArray(row?.values) ? row.values.map(finite).filter((item): item is number => item !== undefined) : [];
    const element = text.match(/\b(physical|fire|cold|lightning|chaos) damage\b/i)?.[1]?.toLowerCase() as Poe2DamageType | undefined;
    if (!element || values.length < 2) continue;
    const levelValues = record(row?.byLevel) ?? record(row?.levels);
    const levelRange = record(levelValues?.[String(selectedLevel)]);
    const min = finite(levelRange?.min) ?? values[0];
    const max = finite(levelRange?.max) ?? values[1];
    if (min !== undefined && max !== undefined && max >= min) damage[element] = { min, max };
  }
  return damage;
}

export function weaponProfile(item: JsonRecord | undefined, data?: Poe2CalculationData): {
  damage?: Partial<Record<Poe2DamageType, Poe2DamageRange>>;
  damageIssues?: readonly string[];
  baseTime?: number;
  baseCritChance?: number;
  accuracy?: number;
  weaponBaseAccuracy?: number;
} {
  if (!item) return {};
  if (item.qualityType === "Blacksmith's Whetstone" && Array.isArray(item.rawExplicitRolls)) {
    const base = lookupRows(data?.items, ['bases'], stringValue(item.baseId) ?? '');
    if (base) item = { ...item, baseStats: base.baseStats, qualityType: '' };
  }
  const source = { ...itemCatalogRecord(item, data), ...item };
  const profile: ReturnType<typeof weaponProfile> = {};
  const canonicalStats: Record<string, unknown> = {};
  // A damage override replaces a pair. Never fill a missing bound from a lower-priority source.
  const layers = [item, record(item.fields), record(item.weapon), record(item.baseStats), source];
  for (const type of poe2DamageTypes) {
    const minima = [`${type}DamageMin`, `${type}_damage_min`, `${type}Min`, `min_${type}_damage`];
    const maxima = [`${type}DamageMax`, `${type}_damage_max`, `${type}Max`, `max_${type}_damage`];
    for (const layer of layers) {
      if (!layer) continue;
      const min = minima.find(key => Object.hasOwn(layer, key));
      const max = maxima.find(key => Object.hasOwn(layer, key));
      if (!min && !max) continue;
      if (min) canonicalStats[`${type}DamageMin`] = layer[min];
      if (max) canonicalStats[`${type}DamageMax`] = layer[max];
      break;
    }
  }
  const itemLines = [...itemModifierLines(item.implicit), ...itemModifierLines(item.explicit),
    ...itemModifierLines(item.implicitMods), ...itemModifierLines(item.explicitMods)];
  const normalized = normalizedModifiers(item.modifiers, 'weapon-profile', []);
  const splitLines = item.implicit !== undefined || item.explicit !== undefined || item.implicitMods !== undefined || item.explicitMods !== undefined;
  const itemModifierRows = splitLines ? itemLines : [...itemLines, ...itemModifierLines(item.modifiers)];
  const lineRolls = itemModifierRows.flatMap(line => {
    const increased = line.text.match(/^(\d+)% increased (Physical|Fire|Cold|Lightning|Chaos) Damage$/i);
    return increased ? [{ stat: `${increased[2]!.toLowerCase()}Damage`, kind: 'INC', value: Number(increased[1]) }] : [];
  });
  const itemLocalModifiers = normalized.filter(modifier => modifier.scope !== 'global' &&
    (modifier.stat.endsWith('Damage') || modifier.stat === 'attackSpeed' || modifier.stat === 'critChance' || modifier.stat === 'accuracy') &&
    !lineRolls.some(line => line.stat === modifier.stat && line.kind === modifier.kind && line.value === modifier.value))
    .map(modifier => ({ ...modifier, scope: 'local' as const }));
  const alreadyRolled = source.alreadyRolled === true || source.rolled === true || item.alreadyRolled === true || item.rolled === true;
  const attackTimeMs = numberFrom(source, ['attackTimeMs', 'attack_time', 'attackTime']);
  const importedAttackRate = numberFrom(source, ['attackRate', 'attacksPerSecond', 'baseAttackRate']);
  const displayedSeconds = attackTimeMs === undefined ? undefined : attackTimeMs > 20 ? attackTimeMs / 1000 : attackTimeMs;
  const baseRate = displayedSeconds !== undefined && displayedSeconds > 0 ? Math.round(100 / displayedSeconds) / 100 : undefined;
  const critRaw = numberFrom(source, ['baseCritChancePercent', 'baseCritChance', 'criticalStrikeChance', 'critical_strike_chance', 'critChance']);
  const baseCrit = source.critical_strike_chance === critRaw && critRaw !== undefined && critRaw > 100 ? critRaw / 100 : critRaw;
  const accuracy = numberFrom(source, ['accuracy', 'baseAccuracy']);
  if (baseRate !== undefined && baseRate > 0) canonicalStats.attackTimeSeconds = 1 / baseRate;
  if (baseCrit !== undefined) canonicalStats.baseCritChancePercent = baseCrit;
  if (accuracy !== undefined) canonicalStats.accuracy = accuracy;
  const resolved = resolvePoe2Item({
    sourceId: 'weapon-profile', slot: 'main-hand',
    alreadyRolled,
    quality: ordinaryItemQuality(source),
    baseStats: canonicalStats,
    modifiers: itemLocalModifiers,
    explicit: itemModifierRows,
  });
  if (resolved.damageIssues) profile.damageIssues = resolved.damageIssues;
  else if (Object.keys(resolved.damage).length) profile.damage = resolved.damage;
  if (alreadyRolled && importedAttackRate !== undefined && importedAttackRate > 0) {
    profile.baseTime = 1 / (Math.round(importedAttackRate * 100) / 100);
  } else if (resolved.attackTimeSeconds !== undefined) profile.baseTime = resolved.attackTimeSeconds;
  const crit = resolved.criticalChancePercent;
  if (crit !== undefined && crit >= 0 && crit <= 100) profile.baseCritChance = crit;
  const resolvedAccuracy = finite(canonicalStats.accuracy);
  if (resolvedAccuracy !== undefined && resolvedAccuracy >= 0) profile.accuracy = resolvedAccuracy;
  const baseId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id);
  const catalog = baseId ? lookupRows(data?.items, ['bases', 'items'], baseId) : undefined;
  const baseAccuracyStats = catalog ? record(catalog.baseStats) : !alreadyRolled ? record(item.baseStats) : undefined;
  if ((catalog || baseAccuracyStats) && !resolved.diagnostics.some(message => /accuracy/i.test(message))) {
    const baseAccuracy = numberFrom(baseAccuracyStats, ['accuracy', 'baseAccuracy']) ?? 0;
    profile.weaponBaseAccuracy = baseAccuracy + resolved.modifiers
      .filter(mod => mod.stat === 'accuracy' && mod.kind === 'BASE' && mod.scope !== 'global')
      .reduce((sum, mod) => sum + mod.value, 0);
  }
  return profile;
}

function selectedLinesHaveWeaponOverride(set: JsonRecord | undefined, row: JsonRecord | undefined): boolean {
  const lines = [...(Array.isArray(set?.staticLines) ? set.staticLines : []),
    ...(Array.isArray(row?.statLines) ? row.statLines : [])];
  return lines.some(line => Array.isArray(record(line)?.sourceIds) &&
    (record(line)!.sourceIds as unknown[]).some(id => typeof id === 'string' &&
      /^(?:main|off)_hand_weapon_(?:minimum|maximum)_/.test(id)));
}

function shieldAttackDamage(
  row: JsonRecord,
  offHand: JsonRecord | undefined,
  data: Poe2CalculationData | undefined,
): Poe2DamageRange | undefined {
  const base = record(row.basePhysicalOffHand);
  const per = record(row.shieldPhysicalPerInterval);
  const baseMin = finite(base?.min);
  const baseMax = finite(base?.max);
  const min = finite(per?.min);
  const max = finite(per?.max);
  const ids = Array.isArray(per?.ids) ? per.ids.filter((id): id is string => typeof id === 'string') : [];
  if (!offHand || baseMin === undefined || baseMax === undefined || min === undefined || max === undefined) return undefined;
  const rule = shieldDamageRule(ids, { min, max });
  if (!rule) return undefined;
  const baseId = stringValue(offHand.baseId) ?? stringValue(offHand.itemId) ?? stringValue(offHand.id);
  const pinnedBase = baseId ? lookupRows(data?.items, ['bases'], baseId) : undefined;
  const itemClass = stringValue(pinnedBase?.itemClass) ?? stringValue(offHand.itemClass);
  if (!['Shield', 'TowerShield', 'CrestShield', 'Targe', 'Buckler'].includes(itemClass ?? '')) return undefined;
  const sources: Poe2ModifierSource[] = [];
  addItemSource(sources, 'shield-profile', offHand, data);
  const source = sources[0];
  const armour = source?.modifiers.find(modifier => modifier.id === 'shield-profile:resolved:armour')?.value;
  const evasion = source?.modifiers.find(modifier => modifier.id === 'shield-profile:resolved:evasion')?.value;
  // A pinned base's absent defence is zero. Custom items must supply the
  // required defence explicitly.
  const knownBase = !!record(pinnedBase?.baseStats);
  return resolveShieldPhysicalDamage({ min: baseMin, max: baseMax }, rule, {
    armour: armour ?? (knownBase ? 0 : undefined),
    evasion: evasion ?? (knownBase ? 0 : undefined),
  });
}

function skillInput(
  group: JsonRecord,
  definition: JsonRecord | undefined,
  weapon: JsonRecord | undefined,
  characterStats: JsonRecord,
  data: Poe2CalculationData | undefined,
  unsupported: string[],
  singleWeapon?: boolean,
  offHand?: JsonRecord,
  context?: Phase33EvaluationContext,
  dualWeapons?: { main: DualWeaponProfile; off: DualWeaponProfile & ReturnType<typeof weaponProfile>; requirements: string[] },
): Poe2CalculationInput['skill'] | undefined {
  const nestedDefinitions = Array.isArray(definition?.skillDefinitions)
    ? definition.skillDefinitions.map(record).filter((entry): entry is JsonRecord => Boolean(entry))
    : [];
  const requestedDefinition = stringValue(group.skillDefinitionId);
  if (!requestedDefinition && nestedDefinitions.length > 1 &&
      nestedDefinitions.filter(entry => entry.primary === true).length !== 1) {
    unsupported.push('Selected skill definition is ambiguous; choose an exact granted skill.');
    return undefined;
  }
  const nested = (requestedDefinition ? nestedDefinitions.find(entry => entry.id === requestedDefinition) : undefined) ??
    nestedDefinitions.find(entry => entry.primary === true) ?? nestedDefinitions[0] ?? definition;
  if (requestedDefinition && !nestedDefinitions.some(entry => entry.id === requestedDefinition)) {
    unsupported.push(`Selected skill definition ${requestedDefinition} is absent from the pinned record.`);
    return undefined;
  }
  const pinnedStatSets = Array.isArray(nested?.statSets) && nested.statSets.length > 0;
  if (pinnedStatSets && (record(group.calculation) || group.damage !== undefined || group.baseTime !== undefined)) {
    unsupported.push('Selected skill caller calculation overrides are unsupported for a pinned skill stat set.');
  }
  const calculation = pinnedStatSets ? {} :
    record(group.calculation) ?? record(nested?.calculation) ?? record(definition?.calculation) ?? {};
  const calculationLevelRows = Array.isArray(calculation.levels)
    ? calculation.levels.map(record).filter((entry): entry is JsonRecord => Boolean(entry))
    : [];
  const statSets = Array.isArray(nested?.statSets)
    ? nested.statSets.map(record).filter((entry): entry is JsonRecord => Boolean(entry)) : [];
  const directBuildCalculation = Object.keys(calculation).length > 0 && !statSets.length && !calculationLevelRows.length;
  const selectedLevel = finite(group.level) ?? (directBuildCalculation ? 1 : undefined);
  if (selectedLevel === undefined || !Number.isInteger(selectedLevel) || selectedLevel < 1) {
    unsupported.push('Selected skill level is missing or invalid; no level fallback was used.');
    return undefined;
  }
  const requestedSet = stringValue(group.statSetId);
  const requestedPart = finite(group.skillPart);
  if (!requestedSet && requestedPart === undefined && statSets.length > 1) {
    unsupported.push('Selected skill part is ambiguous; choose an exact stat set.');
    return undefined;
  }
  const statSet = requestedSet
    ? statSets.find(entry => entry.id === requestedSet)
    : statSets[requestedPart === undefined ? 0 : Math.trunc(requestedPart) - 1];
  if (requestedSet && !statSet) {
    unsupported.push(`Selected skill stat set ${requestedSet} is absent from the pinned record.`);
    return undefined;
  }
  if (requestedPart !== undefined && (!Number.isInteger(requestedPart) || requestedPart < 1 || requestedPart > statSets.length)) {
    unsupported.push(`Selected skill part ${requestedPart} has no pinned stat set.`);
    return undefined;
  }
  if (requestedSet && requestedPart !== undefined && statSets[requestedPart - 1] !== statSet) {
    unsupported.push('Selected skill part and stat set do not identify the same source record.');
    return undefined;
  }
  const levelRows = Array.isArray(statSet?.levels) ? statSet.levels.map(record).filter((entry): entry is JsonRecord => Boolean(entry)) : [];
  const levelRow = levelRows.find(row => row.level === selectedLevel);
  const levelCalculation = calculationLevelRows.find(row => row.level === selectedLevel);
  if ((statSets.length && !levelRow) || (calculationLevelRows.length && !levelCalculation)) {
    unsupported.push(`Selected skill level ${selectedLevel} is absent from its pinned stat set.`);
    return undefined;
  }
  const dualWield = nested && statSet && levelRow && dualWeapons
    ? selectedDualWieldProfile(nested, statSet, levelRow, dualWeapons.main, dualWeapons.off,
      dualWeapons.requirements, stringValue(definition?.id)) : undefined;
  const baseStats = { ...characterStats, ...(record(definition?.baseStats) ?? {}) };
  const profile = weaponProfile(weapon, data);
  const spellDamage = activeSpellDamage(levelRow, statSet);
  unsupported.push(...spellDamage.issues);
  const damage = numericRanges(levelRow?.damage) ?? numericRanges(levelCalculation?.damage) ??
    numericRanges(calculation.damage) ?? (!pinnedStatSets ? numericRanges(group.damage) : undefined) ??
    (Object.keys(spellDamage.damage).length ? spellDamage.damage : skillDamageFromLines(levelRow?.statLines, selectedLevel));
  const types = Array.isArray(nested?.types) ? nested.types.filter((value): value is string => typeof value === 'string') : [];
  const description = stringValue(nested?.description) ?? stringValue(definition?.description) ?? '';
  const repeatedStrike = !!nested && !!statSet && !!levelRow && reviewedRepeatedStrike(nested, statSet, levelRow, singleWeapon);
  if (!repeatedStrike && /\b(?:series of (?:spinning )?strikes|strikes? \d+ (?:additional )?times|repeatedly strikes?)\b/i.test(description)) {
    unsupported.push('Selected skill describes multiple strikes; total hit multiplicity and activation timing are not normalized.');
  }
  const actorUnsupported = types.find(type => /^(?:Minion|Totem|Trap|Mine|Triggered|Meta|Buff|Persistent|OngoingSkill)$/i.test(type));
  if (actorUnsupported) {
    unsupported.push(`${actorUnsupported} skill actors/deliveries are outside the player hit model.`);
    return undefined;
  }
  if (!statSet && types.some(type => /^(?:Projectile|ProjectilesFromUser|Multicastable|Repeatable|Channel|DamageOverTime|Duration)$/i.test(type))) {
    unsupported.push(`Selected skill has unsupported delivery/repetition tags (${types.filter(type => /^(?:Projectile|ProjectilesFromUser|Multicastable|Repeatable|Channel|DamageOverTime|Duration)$/i.test(type)).join(', ')}); calculated hit is one supported hit only.`);
  }
  const hasAttack = types.some(type => /^Attack$/i.test(type));
  const hasSpell = types.some(type => /^Spell$/i.test(type));
  const explicitKind = calculation.kind === 'attack' || calculation.kind === 'spell' ? calculation.kind : undefined;
  if (!explicitKind && hasAttack === hasSpell) {
    unsupported.push(hasAttack ? 'Skill is tagged as both attack and spell; its actor is ambiguous.'
      : 'Pinned skill data does not identify an attack or spell actor.');
    return undefined;
  }
  const kind = explicitKind ?? (hasSpell ? 'spell' : 'attack');
  const shieldSource = kind === 'attack' &&
    (levelRow?.basePhysicalOffHand !== undefined || levelRow?.shieldPhysicalPerInterval !== undefined);
  const weaponSource = kind === 'attack' && (!pinnedStatSets ||
    (!types.some(type => ['NonWeaponAttack', 'ShieldSkill', 'Shapeshift', 'Concoction'].includes(type)) &&
      !selectedLinesHaveWeaponOverride(statSet, levelRow)));
  if (weaponSource && !shieldSource && (profile.damageIssues || dualWeapons?.off.damageIssues)) {
    for (const issue of profile.damageIssues ?? []) unsupported.push(`Selected main-hand ${issue}`);
    for (const issue of dualWeapons?.off.damageIssues ?? []) unsupported.push(`Selected off-hand ${issue}`);
    return undefined;
  }
  const directTime = numberFrom(levelCalculation, ['baseTime', 'attackTime', 'castTime']) ??
    numberFrom(calculation, ['baseTime', 'attackTime', 'castTime']) ??
    (directBuildCalculation ? numberFrom(group, ['baseTime']) : undefined);
  const castTimeMs = finite(nested?.castTimeMs);
  const castAddition = kind === 'spell' && statSet && levelRow ? additiveSpellCastTimeSeconds(statSet, levelRow) : undefined;
  const selectedLines = [...(Array.isArray(statSet?.staticLines) ? statSet.staticLines : []),
    ...(Array.isArray(levelRow?.statLines) ? levelRow.statLines : [])];
  const hasCastAddition = selectedLines.some(value => {
    const ids = record(value)?.sourceIds;
    return Array.isArray(ids) && ids.includes('base_spell_cast_time_ms');
  });
  const sourceBaseTime = directTime ?? (kind === 'spell' && castTimeMs !== undefined && castTimeMs > 0
    ? hasCastAddition && castAddition === undefined ? undefined : castTimeMs / 1000 + (castAddition ?? 0)
    : weaponSource ? profile.baseTime : undefined);
  const baseAttackSpeedModifier = numberFrom(levelRow, ['attackSpeedModifier']);
  const supplementarySpeed = kind === 'attack' && statSet && levelRow
    ? selectedSupplementaryAttackSpeed(statSet, levelRow) : undefined;
  const attackSpeedModifier = supplementarySpeed === undefined ? baseAttackSpeedModifier
    : supplementarySpeed === null ? undefined
      : combineAttackSpeedFactors(baseAttackSpeedModifier ?? 0, supplementarySpeed);
  const frenzyCharges = finite(group.frenzyCharges);
  const powerCharges = finite(group.powerCharges);
  const unchargedSpear = nested && statSet && levelRow
    ? reviewedUnchargedSpearThrow(definition?.id, nested, statSet, levelRow, singleWeapon, frenzyCharges) : undefined;
  const unchargedFlicker = !!nested && !!statSet && !!levelRow &&
    reviewedUnchargedFlickerStrike(nested, statSet, levelRow, singleWeapon, powerCharges);
  const unchargedSpearVariant = !!nested && !!statSet && !!levelRow &&
    (reviewedUnchargedLightningSpear(nested, statSet, levelRow, singleWeapon, frenzyCharges) ||
      reviewedUnchargedGlacialLance(nested, statSet, levelRow, singleWeapon, frenzyCharges));
  const projectileHits = finite(group.projectileHits);
  const freezingHits = nested && statSet && levelRow && projectileHits !== undefined
    ? reviewedFreezingShardsHits(nested, statSet, levelRow, { projectileHits }) : undefined;
  const groupSupports = Array.isArray(group.supports) && group.supports.every(id => typeof id === 'string')
    ? group.supports.filter(id => record(record(group.supportMetadata)?.[String(id)])?.enabled !== false).length : undefined;
  const unsealedSalvo = !!nested && !!statSet && !!levelRow && reviewedUnsealedSalvo(nested, statSet, levelRow, {
    seals: finite(group.seals), quality: finite(group.quality), supportCount: groupSupports, singleWeapon,
  });
  const multiHits = nested && statSet && levelRow ? reviewedMultiHitProjectiles(nested, statSet, levelRow, {
    ...(singleWeapon !== undefined ? { singleWeapon } : {}), ...(projectileHits !== undefined ? { projectileHits } : {}),
    ...(finite(group.quality) !== undefined ? { quality: finite(group.quality) } : {}),
    ...(groupSupports !== undefined ? { supportCount: groupSupports } : {}),
    ...(typeof group.fromStealth === 'boolean' ? { fromStealth: group.fromStealth } : {}),
    ...(finite(group.darknessSpent) !== undefined ? { darknessSpent: finite(group.darknessSpent) } : {}),
  }) : undefined;
  const frostDartHits = nested && statSet && levelRow ? reviewedFrostDartsHits(nested, statSet, levelRow, {
    skillInfusion: group.skillInfusion, quality: group.quality, projectileHits,
    targetChilled: context?.supportCombat?.targetChilled, targetFrozen: context?.supportCombat?.targetFrozen,
  }) : undefined;
  const hitsPerUse = freezingHits ?? multiHits ?? frostDartHits;
  const cooldownSeconds = nested && statSet && levelRow ? disengageCooldown(nested, statSet, levelRow,
    context?.supportCombat?.targetParried, singleWeapon, group.quality) ?? singleGrenadeCooldown(nested, statSet, levelRow, {
    oneGrenadeHit: context?.supportCombat?.oneGrenadeHit, heat: context?.supportCombat?.heat, quality: group.quality, singleWeapon,
    playerOutsideBlast: context?.supportCombat?.playerOutsideGrenadeBlast,
  }) ?? groundImpactCooldown(nested, statSet, levelRow, {
    singleWeapon, quality: group.quality, noOtherTargets: context?.noOtherTargets,
    targetShocked: context?.supportCombat?.targetShocked, targetWithered: context?.supportCombat?.targetWithered,
  }) : undefined;
  const additionalAttackTime = numberFrom(levelRow, ['additionalAttackTime']) ?? unchargedSpear?.additionalAttackTime;
  const sourceIds = [...(Array.isArray(statSet?.staticLines) ? statSet.staticLines : []),
    ...(Array.isArray(levelRow?.statLines) ? levelRow.statLines : [])]
    .flatMap(line => Array.isArray(record(line)?.sourceIds)
      ? (record(line)!.sourceIds as unknown[]).filter((id): id is string => typeof id === 'string') : []);
  const defaultStrike = kind === 'attack' &&
    isDefaultMeleeStrike(stringValue(definition?.id), types, sourceIds, singleWeapon);
  const defaultProjectile = kind === 'attack' && singleWeapon === true
    ? defaultProjectileAttack(stringValue(definition?.id), types, sourceIds) : undefined;
  // Pinned PoB2 CalcOffence first scales the weapon AttackRate by the skill
  // speed modifier, converts that rate back to time, then adds additional
  // attack time divided by the same factor. The net action-time increment is
  // therefore the source weapon time plus the exact additionalAttackTime.
  const attackTiming = kind === 'attack' && directTime === undefined
    ? resolveAttackTiming(sourceBaseTime, additionalAttackTime ?? (defaultStrike || defaultProjectile || unchargedFlicker || unchargedSpearVariant ? 0 : undefined), attackSpeedModifier) : undefined;
  const baseTime = supplementarySpeed === null || (supplementarySpeed !== undefined && attackSpeedModifier === undefined)
    ? undefined : kind === 'attack' && directTime === undefined
    ? attackTiming?.baseTime ?? (!pinnedStatSets ? sourceBaseTime : undefined) : sourceBaseTime;
  const multiplier = numberFrom(levelRow, ['damageMultiplier']) ?? numberFrom(levelCalculation, ['damageMultiplier']);
  const damageEffectiveness = numberFrom(levelRow, ['damageEffectiveness']) ??
    numberFrom(levelCalculation, ['damageEffectiveness']) ?? numberFrom(calculation, ['damageEffectiveness']) ??
    (multiplier !== undefined ? multiplier / 100 : defaultStrike || defaultProjectile ? 1 : undefined);
  const shieldDamage = shieldSource && levelRow ? shieldAttackDamage(levelRow, offHand, data) : undefined;
  if (shieldSource && !shieldDamage) unsupported.push('Selected shield attack requires a verified equipped shield and exact source damage.');
  const weaponDamage = damageEffectiveness === undefined ? undefined : shieldSource
    ? shieldDamage ? { physical: shieldDamage } : undefined
    : weaponSource ? profile.damage : undefined;
  if ((!damage || !Object.keys(damage).length) && (!weaponDamage || !Object.keys(weaponDamage).length)) {
    unsupported.push(`Selected level ${selectedLevel} has no normalized hit damage range.`);
    return undefined;
  }
  const id = stringValue(group.skillId) ?? stringValue(group.id) ?? 'selected-skill';
  const sourceCritChance = numberFrom(levelRow, ['baseCritChance', 'critChance']) ?? numberFrom(levelCalculation, ['baseCritChance', 'critChance']) ??
    numberFrom(calculation, ['baseCritChance', 'critChance']) ??
    (!pinnedStatSets ? numberFrom(nested, ['baseCritChance', 'critChance', 'criticalStrikeChance']) : undefined) ??
    (weaponSource ? profile.baseCritChance : undefined);
  const baseCritChance = sourceCritChance !== undefined && sourceCritChance >= 0 && sourceCritChance <= 100
    ? sourceCritChance : undefined;
  const conversions = kind === 'attack' ? selectedPhysicalConversions(selectedLines) : undefined;
  const critMultiplier = numberFrom(levelRow, ['critMultiplier']) ?? numberFrom(calculation, ['critMultiplier']) ?? numberFrom(nested, ['critMultiplier']);
  const accuracy = numberFrom(calculation, ['accuracy']) ?? (!pinnedStatSets ? numberFrom(nested, ['accuracy']) : undefined) ??
    (weaponSource ? profile.accuracy : undefined);
  return {
    id,
    ...(stringValue(nested?.id) ? { skillDefinitionId: stringValue(nested?.id) } : {}),
    ...(stringValue(statSet?.id) ? { statSetId: stringValue(statSet?.id) } : {}),
    name: stringValue(group.name) ?? stringValue(definition?.name) ?? stringValue(nested?.displayName),
    kind,
    mechanicProfile: skillMechanicProfile(nested, statSet, levelRow, selectedLevel, kind, dualWield ? true : singleWeapon,
      stringValue(definition?.id), !!shieldDamage, { ...context,
        skillInfusion: typeof group.skillInfusion === 'string' ? group.skillInfusion : undefined,
        nearFrostbolt: typeof group.nearFrostbolt === 'boolean' ? group.nearFrostbolt : undefined,
        firstEnemyHit: typeof group.firstEnemyHit === 'boolean' ? group.firstEnemyHit : undefined,
        terrainExplosionHitsTarget: typeof group.terrainExplosionHitsTarget === 'boolean' ? group.terrainExplosionHitsTarget : undefined,
        frenzyCharges, powerCharges, projectileHits, multiHitProjectilesVerified: multiHits !== undefined,
        unsealedSalvoVerified: unsealedSalvo, skillQuality: finite(group.quality), boneCageSingleSpike: group.boneCageSingleSpike === true, hexblast: {
          isolatedTarget: group.hexblastIsolatedTarget === true, curseReappliedEachUse: group.hexblastCurseReapplied === true,
          curseExpiredFraction: finite(group.hexblastCurseExpiredFraction), quality: finite(group.quality) } }),
    ...(hitsPerUse !== undefined ? { hitsPerUse } : {}),
    ...(cooldownSeconds !== undefined ? { cooldownSeconds } : {}),
    ...(dualWield ? { dualWield } : {}),
    damage: damage ?? {},
    ...(weaponDamage ? { weaponDamage } : {}),
    ...(damageEffectiveness !== undefined ? { damageEffectiveness } : {}),
    ...(conversions?.length === 1 ? { intrinsicPhysicalConversion: conversions[0]! }
      : conversions ? { intrinsicPhysicalSplits: conversions } : {}),
    ...(baseTime !== undefined && baseTime > 0 ? { baseTime } : {}),
    ...(attackSpeedModifier !== undefined ? { baseSpeedModifier: attackSpeedModifier } : {}),
    ...(statSet ? { skillPart: statSets.indexOf(statSet) + 1 }
      : requestedPart !== undefined ? { skillPart: requestedPart } : {}),
    ...(baseCritChance !== undefined ? { baseCritChance } : {}),
    ...(critMultiplier !== undefined ? { critMultiplier } : {}),
    ...(accuracy !== undefined ? { accuracy } : {}),
    ...(weaponSource && singleWeapon === true && profile.weaponBaseAccuracy !== undefined
      ? { weaponBaseAccuracy: profile.weaponBaseAccuracy } : {}),
  };
}

// Source effect identities establish meaning, rather than naming approved support gems
// or captured link combinations. Unknown, composite, and conditional effects stay open.
const reviewedSupportEffects: Readonly<Record<string, readonly [Poe2Stat, Poe2Modifier['kind']] | 'movement-only' | 'skill-speed' | 'element-pair'>> = {
  'support_melee_physical_damage_+%_final': ['physicalDamage', 'MORE'],
  'support_melee_physical_damage_attack_speed_+%_final': ['attackSpeed', 'MORE'],
  'support_deliberation_damage_+%_final': ['damage', 'MORE'],
  'support_deliberation_movement_speed_penalty_+%_final_while_performing_action': 'movement-only',
  'support_additional_accurary_rating_+%_final': ['accuracy', 'MORE'],
  'support_pinpoint_critical_strike_chance_+%_final': ['critChance', 'MORE'],
  'support_pinpoint_critical_strike_multiplier_+%_final': ['critMultiplier', 'MORE'],
  'base_critical_strike_multiplier_+': ['critMultiplier', 'INC'],
  'support_critical_damage_critical_strike_chance_+%_final': ['critChance', 'MORE'],
  'support_slow_cast_cast_speed_+%_final': ['castSpeed', 'MORE'],
  'support_slow_cast_spell_damage_+%_final': ['damage', 'MORE'],
  'support_controlled_destruction_spell_damage_+%_final': ['damage', 'MORE'],
  'support_deadly_poison_hit_damage_+%_final': ['damage', 'MORE'],
  'support_deep_cuts_hit_damage_+%_final': ['damage', 'MORE'],
  'support_wall_fortress_hit_damage_+%_final': ['damage', 'MORE'],
  'support_faster_attacks_damage_+%_final': ['damage', 'MORE'],
  'support_hourglass_damage_+%_final': ['damage', 'MORE'],
  'support_multiple_damage_+%_final': ['damage', 'MORE'],
  'support_meginord_damage_+%_final': ['damage', 'MORE'],
  'support_gem_elemental_damage_+%_final': ['elementalDamage', 'MORE'],
  'support_overextend_critical_strike_multiplier_+%_final': ['critMultiplier', 'MORE'],
  'support_ancestral_call_damage_+%_final': ['damage', 'MORE'],
  'support_nova_projectiles_damage_+%_final': ['damage', 'MORE'],
  'support_combo_finisher_damage_+%_final': ['damage', 'MORE'],
  'support_deadly_heralds_damage_+%_final': ['damage', 'MORE'],
  'support_decay_damage_+%_final': ['damage', 'MORE'],
  'support_echoing_cry_damage_+%_final': ['damage', 'MORE'],
  'support_attack_skills_elemental_damage_+%_final': ['elementalDamage', 'MORE'],
  'support_steel_infusion_elemental_damage_+%_final': ['elementalDamage', 'MORE'],
  'support_brutality_physical_damage_+%_final': ['physicalDamage', 'MORE'],
  'support_additional_fissures_damage_+%_final': ['damage', 'MORE'],
  'support_clustertrap_damage_+%_final': ['damage', 'MORE'],
  'support_spell_cascade_damage_+%_final': ['damage', 'MORE'],
  'support_multicast_cast_speed_+%_final': ['castSpeed', 'MORE'],
  'support_auto_shotgun_attack_speed_+%_final': ['attackSpeed', 'MORE'],
  'support_auto_shotgun_damage_+%_final': ['damage', 'MORE'],
  'support_overpower_damage_+%_final': ['damage', 'MORE'],
  'support_short_fuse_damage_+%_final': ['damage', 'MORE'],
  'support_stronger_ignites_hit_damage_+%_final': ['damage', 'MORE'],
  'support_unstable_earth_damage_+%_final': ['damage', 'MORE'],
  'support_zerphis_legacy_damage_+%_final': ['damage', 'MORE'],
  'support_dual_cascade_aftershocks_attack_speed_+%_final': ['attackSpeed', 'MORE'],
  'support_crit_cooldown_crit_chance_+%_final': ['critChance', 'MORE'],
  'support_fusillade_skill_speed_+%_final': 'skill-speed',
  'support_mobile_assault_skill_speed_+%_final': 'skill-speed',
  'support_scattershot_skill_speed_+%_final': 'skill-speed',
  'support_additional_fissures_skill_speed_+%_final': 'skill-speed',
  'support_fire_and_lightning_damage_+%_final': 'element-pair',
  'support_cold_and_lightning_damage_+%_final': 'element-pair',
  'support_cold_and_fire_damage_+%_final': 'element-pair',
  'attack_speed_+%': ['attackSpeed', 'INC'],
  'base_cast_speed_+%': ['castSpeed', 'INC'],
};

function supportEffectText(text: string): string {
  return text.replace(/^Supported (?:Skills|Spells|Spell Skills)\s+(?:deal|have)\s+/i, '')
    .replace(/chance to Critically Hit$/i, 'Critical Hit Chance')
    .replace(/Elemental Attack damage$/i, 'Elemental Damage with Attacks')
    .replace(/^(.*?% (?:more|less|increased|reduced)) (?:Hit Damage|Damage with Hits)$/i, '$1 Damage');
}

function parseSupportEffect(text: string, id: string, sourceId: string): Poe2Modifier[] {
  if (reviewedSupportEffects[sourceId] === 'element-pair') {
    const pair = supportEffectText(text).match(/^([+-]?\d+(?:\.\d+)?% (?:more|less|increased|reduced)) (Fire|Cold|Lightning) and (Fire|Cold|Lightning) Damage$/i);
    if (!pair || pair[2]!.toLowerCase() === pair[3]!.toLowerCase()) return [];
    const expected = sourceId.slice('support_'.length).split('_damage_')[0];
    if ([pair[2]!, pair[3]!].map(element => element.toLowerCase()).join('_and_') !== expected) return [];
    return [pair[2]!, pair[3]!].flatMap((element, index) =>
      parsePoe2StatLine(`${pair[1]} ${element} Damage`, `${id}:${index}`));
  }
  return parsePoe2StatLine(supportEffectText(text), id);
}

export function reviewedSupportLine(value: unknown): boolean {
  const line = record(value);
  const text = stringValue(line?.text);
  const ids = Array.isArray(line?.sourceIds) ? line.sourceIds.filter((id): id is string => typeof id === 'string') : [];
  if (!text || ids.length !== 1) return false;
  if (resolveSupportEffect(line ?? {}, 'review') !== undefined) return true;
  const id = ids[0]!;
  // A source identity and its complete translated line must agree. This
  // recognizes equivalent unconditional effects across support definitions.
  const direct = id.match(/^support_[a-z0-9_]+_(physical|fire|cold|lightning|chaos|elemental)_damage_\+%_final$/);
  const generic = /^support_[a-z0-9_]+_(?:hit_)?damage_\+%_final$/.test(id);
  const speed = id.match(/^support_[a-z0-9_]+_(attack|cast)_speed_\+%(_final)?$/);
  const critical = id.match(/^support_[a-z0-9_]+_critical_strike_(chance|multiplier)_\+%(_final)?$/);
  const rule = reviewedSupportEffects[id] ?? (direct
    ? [`${direct[1]}Damage` as Poe2Stat, 'MORE'] as const
    : generic ? ['damage', 'MORE'] as const
    : speed ? [speed[1] === 'attack' ? 'attackSpeed' : 'castSpeed', speed[2] ? 'MORE' : 'INC'] as const
    : critical ? [critical[1] === 'chance' ? 'critChance' : 'critMultiplier', critical[2] ? 'MORE' : 'INC'] as const
    : undefined);
  if (!rule) return false;
  if (rule === 'movement-only') return /movement speed/i.test(text) && !/attack speed|cast speed|damage/i.test(text);
  const parsed = parseSupportEffect(text, `review:${id}`, id);
  const sourceValue = finite(record(line?.valuesById)?.[id]);
  if (rule === 'element-pair') return sourceValue !== undefined && parsed.length === 2 &&
    parsed.every(mod => mod.kind === 'MORE' && mod.value === sourceValue) &&
    new Set(parsed.map(mod => mod.stat)).size === 2;
  if (rule === 'skill-speed') return sourceValue !== undefined && parsed.length === 2 &&
    parsed.every(mod => mod.kind === 'MORE' && mod.value === sourceValue) &&
    parsed.some(mod => mod.stat === 'attackSpeed') && parsed.some(mod => mod.stat === 'castSpeed');
  return parsed.length === 1 && parsed[0]!.stat === rule[0] && parsed[0]!.kind === rule[1] &&
    sourceValue !== undefined && parsed[0]!.value === sourceValue;
}

/** Quality is harmless to the modeled hit and reservation only when every
 * normal-quality source stat is known to affect geometry or ailment magnitude. */
export function qualityOutsideHitAndReservation(statSet: JsonRecord | undefined): boolean {
  if (!statSet || !Array.isArray(statSet.qualityLines)) return false;
  return statSet.qualityLines.every(value => {
    const ids = record(value)?.sourceIds;
    return Array.isArray(ids) && ids.length > 0 && ids.every(id => typeof id === 'string' &&
      /^(?:active_skill_base_(?:area_of_effect|tertiary_area_of_effect)_radius|active_skill_chill_effect_\+%_final|active_skill_hit_damage_freeze_multiplier_\+%_final|global_knockback|shock_effect_\+%)$/.test(id));
  });
}

/** Count only supports whose selected source and compatibility are established. */
function verifiedOtherSupportCount(group: JsonRecord, gem: JsonRecord, definition: JsonRecord,
  data: Poe2CalculationData | undefined, currentId: string): number | undefined {
  const gems = dataRows(data?.skills, ['gems']);
  const types = Array.isArray(record(data?.skills)?.skillTypes)
    ? (record(data?.skills)!.skillTypes as unknown[]).filter((type): type is string => typeof type === 'string') : [];
  const metadata = record(group.supportMetadata) ?? {};
  const ids = Array.isArray(group.supports) ? group.supports.filter((id): id is string => typeof id === 'string' && record(metadata[id])?.enabled !== false) : [];
  if (!ids.includes(currentId) || new Set(ids).size !== ids.length) return undefined;
  for (const id of ids) {
    const meta = record(metadata[id]);
    const support = gems.find(row => row.id === id);
    if (!meta || meta.verified === false || !support || !Number.isInteger(meta.level) || Number(meta.level) < 1 ||
        !Number.isInteger(meta.quality) || Number(meta.quality) < 0 ||
        supportCompatibility(gem as unknown as SkillGem, support as unknown as SkillGem, types,
          stringValue(definition.id)).state !== 'eligible' ||
        (Array.isArray(support.incompatibleSupportIds) && support.incompatibleSupportIds.some(other => ids.includes(String(other))))) return undefined;
    const defs = Array.isArray(support.skillDefinitions) ? support.skillDefinitions.map(record).filter(Boolean) : [];
    const def = defs.find(row => record(row?.supportRules));
    const sets = Array.isArray(def?.statSets) ? def.statSets.map(record).filter(Boolean) : [];
    const set = stringValue(meta.statSetId) ? sets.find(row => row?.id === meta.statSetId) : sets.length === 1 ? sets[0] : undefined;
    if (!Array.isArray(set?.levels) || !set.levels.some(row => record(row)?.level === meta.level)) return undefined;
  }
  return ids.length - 1;
}

/** Resolve bonuses from enabled, compatible supports at their exact source levels. */
function selectedGroupSupportIds(group: JsonRecord, gem: JsonRecord | undefined,
  definition: JsonRecord | undefined, data: Poe2CalculationData | undefined): Set<string> | undefined {
  if (!gem || !definition || typeof definition.id !== 'string') return undefined;
  if (!Array.isArray(group.supports)) return new Set();
  const gems = dataRows(data?.skills, ['gems']);
  const knownTypes = Array.isArray(record(data?.skills)?.skillTypes)
    ? (record(data?.skills)!.skillTypes as unknown[]).filter((type): type is string => typeof type === 'string') : [];
  // This source-defined exclusion is absent from the active-grant type index.
  // Ballistics explicitly excludes fixed-speed projectiles.
  knownTypes.push('FixedSpeedProjectile');
  const links: Parameters<typeof resolveGroupSupports>[2][number][] = [];
  const ids = group.supports.filter((id): id is string => typeof id === 'string');
  if (ids.length !== group.supports.length || new Set(ids).size !== ids.length) return undefined;
  for (const id of ids) {
    const meta = record(record(group.supportMetadata)?.[id]);
    if (meta?.enabled === false) continue;
    const support = gems.find(row => row.id === id);
    if (!support || !meta || meta.verified === false || !Number.isSafeInteger(meta.level) || Number(meta.level) < 1 ||
        !Number.isSafeInteger(meta.quality) || Number(meta.quality) < 0 || Number(meta.quality) > Number(support.maxQuality)) return undefined;
    const defs = Array.isArray(support.skillDefinitions) ? support.skillDefinitions.map(record).filter(Boolean) : [];
    const def = defs.filter(row => record(row?.supportRules));
    const originalTypes = Array.isArray(definition.types) ? definition.types : [];
    const additions = record(def[0]?.supportRules)?.addedTypes;
    // Group compatibility can be established before the newly granted mechanic
    // is modeled. Do not authorize its numerical effects without that model.
    if (Array.isArray(additions) && !isReviewedSupportTypeAddition(def[0]?.id, additions) &&
        additions.some(type => typeof type !== 'string' ||
          (!originalTypes.includes(type) && !type.startsWith('SupportedBy')))) return undefined;
    const sets = Array.isArray(def[0]?.statSets) ? def[0]!.statSets.map(record).filter(Boolean) : [];
    const set = meta.statSetId !== undefined ? sets.find(row => row?.id === meta.statSetId) : sets.length === 1 ? sets[0] : undefined;
    if (def.length !== 1 || !Array.isArray(set?.levels) || set.levels.filter(row => record(row)?.level === meta.level).length !== 1) return undefined;
    if (Array.isArray(support.incompatibleSupportIds) && support.incompatibleSupportIds.some(other => ids.includes(String(other)))) return undefined;
    links.push({ instanceId: id, gem: support as unknown as SkillGem, level: Number(meta.level), quality: Number(meta.quality) });
  }
  const resolution = resolveGroupSupports(gem as unknown as SkillGem, definition.id, links, knownTypes);
  return resolution.state === 'eligible' ? new Set(resolution.activeInstanceIds) : undefined;
}

function supportedGemBonuses(group: JsonRecord, gem: JsonRecord | undefined, definition: JsonRecord | undefined,
  data: Poe2CalculationData | undefined): { level: number; quality: number } {
  const result = { level: 0, quality: 0 };
  if (!gem || !definition) return result;
  const activeIds = selectedGroupSupportIds(group, gem, definition, data);
  if (!activeIds) return result;
  const gems = dataRows(data?.skills, ['gems']);
  const knownTypes = Array.isArray(record(data?.skills)?.skillTypes)
    ? (record(data?.skills)!.skillTypes as unknown[]).filter((type): type is string => typeof type === 'string') : [];
  const ids = Array.isArray(group.supports) ? group.supports.filter((id): id is string => typeof id === 'string') : [];
  for (const id of new Set(ids)) {
    if (!activeIds.has(id)) continue;
    if (ids.filter(value => value === id).length !== 1) continue;
    const meta = record(record(group.supportMetadata)?.[id]);
    const support = gems.find(row => row.id === id);
    const level = finite(meta?.level);
    const quality = finite(meta?.quality);
    if (meta?.enabled === false || meta?.verified === false || !support || level === undefined ||
        !Number.isInteger(level) || level < 1 || quality === undefined || !Number.isInteger(quality) || quality < 0) continue;
    const defs = Array.isArray(support.skillDefinitions)
      ? support.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
    const def = defs.find(row => record(row.supportRules)) ?? (defs.length === 1 ? defs[0] : undefined);
    const sets = Array.isArray(def?.statSets)
      ? def.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const set = resolveStatSet(sets, stringValue(meta?.statSetId), undefined);
    const row = Array.isArray(set?.levels) ? set.levels.map(record).find(entry => entry?.level === level) : undefined;
    if (!row) continue;
    const lines = [...(Array.isArray(set?.staticLines) ? set.staticLines : []),
      ...(Array.isArray(row.statLines) ? row.statLines : [])];
    const otherSupportCount = verifiedOtherSupportCount(group, gem, definition, data, id);
    for (const value of lines) {
      const line = record(value);
      if (!line) continue;
      result.level += resolveConditionalSupportedGemLevelBonus(line, otherSupportCount) ?? 0;
      const types = Array.isArray(definition.types)
        ? definition.types.filter((type): type is string => typeof type === 'string') : [];
      result.level += resolveTypedSupportedGemLevel(line, types) ?? 0;
      result.quality += resolveSupportedGemQualityBonus(line) ?? 0;
    }
  }
  return result;
}

/** Normal gem quality uses thousandths of a stat per quality point in
 * RePoE. Truncate the product as the pinned reference does before applying
 * the resulting stat. Unknown translations remain unresolved. */
function skillQualityModifiers(statSet: JsonRecord | undefined, quality: number, skillId: string, firstEnemyHit?: boolean,
  additionalLines?: unknown, targetChilled?: boolean, targetOnFullLife?: boolean, activeHit = false):
  { complete: boolean; modifiers: Poe2Modifier[]; missingCondition: boolean } {
  if (quality === 0) return { complete: true, modifiers: [], missingCondition: false };
  if (!statSet || !Array.isArray(statSet.qualityLines)) return { complete: false, modifiers: [], missingCondition: false };
  const modifiers: Poe2Modifier[] = [];
  const sourceIndices = new Map<string, number>();
  let complete = true;
  let missingCondition = false;
  for (const [index, value] of statSet.qualityLines.entries()) {
    const line = record(value);
    if (activeHit && readHitTerm(line, 'quality')) continue;
    if (skillId === 'Metadata/Items/Gems/SkillGemFreezingShards' && statSet.id === 'FreezingShardsPlayer' &&
        Array.isArray(line?.sourceIds) && line.sourceIds.length === 1 && line.sourceIds[0] === 'base_number_of_projectiles' &&
        line.text === 'Fires +{base_number_of_projectiles} Projectiles' &&
        Number.isSafeInteger(record(line.valuesById)?.base_number_of_projectiles)) continue;
    if (skillId === 'Metadata/Items/Gems/SkillGemLightningSpear' && statSet.id === 'LightningSpearPlayer' &&
        Array.isArray(line?.sourceIds) && line.sourceIds.length === 1 && line.sourceIds[0] === 'base_number_of_projectiles' &&
        line.text === 'Fires +{base_number_of_projectiles} bolts' &&
        Number.isSafeInteger(record(line.valuesById)?.base_number_of_projectiles)) continue;
    if (skillId === 'Metadata/Items/Gems/SkillGemFrostbolt' && statSet.id === 'FrostboltPlayer' &&
        firstEnemyHit === true && Array.isArray(line?.sourceIds) && line.sourceIds.length === 1 &&
        line.sourceIds[0] === 'active_skill_projectile_damage_+%_final_if_pierced_enemy' &&
        line.text === '{active_skill_projectile_damage_+%_final_if_pierced_enemy}% more Projectile Damage after Piercing an Enemy' &&
        Number.isSafeInteger(record(line.valuesById)?.['active_skill_projectile_damage_+%_final_if_pierced_enemy'])) continue;
    if (['FlashGrenadePlayer','ExplosiveGrenadePlayer','ShockGrenadePlayer','ClusterGrenadePlayer','SulphiteGrenadePlayer'].includes(String(statSet.id)) &&
        grenadeCooldownQuality(line, quality) !== undefined) continue;
    if (statSet.id === 'BoneCagePlayer' && Array.isArray(line?.sourceIds) && line.sourceIds.length === 1 &&
        line.sourceIds[0] === 'active_skill_pins_as_though_dealt_damage_+%_final' &&
        Number.isSafeInteger(record(line.valuesById)?.['active_skill_pins_as_though_dealt_damage_+%_final'])) continue;
    if (line && resolveQualityReservationEfficiency(line, quality) !== undefined) continue;
    // Exsanguinate quality adds target slots, which cannot add hits when the
    // selected target is isolated. No damage modifier is applied.
    if (skillId === 'Metadata/Items/Gems/SkillGemExsanguinate' && statSet.id === 'ExsanguinatePlayer' &&
        Array.isArray(line?.sourceIds) && line.sourceIds.length === 1 &&
        line.sourceIds[0] === 'blood_tendrils_beam_count' &&
        line.text === 'Fires tendrils at up to +{blood_tendrils_beam_count} Targets' &&
        Number.isSafeInteger(record(line.valuesById)?.blood_tendrils_beam_count)) continue;
    if (skillId === 'Metadata/Items/Gems/SkillGemIceNova' &&
        ['IceNovaPlayer', 'IceNovaPlayerOnFrostbolt', 'IceNovaColdInfusedPlayer'].includes(String(statSet.id))) {
      const value = line && resolveIceNovaChilledQuality(line, quality, targetChilled);
      if (value !== undefined) {
        if (value) modifiers.push({ ...makeModifier('quality:ice-nova:chilled', 'damage', 'MORE', value), scope: 'global', skillId });
        continue;
      }
      if (line && iceNovaChilledQualityValue(line, quality) !== undefined && typeof targetChilled !== 'boolean') {
        missingCondition = true;
        continue;
      }
    }
    if (skillId.endsWith('/SkillGemHexblast') && hexblastQualityBonus(statSet, quality) !== undefined) continue;
    if (skillId.endsWith('/SkillGemArc') && Array.isArray(line?.sourceIds) && line.sourceIds.length === 1 &&
        line.sourceIds[0] === 'number_of_chains' && line.text === 'Chains +{number_of_chains} times' &&
        Number.isSafeInteger(record(line.valuesById)?.number_of_chains)) continue;
    const effect = line && resolveQualityHitEffect(line, quality);
    const gain = line && resolveActiveQualityGainAsClauses(line, quality);
    if (effect) {
      if (Array.isArray(line?.sourceIds) && typeof line.sourceIds[0] === 'string')
        sourceIndices.set(line.sourceIds[0], modifiers.length);
      modifiers.push({ ...makeModifier(`quality:${skillId}:${index}`, effect.stat, effect.kind, effect.value),
        scope: 'global', skillId });
    } else if (gain) {
      for (const entry of gain) {
        sourceIndices.set(entry.sourceId, modifiers.length);
        modifiers.push({ id: 'quality:' + skillId + ':' + index + ':' + entry.sourceId, stat: 'damageGainAs', kind: 'BASE',
          value: entry.value, gainAs: { from: entry.from, to: entry.to }, scope: 'global', skillId });
      }
    } else if (!(line && isActiveQualityHitNeutral(line)) && !qualityOutsideHitAndReservation({ qualityLines: [value] })) complete = false;
  }
  if (additionalLines !== undefined) {
    const additional = resolveAdditionalActiveQuality(additionalLines, quality, { skillId, targetOnFullLife });
    if (additional.unresolved) {
      const recognized = resolveAdditionalActiveQuality(additionalLines, quality, { skillId, recognizeOnly: true });
      if (typeof targetOnFullLife !== 'boolean' && recognized.unresolved === 0) missingCondition = true;
      else complete = false;
    }
    for (const [index, entry] of additional.effects.entries()) {
      const existingIndex = sourceIndices.get(entry.sourceId);
      if (existingIndex !== undefined) {
        const previous = modifiers[existingIndex]!;
        modifiers[existingIndex] = { ...previous, value: previous.value + entry.effect.value };
      } else {
        sourceIndices.set(entry.sourceId, modifiers.length);
        if (entry.kind === 'hit') {
          modifiers.push({ ...makeModifier(`quality:additional:${skillId}:${index}`, entry.effect.stat,
            entry.effect.kind, entry.effect.value), scope: 'global', skillId });
        } else {
          modifiers.push({ id: `quality:additional:${skillId}:${index}`, stat: 'damageGainAs', kind: 'BASE',
            value: entry.effect.value, gainAs: { from: entry.effect.from, to: entry.effect.to }, scope: 'global', skillId });
        }
      }
    }
  }
  return { complete, modifiers, missingCondition };
}

interface SelectedComponents {
  selected?: Poe2CalculationInput['componentTiming'];
  window?: Poe2CalculationInput['effectWindow'];
  limits?: Poe2CalculationInput['actionLimits'];
  armourBreak?: Poe2CalculationInput['armourBreak'];
  selections: import('../../../../calculation-engine/poe2/components/source.ts').ComponentSelection[];
}

function adaptSkills(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
  sources: Poe2ModifierSource[],
  warnings: string[],
  activeWeaponSet: number,
  timing: SelectedComponents,
  context?: Phase33EvaluationContext,
): Poe2CalculationInput['skill'] {
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills.map(record).filter((row): row is JsonRecord => Boolean(row)) : [];
  const roots = dataRows(data?.skills, ['gems']);
  // Persistent skill effects may alter the selected hit even when the group
  // is not selected. Keep unmodeled buffs out of eligible offence results.
  for (const [index, group] of groups.entries()) {
    if (group.enabled === false || !skillGroupApplies(group, activeWeaponSet, data?.skills)) continue;
    const gem = roots.find(row => row.id === stringValue(group.skillId));
    const defs = Array.isArray(gem?.skillDefinitions)
      ? gem.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
    const requested = stringValue(group.skillDefinitionId);
    const def = requested ? defs.find(row => row.id === requested)
      : defs.find(row => row.primary === true) ?? (defs.length === 1 ? defs[0] : undefined);
    const types = Array.isArray(def?.types) ? def.types : [];
    const hasReservation = Array.isArray(def?.statSets) && def.statSets.some(set => {
      const levels = record(set)?.levels;
      return Array.isArray(levels) && levels.some(row => record(record(row)?.reservations)?.spirit !== undefined);
    });
    if (!(gem?.gemType === 'spirit' && !types.length) && !hasReservation &&
        !types.some(type => ['Persistent', 'HasReservation', 'OngoingSkill'].includes(String(type)))) continue;
    const sets = Array.isArray(def?.statSets) ? def.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const set = resolveStatSet(sets, stringValue(group.statSetId), finite(group.skillPart));
    const level = finite(group.level);
    const row = Array.isArray(set?.levels) ? set.levels.map(record).find(entry => entry?.level === level) : undefined;
    const socketedQuality = finite(group.quality);
    const effectiveQuality = effectiveSkillQuality(socketedQuality ?? 0,
      supportedGemBonuses(group, gem, def, data).quality, build, data, activeWeaponSet);
    const lines = [...(Array.isArray(set?.staticLines) ? set.staticLines : []),
      ...(Array.isArray(row?.statLines) ? row.statLines : []),
      ...((socketedQuality === undefined || !Number.isSafeInteger(socketedQuality) || socketedQuality < 0 ||
        effectiveQuality > 0) && Array.isArray(set?.qualityLines) ? set.qualityLines : [])];
    const domains = new Set<Poe2IssueDomain>();
    let unknownScope = false;
    const component = def && set && row && socketedQuality !== undefined &&
      Number.isSafeInteger(socketedQuality) && socketedQuality >= 0
      ? persistentComponent(def, set, row, effectiveQuality) : undefined;
    for (const line of lines.map(record)) {
      const text = stringValue(line?.text) ?? '';
      const ids = Array.isArray(line?.sourceIds) ? line.sourceIds.join(' ') : '';
      // These stats describe a separate actor. A summon called a Spirit does
      // not modify the player's Spirit pool or the player's selected hit.
      if (component?.kind === 'population' && Array.isArray(line?.sourceIds) && line.sourceIds.length === 1) {
        const section = Array.isArray(set?.staticLines) && set.staticLines.includes(line) ? 'static'
          : Array.isArray(row?.statLines) && row.statLines.includes(line) ? 'level' : 'quality';
        const value = finite(record(line.valuesById)?.[ids]);
        if (componentStat(component, ids, section) ||
            (ids === 'dummy_stat_display_nothing' && value === 0) ||
            (component.actor === 'Raging Spirit' && section === 'static' &&
              ids === 'minion_skill_physical_damage_%_to_convert_to_fire' && value !== undefined &&
              value >= 0 && value <= 100)) continue;
      }
      const terms = text + ' ' + ids.replaceAll('_', ' ');
      // These source effects trigger secondary hits or apply Withered. They
      // do not change the reservation cost of the persistent skill itself.
      if (/^(?:display_herald_of_ice_behaviour|herald_of_thunder_storm_max_hits|skill_withering_presence_frequency_ms|herald_of_ash_overkill_threshold_%)$/.test(ids)) {
        domains.add('offence');
        continue;
      }
      if (/\b(?:damage|critical|accuracy|attack speed|cast speed)\b/i.test(terms)) domains.add('offence');
      if (/\bstrength\b/i.test(terms)) domains.add('strength');
      if (/\bdexterity\b/i.test(terms)) domains.add('dexterity');
      if (/\bintelligence\b/i.test(terms)) domains.add('intelligence');
      if (/\battributes?\b/i.test(terms)) {
        domains.add('strength'); domains.add('dexterity'); domains.add('intelligence');
      }
      if (/\blife\b/i.test(terms)) domains.add('life');
      if (/\bmana\b/i.test(terms)) domains.add('mana');
      if (/\bspirit\b/i.test(terms)) domains.add('spirit');
      if (/\barmou?r\b/i.test(terms)) domains.add('armour');
      if (/\bevasion\b/i.test(terms)) domains.add('evasion');
      if (/\benergy shield\b/i.test(terms)) domains.add('energyShield');
      if (/\bresistances?\b/i.test(terms)) domains.add('resistance');
      if (!/\b(?:damage|critical|accuracy|attack speed|cast speed|strength|dexterity|intelligence|attributes?|life|mana|spirit|armou?r|evasion|energy shield|resistances?)\b/i.test(terms) &&
          !/^(?:base_skill_effect_duration|active_skill_base_area_of_effect_radius|global_knockback)$/.test(ids))
        unknownScope = true;
    }
    const linkedSupports = Array.isArray(group.supports) && group.supports.some(supportId => {
      const meta = record(record(group.supportMetadata)?.[String(supportId)]);
      if (meta?.enabled === false) return false;
      const support = roots.find(root => root.id === supportId);
      const definitions = Array.isArray(support?.skillDefinitions)
        ? support.skillDefinitions.map(record).filter((entry): entry is JsonRecord => !!entry) : [];
      const definition = definitions.find(entry => entry.primary === true) ?? (definitions.length === 1 ? definitions[0] : undefined);
      const sets = Array.isArray(definition?.statSets) ? definition.statSets.map(record).filter((entry): entry is JsonRecord => !!entry) : [];
      const set = resolveStatSet(sets, stringValue(meta?.statSetId), undefined);
      const row = Array.isArray(set?.levels) ? set.levels.map(record).find(entry => entry?.level === meta?.level) : undefined;
      if (!set || !row || meta?.quality !== 0) return true;
      const lines = [...(Array.isArray(set.staticLines) ? set.staticLines : []),
        ...(Array.isArray(row.statLines) ? row.statLines : [])].map(record);
      // This support changes reservation, without changing maximum Life or player hit damage.
      return !lines.length || !lines.every(line => Array.isArray(line?.sourceIds) &&
        line.sourceIds.length === 1 && line.sourceIds[0] === 'skill_reserves_X_life_permyriad_per_spirit_instead_of_spirit' &&
        Number.isFinite(record(line.valuesById)?.['skill_reserves_X_life_permyriad_per_spirit_instead_of_spirit']));
    });
    if (domains.size || unknownScope || linkedSupports || !set || !row) {
      const effect = `Persistent skill ${stringValue(gem?.name) ?? stringValue(group.skillId) ?? index} has unresolved effects.`;
      addSource(sources, `persistent-effects:${stringValue(group.groupId) ?? index}`, 'skill', [], [],
        [{ effect, domains: unknownScope || linkedSupports || !set || !row ? [] : [...domains] }]);
    }
  }
  const selected = resolveSelectedSkillGroup(groups, activeWeaponSet);
  if (!selected) {
    if (groups.length) warnings.push('No skill group is selected for the active weapon set.');
    return undefined;
  }
  if (selected.enabled === false) {
    warnings.push('The selected skill group is disabled.');
    return undefined;
  }
  const id = stringValue(selected.skillId) ?? stringValue(selected.id) ?? '';
  const definitions = skillDefinitions(data, new Set([id, ...(Array.isArray(selected.supports)
    ? selected.supports.filter((value): value is string => typeof value === 'string') : [])]));
  const definition = definitions.get(id);
  const weapon = selectedWeaponItems(build, activeWeaponSet).find(([slot]) => slot === 'main-hand')?.[1] ??
    record(record(characterClasses(data).find(row => row.name === build.className)?.baseStats)?.unarmed);
  const characterStats = record(build.baseStats) ?? record(build.stats) ?? {};
  const unsupported: string[] = [];
  const gemDefinitions = Array.isArray(definition?.skillDefinitions)
    ? definition.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
  const requestedDefinition = stringValue(selected.skillDefinitionId);
  const selectedDefinition = requestedDefinition ? gemDefinitions.find(row => row.id === requestedDefinition)
    : gemDefinitions.find(row => row.primary === true) ?? (gemDefinitions.length === 1 ? gemDefinitions[0] : undefined);
  const supportBonuses = supportedGemBonuses(selected, roots.find(row => row.id === id), selectedDefinition, data);
  const gemBonus = equippedGemLevelBonus(build, activeWeaponSet, selectedDefinition,
    record(definition?.requirementWeights), definition, data);
  const treeGemBonus = passiveGemLevelBonus(build, data, activeWeaponSet, definition);
  let qualityModifiers: Poe2Modifier[] = [];
  if (definition) {
    const quality = finite(selected.quality);
    if (quality === undefined || !Number.isInteger(quality) || quality < 0) {
      unsupported.push('Selected skill quality is missing or invalid; quality effects are unresolved.');
    } else {
      const set = Array.isArray(selectedDefinition?.statSets)
        ? resolveStatSet(selectedDefinition.statSets.map(record).filter((row): row is JsonRecord => !!row),
          stringValue(selected.statSetId), finite(selected.skillPart))
        : undefined;
      const effective = effectiveSkillQuality(quality, supportBonuses.quality, build, data, activeWeaponSet);
      const additional = advancedQualitySet(build, data, activeWeaponSet)?.id === set?.id
        ? set?.alternateQualityLines : undefined;
      const activeHit = Array.isArray(selectedDefinition?.types) &&
        selectedDefinition.types.includes('Hit') && definition.gemType === 'active';
      if (set && typeof set.id === 'string' && activeHit) {
        const hit = resolveConditionalHits(id, set.id, effective, normalizeSupportCombatContext(context?.supportCombat),
          { static: set.staticLines, quality: set.qualityLines, 'alternate-quality': additional });
        if (hit.modifiers.length || hit.issues.length) addSource(sources, 'conditional-hit:' + id, 'skill',
          hit.modifiers, [], hit.issues.map(effect => ({ effect, domains: ['offence'] })));
      }
      const baseLevel = finite(selected.level);
      if (set && selectedDefinition && activeHit && baseLevel !== undefined &&
          treeGemBonus.known && gemBonus.known && Array.isArray(set.levels)) {
        const level = baseLevel + gemBonus.bonus + treeGemBonus.bonus + supportBonuses.level;
        const rows = set.levels.map(record).filter(row => row?.level === level);
        if (rows.length === 1 && rows[0]) timing.armourBreak = breakOnHit(selectedDefinition, set, rows[0], effective);
      }
      if (selectedDefinition?.id === 'tempest_bell' && set?.id === 'TempestBellShockwavePlayer') {
        const gains = Array.isArray(set.staticLines) ? set.staticLines.filter(line =>
          record(record(line)?.valuesById)?.['tempest_bell_physical_damage_%_as_elemental_per_ailment'] === 30) : [];
        const state = normalizeSupportCombatContext(context?.supportCombat);
        const extra: Poe2Modifier[] = [];
        const unresolved: Poe2UnsupportedIssue[] = [];
        for (const [type, active] of [['fire', state.bellFireAilment], ['cold', state.bellColdAilment],
          ['lightning', state.bellLightningAilment]] as const) {
          if (active === undefined || gains.length !== 1) unresolved.push({
            effect: 'Unverified ' + type + ' ailment bonus on the Bell.', domains: ['offence'],
          });
          else if (active) extra.push({ ...makeModifier('bell:ailment:' + type, 'damageGainAs', 'BASE', 30),
            skillId: id, gainAs: { from: 'physical', to: type } });
        }
        addSource(sources, 'bell:ailments', 'skill', extra, [], unresolved);
      }
      const bellQuality = selectedDefinition?.id === 'tempest_bell' &&
        (set?.id === 'TempestBellSlamPlayer' || set?.id === 'TempestBellShockwavePlayer') &&
        Array.isArray(set.qualityLines) && set.qualityLines.length === 1 &&
        record(record(set.qualityLines[0])?.valuesById)?.['tempest_bell_damage_+%_final_per_time_hit'] === 150;
      if (bellQuality && set?.id === 'TempestBellShockwavePlayer' && effective > 0) {
        const hits = normalizeSupportCombatContext(context?.supportCombat).bellHitsTaken;
        if (hits === undefined) addSource(sources, 'bell:quality', 'skill', [], [], [
          { effect: 'Shockwave quality requires the number of hits taken by this Bell.', domains: ['offence'] },
        ]);
        else addSource(sources, 'bell:quality', 'skill', [
          { ...makeModifier('bell:shockwave-per-hit', 'damage', 'MORE', Math.trunc(150 * effective / 1000) * hits), skillId: id },
        ], []);
      }
      const result = skillQualityModifiers(timing.armourBreak || bellQuality ? { ...set, qualityLines: [] } : set, effective, id,
        typeof selected.firstEnemyHit === 'boolean' ? selected.firstEnemyHit : undefined,
        otherAdditionalLines(additional), context?.supportCombat?.targetChilled, context?.supportCombat?.targetOnFullLife, activeHit);
      qualityModifiers = result.modifiers;
      if (!result.complete) unsupported.push('Selected skill quality effects are not normalized.');
      if (result.missingCondition) addSource(sources, `quality-condition:${id}`, 'skill', [], [],
        [{ effect: 'Selected skill quality requires a known target state.', domains: ['offence'] }]);
    }
  }
  if (qualityModifiers.length) addSource(sources, `quality:${id}`, 'skill', qualityModifiers, []);
  const singleWeapon = singleWeaponForProfile(selectedWeaponItems(build, activeWeaponSet), data);
  if (!gemBonus.known || !treeGemBonus.known) unsupported.push('Equipped or passive skill level modifiers or their skill applicability are unresolved.');
  const savedLevel = finite(selected.level);
  const selectedQuality = finite(selected.quality);
  const effectiveSelected = { ...selected,
    ...(savedLevel !== undefined && gemBonus.known && treeGemBonus.known
      ? { level: savedLevel + gemBonus.bonus + treeGemBonus.bonus + supportBonuses.level } : {}),
    ...(selectedQuality !== undefined
      ? { quality: effectiveSkillQuality(selectedQuality, supportBonuses.quality, build, data, activeWeaponSet) } : {}) };
  if ((definition?.gemType === 'active' || definition?.gemType === 'spirit') && gemBonus.known && treeGemBonus.known &&
      Array.isArray(selectedDefinition?.statSets) && Number.isSafeInteger(effectiveSelected.level) &&
      Number.isSafeInteger(effectiveSelected.quality)) {
    const set = resolveStatSet(selectedDefinition.statSets.map(record).filter((r): r is JsonRecord => !!r),
      stringValue(selected.statSetId), finite(selected.skillPart));
    const rows = Array.isArray(set?.levels) ? set.levels.map(record).filter(row => row?.level === effectiveSelected.level) : [];
    if (set && typeof set.id === 'string' && rows.length === 1 && rows[0] &&
        typeof selectedDefinition.id === 'string' && definition.selectable === true &&
        selectedQuality !== undefined && selectedQuality >= 0 && selectedQuality <= Number(definition.maxQuality)) {
      timing.selections.push({ gemId: id, definitionId: selectedDefinition.id, setId: set.id,
        level: Number(effectiveSelected.level), quality: Number(effectiveSelected.quality),
        additional: advancedQualityAllocated(build, data, activeWeaponSet) });
    }
    if (definition.gemType === 'active' && set && typeof set.id === 'string' && rows.length === 1 && rows[0]) {
      const terms = componentTiming(set, rows[0], Number(effectiveSelected.quality));
      const limits = actionLimits(set, rows[0]);
      if (limits.length) timing.limits = { id: set.id, level: Number(effectiveSelected.level), terms: limits };
      if (terms.length) timing.selected = { id: set.id, level: Number(effectiveSelected.level), terms };
      const source = windowSource(selectedDefinition, set, rows[0], Number(effectiveSelected.quality));
      if (source) timing.window = { id: set.id, level: Number(effectiveSelected.level),
        quality: Number(effectiveSelected.quality), source };
    }
  }
  const offHand = selectedWeaponItems(build, activeWeaponSet).find(([slot]) => slot === 'off-hand')?.[1];
  const dualHand = (item: JsonRecord | undefined) => {
    if (!item) return undefined;
    const baseId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id);
    const base = baseId ? lookupRows(data?.items, ['bases', 'items'], baseId) : undefined;
    const itemClass = stringValue(base?.itemClass) ?? stringValue(item.itemClass);
    return itemClass ? { itemClass, ...weaponProfile(item, data) } : undefined;
  };
  const mainProfile = singleWeapon === false ? dualHand(weapon) : undefined;
  const offProfile = singleWeapon === false ? dualHand(offHand) : undefined;
  const weaponCard = stringValue(record(definition?.card)?.weapons);
  const dualWeapons = mainProfile && offProfile && weaponCard ? {
    main: mainProfile, off: offProfile, requirements: weaponCard.split(',').map(value => value.trim()).filter(Boolean),
  } : undefined;
  // Contagion has no hit. Keep its exact selected row and requirements without
  // reporting the intentional absence of a hit range as a malformed skill.
  const pureDebuff = timing.window?.id === 'ContagionPlayer' && id === 'Metadata/Items/Gems/SkillGemContagion' &&
    selectedDefinition?.id === 'contagion' && selectedDefinition.manuallyCasted === true &&
    Array.isArray(selectedDefinition.types) && selectedDefinition.types.includes('DamageOverTime') &&
    !selectedDefinition.types.includes('Hit');
  let skill = pureDebuff ? undefined : skillInput(effectiveSelected, definition, weapon, characterStats, data, unsupported, singleWeapon, offHand, context, dualWeapons);
  if (id === 'Metadata/Items/Gems/SkillGemFlickerStrike' && advancedQualityAllocated(build, data, activeWeaponSet) &&
      (finite(effectiveSelected.quality) ?? 0) > 0 && skill?.mechanicProfile)
    skill = { ...skill, mechanicProfile: { ...skill.mechanicProfile, dpsReasons: [...skill.mechanicProfile.dpsReasons,
      'Flicker Strike full-life additional quality is verified for the opening hit only.'] } };
  if (skill?.dualWield?.mode === 'separate-hits' && selectedDefinition) {
    const set = Array.isArray(selectedDefinition.statSets) ? selectedDefinition.statSets.map(record)
      .find(row => row?.id === skill.mechanicProfile?.statSetId) : undefined;
    const level = Array.isArray(set?.levels) ? set.levels.map(record)
      .find(row => row?.level === skill.mechanicProfile?.level) : undefined;
    const more = set && level ? selectedDualWieldDamageMore(set, level) : undefined;
    if (more !== undefined) addSource(sources, `dual-wield:${id}`, 'skill', [{
      id: 'dual-wield-damage', stat: 'damage', kind: 'MORE', value: more, skillId: id,
    }], []);
  }
  if (skill?.mechanicProfile?.definitionId === 'projectile_arc' && selectedDefinition) {
    const set = Array.isArray(selectedDefinition.statSets)
      ? selectedDefinition.statSets.map(record).find(row => row?.id === skill.mechanicProfile?.statSetId) : undefined;
    const level = Array.isArray(set?.levels) ? set.levels.map(record).find(row => row?.level === skill.mechanicProfile?.level) : undefined;
    const more = set && level ? arcInfusionMoreDamage(set, level, selected.skillInfusion) : undefined;
    if (more !== undefined && more > 0) addSource(sources, `infusion:${id}`, 'skill', [{
      id: 'lightning-infusion', stat: 'damage', kind: 'MORE', value: more, skillId: id,
    }], []);
  }
  if (skill?.mechanicProfile?.definitionId === 'hexblast' && selectedDefinition) {
    const set = Array.isArray(selectedDefinition.statSets) ? selectedDefinition.statSets.map(record)
      .find(row => row?.id === skill.mechanicProfile?.statSetId) : undefined;
    const level = Array.isArray(set?.levels) ? set.levels.map(record)
      .find(row => row?.level === skill.mechanicProfile?.level) : undefined;
    const hit = set && level ? reviewedHexblastHit(selectedDefinition, set, level, {
      isolatedTarget: selected.hexblastIsolatedTarget === true, curseReappliedEachUse: selected.hexblastCurseReapplied === true,
      curseExpiredFraction: finite(selected.hexblastCurseExpiredFraction),
      quality: finite(effectiveSelected.quality),
    }) : undefined;
    if (hit && hit.moreDamageMultiplier !== 1) addSource(sources, `hexblast-curse:${id}`, 'skill', [{
      id: 'expired-curse', stat: 'damage', kind: 'MORE', value: (hit.moreDamageMultiplier - 1) * 100, skillId: id,
    }], []);
  }
  if (!definition && !record(selected.calculation)) unsupported.push(`Selected skill ${id || '(missing ID)'} is absent from the loaded skill snapshot.`);
  if (!pureDebuff && !skill && !unsupported.length) unsupported.push(`No normalized base damage and action time are available for ${stringValue(selected.name) ?? id}; offence is suppressed.`);
  const supportIds = Array.isArray(selected.supports)
    ? selected.supports.filter((support): support is string => typeof support === 'string')
    : [];
  const verifiedSupports = new Set<string>();
  const stateSupportDpsReasons = new Set<string>();
  let cooldownSupport = false;
  let fullLifeAlwaysHits = false;
  let postHitRageLoss = false;
  let projectileEventSupport = false;
  let projectileCountSupport = false;
  const activeGem = roots.find(row => row.id === id);
  const activeSkillDefinitions = Array.isArray(activeGem?.skillDefinitions)
    ? activeGem!.skillDefinitions.map(record).filter((row): row is JsonRecord => Boolean(row)) : [];
  const activeDefinition = requestedDefinition
    ? activeSkillDefinitions.find(row => row.id === requestedDefinition)
    : activeSkillDefinitions.find(row => row.primary === true) ??
      (activeSkillDefinitions.length === 1 ? activeSkillDefinitions[0] : undefined);
  const types = Array.isArray(activeDefinition?.types)
    ? activeDefinition!.types.filter((type): type is string => typeof type === 'string') : [];
  const combat = normalizeSupportCombatContext(context?.supportCombat);
  const selectedPlayerHit = skill?.mechanicProfile?.actor === 'player' &&
    skill.mechanicProfile.hitReasons.length === 0 && types.includes('Hit') &&
    !types.some(type => ['Minion', 'Totem', 'Trap', 'Mine', 'Proxy', 'Triggered', 'UsedByProxy'].includes(type))
    ? true : undefined;
  const corpseSupportIds = supportIds.filter(supportId => {
    if (record(record(selected.supportMetadata)?.[supportId])?.enabled === false) return false;
    const gem = roots.find(row => row.id === supportId);
    return Array.isArray(gem?.skillDefinitions) && gem.skillDefinitions.some(definition => {
      const sets = record(definition)?.statSets;
      return Array.isArray(sets) && sets.some(set => {
        const lines = record(set)?.staticLines;
        return Array.isArray(lines) && lines.some(line => isProfanityCorpseConsumption(record(line) ?? {}));
      });
    });
  });
  const corpseDependentGrant = types.some(type => /corpse/i.test(type)) ||
    (Array.isArray(activeDefinition?.statSets) && activeDefinition.statSets.some(set => {
      const statSet = record(set);
      const level = Array.isArray(statSet?.levels) ? statSet.levels.map(record)
        .find(row => row?.level === selected.level) : undefined;
      const lines = [...(Array.isArray(statSet?.staticLines) ? statSet.staticLines : []),
        ...(Array.isArray(level?.statLines) ? level.statLines : [])];
      return lines.some(line => /corpse/i.test(stringValue(record(line)?.text) ?? ''));
    }));
  const corpseScope = selectedPlayerHit && !corpseDependentGrant &&
    corpseSupportIds.length === 1;
  const countedSupport = (line: JsonRecord, id: string) =>
    resolvePoisonCountSupportDamage(line, id, combat.enemyPoisonStacks, selectedPlayerHit) ??
    resolveStationarySupportDamage(line, id, combat.stationaryMs, selectedPlayerHit);
  const distance = context?.enemyDistanceMeters ?? numberFrom(record(record(build.calculation)?.enemy), ['distanceMeters', 'distance']);
  const hitDelivery = activeDefinition && Array.isArray(activeDefinition.statSets) && activeDefinition.statSets.length === 1 &&
    types.includes('Hit') && !types.some(type => ['Travel','Minion','Totem','Proxy','DamageOverTime'].includes(type)) &&
    !(types.includes('Melee') && types.includes('Projectile'))
    ? types.includes('Melee') ? 'melee' as const : types.includes('Projectile') ? 'projectile' as const : 'other' as const
    : undefined;
  const resourceContext = { ...(combat.manaPercent !== undefined ? { currentMana: combat.manaPercent, maximumMana: 100 } : {}),
    ...(combat.stunBuildup !== undefined ? { stunBuildup: combat.stunBuildup } : {}) };
  const assaultContext = {
    ...(combat.projectileAttackHitRecently !== undefined ? { projectileAttackHitInPast4Seconds: combat.projectileAttackHitRecently } : {}),
    ...(combat.projectileAttackHitPast8s !== undefined ? { projectileAttackHitInPast8Seconds: combat.projectileAttackHitPast8s } : {}),
    ...(combat.meleeHitRecently !== undefined ? { meleeHitInPast4Seconds: combat.meleeHitRecently } : {}),
    ...(combat.meleeHitPast8s !== undefined ? { meleeHitInPast8Seconds: combat.meleeHitPast8s } : {}),
  };
  const resolvedGroupSupports = selectedGroupSupportIds(selected, activeGem, activeDefinition, data);
  // An unknown link can change the effective level, quality or type of the parent.
  if (!resolvedGroupSupports) timing.selections.length = 0;
  if (!resolvedGroupSupports && supportIds.some(supportId => record(record(selected.supportMetadata)?.[supportId])?.enabled !== false)) {
    unsupported.push('The selected support group has unresolved compatibility or source effects.');
  }
  for (const supportId of supportIds) {
    const otherSupportCount = activeGem && activeDefinition
      ? verifiedOtherSupportCount(selected, activeGem, activeDefinition, data, supportId) : undefined;
    const metadata = record(record(selected.supportMetadata)?.[supportId]);
    if (metadata?.enabled === false) continue;
    if (metadata?.verified === false) { unsupported.push(`Support ${supportId} compatibility is unverified; its effects are not calculated.`); continue; }
    if (!resolvedGroupSupports?.has(supportId)) continue;
    const support = definitions.get(supportId);
    if (!support) {
      unsupported.push(`Support ${supportId} is not present in the loaded gem snapshot.`);
      continue;
    }
    if (metadata?.level === undefined || !Number.isInteger(metadata.level) || Number(metadata.level) < 1) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} has no selected level; no level fallback was used.`);
      continue;
    }
    const supportQuality = finite(metadata.quality);
    if (supportQuality === undefined || !Number.isInteger(supportQuality) || supportQuality < 0) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} quality is missing or invalid.`);
    }
    const root = roots.find(row => row.id === supportId);
    const supportDef = (Array.isArray(root?.skillDefinitions) ? root!.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [])
      .find(row => record(row.supportRules) !== undefined) ??
      (Array.isArray(root?.skillDefinitions) ? record(root!.skillDefinitions[0]) : undefined);
    if (!root || !supportDef || !activeGem) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} eligibility is not source-resolved.`);
      continue;
    }
    const supportDefinitions = Array.isArray(root.skillDefinitions)
      ? root.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
    if (supportDefinitions.some(isDeferredSupportChildDefinition)) {
      stateSupportDpsReasons.add(`${stringValue(support.name) ?? supportId} grants a triggered or proxy child hit whose delivery is not part of the linked skill DPS.`);
    }
    if (isDeferredSupportChildDefinition(supportDef)) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} has only a triggered or proxy child definition; its child hit is deferred and is not applied to the linked skill.`);
      continue;
    }
    const supportSets = Array.isArray(supportDef?.statSets)
      ? supportDef!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const requestedSupportSet = stringValue(metadata.statSetId);
    const supportSet = requestedSupportSet ? supportSets.find(row => row.id === requestedSupportSet)
      : supportSets.length === 1 ? supportSets[0] : undefined;
    if (!supportSet) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} stat set is missing or ambiguous.`);
      continue;
    }
    const supportQualityResult = skillQualityModifiers(supportSet, supportQuality ?? 0, id);
    if (!supportQualityResult.complete) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} quality effects are not normalized.`);
    }
    const supportLevels = Array.isArray(supportSet?.levels)
      ? supportSet!.levels.map(record).filter((row): row is JsonRecord => !!row) : [];
    const supportLevel = supportLevels.find(row => row.level === metadata.level);
    if (!supportLevel) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} level ${metadata.level} is absent from its pinned stat set.`);
      continue;
    }
    if (timing.selections.length && typeof supportDef.id === 'string' && typeof supportSet.id === 'string' &&
        root.selectable === true && supportQuality !== undefined && Number.isSafeInteger(supportQuality) &&
        supportQuality >= 0 && supportQuality <= Number(root.maxQuality)) {
      timing.selections.push({ gemId: supportId, definitionId: supportDef.id, setId: supportSet.id,
        level: Number(metadata.level), quality: supportQuality, additional: false });
    }
    const staticLines = Array.isArray(supportSet?.staticLines) ? supportSet.staticLines : [];
    const levelLines = Array.isArray(supportLevel.statLines) ? supportLevel.statLines : [];
    const supportLines = [...staticLines, ...levelLines];
    const breakLines = supportLines.filter(line => breakSupport(record(line)) !== undefined);
    const breakMore = breakLines.length === 1 ? breakSupport(record(breakLines[0])) : undefined;
    const nextBreak = selectedPlayerHit && timing.armourBreak && breakMore !== undefined &&
      supportQualityResult.complete && supportQuality !== undefined && Number.isSafeInteger(supportQuality) && supportQuality >= 0
      ? withBreakSupport(timing.armourBreak, supportId, breakMore) : undefined;
    if (nextBreak) timing.armourBreak = nextBreak;
    if (supportLines.some(line => {
      const ids = record(line)?.sourceIds;
      return Array.isArray(ids) && ids.some(source => typeof source === 'string' &&
        ['support_chain_hit_damage_+%_final_after_chaining',
          'support_pierce_projectile_damage_+%_final_if_pierced_enemy',
          'support_pierce_damage_+%_final_per_pierced_target',
          'support_fork_forked_projectile_damage_+%_final'].includes(source));
    })) projectileEventSupport = true;
    const ballisticsConversion = supportLines.some(line => resolveBallisticsLine(record(line) ?? {}, 'review') === 'conversion');
    const ballisticsScope = ballisticsConversion && ballisticsDamage([], types, false, id) !== undefined;
    const bellComponent = activeDefinition?.id === 'tempest_bell' && skill?.kind === 'attack' &&
      (skill.mechanicProfile?.statSetId === 'TempestBellSlamPlayer' ||
       skill.mechanicProfile?.statSetId === 'TempestBellShockwavePlayer');
    const unboostedBell = (line: unknown) => bellComponent && combat.bellUnboosted === true &&
      supportId === 'Metadata/Items/Gem/SupportGemAncestralCallTwo' &&
      record(record(line)?.valuesById)?.ancestral_call_spirit_strike_interval_ms === 3000 &&
      JSON.stringify(record(line)?.sourceIds) === '["ancestral_call_spirit_strike_interval_ms"]' &&
      stringValue(record(line)?.text)?.replace(/\s+/g, ' ') === 'Supported Skills are Ancestrally Boosted once every 3 seconds';
    const scopedSupportResolved = (line: unknown) => bellComponent
      ? resolveSupportDamageEffect(record(line) ?? {}, 'review', types) !== undefined
      : !!activeDefinition && types.length > 0 &&
      Array.isArray(activeDefinition.statSets) && activeDefinition.statSets.length === 1 &&
      !types.some(type => ['Minion', 'Totem', 'Proxy', 'DamageOverTime'].includes(type)) &&
      !(types.includes('Melee') && types.includes('Projectile')) &&
      !types.some(type => ['Duration', 'Channel'].includes(type)) &&
      resolveSupportDamageEffect(record(line) ?? {}, 'review', types) !== undefined;
    const nonHitClauseResolved = (line: unknown) => !!activeDefinition &&
      Array.isArray(activeDefinition.statSets) && activeDefinition.statSets.length === 1 &&
      types.includes('Hit') && !types.some(type =>
        ['Minion', 'Totem', 'Proxy', 'DamageOverTime', 'Duration', 'Channel'].includes(type)) &&
      isReviewedSupportNonHitClause(record(line) ?? {}, types);
    const supportMods = supportLines.flatMap((lineValue, index) => {
      if (unboostedBell(lineValue)) {
        stateSupportDpsReasons.add('Unboosted Bell hit only. Ancestral Call II has a separate three-second interval.');
        return [];
      }
      if (nextBreak && lineValue === breakLines[0]) return [];
      const text = stringValue(record(lineValue)?.text);
      if (!text) return [];
      const bonusLine = record(lineValue) ?? {};
      const state = resolveConditionalSupportState(bonusLine, 'support:' + supportId + ':' + index, types, combat);
      if (state && selectedPlayerHit) {
        if (state.dpsReason) stateSupportDpsReasons.add(state.dpsReason);
        return state.modifiers.map(modifier => ({ ...modifier, skillId: id }));
      }
      const excise = resolveExciseLine(bonusLine, `support:${supportId}:${index}`);
      if (excise) {
        if (excise.kind === 'cooldown') { cooldownSupport = true; return []; }
        return excise.modifiers.map(modifier => ({ ...modifier, skillId: id }));
      }
      const constellation = resolveConstellationSupport(bonusLine, `support:${supportId}:${index}`, {
        playerHit: selectedPlayerHit, nonInstantCooldownSkill: types.includes('Cooldown') && !types.includes('Instant'),
        distinctCooldownSkillsInPast8Seconds: combat.distinctCooldownSkillsInPast8Seconds,
      });
      if (constellation) {
        if (constellation.kind !== 'hit') { cooldownSupport = true; return []; }
        return constellation.modifiers.map(modifier => ({ ...modifier, skillId: id }));
      }
      const fullLifeHit = resolveFullLifeSupportAlwaysHit(bonusLine, types, combat.targetOnFullLife);
      if (fullLifeHit !== undefined) {
        fullLifeAlwaysHits ||= fullLifeHit;
        return [];
      }
      if (resolveAdditionalProjectiles(bonusLine, types) !== undefined) {
        projectileCountSupport = true;
        return [];
      }
      if (isProfanityCorpseConsumption(bonusLine)) {
        if (!corpseScope) unsupported.push('Corpse consumption interaction for the selected skill is unresolved.');
        return [];
      }
      if (ballisticsScope) {
        const ballistics = resolveBallisticsLine(bonusLine, `support:${supportId}:${index}:ballistics-speed`);
        if (ballistics === 'conversion') return [];
        if (ballistics) return [{ ...ballistics, skillId: id }];
      }
      if (isPostHitRageLoss(bonusLine)) { postHitRageLoss = true; return []; }
      if (resolveConditionalSupportedGemLevelBonus(bonusLine, otherSupportCount) !== undefined ||
          resolveTypedSupportedGemLevel(bonusLine, types) !== undefined ||
          resolveSupportedCostEffect(bonusLine) !== undefined ||
          resolveConditionalSupportedCostEffect(bonusLine, { usedWhileEmpowered: context?.supportCombat?.empowered,
            usedManaFlaskInPast8Seconds: context?.supportCombat?.usedManaFlaskInPast8Seconds }) !== undefined ||
          resolveSupportedGemQualityBonus(bonusLine) !== undefined || isNonHitSupportEffect(bonusLine) ||
          nonHitClauseResolved(lineValue) || isRetaliateStunOnly(bonusLine)) return [];
      const counted = countedSupport(bonusLine, `support:${supportId}:${index}`);
      if (counted !== undefined) return counted.map(modifier => ({ ...modifier, skillId: id }));
      const scoped = resolveProjectileEventSupport(bonusLine, `support:${supportId}:${index}`, types, {
        priorChains: combat.priorChains, priorPierces: combat.priorPierces, forked: combat.projectileForked,
      }) ?? resolveAssaultSupportDamage(bonusLine, `support:${supportId}:${index}`, hitDelivery, assaultContext) ??
        (corpseScope ? resolveCorpseConditionalDamage(bonusLine, `support:${supportId}:${index}`, types, combat) : undefined) ??
        resolveConditionalSupportGain(bonusLine, `support:${supportId}:${index}`, types, combat) ??
        resolveResourceConditionalDamage(bonusLine, `support:${supportId}:${index}`, types, resourceContext) ??
        resolveAilmentCountDamage(bonusLine, `support:${supportId}:${index}`, types, {
          ...(combat.elementalAilmentCount !== undefined ? { enemyElementalAilmentCount: combat.elementalAilmentCount } : {}),
        }) ??
        resolveConditionalHitSupport(bonusLine, `support:${supportId}:${index}`, types, {
          ...resourceContext, ...(combat.enemyIsolated !== undefined ? { enemyIsolated: combat.enemyIsolated } : {}),
        }) ??
        resolveCloseCombat(bonusLine, `support:${supportId}:${index}`, types, distance);
      if (scoped !== undefined) return scoped.map(modifier => ({ ...modifier, skillId: id }));
      const extra = resolveExtraSupportDamage(bonusLine, `support:${supportId}:${index}`, types, combat);
      if (extra !== undefined) return extra.map(modifier => ({ ...modifier, skillId: id }));
      const delivery = resolveConditionalDeliveryDamage(bonusLine, `support:${supportId}:${index}`, types, combat) ??
        resolveBlindedSupportCritical(bonusLine, `support:${supportId}:${index}`, types, combat.enemyBlinded);
      if (delivery !== undefined) return delivery.map(modifier => ({ ...modifier, skillId: id }));
      const contextual = resolveConditionalSupportSpeedRule(bonusLine, `support:${supportId}:${index}`, combat) ??
        resolveCriticalSupportContext(bonusLine, `support:${supportId}:${index}`, combat);
      if (contextual !== undefined) return contextual.map(modifier => ({ ...modifier, skillId: id }));
      const newDamage = resolvePhase33SupportDamage(bonusLine, `support:${supportId}:${index}`, activeWeaponSet, types);
      if (newDamage !== undefined) return newDamage.map(modifier => ({ ...modifier, skillId: id }));
      const prohibition = resolveSupportCriticalProhibition(bonusLine, `support:${supportId}:${index}`);
      if (prohibition !== undefined) return prohibition.map(modifier => ({ ...modifier, skillId: id }));
      const gainEffect = resolveSupportGainEffect(bonusLine, `support:${supportId}:${index}`);
      if (gainEffect?.kind === 'gain') return [{ id: `support:${supportId}:gain:${index}`,
        stat: 'damageGainAs' as const, kind: 'BASE' as const, value: gainEffect.value,
        gainAs: { from: gainEffect.from, to: gainEffect.to }, skillId: id }];
      if (gainEffect?.kind === 'penetration' && gainEffect.type !== 'physical') return [{
        id: `support:${supportId}:penetration:${index}`,
        stat: `${gainEffect.type}Penetration` as const, kind: 'BASE' as const,
        value: gainEffect.value, skillId: id }];
      const scopedEffect = resolveSupportDamageEffect(record(lineValue) ?? {},
        `support:${supportId}:level:${metadata.level}:${index}`, types);
      if (scopedEffect !== undefined && scopedSupportResolved(lineValue)) {
        return scopedEffect.map(modifier => ({ ...modifier, skillId: id }));
      }
      if (scopedEffect !== undefined) {
        unsupported.push(`${stringValue(support.name) ?? supportId}: selected hit delivery for ${text} is unresolved.`);
        return [];
      }
      const ordinaryEffect = resolveSupportEffect(record(lineValue) ?? {},
        `support:${supportId}:level:${metadata.level}:${index}`, activeWeaponSet);
      if (ordinaryEffect !== undefined) return ordinaryEffect.map(modifier => ({ ...modifier, skillId: id }));
      // Only source-reviewed effects may contribute to the calculation.
      if (!reviewedSupportLine(lineValue)) {
        unsupported.push(`${stringValue(support.name) ?? supportId}: unresolved supported effect: ${text.replace(/\s+/g, ' ').trim()}`);
        return [];
      }
      const sourceId = (record(lineValue)?.sourceIds as string[])[0]!;
      if (reviewedSupportEffects[sourceId] === 'movement-only') return [];
      const effect = supportEffectText(text);
      // PoB2 distinguishes support compatibility from modifier flags. The
      // Heavy Swing support is link-compatible with Skewer, but its
      // ModFlag.Melee physical bonus does not affect the Travel hit; its
      // Attack speed penalty still applies to attacks.
      if (/\bMelee Physical Damage\b/i.test(effect) && types.includes('Travel')) return [];
      const parsed = parseSupportEffect(text, `support:${supportId}:level:${metadata.level}:${index}`, sourceId);
      if (!parsed.length) {
        unsupported.push(`${stringValue(support.name) ?? supportId}: unresolved supported effect: ${text.replace(/\s+/g, ' ').trim()}`);
        return [];
      }
      return parsed.map(modifier => ({ ...modifier, skillId: id }));
    });
    const reviewedForSelection = (line: unknown) => unboostedBell(line) || (!!nextBreak && line === breakLines[0]) || (selectedPlayerHit === true &&
        resolveConditionalSupportState(record(line) ?? {}, 'review', types, combat) !== undefined) || resolveExciseLine(record(line) ?? {}, 'review') !== undefined ||
      resolveConstellationSupport(record(line) ?? {}, 'review', { playerHit: selectedPlayerHit,
        nonInstantCooldownSkill: types.includes('Cooldown') && !types.includes('Instant'),
        distinctCooldownSkillsInPast8Seconds: combat.distinctCooldownSkillsInPast8Seconds }) !== undefined ||
      resolveFullLifeSupportAlwaysHit(record(line) ?? {}, types, combat.targetOnFullLife) !== undefined ||
      resolveConditionalSupportedGemLevelBonus(record(line) ?? {}, otherSupportCount) !== undefined ||
      resolveAdditionalProjectiles(record(line) ?? {}, types) !== undefined ||
      (Boolean(corpseScope) && (isProfanityCorpseConsumption(record(line) ?? {}) ||
        resolveCorpseConditionalDamage(record(line) ?? {}, 'review', types, combat) !== undefined)) ||
      (ballisticsScope && resolveBallisticsLine(record(line) ?? {}, 'review') !== undefined) ||
      resolveTypedSupportedGemLevel(record(line) ?? {}, types) !== undefined ||
      resolveSupportedCostEffect(record(line) ?? {}) !== undefined ||
      resolveConditionalSupportedCostEffect(record(line) ?? {}, { usedWhileEmpowered: context?.supportCombat?.empowered,
        usedManaFlaskInPast8Seconds: context?.supportCombat?.usedManaFlaskInPast8Seconds }) !== undefined ||
      resolveConditionalSupportSpeedRule(record(line) ?? {}, 'review', normalizeSupportCombatContext(context?.supportCombat)) !== undefined ||
      resolveExtraSupportDamage(record(line) ?? {}, 'review', types, normalizeSupportCombatContext(context?.supportCombat)) !== undefined ||
      resolveProjectileEventSupport(record(line) ?? {}, 'review', types, {
        priorChains: combat.priorChains, priorPierces: combat.priorPierces, forked: combat.projectileForked,
      }) !== undefined ||
      countedSupport(record(line) ?? {}, 'review') !== undefined ||
      resolveAssaultSupportDamage(record(line) ?? {}, 'review', hitDelivery, assaultContext) !== undefined ||
      resolveConditionalSupportGain(record(line) ?? {}, 'review', types, combat) !== undefined ||
      resolveResourceConditionalDamage(record(line) ?? {}, 'review', types, resourceContext) !== undefined ||
      resolveAilmentCountDamage(record(line) ?? {}, 'review', types, {
        ...(combat.elementalAilmentCount !== undefined ? { enemyElementalAilmentCount: combat.elementalAilmentCount } : {}),
      }) !== undefined ||
      resolveConditionalHitSupport(record(line) ?? {}, 'review', types, { ...resourceContext,
        ...(combat.enemyIsolated !== undefined ? { enemyIsolated: combat.enemyIsolated } : {}) }) !== undefined ||
      resolveCloseCombat(record(line) ?? {}, 'review', types, distance) !== undefined || isRetaliateStunOnly(record(line) ?? {}) ||
      resolveConditionalDeliveryDamage(record(line) ?? {}, 'review', types, normalizeSupportCombatContext(context?.supportCombat)) !== undefined ||
      resolveBlindedSupportCritical(record(line) ?? {}, 'review', types, normalizeSupportCombatContext(context?.supportCombat).enemyBlinded) !== undefined ||
      resolveCriticalSupportContext(record(line) ?? {}, 'review', normalizeSupportCombatContext(context?.supportCombat)) !== undefined ||
      resolvePhase33SupportDamage(record(line) ?? {}, 'review', activeWeaponSet, types) !== undefined ||
      resolveSupportCriticalProhibition(record(line) ?? {}, 'review') !== undefined ||
      resolveSupportedGemQualityBonus(record(line) ?? {}) !== undefined || isNonHitSupportEffect(record(line) ?? {}) ||
      nonHitClauseResolved(line) ||
      isPostHitRageLoss(record(line) ?? {}) || scopedSupportResolved(line) ||
      (() => { const effect = resolveSupportGainEffect(record(line) ?? {}, 'review');
        return effect !== undefined && (effect.kind === 'gain' || effect.type !== 'physical'); })() ||
      resolveSupportEffect(record(line) ?? {}, 'review', activeWeaponSet) !== undefined ||
      (resolveSupportDamageEffect(record(line) ?? {}, 'review', types) === undefined && reviewedSupportLine(line));
    if (supportLines.length > 0 && supportLines.every(reviewedForSelection)) verifiedSupports.add(supportId);
    supportMods.push(...supportQualityResult.modifiers.map(mod => ({ ...mod, skillId: id, id: `support:${supportId}:${mod.id}` })));
    if (supportMods.length) addSource(sources, `support:${supportId}`, 'skill', supportMods, []);
    else if (!supportLines.every(reviewedForSelection)) unsupported.push(`Support ${stringValue(support.name) ?? supportId} level ${metadata.level} has no normalized supported hit effect.`);
    if (Array.isArray(support.incompatibleSupportIds) && support.incompatibleSupportIds.includes(id)) {
      unsupported.push(`${stringValue(support.name) ?? supportId} is marked incompatible with ${stringValue(selected.name) ?? id}.`);
    }
  }
  // These errors arise only from the hit/activation resolver. Reservation
  // resolves its own selected stat set and cost independently below.
  const hitOnly = (effect: string) => /^Selected level \d+ has no normalized hit damage range\.$/.test(effect) ||
    /^Selected (?:main|off)-hand weapon-profile:/.test(effect) ||
    /^Selected (?:attack has no resolved weapon attack time|spell has no pinned cast time)\.$/.test(effect);
  const hitIssues: Poe2UnsupportedIssue[] = unsupported.filter(hitOnly)
    .map(effect => ({ effect, domains: ['offence'] }));
  addSource(sources, `skill:${id || 'selected'}`, 'skill', [], unsupported.filter(effect => !hitOnly(effect)), hitIssues);
  const enabledSupportIds = supportIds.filter(supportId => record(record(selected.supportMetadata)?.[supportId])?.enabled !== false);
  const supportMechanicsVerified = new Set(enabledSupportIds).size === enabledSupportIds.length &&
    enabledSupportIds.every(id => verifiedSupports.has(id));
  let attackSequenceSharesActivation = false;
  let attackSequence: NonNullable<Poe2CalculationInput['skill']>['attackSequence'];
  if (skill?.mechanicProfile && selectedDefinition && singleWeapon === true) {
    const rollingParts = rollingSlamSequence(selectedDefinition, skill.mechanicProfile.level,
      context?.supportCombat?.bothRollingSlamImpacts, context?.supportCombat?.rollingSlamSecondHeavyStunned, singleWeapon);
    const delayedArrowParts = reviewedDelayedArrowSequence(selectedDefinition, skill.mechanicProfile.level,
      context?.supportCombat?.bothDelayedArrowHits, context?.noOtherTargets, context?.supportCombat?.targetShocked, singleWeapon);
    const parts = rollingParts ?? delayedArrowParts ?? reviewedStrikeSequence(selectedDefinition, skill.mechanicProfile.level,
      context?.supportCombat?.completeStrikeCombo, singleWeapon);
    attackSequenceSharesActivation = !!(rollingParts || delayedArrowParts);
    if (parts && skill.kind === 'attack') {
      const statSets = Array.isArray(selectedDefinition.statSets) ? selectedDefinition.statSets.map(record) : [];
      const activeSet = statSets.find(set => set?.id === skill.mechanicProfile?.statSetId);
      const sharedQuality = parts.every(part => {
        const set = statSets.find(set => set?.id === part.setId);
        return JSON.stringify(set?.qualityLines) === JSON.stringify(activeSet?.qualityLines) &&
          (!advancedQualityAllocated(build, data, activeWeaponSet) ||
            JSON.stringify(set?.alternateQualityLines) === JSON.stringify(activeSet?.alternateQualityLines));
      });
      if (!sharedQuality) unsupported.push('Combo step quality effects differ and require separate source interpretation.');
      const steps = parts.map(part => {
        const step = skillInput({ ...effectiveSelected, statSetId: part.setId,
          skillPart: statSets.findIndex(set => set?.id === part.setId) + 1 }, definition, weapon,
          characterStats, data, unsupported, singleWeapon, offHand, context, dualWeapons);
        if (!step?.baseTime || step.damageEffectiveness === undefined ||
            step.mechanicProfile?.hitReasons.length) return undefined;
        return { statSetId: part.setId, uses: part.uses, hitsPerUse: part.hits, baseTime: step.baseTime,
          ...(step.baseSpeedModifier !== undefined ? { baseSpeedModifier: step.baseSpeedModifier } : {}),
          damageEffectiveness: step.damageEffectiveness,
          ...(step.intrinsicPhysicalConversion !== undefined
            ? { intrinsicPhysicalConversion: step.intrinsicPhysicalConversion } : {}),
          ...('damageMore' in part ? { damageMore: part.damageMore as number } : {}) };
      });
      if (sharedQuality && steps.every(step => step !== undefined)) attackSequence = steps;
      else unsupported.push('Complete strike combo has unresolved damage or timing for one or more steps.');
    }
  }
  return skill ? { ...skill, ...(attackSequence ? { attackSequence, attackSequenceSharesActivation } : {}), groupSourceId: `skill-group:${stringValue(selected.groupId) ?? groups.indexOf(selected)}`, ...((stateSupportDpsReasons.size || cooldownSupport || fullLifeAlwaysHits || postHitRageLoss || projectileEventSupport || projectileCountSupport) && skill.mechanicProfile ? { mechanicProfile: {
    ...skill.mechanicProfile, ...(fullLifeAlwaysHits ? { alwaysHits: true } : {}), dpsReasons: [...skill.mechanicProfile.dpsReasons,
      ...stateSupportDpsReasons,
      ...(cooldownSupport ? ['Supported cooldown and cooldown recovery require verified sustainable activation timing.'] : []),
      ...(postHitRageLoss ? ['Rage loss on critical hits requires a verified sustained resource model.'] : []),
      ...(projectileEventSupport ? ['Projectile chaining, piercing or forking requires a verified hit sequence for whole-skill DPS.'] : []),
      ...(projectileCountSupport ? ['Additional projectiles require a verified hit sequence for whole-skill DPS.'] : [])],
  } } : {}), supportMechanicsVerified,
    ...(supportMechanicsVerified ? { verifiedSupportIds: enabledSupportIds } : {}) } : skill;
}

export function reservationGroupsForBuild(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
  activeWeaponSet: number,
): Poe2ReservationGroupInput[] {
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills.map(record).filter((row): row is JsonRecord => !!row) : [];
  const gems = dataRows(data?.skills, ['gems']);
  const knownTypes = Array.isArray(record(data?.skills)?.skillTypes)
    ? (record(data?.skills)!.skillTypes as unknown[]).filter((type): type is string => typeof type === 'string') : [];
  return groups.map((group, index) => ({ group, index }))
    .filter(({ group }) => skillGroupApplies(group, activeWeaponSet, data?.skills))
    .map(({ group, index }) => {
    const skillId = stringValue(group.skillId) ?? stringValue(group.id) ?? '';
    const { gem, definition: primary } = resolveSkillGroupDefinition(group, data?.skills);
    const isPersistent = skillGroupPersistent(group, data?.skills);
    if (!isPersistent) return {
      sourceId: `skill-group:${stringValue(group.groupId) ?? index}`,
      skillId: skillId || `unknown:${index}`, level: Math.max(1, Math.trunc(finite(group.level) ?? 1)),
      weaponSet: skillGroupWeaponSet(group), enabled: group.enabled !== false, persistent: false,
    };
    const savedLevel = finite(group.level);
    const gemBonus = equippedGemLevelBonus(build, activeWeaponSet, primary, record(gem?.requirementWeights), gem, data);
    const treeGemBonus = passiveGemLevelBonus(build, data, activeWeaponSet, gem);
    const supportBonuses = supportedGemBonuses(group, gem, primary, data);
    const level = savedLevel === undefined || !gemBonus.known || !treeGemBonus.known ? undefined :
      savedLevel + gemBonus.bonus + treeGemBonus.bonus + supportBonuses.level;
    const validLevel = level !== undefined && Number.isInteger(level) && level >= 1 ? level : 1;
    const unresolved: string[] = [];
    if (!gem || !primary) unresolved.push(`Gem ${skillId || '(missing ID)'} is absent from the pinned skill data.`);
    if (level === undefined || !Number.isInteger(level) || level < 1) unresolved.push('Selected persistent skill level is missing or invalid.');
    const statSets = Array.isArray(primary?.statSets) ? primary!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const part = finite(group.skillPart);
    const setId = stringValue(group.statSetId);
    const selectedSet = setId ? statSets.find(row => row.id === setId)
      : part !== undefined && Number.isInteger(part) && part >= 1 ? statSets[part - 1]
        : statSets.length === 1 ? statSets[0] : undefined;
    if (!selectedSet || (setId && part !== undefined && statSets[part - 1] !== selectedSet)) {
      unresolved.push('Selected persistent skill stat set or part is missing, ambiguous, or inconsistent.');
    }
    const quality = finite(group.quality);
    const effectiveQuality = effectiveSkillQuality(quality ?? 0, supportBonuses.quality, build, data, activeWeaponSet);
    const levelRows = Array.isArray(selectedSet?.levels)
      ? selectedSet.levels.map(record).filter((row): row is JsonRecord => !!row) : [];
    const exactRows = levelRows.filter(row => row.level === level);
    const additionalEnabled = advancedQualityAllocated(build, data, activeWeaponSet) && gem?.selectable !== false;
    const component = primary && selectedSet && exactRows.length === 1 && quality !== undefined &&
      Number.isSafeInteger(quality) && quality >= 0 && !unresolved.length
      ? persistentComponent(primary, selectedSet, exactRows[0]!, effectiveQuality, additionalEnabled) : undefined;
    const qualityLines = Array.isArray(selectedSet?.qualityLines) ? selectedSet.qualityLines.map(record) : [];
    const reservationQualityKnown = !!selectedSet && Array.isArray(selectedSet.qualityLines) && qualityLines.every(line =>
      !!line && (resolveQualityReservationEfficiency(line, effectiveQuality) !== undefined ||
        (Array.isArray(line.sourceIds) && line.sourceIds.length === 1 && line.sourceIds[0] === 'dummy_stat_display_nothing' &&
          record(line.valuesById)?.dummy_stat_display_nothing === 0) ||
        (component && Array.isArray(line.sourceIds) && line.sourceIds.length === 1 &&
          componentStat(component, line.sourceIds[0], 'quality')) ||
        qualityOutsideHitAndReservation({ qualityLines: [line] })));
    const additionalQuality = additionalEnabled
      ? resolveAdditionalReservationQuality(selectedSet?.alternateQualityLines, effectiveQuality) : undefined;
    if (additionalQuality?.unresolved) unresolved.push('Additional gem quality reservation effects are unresolved.');
    let reservationEfficiency = qualityLines.reduce((sum, line) =>
      sum + (line ? resolveQualityReservationEfficiency(line, effectiveQuality) ?? 0 : 0), 0);
    reservationEfficiency += additionalQuality?.efficiency ?? 0;
    if (quality === undefined || !Number.isInteger(quality) || quality < 0 ||
        (effectiveQuality > 0 && !reservationQualityKnown)) {
      unresolved.push('Persistent skill quality is missing, invalid, or not normalized.');
    }
    const socketKind = socketedSkillKind(skillId);
    const levelRow = exactRows.length === 1 && (socketKind || record(exactRows[0]?.reservations)?.spirit !== undefined)
      ? exactRows[0] : undefined;
    const skillReservationLines = [
      ...(Array.isArray(selectedSet?.staticLines) ? selectedSet.staticLines : []),
      ...(Array.isArray(levelRow?.statLines) ? levelRow.statLines : []),
    ];
    const socketReservation = levelRow && socketedSpiritReservation(skillId, group.socketedSkillIds,
      skillReservationLines, gems as unknown as SkillGem[]);
    const baseSpirit = socketReservation?.cost ?? finite(record(levelRow?.reservations)?.spirit);
    if (baseSpirit === undefined) unresolved.push(`Level ${validLevel} Spirit reservation is unavailable in the selected gem stat set or its socket relationships are unknown.`);
    const multipleReservation = Array.isArray(primary?.types) && primary.types.includes('MultipleReservation');
    const minionLines = skillReservationLines.map(record).filter((row): row is JsonRecord => !!row).map(line => ({
      sourceIds: Array.isArray(line.sourceIds) ? line.sourceIds.filter((id): id is string => typeof id === 'string') : [],
      valuesById: record(line.valuesById) as Record<string, number> | undefined,
    }));
    const minionCount = multipleReservation ? resolvePoe2ChargeableMinionCount(finite(group.activeMinionCount), minionLines) : undefined;
    if (minionCount?.reason) unresolved.push(minionCount.reason);
    // Captured minion data overrides the gem's placeholder reservation in PoB2.
    if (skillId === 'Metadata/Items/Gems/SkillGemSummonSpectre' ||
        skillId === 'Metadata/Items/Gems/SkillGemSummonBeast') {
      unresolved.push('A verified selected companion or spectre reservation identity is required.');
    }
    const skillEffects = resolvePoe2SpiritSupportLines(skillReservationLines.map(record)
      .filter((line): line is JsonRecord => !!line).map(line => ({
        sourceIds: Array.isArray(line.sourceIds) ? line.sourceIds.filter((id): id is string => typeof id === 'string') : [],
        valuesById: record(line.valuesById) as Record<string, number> | undefined,
      })));
    reservationEfficiency += skillEffects.reservationEfficiency ?? 0;
    unresolved.push(...(skillEffects.unresolved ?? []));
    for (const line of skillReservationLines) {
      const text = stringValue(record(line)?.text) ?? '';
      const ids = record(line)?.sourceIds;
      if (component?.kind === 'population' && Array.isArray(ids) && ids.length === 1 &&
          componentStat(component, ids[0], Array.isArray(selectedSet?.staticLines) &&
            selectedSet.staticLines.includes(line) ? 'static' : 'level')) continue;
      if (multipleReservation && minionCount?.count !== null && minionCount?.count !== undefined &&
          Array.isArray(ids) && ids.length === 1 && ids[0] === 'first_X_minions_have_0_base_spirit_reservation') continue;
      if (socketReservation && Array.isArray(ids) && ids.length === 1 && ids[0] === socketReservation.sourceId) continue;
      // This source stat drains trigger energy while not channelling and on
      // deactivation. It does not change the Spirit reserved while active.
      const energyDrain = 'cast_while_channelling_lose_X_energy_per_second_while_not_channelling';
      if (primary?.id === 'cast_while_channelling' && Array.isArray(ids) && ids.length === 1 &&
          ids[0] === energyDrain && Number.isFinite(record(record(line)?.valuesById)?.[energyDrain])) continue;
      if (Array.isArray(ids) && ids.length && ids.every(id =>
        id === 'base_reservation_efficiency_+%' || id === 'base_spirit_reservation_efficiency_+%')) continue;
      if (/spirit|reserv(?:e|es|ation)/i.test(text)) {
        unresolved.push(`Unresolved skill reservation effect: ${text}`);
      }
    }
    const supportRows = Array.isArray(group.supports) ? group.supports.filter((value): value is string => typeof value === 'string') : [];
    const metadata = record(group.supportMetadata) ?? {};
    const enabledSupportRows = supportRows.filter(id => record(metadata[id])?.enabled !== false);
    if (new Set(enabledSupportRows).size !== enabledSupportRows.length) {
      unresolved.push('Duplicate enabled support identities make reservation effects ambiguous.');
    }
    if (enabledSupportRows.some(id => {
      const support = gems.find(row => row.id === id);
      return Array.isArray(support?.incompatibleSupportIds) &&
        support.incompatibleSupportIds.some(other => typeof other === 'string' && enabledSupportRows.includes(other));
    })) unresolved.push('Incompatible enabled supports make reservation effects ambiguous.');
    const supports = supportRows.flatMap(supportId => {
      const meta = record(metadata[supportId]);
      if (meta?.enabled === false) return [];
      const supportGem = gems.find(row => row.id === supportId);
      const supportDefinitions = Array.isArray(supportGem?.skillDefinitions)
        ? supportGem!.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
      const supportDefinition = supportDefinitions.find(row => record(row.supportRules)) ?? supportDefinitions[0];
      const supportLevel = finite(meta?.level);
      const supportIssues: string[] = [];
      const quality = finite(meta?.quality);
      if (quality === undefined || !Number.isInteger(quality) || quality < 0) {
        supportIssues.push('Support quality is missing, invalid, or not normalized.');
      }
      if (!supportGem || !supportDefinition) supportIssues.push('Support source data is unavailable.');
      if (supportLevel === undefined || !Number.isInteger(supportLevel) || supportLevel < 1) {
        supportIssues.push('Support level is unspecified.');
      }
      if (supportGem && gem) {
        const compatibility = supportCompatibility(gem as unknown as SkillGem, supportGem as unknown as SkillGem, knownTypes, stringValue(primary?.id));
        if (compatibility.state !== 'eligible') supportIssues.push(compatibility.message);
      }
      const supportStatSets = Array.isArray(supportDefinition?.statSets)
        ? supportDefinition!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
      const requestedSupportSet = stringValue(meta?.statSetId);
      const supportStatSet = requestedSupportSet ? supportStatSets.find(row => row.id === requestedSupportSet)
        : supportStatSets.length === 1 ? supportStatSets[0] : undefined;
      const supportQualityLines = Array.isArray(supportStatSet?.qualityLines)
        ? supportStatSet.qualityLines.map(record).filter((line): line is JsonRecord => !!line) : [];
      const supportQualityEfficiency = supportQualityLines.reduce((sum, line) =>
        sum + (resolveQualityReservationEfficiency(line, quality ?? 0) ?? 0), 0);
      if (quality !== undefined && quality > 0 && !qualityOutsideHitAndReservation(supportStatSet) &&
          !supportQualityLines.every(line => resolveQualityReservationEfficiency(line, quality) !== undefined ||
            qualityOutsideHitAndReservation({ qualityLines: [line] }))) {
        supportIssues.push('Support quality reservation effects are not normalized.');
      }
      if (!supportStatSet) supportIssues.push('Support stat set is missing or ambiguous.');
      const supportLevelRow = Array.isArray(supportStatSet?.levels)
        ? supportStatSet!.levels.map(record).find(row => row?.level === supportLevel) : undefined;
      if (supportLevel !== undefined && !supportLevelRow) supportIssues.push(`Level ${supportLevel} data is unavailable.`);
      const reservationLines = [
        ...(Array.isArray(supportStatSet?.staticLines) ? supportStatSet.staticLines : []),
        ...(Array.isArray(supportLevelRow?.statLines) ? supportLevelRow.statLines : []),
      ];
      const effects = resolvePoe2SpiritSupportLines(reservationLines.map(record)
        .filter((line): line is JsonRecord => !!line).map(line => ({
          sourceIds: Array.isArray(line.sourceIds) ? line.sourceIds.filter((id): id is string => typeof id === 'string') : [],
          valuesById: record(line.valuesById) as Record<string, number> | undefined,
        })));
      supportIssues.push(...(effects.unresolved ?? []));
      const recognized = new Set(['skill_reserves_X_life_permyriad_per_spirit_instead_of_spirit',
        'base_reservation_efficiency_+%', 'base_spirit_reservation_efficiency_+%']);
      for (const lineValue of reservationLines) {
        const line = record(lineValue);
        const text = stringValue(line?.text) ?? '';
        const ids = Array.isArray(line?.sourceIds) ? line.sourceIds : [];
        if (ids.length && ids.every(id => typeof id === 'string' && recognized.has(id))) continue;
        if (/reserv(?:e|es|ation).*\b(?:life|mana)\b|\b(?:life|mana)\b.*reserv/i.test(text.replace(/\\n|\n/g, ' '))) {
          supportIssues.push(`Unresolved resource reservation effect: ${text}`);
          continue;
        }
        if (/spirit|reserv(?:e|es|ation)/i.test(text)) supportIssues.push(`Unresolved reservation effect: ${text}`);
      }
      const addedSpirit = effects.addedSpirit;
      const multiplier = effects.multiplier;
      return [{ id: supportId, ...(supportLevel !== undefined ? { level: supportLevel } : {}),
        reservationEfficiency: (effects.reservationEfficiency ?? 0) + supportQualityEfficiency,
        ...(effects.spiritReservationEfficiency !== undefined ? { spiritReservationEfficiency: effects.spiritReservationEfficiency } : {}),
        ...(addedSpirit !== undefined ? { addedSpirit } : {}),
        ...(effects.lifePercentPerSpirit !== undefined ? { lifePercentPerSpirit: effects.lifePercentPerSpirit } : {}),
        ...(multiplier !== undefined ? { multiplier } : {}), ...(supportIssues.length ? { unresolved: supportIssues } : {}) }];
    });
    return {
      sourceId: `skill-group:${stringValue(group.groupId) ?? index}`,
      skillId: skillId || `unknown:${index}`,
      ...(stringValue(group.name) ? { name: stringValue(group.name) } : {}),
      level: validLevel,
      ...(stringValue(selectedSet?.id) ? { statSetId: stringValue(selectedSet?.id) } : {}),
      ...(part !== undefined ? { partId: String(part) } : {}),
      weaponSet: skillGroupWeaponSet(group),
      enabled: group.enabled !== false,
      persistent: true,
      ...(component ? { component } : {}),
      ...(Array.isArray(primary?.types) ? { skillTypes: primary.types.filter((type): type is string => typeof type === 'string') } : {}),
      ...(baseSpirit !== undefined ? { baseSpirit } : {}),
      ...(minionCount?.count != null ? { chargeableMinionCount: minionCount.count } : {}),
      ...(reservationEfficiency ? { reservationEfficiency } : {}),
      ...(skillEffects.spiritReservationEfficiency !== undefined || additionalQuality?.spiritEfficiency ? {
        spiritReservationEfficiency: (skillEffects.spiritReservationEfficiency ?? 0) + (additionalQuality?.spiritEfficiency ?? 0) } : {}),
      ...(supports.length ? { supports } : {}),
      ...(unresolved.length ? { unresolved } : {}),
    };
  });
}

function selectedBowContext(build: Poe2CalculationBuild, data: Poe2CalculationData | undefined, weaponSet: number):
  SelectedSkillContext | undefined {
  const selected = resolveSelectedSkillGroup(build.poe2Skills, weaponSet);
  const id = stringValue(selected?.skillId) ?? stringValue(selected?.id);
  if (!id) return undefined;
  const gem = dataRows(data?.skills, ['gems']).find(row => row.id === id);
  const definitions = Array.isArray(gem?.skillDefinitions)
    ? gem.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
  const requested = stringValue(selected?.skillDefinitionId);
  const definition = requested ? definitions.find(row => row.id === requested)
    : definitions.find(row => row.primary === true) ?? (definitions.length === 1 ? definitions[0] : undefined);
  const types = Array.isArray(definition?.types) ? definition.types : [];
  if (!types.includes('Attack') && !types.includes('Spell')) return undefined;
  const stringTypes = types.filter((type): type is string => typeof type === 'string');
  const sets = Array.isArray(definition?.statSets) ? definition.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
  const selectedSet = resolveStatSet(sets, stringValue(selected?.statSetId), finite(selected?.skillPart));
  const level = finite(selected?.level);
  const levelRow = Array.isArray(selectedSet?.levels)
    ? selectedSet.levels.map(record).find(row => row?.level === level) : undefined;
  const sourceIds = [...(Array.isArray(selectedSet?.staticLines) ? selectedSet.staticLines : []),
    ...(Array.isArray(levelRow?.statLines) ? levelRow.statLines : [])]
    .flatMap(line => Array.isArray(record(line)?.sourceIds)
      ? (record(line)!.sourceIds as unknown[]).filter((id): id is string => typeof id === 'string') : []);
  // A mixed delivery may contain both a projectile/melee hit and an area
  // component. Its damage flag cannot be inferred from the gem tag alone.
  const mixed = types.some(type => ['Area', 'Duration', 'Travel', 'Minion', 'Totem', 'DamageOverTime', 'Channel'].includes(String(type)));
  const singleStatSet = !Array.isArray(definition?.statSets) || definition.statSets.length === 1;
  const mainHand = selectedWeaponItems(build, weaponSet).find(([slot]) => slot === 'main-hand')?.[1];
  const baseId = stringValue(mainHand?.baseId) ?? stringValue(mainHand?.itemId) ?? stringValue(mainHand?.id) ?? '';
  const base = lookupRows(data?.items, ['bases'], baseId);
  const tags = Array.isArray(base?.tags) ? base.tags : [];
  const weaponHands = types.includes('Attack') && !types.includes('Unarmed')
    ? tags.includes('onehand') ? 1 : tags.includes('twohand') ? 2 : undefined
    : undefined;
  const weaponClass = weaponHands
    ? ['flail', 'bow', 'spear', 'sword', 'dagger', 'crossbow', 'axe', 'mace', 'claw', 'warstaff', 'staff', 'wand'].find(name => tags.includes(name))
    : undefined;
  const singleStrike = isSingleMeleeStrike(stringTypes, sourceIds, true) ||
    isDefaultMeleeStrike(id, stringTypes, sourceIds, true);
  const spellArea = singleStatSet && types.includes('Spell') &&
    !types.some(type => ['Projectile', 'Duration', 'Travel', 'Minion', 'Totem', 'Channel', 'DamageOverTime'].includes(String(type)))
    ? types.includes('Area') : undefined;
  const meleeWeapon = typeof base?.itemClass === 'string'
    ? /^(?:One Hand|Two Hand) (?:Sword|Axe|Mace)$|^(?:Spear|Dagger|Claw|Warstaff|Flail|Staff)$/.test(base.itemClass)
    : undefined;
  const martialWeapon = Array.isArray(base?.tags) ? tags.includes('weapon')
    : !mainHand ? false : undefined;
  const offHand = selectedWeaponItems(build, weaponSet).find(([slot]) => slot === 'off-hand')?.[1];
  const offId = stringValue(offHand?.baseId) ?? stringValue(offHand?.itemId) ?? stringValue(offHand?.id);
  const offBase = offId ? lookupRows(data?.items, ['bases', 'items'], offId) : undefined;
  const offClass = stringValue(offBase?.itemClass) ?? stringValue(offHand?.itemClass);
  const holdingShield = !offHand ? false : offClass
    ? ['Shield', 'TowerShield', 'CrestShield', 'Targe', 'Buckler'].includes(offClass) : undefined;
  const offSingle = singleWeaponForProfile(selectedWeaponItems(build, weaponSet), data);
  const dualWielding = !mainHand || !offHand ? false : offSingle === true ? false
    : offSingle === false && tags.includes('onehand') && Array.isArray(offBase?.tags) && offBase.tags.includes('onehand')
      ? true : undefined;
  // Placement shares the gem tags, but only these two components deal melee area hits.
  const bellHit = types.includes('Attack') && types.includes('Melee') &&
    (selectedSet?.id === 'TempestBellSlamPlayer' || selectedSet?.id === 'TempestBellShockwavePlayer');
  const attackArea = bellHit ? true : !singleStatSet ? undefined : !types.includes('Attack') || !types.includes('Area') ? false
    : types.some(type => ['Melee', 'Projectile', 'Travel', 'Duration', 'Minion', 'Totem', 'Channel', 'DamageOverTime'].includes(String(type)))
      ? undefined : true;
  const enabledSupports = Array.isArray(selected?.supports) ? selected.supports.filter(supportId =>
    typeof supportId === 'string' && record(record(selected?.supportMetadata)?.[supportId])?.enabled !== false) : [];
  const triggeredSpell = !types.includes('Spell') ? false : types.includes('Triggered') ? true
    : enabledSupports.length ? undefined : false;
  return { id, kind: types.includes('Attack') ? 'attack' : 'spell', bow: types.includes('Bow'),
    skillTypes: types.filter((type): type is string => typeof type === 'string'),
    herald: types.includes('Herald'), channel: types.includes('Channel'),
    ...(triggeredSpell !== undefined ? { triggeredSpell } : {}),
    ...(attackArea !== undefined ? { attackArea } : {}),
    ...(spellArea !== undefined ? { spellArea } : {}),
    ...(weaponHands ? { weaponHands } : {}),
    ...(weaponClass ? { weaponClass } : {}),
    ...(meleeWeapon !== undefined ? { meleeWeapon } : {}),
    ...(martialWeapon !== undefined ? { martialWeapon } : {}),
    ...(holdingShield !== undefined ? { holdingShield } : {}),
    ...(dualWielding !== undefined ? { dualWielding } : {}),
    melee: bellHit ? true : !singleStatSet ? undefined : types.includes('Melee') ? singleStrike || (!mixed && !types.includes('Projectile')) ? true : undefined : false,
    projectile: bellHit ? false : !singleStatSet ? undefined : types.includes('Projectile') ? mixed || types.includes('Melee') ? undefined : true : false };
}

/** Build a calculation input from the game-scoped UI state and pinned PoE2 data snapshots. */
export function adaptPoe2Build(
  rawBuild: Record<string, unknown>,
  data?: Poe2CalculationData,
  incomingHit?: { damage: Partial<Record<Poe2DamageType, number>> },
  context?: Phase33EvaluationContext,
): Poe2CalculationInput {
  const build = activeEquipmentBuild(rawBuild as Poe2CalculationBuild);
  const requestedWeaponSet = build.weaponSet;
  const activeWeaponSet = (requestedWeaponSet === 2 || requestedWeaponSet === 3) &&
    weaponSetsFor(build as unknown as Build).includes(requestedWeaponSet) ? requestedWeaponSet : 1;
  const sources: Poe2ModifierSource[] = [];
  const warnings: string[] = [];
  const { pools: suppliedPools, baseResistances } = poolValues(build);
  const equipment = record(build.equipment) ?? {};
  if (build !== rawBuild)
    warnings.push('Ring 3 is inactive because Ritualist passive Unfurled Finger (34785) is not allocated. Its modifiers are not applied.');
  const activeWeapons = selectedWeaponItems(build, activeWeaponSet);
  const shieldItem = activeWeapons.find(([slot]) => slot === 'off-hand')?.[1];
  const shieldBaseId = shieldItem && (stringValue(shieldItem.baseId) ?? stringValue(shieldItem.itemId) ?? stringValue(shieldItem.id));
  const shieldBase = shieldBaseId ? lookupRows(data?.items, ['bases'], shieldBaseId) : undefined;
  const shieldClass = stringValue(shieldBase?.itemClass);
  const shieldBaseBlock = finite(record(shieldBase?.baseStats)?.block);
  let shieldBlock: number | undefined;
  if (shieldClass && ['Shield', 'TowerShield', 'CrestShield', 'Targe', 'Buckler'].includes(shieldClass) &&
      shieldItem && shieldBaseBlock !== undefined) {
    const split = ['implicit', 'explicit', 'implicitMods', 'explicitMods'].some(field => shieldItem[field] !== undefined);
    const fields = [...(split ? [] : ['modifiers']), 'implicit', 'explicit', 'implicitMods', 'explicitMods', 'modLines', 'lines'];
    const lines = fields.flatMap(field => itemModifierLines(shieldItem[field]));
    const unknown = lines.some(line => /block/i.test(`${line.text} ${line.stats?.map(stat => stat.id).join(' ') ?? ''}`) &&
      localShieldBlockIncrease(line) === undefined &&
      !line.stats?.every(stat => stat.id === 'block_chance_+%') && !mapBlockChanceSource(line.text, 'check') &&
      !/blocked hits/i.test(line.text));
    if (!unknown) shieldBlock = resolveLocalShieldBlock(shieldBaseBlock,
      lines.reduce((sum, line) => sum + (localShieldBlockIncrease(line) ?? 0), 0));
  }
  const selectedContext = selectedBowContext(build, data, activeWeaponSet);
  const enemyDistance = numberFrom(record(record(build.calculation)?.enemy), ['distanceMeters', 'distance']);
  const bowContext = selectedContext && { ...selectedContext, enemyDistanceMeters: enemyDistance };
  for (const [slot, itemValue] of Object.entries(equipment)) {
    const item = record(itemValue);
    if (item && !['main-hand', 'off-hand'].includes(slot)) {
      addItemSource(sources, `equipment:${slot}`, slot === 'gloves' ? effectiveHandWraps(item, build, data) : item, data, undefined, bowContext);
    }
  }
  for (const [slot, item] of activeWeapons) {
    addItemSource(sources, `weapon-set-${activeWeaponSet}:${slot}`, item, data, activeWeaponSet, bowContext);
  }
  const stages = context?.supportCombat?.windDancerStacks;
  if (stages !== undefined && Number.isInteger(stages) && stages > 0 && stages <= 3 &&
      hasWindDancer(build.poe2Skills, activeWeaponSet)) {
    const gem = dataRows(data?.skills, ['gems']).find(row => row.id === 'Metadata/Items/Gem/SkillGemWindDancer');
    const definition = dataRows(gem, ['skillDefinitions']).find(row => row.id === 'wind_dancer');
    const set = dataRows(definition, ['statSets']).find(row => row.id === 'WindDancerPlayer');
    const lines = dataRows(set, ['staticLines']).map(line => record(line.valuesById));
    if (lines.some(line => line?.wind_dancer_maximum_number_of_stages === 3) &&
        lines.some(line => line?.['wind_dancer_evasion_rating_+%_final_per_stage'] === 10))
      addSource(sources, 'skill:wind-dancer:stages', 'skill',
        [makeModifier('wind-dancer:stages', 'evasion', 'MORE', stages * 10)], []);
  }
  const wraps = transformedRolls(build, data).flatMap(row => row.effects);
  const wrapModifiers: Poe2Modifier[] = [];
  for (const effect of wraps) {
    if (wraps.filter(entry => entry.id === effect.id).length !== 1) continue;
    const id = 'hand-wraps:' + effect.id;
    if (effect.id === 'additional_base_critical_strike_chance') {
      wrapModifiers.push(makeModifier(id, 'critChance', 'BASE', Math.round(effect.value / 10) / 10));
    }
    if (effect.id === 'non_skill_base_all_damage_%_to_gain_as_cold_with_attacks' ||
        effect.id === 'non_skill_base_all_damage_%_to_gain_as_physical_with_attacks') {
      wrapModifiers.push({ ...makeModifier(id, 'damageGainAs', 'BASE', effect.value),
        skillKind: 'attack', gainAs: {from: 'all', to: effect.id.includes('_cold_') ? 'cold' : 'physical'} });
    }
  }
  if (wrapModifiers.length) addSource(sources, 'passive:39595:attack-rolls', 'passive', wrapModifiers, []);
  const defenceRolls = wraps.filter(effect => effect.id === 'hand_wraps_evasion_rating_and_energy_shield_+%_final');
  if (defenceRolls.length === 1) {
    const id = 'passive:39595:hand-wraps';
    addSource(sources, id, 'passive', [
      makeModifier(id + ':evasion', 'evasion', 'MORE', defenceRolls[0].value),
      makeModifier(id + ':energyShield', 'energyShield', 'MORE', defenceRolls[0].value),
    ], []);
  }
  for (const rune of placementReview(build, data?.tree)) {
    if (!rune.effects.length) continue;
    const id = rune.kind === 'jewel' ? 'jewel:' + rune.slot : 'passive:39552:' + rune.slot;
    const modifiers: Poe2Modifier[] = [];
    const unsupported: string[] = [];
    const issues: Poe2UnsupportedIssue[] = [];
    for (const [index, effect] of rune.effects.entries()) {
      const parsed = parsePoe2StatLine(effect, id + ':' + index);
      if (parsed.length && (rune.kind === 'jewel' || parsed.every(m => /Resistance$/.test(m.stat)))) modifiers.push(...parsed);
      else if (rune.kind === 'jewel' && /^\d+% of Physical Damage prevented Recouped as Life$/.test(effect))
        modifiers.push(makeModifier(id + ':' + index, 'physicalPreventedLifeRecoup', 'BASE', Number.parseInt(effect, 10)));
      else if (/^\d+% increased (?:Mana Regeneration|Energy Shield Recharge) Rate$/.test(effect))
        issues.push({ effect: rune.name + ' · ' + effect, domains: ['recovery'] });
      else if (rune.kind === 'jewel' && /^Gain \d+% of Damage as Extra Cold Damage$/.test(effect))
        modifiers.push({ ...makeModifier(id + ':' + index, 'damageGainAs', 'BASE', Number.parseInt(effect.slice(5), 10)),
          gainAs: { from: 'all', to: 'cold' }, scope: 'global' });
      else unsupported.push(rune.name + ' · ' + effect);
    }
    addSource(sources, id, 'passive', modifiers, unsupported, issues);
  }
  const scenario = normalizeSupportCombatContext(context?.supportCombat);
  adaptTree(build, data, sources, warnings, activeWeaponSet, bowContext, scenario);
  const timing: SelectedComponents = { selections: [] };
  const skill = adaptSkills(build, data, sources, warnings, activeWeaponSet, timing, context);
  // Preserve each source's scope and conditions when copying additive speed.
  // The engine applies those filters to both the original and copied modifier.
  if (skill && sources.some(source => source.modifiers.some(mod => mod.id.endsWith(':ballistics-speed')))) {
    const bowConversion = skill.kind === 'attack' && skill.weaponClass?.toLowerCase() === 'bow' &&
      sources.some(source => source.modifiers.some(mod => mod.stat === 'bowProjectileSpeedConversion'));
    if (bowConversion) {
      addSource(sources, 'ballistics:unresolved', 'skill', [], [], [
        { effect: 'Simultaneous Ballistics and bow projectile speed conversion is unresolved.', domains: ['offence'] },
      ]);
    } else {
      for (let index = 0; index < sources.length; index++) {
        const source = sources[index]!;
        const converted: Poe2Modifier[] = source.modifiers.filter(mod =>
          mod.stat === 'projectileSpeed' && mod.kind === 'INC' && mod.scope !== 'local' &&
          (mod.skillId === undefined || mod.skillId === skill.id) &&
          (mod.skillKind === undefined || mod.skillKind === skill.kind)
        ).map(mod => ({ ...mod, id: `${mod.id}:ballistics-damage`, stat: 'damage', skillId: skill.id }));
        if (converted.length) sources[index] = { ...source, modifiers: [...source.modifiers, ...converted] };
      }
    }
  }
  const character = characterInput(build, data);
  if (!character.baseAttributes || !Object.keys(character.baseAttributes).length ||
      character.baseLife === undefined || character.baseMana === undefined) {
    warnings.push('Pinned class base data for Strength, Dexterity, Intelligence, Life, Mana, and Accuracy is incomplete.');
  }
  const calculation = record(build.calculation) ?? {};
  const campaignRewards = record(calculation.campaignRewards);
  validatePoe2CampaignRewardState(campaignRewards);
  const resistancePenalty = numberFrom(calculation, ['resistancePenalty']) ?? numberFrom(build, ['resistancePenalty']);
  const enemy = record(calculation.enemy) ?? {};
  const enemyResistances = record(enemy.resistances) ?? {};
  const enemyInput = {
    ...(numberFrom(enemy, ['distanceMeters', 'distance']) !== undefined
      ? { distanceMeters: numberFrom(enemy, ['distanceMeters', 'distance']) } : {}),
    ...(numberFrom(enemy, ['accuracy']) !== undefined ? { accuracy: numberFrom(enemy, ['accuracy']) } : {}),
    ...(numberFrom(enemy, ['evasion']) !== undefined ? { evasion: numberFrom(enemy, ['evasion']) } : {}),
    resistances: Object.fromEntries(['fire', 'cold', 'lightning', 'chaos'].flatMap(type => {
      const value = finite(enemyResistances[type]);
      return value === undefined ? [] : [[type, value]];
    })),
  };
  if (warnings.length) addSource(sources, 'calculation:adapter', 'configuration', [], warnings);
  const input: Poe2CalculationInput = {
    ...(timing.selections.length ? { componentSelections: timing.selections } : {}),
    ...(timing.selected ? { componentTiming: timing.selected } : {}),
    ...(timing.limits ? { actionLimits: timing.limits } : {}),
    ...(timing.armourBreak ? { armourBreak: timing.armourBreak } : {}),
    ...(timing.window ? { effectWindow: timing.window } : {}),
    version: 1,
    ruleset: poe2Rules.id,
    sources,
    ...(calculation.movementState === 'moving' || calculation.movementState === 'stationary'
      ? { conditions: [calculation.movementState] } : {}),
    weaponSet: activeWeaponSet,
    ...(shieldBlock !== undefined && shieldBlock >= 0 ? { baseBlockChance: shieldBlock } : {}),
    pools: suppliedPools,
    character,
    ...(campaignRewards ? { campaignRewards: campaignRewards as Poe2CampaignRewardState } : {}),
    equipment: requirementsForBuild(build, data, activeWeaponSet),
    reservationGroups: reservationGroupsForBuild(build, data, activeWeaponSet),
    resistances: baseResistances,
    ...(resistancePenalty !== undefined ? { resistancePenalty } : {}),
    ...(Object.keys(enemyInput.resistances).length || enemyInput.accuracy !== undefined || enemyInput.evasion !== undefined
      ? { enemy: enemyInput } : {}),
    ...(skill ? { skill: { ...skill, ...(bowContext?.weaponClass && skill.kind === 'attack'
      ? { weaponClass: bowContext.weaponClass } : {}) } } : {}),
    ...(incomingHit ? { incomingHit } : {}),
  };
  const manaCost = buildSelectedManaCost(build, data, input, context);
  return manaCost && input.skill ? { ...input, skill: { ...input.skill, upfrontManaCost: manaCost } } : input;
}

export function calculatePoe2Build(
  build: Record<string, unknown>,
  data?: Poe2CalculationData,
  incomingHit?: { damage: Partial<Record<Poe2DamageType, number>> },
): Poe2CalculationResult {
  return evaluatePoe2(adaptPoe2Build(build, data, incomingHit)).result;
}

export type { Poe2CalculationResult };

