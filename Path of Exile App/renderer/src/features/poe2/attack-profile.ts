/** Source timing is in seconds. Skill speed is a separate percentage modifier. */
export function resolveAttackTiming(
  weaponTime: number | undefined,
  additionalAttackTime: number | undefined,
  attackSpeedModifier: number | undefined,
): { baseTime: number; baseSpeedModifier: number } | undefined {
  if (weaponTime === undefined || !Number.isFinite(weaponTime) || weaponTime <= 0 ||
      additionalAttackTime === undefined || !Number.isFinite(additionalAttackTime) ||
      (attackSpeedModifier !== undefined && !Number.isFinite(attackSpeedModifier)) ||
      (attackSpeedModifier ?? 0) <= -100) return undefined;
  const baseTime = weaponTime + additionalAttackTime;
  if (baseTime <= 0) return undefined;
  return { baseTime, baseSpeedModifier: attackSpeedModifier ?? 0 };
}

/** A direct strike with only target-state or utility effects has one modeled hit. */
export function isSingleMeleeStrike(
  types: readonly string[],
  sourceIds: readonly string[],
  singleWeapon: boolean | undefined,
): boolean {
  const strikeFlags = new Set(['Attack', 'Hit', 'Strike', 'Melee', 'Area', 'Physical',
    'Fire', 'Cold', 'Lightning', 'Chaos', 'AttackInPlace', 'Totemable']);
  const utility = new Set(['apply_X_armour_break_on_hit', 'global_knockback',
    'active_skill_attack_speed_+%_final_while_dual_wielding',
    'active_skill_base_area_of_effect_radius']);
  return singleWeapon === true && types.includes('Attack') && types.includes('Hit') &&
    types.includes('Strike') && types.includes('Melee') &&
    (!types.includes('Area') || sourceIds.includes('apply_X_armour_break_on_hit')) &&
    types.every(type => strikeFlags.has(type)) && sourceIds.every(id => utility.has(id));
}


/** Default weapon strikes have no secondary stat effects or added attack time. */
export function isDefaultMeleeStrike(
  gemSourceId: string | undefined,
  types: readonly string[],
  sourceIds: readonly string[],
  singleWeapon: boolean | undefined,
): boolean {
  // The pinned item metadata namespace identifies the game's default attacks.
  return !!gemSourceId?.startsWith('Metadata/Items/Gem/SkillGemPlayerDefault') &&
    singleWeapon === true && sourceIds.every(id => id === 'melee_range_+') &&
    types.includes('Attack') && types.includes('Hit') && types.includes('Strike') &&
    types.includes('Melee') &&
    types.every(type => ['Attack', 'Hit', 'Strike', 'Melee', 'Area', 'AttackInPlace', 'Spear'].includes(type));
}


/** Default bow and crossbow shots have a direct projectile hit. Reload timing
 * remains a separate concern for crossbows. */
export function defaultProjectileAttack(
  gemSourceId: string | undefined,
  types: readonly string[],
  sourceIds: readonly string[],
): 'bow' | 'crossbow' | undefined {
  if (!gemSourceId?.startsWith('Metadata/Items/Gem/SkillGemPlayerDefault') ||
      sourceIds.length !== 0 || !types.includes('Attack') || !types.includes('Hit') ||
      !types.includes('Projectile') || !types.includes('ProjectilesFromUser')) return undefined;
  const allowed = new Set(['Attack', 'Hit', 'RangedAttack', 'Projectile', 'ProjectilesFromUser',
    'MirageArcherCanUse', 'Barrageable', 'UsableWhileMoving', 'Bow', 'CrossbowSkill', 'Totemable']);
  if (!types.every(type => allowed.has(type))) return undefined;
  if (types.includes('Bow') && !types.includes('CrossbowSkill')) return 'bow';
  if (types.includes('CrossbowSkill') && !types.includes('Bow')) return 'crossbow';
  return undefined;
}

/** Single-target projectile attacks whose source effects only change chaining,
 * ailments or dual-wield speed. These do not add hits to the initial target.
 * The caller must still resolve weapon requirements and per-level timing.
 */
export function isDirectProjectileAttack(
  types: readonly string[],
  sourceIds: readonly string[],
  singleWeapon: boolean | undefined,
): boolean {
  const allowedTypes = new Set(['Attack', 'Hit', 'RangedAttack', 'Projectile',
    'ProjectilesFromUser', 'UsableWhileMoving', 'Physical', 'Fire', 'Cold', 'Lightning',
    'Chaos', 'ProjectileSpeed', 'Totemable', 'Triggerable', 'Barrageable', 'Bow']);
  const utility = new Set(['active_skill_attack_speed_+%_final_while_dual_wielding',
    'number_of_additional_chains_when_ambushing', 'poisons_you_inflict_can_stack_infintely',
    'skill_specific_stat_description_mode']);
  return singleWeapon === true && ['Attack', 'Hit', 'Projectile', 'ProjectilesFromUser', 'RangedAttack']
    .every(type => types.includes(type)) && types.every(type => allowedTypes.has(type)) &&
    sourceIds.includes('poisons_you_inflict_can_stack_infintely') &&
    sourceIds.every(id => utility.has(id));
}

/**
 * Bow attacks with a primary arrow and a secondary effect directed away
 * from its impact. The secondary targets do not add hits to the primary
 * target. Require the pinned description and stat identities as well as tags.
 */
export function isPrimaryArrowWithSecondaryTargets(
  types: readonly string[],
  sourceIds: readonly string[],
  description: unknown,
): boolean {
  if (typeof description !== 'string' ||
      !['Attack', 'Hit', 'RangedAttack', 'Projectile', 'ProjectilesFromUser', 'Bow']
        .every(type => types.includes(type))) return false;
  const ice = /^Fire an icy arrow that sprays a cone of ice shards when it hits a target\.$/.test(description);
  const lightning = /^Fire a charged arrow at the target\. On hitting an enemy or wall, the arrow will fire Chaining Lightning beams at nearby enemies\.$/.test(description);
  if (!ice && !lightning) return false;
  const allowedTypes = new Set(['Attack','Hit','RangedAttack','Projectile','ProjectilesFromUser',
    'Bow','UsableWhileMoving','Triggerable','MirageArcherCanUse','Totemable','Barrageable',
    'Cold','Lightning', ...(lightning ? ['Area','Chains','CanBecomeArrowRain'] : [])]);
  const allowedStats = new Set(['active_skill_base_physical_damage_%_to_convert_to_cold',
    'active_skill_base_physical_damage_%_to_convert_to_lightning',
    'active_skill_chill_effect_+%_final','active_skill_hit_damage_freeze_multiplier_+%_final',
    ...(lightning ? ['active_skill_base_area_of_effect_radius','base_projectiles_cannot_chain',
      'lightning_arrow_maximum_number_of_extra_targets','quality_display_lightning_arrow_is_gem'] : [])]);
  return types.every(type => allowedTypes.has(type)) && sourceIds.every(id => allowedStats.has(id));
}

/** Single directional attack waves. Movement changes the character's position
 * and the daze/knockback effects change target state after the hit.
 */
export function isDirectAttackWave(
  types: readonly string[],
  sourceIds: readonly string[],
  description: unknown,
): boolean {
  if (typeof description !== 'string' ||
      !['Attack','Hit','Melee','Area'].every(type => types.includes(type))) return false;
  const frost = /^Flip backwards and send forth a Freezing wave in front of you, immediately Freezing enemies which are Primed for Freeze\.$/.test(description);
  const wind = /^Batter enemies at range by generating a gust of wind as you swing\. Enemies will be Dazed and Knocked Back based on how close they are to you\.$/.test(description);
  if (!frost && !wind) return false;
  const allowedTypes = new Set(['Attack','Hit','Melee','Area','Cold','AttackInPlaceIsDefault',
    'Movement','Jumping','CanCancelActions','Wind']);
  const allowedStats = new Set(['active_skill_base_area_of_effect_radius',
    'active_skill_base_physical_damage_%_to_convert_to_cold','active_skill_chill_effect_+%_final',
    'active_skill_hit_damage_freeze_multiplier_+%_final','active_skill_hit_damage_stun_multiplier_+%_final',
    'base_chance_to_daze_%','global_knockback']);
  return types.every(type => allowedTypes.has(type)) && sourceIds.every(id => allowedStats.has(id));
}

/**
 * The primary strike of these skills is a separate source stat set from
 * their conditional explosion or shockwave. Only that selected strike is
 * modeled here. The separate source set retains its own eligibility checks.
 */
export function isPrimaryConditionalStrike(
  definitionId: unknown,
  selectedSetId: unknown,
  types: readonly string[],
  sourceIds: readonly string[],
): boolean {
  const primarySets: Readonly<Record<string, string>> = {
    blade_of_night: 'BladeOfNightPlayer',
    blood_hunt: 'BloodHuntPlayer',
    engage: 'EngagePlayer',
    fangs_of_frost: 'FangsOfFrostPlayer',
    shattering_palm: 'ShatteringPalmPlayer',
    siphoning_strike: 'SiphoningStrikePlayer',
  };
  if (typeof definitionId !== 'string' || primarySets[definitionId] !== selectedSetId ||
      !['Attack','Hit','Strike','Melee','Area'].every(type => types.includes(type))) return false;
  const allowedTypes = new Set(['Attack','Hit','Strike','Melee','Area','AttackInPlace',
    'Movement','Physical','Spear','CannotSpiritStrike','SkillConsumesBleeding',
    'GeneratesCharges','CanCancelActions','SkillConsumesParried','Cold','Lightning',
    'SkillConsumesShock', 'CreatesGroundEffect', 'Duration']);
  const allowedStats = new Set(['active_skill_attack_speed_+%_final_while_dual_wielding',
    'melee_range_+','active_skill_hit_damage_stun_multiplier_+%_final',
    'active_skill_knockback_distance_+%_final','display_skill_hits_with_both_weapons_when_dual_wielding',
    'active_skill_damage_+%_final_while_dual_wielding','global_knockback',
    'consume_parry_debuff_on_hit_to_gain_X_frenzy_charges',
    'active_skill_base_area_of_effect_radius','active_skill_base_physical_damage_%_to_convert_to_cold',
    'global_always_hit', 'active_skill_chill_effect_+%_final',
    'active_skill_hit_damage_freeze_multiplier_+%_final']);
  return types.every(type => allowedTypes.has(type)) && sourceIds.every(id => allowedStats.has(id));
}

/** Source effects that do not change the damage of one landed attack hit.
 * Delivery effects still require separate whole-activation checks.
 */
export function independentAttackHitEffects(
  ids: readonly string[],
  singleWeapon: boolean | undefined,
): boolean {
  const utility = new Set([
    'active_skill_base_area_of_effect_radius',
    'active_skill_base_secondary_area_of_effect_radius',
    'active_skill_base_tertiary_area_of_effect_radius',
    'active_skill_hit_damage_stun_multiplier_+%_final',
    'active_skill_chill_effect_+%_final',
    'active_skill_hit_damage_freeze_multiplier_+%_final',
    'active_skill_shock_chance_+%_final',
    'active_skill_ignite_chance_+%_final',
    'active_skill_projectile_speed_+%_final',
    'global_knockback', 'global_maim_on_hit', 'global_bleed_on_hit',
    'cannot_daze', 'melee_range_+', 'base_chance_to_poison_on_hit_%',
  ]);
  const singleWeaponOnly = new Set([
    'active_skill_attack_speed_+%_final_while_dual_wielding',
    'active_skill_damage_+%_final_while_dual_wielding',
    'display_skill_hits_with_both_weapons_when_dual_wielding',
  ]);
  return ids.length > 0 && ids.every(id => utility.has(id) ||
    (singleWeapon === true && singleWeaponOnly.has(id)));
}

export type IntrinsicElement = 'fire' | 'cold' | 'lightning' | 'chaos';

/** Read only an explicit skill-local physical conversion stat. Composite lines,
 * gain-as effects and missing values require separate handling.
 */
export function intrinsicPhysicalConversion(
  ids: readonly string[],
  values: Readonly<Record<string, unknown>>,
): { destination: IntrinsicElement; percent: number } | undefined {
  if (ids.length !== 1) return undefined;
  const id = ids[0]!;
  const match = /^active_skill_base_physical_damage_%_to_convert_to_(fire|cold|lightning|chaos)$/.exec(id);
  const percent = values[id];
  if (!match || typeof percent !== 'number' || !Number.isFinite(percent) || percent < 0 || percent > 100)
    return undefined;
  return { destination: match[1] as IntrinsicElement, percent };
}

/** Match the entire group before using any member. Ambiguous or overflowing
 * pools remain unresolved, including when just one destination is malformed. */
export function selectedPhysicalConversions(
  lines: readonly unknown[],
): { destination: IntrinsicElement; percent: number }[] | undefined {
  const candidates = lines.flatMap(value => {
    if (!value || typeof value !== 'object') return [];
    const line = value as { sourceIds?: unknown; valuesById?: unknown };
    if (!Array.isArray(line.sourceIds) || !line.sourceIds.some(id => typeof id === 'string' &&
      /^active_skill_base_physical_damage_%_to_convert_to_(fire|cold|lightning|chaos)$/.test(id))) return [];
    return [line];
  });
  const pool: { destination: IntrinsicElement; percent: number }[] = [];
  for (const line of candidates) {
    if (!line.valuesById || typeof line.valuesById !== 'object') return undefined;
    const part = intrinsicPhysicalConversion(line.sourceIds as string[], line.valuesById as Record<string, unknown>);
    if (!part || pool.some(item => item.destination === part.destination)) return undefined;
    pool.push(part);
  }
  return pool.length && pool.reduce((sum, part) => sum + part.percent, 0) <= 100 ? pool : undefined;
}

export function selectedIntrinsicPhysicalConversion(lines: readonly unknown[]) {
  const pool = selectedPhysicalConversions(lines);
  return pool?.length === 1 ? pool[0] : undefined;
}

/** Split a single physical source before damage modifiers. Apply modifiers
 * matching the destination damage type to each resulting portion.
 */
export function splitIntrinsicPhysicalRange(
  range: { min: number; max: number },
  conversion: { destination: IntrinsicElement; percent: number },
): { source: 'physical'; destination: 'physical' | IntrinsicElement; min: number; max: number }[] | undefined {
  if (![range.min, range.max, conversion.percent].every(Number.isFinite) ||
      range.min < 0 || range.max < range.min || conversion.percent < 0 || conversion.percent > 100)
    return undefined;
  const fraction = conversion.percent / 100;
  return [
    { source: 'physical', destination: 'physical', min: range.min * ((100 - conversion.percent) / 100), max: range.max * ((100 - conversion.percent) / 100) },
    { source: 'physical', destination: conversion.destination, min: range.min * fraction, max: range.max * fraction },
  ];
}
