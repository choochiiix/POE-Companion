/**
 * Effects on ailments, stun, parry and subsequent target state do not change
 * the damage of the initiating hit. This classification alone does not
 * establish delivery, sustained damage, resource costs or ailment DPS.
 */
const nonHitEffects = new Set([
  'cannot_cause_bleeding',
  'cannot_heavy_stun',
  'cannot_impale',
  'cannot_extract_impale',
  'never_ignite',
  'never_freeze',
  'always_ignite',
  'active_skill_never_freeze_shock_ignite',
  'inflict_impale_X_times_on_hit',
  'base_skill_applies_parry',
  'active_skill_ignite_duration_+%_final',
  'cold_damage_can_inflict_bleeding',
  'cannot_pin',
  'always_light_stun',
  'base_aggravate_bleeding_on_attack_hit_chance_%',
  'poisons_you_inflict_can_stack_infintely',
  'active_skill_base_slow_debuff_movement_speed_+%_final',
]);

// These affect delivery, timing, resources or subsequent target state.
// Their effect on whole-skill DPS requires a separate decision.
const hitOnlyEffects = new Set([
  'projectiles_cannot_fork',
  'base_projectiles_cannot_chain',
  'projectile_base_number_of_targets_to_pierce',
  'number_of_projectiles_cannot_be_modified',
  'base_number_of_crossbow_bolts',
  'base_number_of_projectiles',
  'number_of_chains',
  'always_pierce',
  'base_skill_effect_duration',
  'base_skill_detonation_time',
  'base_secondary_skill_effect_duration',
  'base_remnant_duration_ms',
  'skill_minimum_use_time_ms',
  'active_skill_generates_mp_%_glory_per_attack_hit',
  'glory_generated_from_unique_monsters_+%_final',
  'apply_X_armour_break_on_hit',
  'killing_blows_will_slice_enemies',
  'skill_curses_cannot_apply_to_targets_above_level',
]);

export function isNonHitActiveEffect(id: string): boolean {
  return nonHitEffects.has(id);
}

export function isHitOnlyActiveEffect(id: string): boolean {
  return hitOnlyEffects.has(id);
}

/** Remove a display companion only when its actual stat is on the same line. */
export function withoutPairedActiveDisplayIds(ids: readonly string[]): string[] {
  const pairs: Readonly<Record<string, string>> = {
    quality_display_active_skill_base_area_of_effect_radius_is_gem: 'active_skill_base_area_of_effect_radius',
    quality_display_active_skill_base_secondary_area_of_effect_radius_is_gem: 'active_skill_base_secondary_area_of_effect_radius',
    quality_display_base_skill_effect_duration_is_gem: 'base_skill_effect_duration',
    'quality_display_active_skill_pins_as_though_dealt_damage_+%_final_is_gem':
      'active_skill_pins_as_though_dealt_damage_+%_final',
  };
  return ids.filter(id => !pairs[id] || !ids.includes(pairs[id]!));
}

/**
 * The generic description ID can represent mechanics as well as display text.
 * Recognize only complete descriptions that leave the initiating hit intact.
 * This does not establish DPS, delivery, or resource eligibility.
 */
export function isHitNeutralDescription(ids: readonly string[], text: unknown): boolean {
  if (ids.length !== 1 || ids[0] !== 'skill_specific_stat_description_mode' || typeof text !== 'string') return false;
  const line = text.trim().replace(/\s+/g, ' ');
  return [
    /^Cannot otherwise inflict Poison$/i,
    /^Cannot be Knocked Back while Channelling$/i,
    /^Applies Immune to Weakness on Hit Immune to Weakness is removed when the target is Heavy Stunned$/i,
    /^\d+(?:\.\d+)?% (?:more|increased|reduced|less) Area of Effect$/i,
    /^Normal and Magic monsters grant \d+ Frenzy Charge[s]? Rare monsters grant \d+ Frenzy Charge[s]? Unique monsters grant \d+ Frenzy Charge[s]?$/i,
  ].some(pattern => pattern.test(line));
}
