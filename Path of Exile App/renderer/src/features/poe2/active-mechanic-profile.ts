import { rollingSlamSequence } from './phase33-rolling-slam-profile.ts';
import { reviewedDelayedArrowSequence, reviewedStrikeSequence } from './phase33-strike-sequence.ts';
import { disengageCooldown } from './phase33-disengage-profile.ts';
import { singleGrenadeCooldown } from './phase33-grenade-profile.ts';
import { groundImpactCooldown } from './phase33-ground-impact-cooldown.ts';
import { reviewedFrostDartsHits } from './phase33-frost-darts-scenario.ts';
import { reviewedHexblastHit } from './phase33-hexblast-scenario.ts';
import { reviewedSingleSpikeBoneCage } from './phase33-bone-cage-scenario.ts';
import type { Poe2CalculationInput } from '../../../../calculation-engine/poe2/index.ts';
import { defaultProjectileAttack, independentAttackHitEffects, isDefaultMeleeStrike, isDirectAttackWave, isDirectProjectileAttack, isPrimaryArrowWithSecondaryTargets, isPrimaryConditionalStrike, selectedPhysicalConversions } from './attack-profile.ts';
import { additiveSpellCastTimeSeconds, directChainingSpell, reviewedSpellDelivery, spellSecondaryEffect, spellSeparateEffectFlag } from './spell-delivery-profile.ts';
import { isHitNeutralDescription, isHitOnlyActiveEffect, isNonHitActiveEffect, withoutPairedActiveDisplayIds } from './non-hit-active-effects.ts';
import { selectedSupplementaryAttackSpeed } from './selected-attack-speed.ts';
import { arcInfusionMoreDamage, reviewedBaseFireballExplosion, reviewedReapSweep, reviewedUninfusedArc, reviewedBoneBlastRune } from './phase33-spell-rules.ts';
import { activeHitPrerequisite } from './phase33-active-prerequisites.ts';
import { readHitTerm } from '../../../../calculation-engine/poe2/conditional-hit.ts';
import type { Phase33EvaluationContext } from './support-combat-context.ts';
import { reviewedMeleeImpact, reviewedSeparateMeleeImpact, reviewedLeapSlam, reviewedCullingStrike,
  reviewedComboOpening, reviewedChayulaStrike, reviewedTriggeredStrike, reviewedRepeatedStrike } from './phase33-melee-rules.ts';
import { directPoisonburstArrow, reviewedStormWave, reviewedChargedSlash } from './phase33-attack-rules.ts';
import { reviewedPrimaryProjectileHit } from './phase33-projectile-rules.ts';
import { reviewedFirstFrostboltHit } from './phase33-frostbolt-scenario.ts';
import { reviewedIsolatedExsanguinate } from './phase33-exsanguinate-scenario.ts';
import { reviewedFreezingShardsHits } from './phase33-freezing-shards-scenario.ts';
import { reviewedUnsealedSalvo } from './phase33-sealed-attack-scenario.ts';
import { reviewedUnchargedSpearThrow, reviewedUnchargedFlickerStrike, reviewedUnchargedLightningSpear, reviewedUnchargedGlacialLance, reviewedUnchargedFallingThunder } from './phase33-attack-context-rules.ts';

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : undefined;
}

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.length ? value : undefined;
}
/** Effects that leave the modeled damage of one landed hit unchanged. */
export function independentActiveHitEffects(ids: readonly string[]): boolean {
  return ids.length > 0 && ids.every(id =>
    ['melee_range_+', 'active_skill_hit_damage_stun_multiplier_+%_final',
      'base_skill_area_of_effect_+%', 'active_skill_area_of_effect_+%_final',
      'active_skill_poison_effect_+%_final', 'active_skill_ignite_effect_+%_final',
      'active_skill_impale_magnitude_+%_final', 'base_chance_to_inflict_bleeding_%',
      'base_chance_to_poison_on_hit_%', 'attacks_inflict_bleeding_on_hit',
      'global_poison_on_hit', 'global_maim_on_hit', 'attacks_chance_to_blind_on_hit_%',
      'global_chance_to_blind_on_hit_%', 'base_knockback_distance',
      'active_skill_stun_threshold_+%_while_performing_action'].includes(id) ||
    /^(?:active_skill_(?:base_(?:(?:secondary_|tertiary_)?area_of_effect)_radius|chill_effect_\+%_final|hit_damage_freeze_multiplier_\+%_final|shock_chance_\+%_final|ignite_chance_\+%_final|withered_base_duration_ms|electrocutes_as_though_dealt_damage_\+%_final|projectile_speed_\+%_final)|global_knockback|shock_effect_\+%|apply_x_wither_on_hit|never_freeze_or_chill|never_shock|base_lightning_damage_can_electrocute)$/.test(id));
}
export function skillMechanicProfile(
  definition: JsonRecord | undefined, statSet: JsonRecord | undefined,
  levelRow: JsonRecord | undefined, level: number, kind: 'attack' | 'spell', singleWeapon?: boolean,
  gemSourceId?: string, shieldDamageResolved?: boolean,
  context?: Phase33EvaluationContext & { skillInfusion?: string; nearFrostbolt?: boolean;
    firstEnemyHit?: boolean; terrainExplosionHitsTarget?: boolean; frenzyCharges?: number; powerCharges?: number; projectileHits?: number;
    multiHitProjectilesVerified?: boolean; unsealedSalvoVerified?: boolean; boneCageSingleSpike?: boolean; hexblast?: Parameters<typeof reviewedHexblastHit>[3]; skillQuality?: number },
): NonNullable<Poe2CalculationInput['skill']>['mechanicProfile'] {
  const definitionId = stringValue(definition?.id);
  const statSetId = stringValue(statSet?.id);
  if (!definitionId || !statSetId || !levelRow) return undefined;
  const types = Array.isArray(definition?.types) ? definition.types.filter((t): t is string => typeof t === 'string') : [];
  const hitReasons: string[] = [];
  const dpsReasons: string[] = [];
  const validInfusions: Record<string, readonly string[]> = {
    comet: ['none','fire'], ice_nova: ['none','cold'], projectile_arc: ['none','lightning'], fireball: ['none','fire'], frost_darts: ['none','cold'], spark: ['none','cold'],
  };
  const infusion = context?.skillInfusion && validInfusions[definitionId]?.includes(context.skillInfusion)
    ? context.skillInfusion : undefined;
  const prerequisite = activeHitPrerequisite(definitionId, statSetId, {
    ...(context?.targetInCullingRange !== undefined ? { targetInCullingRange: context.targetInCullingRange } : {}),
    ...(infusion !== undefined ? { fireInfusion: infusion === 'fire', coldInfusion: infusion === 'cold' } : {}),
    ...(context?.nearFrostbolt !== undefined ? { nearFrostbolt: context.nearFrostbolt } : {}),
  });
  if (prerequisite) hitReasons.push(prerequisite);
  const definitionSets = Array.isArray(definition?.statSets) ? definition.statSets.map(record).filter(Boolean) : [];
  const matchingSets = definitionSets.filter(set => set?.id === statSetId);
  const setLevels = Array.isArray(statSet?.levels) ? statSet.levels.map(record).filter(Boolean) : [];
  if (matchingSets.length !== 1 || !Number.isInteger(level) || level < 1 ||
      levelRow.level !== level || setLevels.filter(row => row?.level === level).length !== 1)
    hitReasons.push('The selected definition, stat set and level do not identify one source row.');
  if (kind === 'attack' && singleWeapon === false) {
    hitReasons.push('Dual-wield hit selection is unresolved.');
    dpsReasons.push('Dual-wield attack timing is unresolved.');
  }
  if (!types.includes('Hit') || !types.includes(kind === 'attack' ? 'Attack' : 'Spell'))
    hitReasons.push('Source does not establish a player hit of the selected actor type.');
  if (types.includes('Attack') && types.includes('Spell'))
    hitReasons.push('Source identifies both attack and spell actors.');
  const knownTypes = new Set(['Attack','Spell','Hit','Melee','Strike','Slam','Travel','Physical','Fire','Cold','Lightning','Chaos',
    'Area','AreaSpell','Projectile','ProjectilesFromUser','Duration','Totemable','Multicastable','Triggerable',
    'Unleashable','Invokable','UsableWhileMoving','ConsumesInfusion','GeneratesCharges','CannotSpiritStrike','AttackInPlace',
    'RangedAttack','Bow','Spear','DoesNotBreakStealth','CanCancelActions','UsableWhileShapeshifted',
    'ProjectileSpeed','ProjectileNumber','GroundTargetedProjectile','Cascadable','Nova','CreatesGroundEffect','Cooldown',
    'Chains','ProjectileNoCollision','SingleMainProjectile','ProjectilesNumberModifiersNotApplied',
    'Necrotic','Bone']);
  const lines = [...(Array.isArray(statSet?.staticLines) ? statSet.staticLines : []),
    ...(Array.isArray(levelRow.statLines) ? levelRow.statLines : [])];
  const supplementaryAttackSpeed = kind === 'attack' && statSet
    ? selectedSupplementaryAttackSpeed(statSet, levelRow) : undefined;
  const conversions = kind === 'attack' ? selectedPhysicalConversions(lines) : undefined;
  const additiveCastTime = kind === 'spell' && statSet ? additiveSpellCastTimeSeconds(statSet, levelRow) : undefined;
  const sourceIds = lines.flatMap(value => {
    const ids = record(value)?.sourceIds;
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  });
  // Projectiles from different casts are independent; the source limit is
  // for projectiles fired together. One landed projectile per cast avoids
  // inferring a hit count from projectile count, duration or terrain.
  const spark = kind === 'spell' && definitionId === 'spark' && statSetId === 'SparkPlayer' &&
    infusion === 'none' && context?.noOtherTargets === true && context?.supportCombat?.sparkSingleHit === true &&
    definition?.description === 'Launch a spray of sparking Projectiles that travel erratically along the ground until they hit an enemy or expire. Consumes a Cold Infusion if possible to fire many sparks in a circle.' &&
    sourceIds.length === 5 && ['base_skill_effect_duration','spark_min_time_between_target_clearing_ms',
      'base_number_of_projectiles','spell_minimum_base_lightning_damage','spell_maximum_base_lightning_damage']
      .every(id => sourceIds.includes(id)) && lines.some(value => {
        const line = record(value);
        return Array.isArray(line?.sourceIds) && line.sourceIds.length === 1 && line.sourceIds[0] === 'spark_min_time_between_target_clearing_ms' &&
          record(line.valuesById)?.spark_min_time_between_target_clearing_ms === 1000;
      });
  const disengage = kind === 'attack' && definition && statSet && disengageCooldown(definition, statSet, levelRow,
    context?.supportCombat?.targetParried, singleWeapon, context?.skillQuality) !== undefined;
  const grenade = kind === 'attack' && definition && statSet && singleGrenadeCooldown(definition, statSet, levelRow, {
    oneGrenadeHit: context?.supportCombat?.oneGrenadeHit, heat: context?.supportCombat?.heat, quality: context?.skillQuality, singleWeapon,
    playerOutsideBlast: context?.supportCombat?.playerOutsideGrenadeBlast,
  }) !== undefined;
  const groundImpact = definition && statSet && groundImpactCooldown(definition, statSet, levelRow, {
    singleWeapon, quality: context?.skillQuality, noOtherTargets: context?.noOtherTargets,
    targetShocked: context?.supportCombat?.targetShocked, targetWithered: context?.supportCombat?.targetWithered,
  }) !== undefined;
  if (!grenade && sourceIds.some(id => ['skill_minimum_use_time_ms', 'skill_added_attack_time_by_distance_ms',
    'base_skill_detonation_time'].includes(id)))
    dpsReasons.push('Source use-time or detonation constraints require verified activation timing.');
  const alwaysHits = kind === 'attack' && lines.some(value => {
    const line = record(value);
    const ids = line?.sourceIds;
    return Array.isArray(ids) && ids.length === 1 && ids[0] === 'global_always_hit' &&
      record(line?.valuesById)?.global_always_hit === 1;
  });
  const defaultStrike = kind === 'attack' && isDefaultMeleeStrike(gemSourceId, types, sourceIds, singleWeapon);
  const defaultShot = kind === 'attack' ? defaultProjectileAttack(gemSourceId, types, sourceIds) : undefined;
  const directAttack = kind === 'attack' && isDirectProjectileAttack(types, sourceIds, singleWeapon);
  const primaryArrow = kind === 'attack' && singleWeapon === true &&
    isPrimaryArrowWithSecondaryTargets(types, sourceIds, definition?.description);
  const directWave = kind === 'attack' && singleWeapon === true &&
    isDirectAttackWave(types, sourceIds, definition?.description);
  const primaryStrike = kind === 'attack' && singleWeapon === true &&
    isPrimaryConditionalStrike(definitionId, statSetId, types, sourceIds);
  const directChain = kind === 'spell' && !!definition && directChainingSpell(definition, types, sourceIds);
  const noShockLightningConduit = kind === 'spell' && definitionId === 'lightning_conduit' &&
    statSetId === 'LightningConduitPlayer' && context?.supportCombat?.targetShocked === false &&
    context?.noOtherTargets === true &&
    types.includes('AreaSpell') && types.includes('Lightning') &&
    !types.some(type => ['Duration', 'Channel', 'Triggered', 'InbuiltTrigger', 'Minion', 'Totem', 'Proxy'].includes(type));
  // These source-defined follow-up effects require the corresponding
  // pre-hit target state. An explicitly absent prerequisite prevents them.
  const primaryStrikeOnly = primaryStrike && (
    definitionId === 'blood_hunt' && context?.supportCombat?.targetHasBloodLoss === false ||
    definitionId === 'engage' && context?.supportCombat?.targetParried === false ||
    definitionId === 'fangs_of_frost' && context?.supportCombat?.targetParried === false ||
    definitionId === 'siphoning_strike' && context?.supportCombat?.targetShocked === false
  );
  if (primaryStrike && !primaryStrikeOnly)
    dpsReasons.push('Conditional secondary damage requires a separate trigger and target-state calculation.');
  const isolatedExsanguinate = directChain && !!definition && !!statSet &&
    reviewedIsolatedExsanguinate(definition, statSet, levelRow, context?.noOtherTargets);
  if (directChain && !isolatedExsanguinate)
    dpsReasons.push('Chained hits may return to the target; target topology is unresolved.');
  if (primaryArrow && types.includes('Chains') && context?.noOtherTargets !== true)
    dpsReasons.push('Secondary chaining beams may return to the target; target topology is unresolved.');
  const fireballImpact = kind === 'spell' && !!definition && !!statSet && reviewedBaseFireballExplosion(definition, statSet, levelRow);
  const arc = kind === 'spell' && !!definition && !!statSet && reviewedUninfusedArc(definition, statSet, levelRow) &&
    arcInfusionMoreDamage(statSet, levelRow, context?.skillInfusion) !== undefined;
  if (definitionId === 'projectile_arc' && !arc) hitReasons.push('Arc requires an explicit verified Lightning Infusion state.');
  if (arc && context?.noOtherTargets !== true) dpsReasons.push('Arc chain target topology is unresolved.');
  const reapSweep = kind === 'spell' && !!definition && !!statSet && reviewedReapSweep(definition, statSet, levelRow);
  const impactSpell = fireballImpact || (kind === 'spell' && !!definition && !!statSet && reviewedSpellDelivery(definition, statSet, levelRow));
  const meleeImpact = kind === 'attack' && !!definition && !!statSet && reviewedMeleeImpact(definition, statSet, levelRow, singleWeapon);
  const separateMelee = kind === 'attack' && singleWeapon === true && !!definition && !!statSet && reviewedSeparateMeleeImpact(definition, statSet, levelRow);
  const leapSlam = kind === 'attack' && !!definition && !!statSet && reviewedLeapSlam(definition, statSet, levelRow, singleWeapon);
  const poisonburst = kind === 'attack' && directPoisonburstArrow(definitionId, statSetId, types, sourceIds, singleWeapon);
  const stormWave = kind === 'attack' && !!definition && !!statSet && reviewedStormWave(definition, statSet, levelRow, singleWeapon);
  const primaryProjectileHit = kind === 'spell' && !!definition && !!statSet && reviewedPrimaryProjectileHit(definition, statSet, levelRow);
  const firstFrostbolt = kind === 'spell' && !!definition && !!statSet && reviewedFirstFrostboltHit(definition, statSet, levelRow, context);
  const frostDarts = kind === 'spell' && !!definition && !!statSet && reviewedFrostDartsHits(definition, statSet, levelRow, {
    skillInfusion: context?.skillInfusion, quality: context?.skillQuality, projectileHits: context?.projectileHits,
    targetChilled: context?.supportCombat?.targetChilled, targetFrozen: context?.supportCombat?.targetFrozen,
  }) !== undefined;
  const freezingShards = kind === 'spell' && !!definition && !!statSet &&
    reviewedFreezingShardsHits(definition, statSet, levelRow, context) !== undefined;
  const multiHitProjectiles = kind === 'attack' && context?.multiHitProjectilesVerified === true;
  const unsealedSalvo = kind === 'attack' && context?.unsealedSalvoVerified === true &&
    !!definition && !!statSet && reviewedUnsealedSalvo(definition, statSet, levelRow,
      { seals: 0, quality: 0, supportCount: 0, singleWeapon });
  const unchargedSpear = kind === 'attack' && !!definition && !!statSet &&
    !!reviewedUnchargedSpearThrow(gemSourceId, definition, statSet, levelRow, singleWeapon, context?.frenzyCharges);
  const unchargedFallingThunder = kind === 'attack' && !!definition && !!statSet &&
    reviewedUnchargedFallingThunder(definition, statSet, levelRow, singleWeapon, context?.powerCharges);
  const unchargedFlicker = kind === 'attack' && !!definition && !!statSet &&
    reviewedUnchargedFlickerStrike(definition, statSet, levelRow, singleWeapon, context?.powerCharges);
  const unchargedLightningSpear = kind === 'attack' && !!definition && !!statSet &&
    reviewedUnchargedLightningSpear(definition, statSet, levelRow, singleWeapon, context?.frenzyCharges);
  const unchargedGlacialLance = kind === 'attack' && !!definition && !!statSet &&
    reviewedUnchargedGlacialLance(definition, statSet, levelRow, singleWeapon, context?.frenzyCharges);
  const hexblast = kind === 'spell' && !!definition && !!statSet && reviewedHexblastHit(definition, statSet, levelRow, context?.hexblast);
  if (hexblast) dpsReasons.push('Hexblast requires verified sustainable curse application timing.');
  const boneCage = kind === 'spell' && !!definition && !!statSet && reviewedSingleSpikeBoneCage(definition, statSet, levelRow, context?.boneCageSingleSpike);
  const boneBlast = kind === 'spell' && !!definition && !!statSet && reviewedBoneBlastRune(definition, statSet, levelRow);
  const singleBoneBlast = boneBlast && context?.noOtherTargets === true && context?.supportCombat?.boneBlastOneRuneHit === true;
  const triggeredStrike = kind === 'attack' && !!definition && !!statSet && reviewedTriggeredStrike(definition, statSet, levelRow, singleWeapon);
  const repeatedStrike = kind === 'attack' && !!definition && !!statSet && reviewedRepeatedStrike(definition, statSet, levelRow, singleWeapon);
  const chargedSlash = kind === 'attack' && !!definition && !!statSet && reviewedChargedSlash(definition, statSet, levelRow, singleWeapon);
  if (triggeredStrike || repeatedStrike) dpsReasons.push('Conditional follow-up effects or strike count are unresolved.');
  if (primaryProjectileHit && !firstFrostbolt) dpsReasons.push('Separate damage over time or terrain explosions are unresolved.');
  if (boneBlast && !singleBoneBlast) dpsReasons.push('Rune detonation requires verified target occupancy and cascade state.');
  const cullingStrike = kind === 'attack' && !!definition && !!statSet && reviewedCullingStrike(definition, statSet, levelRow, singleWeapon);
  const rollingSlam = kind === 'attack' && definition &&
    rollingSlamSequence(definition, level, context?.supportCombat?.bothRollingSlamImpacts,
      context?.supportCombat?.rollingSlamSecondHeavyStunned, singleWeapon) !== undefined;
  const delayedArrow = kind === 'attack' && definition && reviewedDelayedArrowSequence(definition, level,
    context?.supportCombat?.bothDelayedArrowHits, context?.noOtherTargets,
    context?.supportCombat?.targetShocked, singleWeapon) !== undefined;
  const strikeSequence = kind === 'attack' && definition &&
    reviewedStrikeSequence(definition, level, context?.supportCombat?.completeStrikeCombo, singleWeapon) !== undefined;
  const comboOpening = kind === 'attack' && !!definition && !!statSet && reviewedComboOpening(definition, statSet, levelRow, singleWeapon);
  const chayula = kind === 'attack' && !!definition && !!statSet && reviewedChayulaStrike(definition, statSet, levelRow, singleWeapon);
  if (cullingStrike || comboOpening && !strikeSequence || chayula) dpsReasons.push('Conditional follow-up strikes or socketed effects are unresolved.');
  if (meleeImpact || separateMelee || leapSlam) dpsReasons.push('Minimum use time, distance or separate impacts require verified delivery timing.');
  if (fireballImpact && context?.skillInfusion !== 'none') dpsReasons.push('Infusion-triggered firebolts require separate delivery state.');
  if (kind === 'attack' && finite(levelRow.additionalAttackTime) === undefined && !defaultStrike && !defaultShot && !unchargedSpear)
    dpsReasons.push('Pinned per-level additional attack timing is unavailable for this skill definition.');
  if (kind === 'spell' && !(finite(definition?.castTimeMs)! > 0))
    dpsReasons.push('Pinned spell cast timing is unavailable for this skill definition.');
  if (defaultShot === 'crossbow') dpsReasons.push('Crossbow reload timing is unresolved.');
  for (const element of ['physical','fire','cold','lightning','chaos']) {
    const minimum = 'spell_minimum_base_' + element + '_damage';
    const maximum = 'spell_maximum_base_' + element + '_damage';
    if (sourceIds.filter(id => id === minimum).length > 1 || sourceIds.filter(id => id === maximum).length > 1)
      hitReasons.push('Multiple source damage ranges for ' + element + ' are unresolved.');
  }
  // The uninfused, non-Frostbolt nova is one cold hit. The other source
  // sets change its origin or create chilled ground, which has no hit.
  const baseNova = kind === 'spell' && types.includes('Nova') &&
    sourceIds.length > 0 && sourceIds.every(id => ['active_skill_base_area_of_effect_radius', 'global_knockback',
      'active_skill_chill_effect_+%_final', 'active_skill_hit_damage_freeze_multiplier_+%_final',
      'spell_minimum_base_cold_damage', 'spell_maximum_base_cold_damage'].includes(id)) &&
    sourceIds.includes('active_skill_base_area_of_effect_radius') &&
    sourceIds.includes('spell_minimum_base_cold_damage') && sourceIds.includes('spell_maximum_base_cold_damage');
  // Cascadable describes support eligibility. A direct area impact with
  // separate source sets for its infusion variants has no inherent repeat
  // operation when every set contains only a radius and base damage ranges.
  const directAreaTypes = new Set(['Spell','Hit','Area','AreaSpell','Cascadable','ConsumesInfusion',
    'Totemable','Multicastable','Triggerable','Unleashable','Invokable','UsableWhileMoving',
    'Physical','Fire','Cold','Lightning','Chaos']);
  // Nova describes the origin of an area impact. Multiple sets can instead
  // describe separate impacts, so only admit the unambiguous single-set case.
  if (definitionSets.length === 1) directAreaTypes.add('Nova');
  const rangeOrRadius = (id: string) =>
    /^spell_(?:minimum|maximum)_base_(?:physical|fire|cold|lightning|chaos)_damage$/.test(id) ||
    id === 'active_skill_base_area_of_effect_radius';
  const reviewedConditionalStrike = (id: unknown) => noShockLightningConduit &&
    ['lightning_conduit_x_additional_strikes_if_consumed_a_shock',
      'lightning_conduit_damage_+%_final_per_5%_increased_damage_taken_from_shock'].includes(String(id));
  const directArea = kind === 'spell' && types.includes('Area') &&
    types.every(type => directAreaTypes.has(type)) &&
    sourceIds.some(id => /^spell_minimum_base_/.test(id)) &&
    sourceIds.every(id => rangeOrRadius(id) || independentActiveHitEffects([id]) || reviewedConditionalStrike(id)) &&
    definitionSets.every(set => {
      if (!set) return false;
      const staticLines = Array.isArray(set.staticLines) ? set.staticLines : [];
      const levels = Array.isArray(set.levels) ? set.levels : [];
      return staticLines.concat(levels.flatMap(row => {
        const entry = record(row);
        return Array.isArray(entry?.statLines) ? entry.statLines : [];
      })).every(line => {
        const ids = record(line)?.sourceIds;
        return Array.isArray(ids) && ids.length > 0 &&
          ids.every(id => typeof id === 'string') &&
          (ids.every(id => rangeOrRadius(id) || reviewedConditionalStrike(id)) || independentActiveHitEffects(ids));
      });
    });
  // A projectile-only spell with one source set and no count, chaining,
  // explosion or repeat effects contributes one hit to a target per cast.
  const directProjectileTypes = new Set(['Spell','Hit','Projectile','ProjectilesFromUser',
    'Totemable','Multicastable','Triggerable','Unleashable','Invokable','UsableWhileMoving',
    'Physical','Fire','Cold','Lightning','Chaos']);
  const directProjectile = kind === 'spell' && types.includes('Projectile') &&
    types.every(type => directProjectileTypes.has(type)) && definitionSets.length === 1 &&
    sourceIds.some(id => /^spell_minimum_base_/.test(id)) &&
    sourceIds.every(id => /^spell_(?:minimum|maximum)_base_(?:physical|fire|cold|lightning|chaos)_damage$/.test(id) ||
      ['active_skill_withered_base_duration_ms','apply_x_wither_on_hit','base_projectile_speed_+%'].includes(id));
  const separateSpellFlags = kind === 'spell' ? types.filter(type => spellSeparateEffectFlag(type) &&
    !(singleBoneBlast && type === 'CreatesGroundRune') && !(groundImpact && type === 'CreatesGroundEffect')) : [];
  if (separateSpellFlags.length) dpsReasons.push('Separate spell effects or delivery are unresolved for ' + separateSpellFlags.join(', ') + '.');
  const crossbowRainHit = kind === 'attack' && singleWeapon === true &&
    ['CrossbowSkill','RangedAttack','Rain','Area','Sustained'].every(t => types.includes(t)) &&
    Array.isArray(statSet?.staticLines) && statSet.staticLines.some(line => readHitTerm(line, 'static'));
  if (crossbowRainHit) dpsReasons.push('Crossbow reload, bolt overlaps and impact timing are unresolved.');
  const bellHit = definitionId === 'tempest_bell' && kind === 'attack' &&
    (statSetId === 'TempestBellSlamPlayer' || statSetId === 'TempestBellShockwavePlayer') &&
    ['Attack', 'Melee', 'Area', 'IsTempestBell'].every(flag => types.includes(flag));
  if (bellHit) dpsReasons.push('An individual Bell hit has no independent attack rate. Combo, placement and triggering hits determine timing.');
  const bellFlags = new Set(['ComboStacking', 'Limit', 'Sustained', 'HasUsageCondition',
    'ToggleSpawnedObjectTargetable_DefaultOn', 'ObjectDurability', 'SpecialAncestralBoost', 'IsTempestBell']);
  const unknownTypes = types.filter(t => !(bellHit && bellFlags.has(t)) && !knownTypes.has(t) && !separateSpellFlags.includes(t) &&
    !(crossbowRainHit && ['CrossbowSkill','Rain','Sustained','MirageArcherCanUse'].includes(t)) &&
    !(disengage && ['Movement','Jumping','SkillConsumesParried'].includes(t)) &&
    !(grenade && ['Grenade','DetonatesAfterTime','MirageArcherCanUse','Detonator'].includes(t)) &&
    !(unsealedSalvo && ['HasSeals','GroundTargetedProjectile','ProjectileNoCollision','CannotChain',
      'MirageArcherCanUse','Barrageable'].includes(t)) &&
    !(cullingStrike && t === 'Palm') && !((comboOpening || strikeSequence) && ['PerformsFinalStrike','SkillConsumesShock'].includes(t)) &&
    !(chayula && ['Meta','Palm'].includes(t)) &&
    !((unchargedSpear || unchargedLightningSpear || unchargedGlacialLance) && ['ConsumesCharges','SkillConsumesFrenzyChargesOnUse',
      'MirageArcherCanUse','ProjectilesNumberModifiersNotApplied','Barrageable','UsableWhileMounted'].includes(t)) &&
    !((unchargedFlicker || unchargedFallingThunder) && ['ConsumesCharges','SkillConsumesPowerChargesOnUse','ProjectilesNotFromUser'].includes(t)) &&
    !(chargedSlash && ['ReadiedSkill','Projectile','RangedAttack','ProjectilesNotFromUser'].includes(t)) &&
    !(triggeredStrike && ['Palm','EmpowersOtherSkill'].includes(t)) &&
    !(stormWave && t === 'CreatesFissure') &&
    !(boneBlast && ['CreatesGroundRune','Necrotic','Bone'].includes(t)) &&
    !(poisonburst && ['CanBecomeArrowRain','MirageArcherCanUse'].includes(t)) &&
    !(delayedArrow && ['CanBecomeArrowRain','MirageArcherCanUse','Barrageable'].includes(t)) &&
    !(meleeImpact && ['Jumping','Detonator'].includes(t)) &&
    !(separateMelee && ['Jumping','DetonatesAfterTime','Limit'].includes(t)) &&
    !(leapSlam && ['Jumping','ConsumesFullyBrokenArmour'].includes(t)) &&
    !(primaryStrike && ['Movement','SkillConsumesBleeding','CannotSpiritStrike','SkillConsumesParried','SkillConsumesShock'].includes(t)) &&
    !(directWave && ['Wind','AttackInPlaceIsDefault','Movement','Jumping'].includes(t)) &&
    !(primaryArrow && ['CanBecomeArrowRain','MirageArcherCanUse','Barrageable'].includes(t)) &&
    !(defaultShot && ['MirageArcherCanUse','Barrageable','CrossbowSkill'].includes(t)));
  if (unknownTypes.length) hitReasons.push('Unreviewed skill flags: ' + unknownTypes.join(', ') + '.');
  // A melee strike with only knockback, on-hit armour break, and a
  // dual-wield-only speed modifier has one direct hit per activation when
  // using one weapon. Armour break changes subsequent target state.
  const singleArmourBreakStrike = kind === 'attack' && singleWeapon === true &&
    types.includes('Strike') && types.includes('Melee') &&
    types.every(type => ['Attack','Hit','Strike','Melee','Area','Physical','AttackInPlace','Totemable'].includes(type)) &&
    sourceIds.includes('apply_X_armour_break_on_hit') &&
    sourceIds.every(id => ['apply_X_armour_break_on_hit','global_knockback',
      'active_skill_attack_speed_+%_final_while_dual_wielding'].includes(id));
  const deliveryDeferred = types.filter(t => (['Projectile','ProjectilesFromUser','Duration','Area','ConsumesInfusion',
    'Chains','ProjectileNoCollision','Cascadable','CreatesGroundEffect'].includes(t) &&
    !(spark && ['Projectile','ProjectilesFromUser','Duration','ConsumesInfusion'].includes(t)) &&
    !(groundImpact && ['Duration','Area','Cascadable','CreatesGroundEffect'].includes(t)) &&
    !(delayedArrow && ['Projectile','Duration','Area'].includes(t)) &&
    !(grenade && ['Projectile','ProjectilesFromUser','Area','Duration','ProjectileNoCollision'].includes(t)) &&
    !(directProjectile && ['Projectile','ProjectilesFromUser'].includes(t)) &&
    !(arc && ['Projectile','Chains','ConsumesInfusion'].includes(t)) &&
    !(fireballImpact && context?.skillInfusion === 'none' && t === 'ConsumesInfusion') &&
    !((defaultShot || directAttack || primaryArrow || impactSpell) && ['Projectile','ProjectilesFromUser'].includes(t)) &&
    !(t === 'Area' && (rollingSlam || disengage || unsealedSalvo || singleArmourBreakStrike || defaultStrike || directArea || impactSpell || reapSweep || meleeImpact || separateMelee || leapSlam || poisonburst || cullingStrike || comboOpening || strikeSequence || chayula || primaryArrow || directWave || primaryStrike || stormWave || primaryProjectileHit || frostDarts || boneCage || hexblast || boneBlast || triggeredStrike || repeatedStrike || chargedSlash || unchargedSpear || unchargedFlicker || unchargedFallingThunder || unchargedLightningSpear || unchargedGlacialLance)) &&
    !(frostDarts && ['Projectile','Area','ConsumesInfusion'].includes(t)) &&
    !(definitionId === 'fangs_of_frost' && primaryStrikeOnly && ['Duration','CreatesGroundEffect'].includes(t)) &&
    !((unsealedSalvo || unchargedSpear || unchargedLightningSpear || unchargedGlacialLance || freezingShards || multiHitProjectiles) && ['Projectile','ProjectilesFromUser','Duration','ProjectileNoCollision'].includes(t)) &&
    !((chargedSlash || unchargedFallingThunder) && ['Projectile','RangedAttack'].includes(t)) &&
    !(primaryProjectileHit && ['Projectile','ProjectilesFromUser','Duration'].includes(t)) &&
    !((boneBlast || boneCage || hexblast) && ['Duration','Cascadable'].includes(t)) &&
    !(t === 'Duration' && poisonburst) &&
    !(poisonburst && ['Projectile','ProjectilesFromUser'].includes(t)) &&
    !(t === 'Duration' && reapSweep) &&
    !(t === 'Chains' && primaryArrow) &&
    !(t === 'Chains' && directChain) &&
    !(directArea && ['ConsumesInfusion','Cascadable'].includes(t)) &&
    !(baseNova && ['Duration','Area','ConsumesInfusion','Cascadable','CreatesGroundEffect'].includes(t))) ||
    (t === 'Travel' && !(types.includes('Strike') && singleWeapon === true) && !meleeImpact && !separateMelee && !leapSlam));
  if (deliveryDeferred.length) dpsReasons.push('Whole-skill hit multiplicity or timing is unresolved for ' + deliveryDeferred.join(', ') + '.');
  if (types.includes('Cooldown') && !grenade && !disengage && !groundImpact) dpsReasons.push('Cooldown-limited activation timing is unresolved.');
  for (const value of lines) {
    const line = record(value);
    const ids = Array.isArray(line?.sourceIds) ? line.sourceIds.filter((id): id is string => typeof id === 'string') : [];
    if (ids.length === 1 && ids[0] === 'dummy_stat_display_nothing') {
      const value = record(line?.valuesById)?.dummy_stat_display_nothing;
      if (value === undefined || value === 0) continue;
    }
    // Translation-only quality display IDs accompany some radius/duration
    // lines. They carry no damage operation of their own.
    const effectIds = withoutPairedActiveDisplayIds(ids);
    if (bellHit && statSetId === 'TempestBellShockwavePlayer' && effectIds.length === 1) {
      const source = effectIds[0];
      const amount = record(line?.valuesById)?.[source];
      if (source === 'bell_shockwave_cooldown_ms' && amount === 300 ||
          source === 'tempest_bell_area_of_effect_+%_final_per_1_unit_of_knockback' && amount === 30) continue;
      if (source === 'tempest_bell_physical_damage_%_as_elemental_per_ailment' && amount === 30 &&
          typeof context?.supportCombat?.bellFireAilment === 'boolean' &&
          typeof context.supportCombat.bellColdAilment === 'boolean' &&
          typeof context.supportCombat.bellLightningAilment === 'boolean') continue;
    }
    if (Array.isArray(statSet?.staticLines) && statSet.staticLines.includes(value) &&
        readHitTerm(line, 'static')) continue;
    if (ids.length === 1 && reviewedConditionalStrike(ids[0])) continue;
    if (spark && ids.length === 1 && ['base_skill_effect_duration','base_number_of_projectiles',
      'spark_min_time_between_target_clearing_ms'].includes(ids[0]!)) continue;
    if (groundImpact && ids.length === 1 && ['base_skill_effect_duration',
      'display_skill_hits_with_both_weapons_when_dual_wielding'].includes(ids[0]!)) continue;
    if (delayedArrow && ids.length === 1 && ['base_skill_effect_duration', 'active_skill_ignite_proliferation_radius',
      'active_skill_shock_as_though_damage_+%_final'].includes(ids[0]!)) continue;
    if (triggeredStrike || repeatedStrike || chargedSlash || unchargedGlacialLance || multiHitProjectiles) continue;
    if (unsealedSalvo && ids.length === 1 && ['base_maximum_seals_for_skill',
      'base_modifiers_to_number_of_projectiles_instead_apply_to_repeats','base_skill_seal_gain_interval_ms'].includes(ids[0]!)) continue;
    if (unchargedLightningSpear && ids.length === 1 && ['lightning_burst_display',
      'lightning_spear_additional_number_to_split_when_charged','projectiles_can_split_from_terrain',
      'projectiles_cannot_fork'].includes(ids[0]!)) continue;
    if (unchargedFlicker && ids.length > 0 && ids.every(id => ['cannot_gain_power_charges_during_skill',
      'flicker_strike_additional_flickers_from_power_charges','flicker_strike_repeat_attack_speed_+%_final'].includes(id))) continue;
    if (primaryProjectileHit && ids.length === 1 && ids[0] === 'always_pierce') continue;
    if (freezingShards && ids.length === 1 && ids[0] === 'base_number_of_projectiles') continue;
    if (rollingSlam || strikeSequence || disengage || grenade || frostDarts || hexblast || boneCage || boneBlast && ids.length === 1 && ids[0] === 'base_skill_effect_duration') continue;
    if (arc && ids.length === 1 && ['arc_chains_gained_from_infusion_consumption',
      'arc_damage_+%_final_from_infusion_consumption', 'number_of_chains'].includes(ids[0]!)) continue;
    if (cullingStrike && ids.length === 1 && (ids[0] === 'skill_maximum_culling_dashes' ||
        /^skill_grant_X_(?:power|frenzy)_charges_against_(?:normal_and_magic_monsters|rare_monsters|unique_monsters)$/.test(ids[0]!))) continue;
    if (reapSweep && ids.length === 1 && ['base_skill_effect_duration', 'kill_enemy_on_hit_if_under_10%_life',
      'active_skill_life_gained_on_cull'].includes(ids[0]!)) continue;
    if (meleeImpact && ids.length === 1 && ids[0] === 'skill_minimum_use_time_ms') continue;
    if ((separateMelee || leapSlam) && ids.length === 1 &&
        ['base_skill_detonation_time','skill_minimum_use_time_ms','skill_added_attack_time_by_distance_ms'].includes(ids[0]!)) continue;
    if (primaryStrike && ids.length === 1 &&
        ['active_skill_knockback_distance_+%_final','consume_parry_debuff_on_hit_to_gain_X_frenzy_charges'].includes(ids[0]!)) continue;
    if (directChain && ids.length > 0 && ids.every(id =>
      ['active_skill_damage_+%_final_per_time_chained','blood_tendrils_beam_count',
        'quality_display_exsanguinate_beam_targets_is_gem','inflict_%_of_damage_as_corrupted_blood_on_hit',
        'number_of_chains'].includes(id))) continue;
    if (directWave && ids.length === 1 && ids[0] === 'base_chance_to_daze_%') continue;
    if (primaryArrow && ids.length > 0 && ids.every(id =>
      ['base_projectiles_cannot_chain','lightning_arrow_maximum_number_of_extra_targets',
        'quality_display_lightning_arrow_is_gem'].includes(id))) continue;
    if (kind === 'attack' && effectIds.length === 1 &&
        effectIds[0] === 'supplementary_stat_container_attack_speed_+%_final' &&
        typeof supplementaryAttackSpeed === 'number') continue;
    if (kind === 'attack' && shieldDamageResolved === true && effectIds.length === 2) {
      const minimum = effectIds.find(id => /^off_hand_(?:minimum_added_physical_damage_per_\d+_shield_(?:armour|evasion|armour_and_evasion_rating)|weapon_minimum_physical_damage)$/.test(id));
      if (minimum && effectIds.includes(minimum.replace('minimum', 'maximum'))) continue;
    }
    if (ids.length === 1 && conversions?.some(part =>
        ids[0] === `active_skill_base_physical_damage_%_to_convert_to_${part.destination}`)) continue;
    if (kind === 'spell' && ids.length === 1 && ids[0] === 'base_spell_cast_time_ms' && additiveCastTime !== undefined) continue;
    if (defaultStrike && ids.length === 1 && ids[0] === 'melee_range_+') continue;
    if (directAttack && ids.length === 1 && ['active_skill_attack_speed_+%_final_while_dual_wielding',
      'number_of_additional_chains_when_ambushing', 'poisons_you_inflict_can_stack_infintely'].includes(ids[0]!)) continue;
    if (singleArmourBreakStrike && ids.length === 1 &&
        ['apply_X_armour_break_on_hit','active_skill_attack_speed_+%_final_while_dual_wielding'].includes(ids[0]!)) continue;
    // Weakness and its immunity affect the target's subsequent state. The
    // dual-wield modifier applies only when both weapons hit separately.
    if (ids.length === 1 && ids[0] === 'apply_weakness_for_%_of_max_health_on_hit') continue;
    // Charge generation follows the hit; the current charge count is not a
    // multiplier in the modeled hit formula.
    if (ids.length === 1 && ids[0] === 'chance_to_gain_1_more_charge_%') continue;
    if (kind === 'attack' && ids.length === 1 && ids[0] === 'global_always_hit' &&
        record(line?.valuesById)?.global_always_hit === 1) continue;
    if (ids.length === 1 && ['kill_enemy_on_hit_if_under_10%_life', 'active_skill_life_gained_on_cull'].includes(ids[0]!)) {
      dpsReasons.push('Culling and recovery are excluded from whole-skill damage.');
      continue;
    }
    if (ids.length === 2 && ids.includes('display_skill_hits_with_both_weapons_when_dual_wielding') &&
        ids.includes('active_skill_damage_+%_final_while_dual_wielding')) {
      if (singleWeapon !== true) {
        hitReasons.push('Dual-wield hit scaling is unresolved.');
        dpsReasons.push('Dual-wield hit multiplicity is unresolved.');
      }
      continue;
    }
    const isSpellRange = kind === 'spell' && ids.length === 2 && ['physical','fire','cold','lightning','chaos'].some(element =>
      ids.includes('spell_minimum_base_' + element + '_damage') && ids.includes('spell_maximum_base_' + element + '_damage'));
    // Pin magnitude and permission affect the resulting debuff, not the
    // physical damage of the landed hit. Duration still gates whole-skill DPS.
    if (effectIds.length > 0 && effectIds.every(id => ['active_skill_pins_as_though_dealt_damage_+%_final',
      'base_all_damage_can_pin'].includes(id))) continue;
    // Radius, ailment magnitude and knockback do not change one hit's damage.
    const independent = independentActiveHitEffects(effectIds);
    if (effectIds.length && effectIds.every(isHitOnlyActiveEffect)) {
      dpsReasons.push('Separate delivery or timing is unresolved: ' + effectIds.join(', ') + '.');
      continue;
    }
    if (kind === 'spell' && spellSecondaryEffect(effectIds)) {
      dpsReasons.push('Separate spell utility or damage-over-time mechanics are unresolved: ' + effectIds.join(', ') + '.');
      continue;
    }
    if (isSpellRange || independent || isHitNeutralDescription(effectIds, line?.text) ||
        effectIds.every(isNonHitActiveEffect) && effectIds.length > 0 ||
        kind === 'attack' && independentAttackHitEffects(effectIds, singleWeapon)) continue;
    const deferred = ids.length > 0 && ids.every(id => /^(?:base_number_of_projectiles|base_skill_effect_duration|always_pierce|number_of_chains)$/.test(id));
    if (deferred) { dpsReasons.push('Deferred delivery effect: ' + ids.join(', ') + '.'); continue; }
    hitReasons.push('Unreviewed active skill effect: ' + (ids.join(', ') || stringValue(line?.text) || 'missing source identity') + '.');
  }
  return { definitionId, statSetId, level, actor: 'player', ...(bellHit ? { singleEventOnly: true } : {}), ...(alwaysHits ? { alwaysHits: true } : {}),
    delivery: types.includes('Projectile') ? 'projectile' : types.includes('Strike') ? 'strike' : kind === 'spell' ? 'spell' : 'other',
    formula: kind === 'attack' ? 'weapon' : 'spell-base', hitReasons, dpsReasons };
}

