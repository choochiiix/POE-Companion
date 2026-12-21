import type { Poe2CalculationInput } from '../../../../calculation-engine/poe2/index.ts';
import { defaultProjectileAttack, independentAttackHitEffects, isDefaultMeleeStrike, isDirectProjectileAttack, selectedIntrinsicPhysicalConversion } from './attack-profile.ts';
import { additiveSpellCastTimeSeconds, reviewedSpellDelivery, spellSecondaryEffect, spellSeparateEffectFlag } from './spell-delivery-profile.ts';
import { isHitNeutralDescription, isHitOnlyActiveEffect, isNonHitActiveEffect, withoutPairedActiveDisplayIds } from './non-hit-active-effects.ts';
import { selectedSupplementaryAttackSpeed } from './selected-attack-speed.ts';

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
): NonNullable<Poe2CalculationInput['skill']>['mechanicProfile'] {
  const definitionId = stringValue(definition?.id);
  const statSetId = stringValue(statSet?.id);
  if (!definitionId || !statSetId || !levelRow) return undefined;
  const types = Array.isArray(definition?.types) ? definition.types.filter((t): t is string => typeof t === 'string') : [];
  const hitReasons: string[] = [];
  const dpsReasons: string[] = [];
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
  const intrinsicConversion = kind === 'attack' && selectedIntrinsicPhysicalConversion(lines);
  const additiveCastTime = kind === 'spell' && statSet ? additiveSpellCastTimeSeconds(statSet, levelRow) : undefined;
  const sourceIds = lines.flatMap(value => {
    const ids = record(value)?.sourceIds;
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  });
  const alwaysHits = kind === 'attack' && lines.some(value => {
    const line = record(value);
    const ids = line?.sourceIds;
    return Array.isArray(ids) && ids.length === 1 && ids[0] === 'global_always_hit' &&
      record(line?.valuesById)?.global_always_hit === 1;
  });
  const defaultStrike = kind === 'attack' && isDefaultMeleeStrike(gemSourceId, types, sourceIds, singleWeapon);
  const defaultShot = kind === 'attack' ? defaultProjectileAttack(gemSourceId, types, sourceIds) : undefined;
  const directAttack = kind === 'attack' && isDirectProjectileAttack(types, sourceIds, singleWeapon);
  const impactSpell = kind === 'spell' && !!definition && !!statSet && reviewedSpellDelivery(definition, statSet, levelRow);
  if (kind === 'attack' && finite(levelRow.additionalAttackTime) === undefined && !defaultStrike && !defaultShot)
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
  const directArea = kind === 'spell' && types.includes('Area') &&
    types.every(type => directAreaTypes.has(type)) &&
    sourceIds.some(id => /^spell_minimum_base_/.test(id)) &&
    sourceIds.every(rangeOrRadius) &&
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
          ids.every(id => typeof id === 'string' && rangeOrRadius(id));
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
  const separateSpellFlags = kind === 'spell' ? types.filter(spellSeparateEffectFlag) : [];
  if (separateSpellFlags.length) dpsReasons.push('Separate spell effects or delivery are unresolved for ' + separateSpellFlags.join(', ') + '.');
  const unknownTypes = types.filter(t => !knownTypes.has(t) && !separateSpellFlags.includes(t) &&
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
    !(directProjectile && ['Projectile','ProjectilesFromUser'].includes(t)) &&
    !((defaultShot || directAttack || impactSpell) && ['Projectile','ProjectilesFromUser'].includes(t)) &&
    !(t === 'Area' && (singleArmourBreakStrike || defaultStrike || directArea || impactSpell)) &&
    !(directArea && ['ConsumesInfusion','Cascadable'].includes(t)) &&
    !(baseNova && ['Duration','Area','ConsumesInfusion','Cascadable','CreatesGroundEffect'].includes(t))) ||
    (t === 'Travel' && !(types.includes('Strike') && singleWeapon === true)));
  if (deliveryDeferred.length) dpsReasons.push('Whole-skill hit multiplicity or timing is unresolved for ' + deliveryDeferred.join(', ') + '.');
  if (types.includes('Cooldown')) dpsReasons.push('Cooldown-limited activation timing is unresolved.');
  for (const value of lines) {
    const line = record(value);
    const ids = Array.isArray(line?.sourceIds) ? line.sourceIds.filter((id): id is string => typeof id === 'string') : [];
    // Translation-only quality display IDs accompany some radius/duration
    // lines. They carry no damage operation of their own.
    const effectIds = withoutPairedActiveDisplayIds(ids);
    if (kind === 'attack' && effectIds.length === 1 &&
        effectIds[0] === 'supplementary_stat_container_attack_speed_+%_final' &&
        typeof supplementaryAttackSpeed === 'number') continue;
    if (kind === 'attack' && shieldDamageResolved === true && effectIds.length === 2) {
      const minimum = effectIds.find(id => /^off_hand_(?:minimum_added_physical_damage_per_\d+_shield_(?:armour|evasion|armour_and_evasion_rating)|weapon_minimum_physical_damage)$/.test(id));
      if (minimum && effectIds.includes(minimum.replace('minimum', 'maximum'))) continue;
    }
    if (intrinsicConversion && ids.length === 1 &&
        ids[0] === `active_skill_base_physical_damage_%_to_convert_to_${intrinsicConversion.destination}`) continue;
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
  return { definitionId, statSetId, level, actor: 'player', ...(alwaysHits ? { alwaysHits: true } : {}),
    delivery: types.includes('Projectile') ? 'projectile' : types.includes('Strike') ? 'strike' : kind === 'spell' ? 'spell' : 'other',
    formula: kind === 'attack' ? 'weapon' : 'spell-base', hitReasons, dpsReasons };
}
