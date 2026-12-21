import type { Poe2Stat, Poe2Modifier, Poe2IssueDomain } from './model.ts';
import { poe2ReservationSkillType } from './scoped-spirit-efficiency.ts';

export interface DeferredItemStatFamily {
  readonly family: 'other-actor' | 'recovery' | 'ailment' | 'routing' | 'conditional-offence' |
    'separate-mechanic';
  readonly domains: readonly Poe2IssueDomain[];
}

// Exact source identities. A matching sibling never exempts the rest of a mod.
const deferredItemStats: Readonly<Record<string, DeferredItemStatFamily>> = Object.fromEntries([
  ...['fire', 'cold', 'lightning'].map(type => [
    `non_skill_base_all_damage_%_to_gain_as_${type}`, { family: 'routing', domains: ['offence'] },
  ] as const),
  ...[
    'allies_in_presence_life_regeneration_rate_per_minute',
    'minion_skill_gem_level_+', 'minion_maximum_life_+%', 'minion_attack_and_cast_speed_+%',
    'minion_chaos_resistance_%', 'minion_critical_strike_multiplier_+', 'minion_damage_+%',
    'minion_elemental_resistance_%', 'minion_additional_physical_damage_reduction_%',
    'minion_skill_area_of_effect_+%', 'minion_critical_strike_chance_+%',
    'companion_damage_+%', 'companion_maximum_life_+%',
    'allies_in_presence_attack_minimum_added_physical_damage', 'allies_in_presence_attack_maximum_added_physical_damage',
    'allies_in_presence_attack_minimum_added_fire_damage', 'allies_in_presence_attack_maximum_added_fire_damage',
    'allies_in_presence_attack_minimum_added_cold_damage', 'allies_in_presence_attack_maximum_added_cold_damage',
    'allies_in_presence_attack_minimum_added_lightning_damage', 'allies_in_presence_attack_maximum_added_lightning_damage',
    'allies_in_presence_damage_+%', 'allies_in_presence_resist_all_elements_%',
    'allies_in_presence_critical_strike_chance_+%', 'allies_in_presence_critical_strike_multiplier_+',
    'allies_in_presence_attack_speed_+%', 'allies_in_presence_cast_speed_+%',
  ].map(id => [id, { family: 'other-actor', domains: ['minion'] }] as const),
  ...[
    'base_life_regeneration_rate_per_minute', 'mana_regeneration_rate_+%', 'life_regeneration_rate_+%',
    'base_life_gained_on_enemy_death', 'base_mana_gained_on_enemy_death', 'base_life_leech_amount_+%',
    'base_mana_leech_amount_+%', 'base_life_leech_from_physical_attack_damage_permyriad',
    'local_life_leech_from_physical_damage_permyriad', 'base_mana_leech_from_physical_attack_damage_permyriad',
    'local_mana_leech_from_physical_damage_permyriad', 'base_life_gain_per_target', 'local_life_gain_per_target',
    'recover_%_maximum_life_on_kill', 'maximum_mana_%_gained_on_kill',
    'energy_shield_recharge_rate_+%', 'energy_shield_delay_-%',
    'flask_life_recovery_rate_+%', 'flask_mana_recovery_rate_+%', 'flask_charges_used_+%',
    'flask_charges_gained_+%', 'generate_x_charges_for_any_flask_per_minute',
    'life_flask_charges_gained_+%', 'mana_flask_charges_gained_+%', 'flask_life_to_recover_+%',
    'flask_mana_to_recover_+%', 'flask_duration_+%',
  ].map(id => [id, { family: 'recovery', domains: ['recovery'] }] as const),
  ...[
    'ignite_chance_+%', 'shock_chance_+%', 'hit_damage_freeze_multiplier_+%',
    'base_damaging_ailment_effect_+%', 'ailment_chance_+%', 'ailment_effect_+%',
    'ailment_threshold_+%', 'chill_duration_+%', 'shock_duration_+%', 'shock_effect_+%',
    'base_ignite_effect_+%', 'base_poison_effect_+%', 'base_poison_duration_+%',
    'base_bleed_duration_+%', 'base_bleeding_effect_+%', 'critical_hit_damaging_ailment_effect_+%',
    'damaging_ailment_duration_+%', 'damaging_ailments_deal_damage_+%_faster',
    'ignite_shock_chill_duration_+%', 'freeze_threshold_+%', 'quarterstaff_hit_damage_freeze_multiplier_+%',
    'base_self_ignite_duration_-%', 'base_self_shock_duration_-%', 'base_self_chill_duration_-%',
    'base_self_freeze_duration_-%', 'self_bleed_duration_+%', 'self_poison_duration_+%',
    'add_%_maximum_energy_shield_to_ailment_threshold',
  ].map(id => [id, { family: 'ailment', domains: ['ailment'] }] as const),
  ...[
    'damage_taken_goes_to_life_over_4_seconds_%', 'damage_taken_goes_to_mana_%',
    'base_damage_removed_from_mana_before_life_%', 'armour_%_applies_to_fire_cold_lightning_damage',
  ].map(id => [id, { family: 'routing', domains: ['mitigation'] }] as const),
  ...[
    'damage_+%_to_rare_and_unique_enemies', 'damage_+%_while_using_charm',
    'damage_+%_if_you_have_consumed_a_corpse_recently',
    'damage_+%_against_enemies_with_fully_broken_armour',
    'projectile_damage_+%_if_youve_dealt_melee_hit_recently',
    'melee_damage_+%_if_youve_dealt_projectile_attack_hit_recently',
    'damage_+%_while_shapeshifted',
  ].map(id => [id, { family: 'conditional-offence', domains: ['offence'] }] as const),
  ...[
    'thorns_minimum_base_physical_damage', 'thorns_maximum_base_physical_damage',
    'thorns_damage_+%', 'base_chance_to_pierce_%', 'base_deflection_rating_%_of_evasion_rating',
    'chance_to_fire_1_additional_projectile_%_with_rollover_with_bow_attacks',
    'spell_skills_fire_2_additional_projectiles_final_chance_%',
    'your_slam_aftershock_chance_%', 'grenade_skill_number_of_additional_projectiles',
    'projectile_chance_to_chain_1_extra_time_from_terrain_%', 'chance_to_fork_extra_projectile_%',
    'armour_break_amount_+%', 'armour_break_and_sundered_armour_duration_+%',
    'exposure_effect_+%', 'curse_effect_+%', 'withered_magnitude_+%',
    'empowered_attack_damage_+%',
    'totem_damage_+%', 'trap_damage_+%', 'warcry_damage_+%', 'parry_damage_+%',
    'hazard_damage_+%', 'ambushing_skill_damage_+%', 'fragment_skill_damage_+%', 'plant_skill_damage_+%',
    'local_hit_damage_stun_multiplier_+%', 'hit_damage_stun_multiplier_+%',
    'add_%_maximum_energy_shield_to_stun_threshold',
  ].map(id => [id, { family: 'separate-mechanic', domains: ['offence'] }] as const),
  ...[
    'charm_duration_+%', 'charm_charges_used_+%', 'base_slow_potency_+%',
    'base_self_critical_strike_multiplier_-%',
    'local_block_chance_+%', 'block_chance_+%',
  ].map(id => [id, { family: 'separate-mechanic', domains: ['mitigation'] }] as const),
  ...[
    'presence_area_+%', 'base_skill_area_of_effect_+%', 'curse_area_of_effect_+%',
    'banner_area_of_effect_+%', 'sand_disk_area_of_effect_+%',
  ].map(id => [id, { family: 'separate-mechanic', domains: ['area'] }] as const),
  ...[
    'base_curse_duration_+%', 'skill_effect_duration_+%', 'mark_skill_duration_+%',
    'offering_duration_+%', 'parry_skill_effect_duration_+%', 'banner_duration_+%', 'shade_duration_+%',
  ].map(id => [id, { family: 'separate-mechanic', domains: ['duration'] }] as const),
  ...[
    'stun_threshold_+', 'stun_threshold_+%',
    'stun_threshold_+%_when_not_stunned_recently', 'parry_stun_threshold_+%_during_parry',
  ].map(id => [id, { family: 'separate-mechanic', domains: ['stunThreshold'] }] as const),
  ...[
    'grenade_skill_cooldown_speed_+%', 'placing_traps_cooldown_recovery_+%',
    'grenade_skill_cooldown_count_+', 'base_cooldown_speed_+%', 'warcry_cooldown_speed_+%',
    'reload_speed_+%', 'mark_use_speed_+%', 'summon_totem_cast_speed_+%', 'warcry_speed_+%',
    'base_reduce_enemy_cold_resistance_%', 'base_reduce_enemy_fire_resistance_%',
    'base_reduce_enemy_lightning_resistance_%',
  ].map(id => [id, { family: 'separate-mechanic', domains: ['offence'] }] as const),
  ...[
    'shapeshift_form_stats_effect_+%',
    'local_jewel_small_passive_in_radius_effect_+%', 'local_jewel_notable_passive_in_radius_effect_+%',
    'local_jewel_effect_base_radius', 'local_jewel_display_radius_change',
  ].map(id => [id, { family: 'separate-mechanic', domains: [] }] as const),
  ...[
    'base_number_of_crossbow_bolts', 'base_number_of_traps_allowed',
    'additional_maximum_infusion_stacks', 'base_number_of_shades_limit_+',
    'number_of_additional_maximum_impale_stacks', 'skill_additional_fissure_chance_%',
    'surpassing_chance_%_to_create_an_additional_fissure', 'hazard_rearm_surpassing_%_chance',
    'warcry_empowers_next_x_melee_attacks', 'impale_magnitude_+%',
    'surpassing_chance_%_to_extract_up_to_an_additional_impale_stack',
  ].map(id => [id, { family: 'separate-mechanic', domains: ['offence'] }] as const),
  ...[
    'gain_X_glory_when_an_enemy_is_killed', 'glory_generation_+%_for_banners',
    'energy_generated_+%', 'maximum_rage', 'gain_x_rage_on_melee_hit', 'gain_x_rage_when_hit',
    'chance_to_gain_1_more_endurance_charge_%', 'chance_to_gain_1_more_frenzy_charge_%',
    'chance_to_gain_1_more_power_charge_%', 'maximum_darkness',
  ].map(id => [id, { family: 'separate-mechanic', domains: ['offence'] }] as const),
  ...[
    'decay_inflicted_+%', 'hit_damage_pin_multiplier_+%', 'mace_hit_damage_stun_multiplier_+%',
    'mark_effect_+%', 'blind_effect_+%', 'debuff_time_passed_+%', 'curse_delay_+%',
    'knockback_distance_+%', 'base_skill_cost_life_instead_of_mana_%',
  ].map(id => [id, { family: 'separate-mechanic', domains: ['offence'] }] as const),
  ...[
    'offering_life_+%', 'totem_life_+%', 'shade_maximum_life_+%',
  ].map(id => [id, { family: 'other-actor', domains: ['minion'] }] as const),
  ...[
    'base_movement_velocity_+%',
  ].map(id => [id, { family: 'separate-mechanic', domains: ['movement'] }] as const),
  ...[
    'light_radius_+%', 'base_item_found_rarity_+%', 'charm_charges_gained_+%',
  ].map(id => [id, { family: 'separate-mechanic', domains: ['utility'] }] as const),
  ...[
    'flask_charges_gained_+%',
  ].map(id => [id, { family: 'recovery', domains: ['recovery'] }] as const),
  ...[
    'sand_disk_movement_speed_+%', 'movement_speed_penalty_+%_while_performing_action',
  ].map(id => [id, { family: 'separate-mechanic', domains: ['movement'] }] as const),
]);

/** Classifies only known separate effects. Unknown and ordinary stats stay unresolved. */
export function itemStatDeferredFamily(id: string): DeferredItemStatFamily | undefined {
  return Object.hasOwn(deferredItemStats, id) ? deferredItemStats[id] : undefined;
}

/** Context must be resolved against the selected hit and weapon before applying. */
export type ItemOffenceScope =
  | { readonly skillTag: 'bow' | 'herald' | 'triggeredSpell' }
  | { readonly delivery: 'melee' | 'projectile' }
  | { readonly weapon: 'bow' | 'crossbow' | 'dagger' | 'mace' | 'quarterstaff' | 'spear' | 'sword' };

export interface ContextualItemStat {
  readonly stats: Poe2Stat[];
  readonly kind: 'INC';
  readonly scope: ItemOffenceScope;
  readonly skillKind?: 'attack' | 'spell';
}

/** These IDs describe scope, not generic player damage. */
export function contextualItemStat(id: string): ContextualItemStat | undefined {
  if (id === 'projectile_attack_damage_+%') {
    return { stats: ['damage'], kind: 'INC', scope: { delivery: 'projectile' }, skillKind: 'attack' };
  }
  if (id === 'damage_+%_with_bow_skills') {
    return { stats: ['damage'], kind: 'INC', scope: { skillTag: 'bow' } };
  }
  if (id === 'damage_+%_with_herald_skills') {
    return { stats: ['damage'], kind: 'INC', scope: { skillTag: 'herald' } };
  }
  if (id === 'triggered_spell_spell_damage_+%') {
    return { stats: ['spellDamage'], kind: 'INC', scope: { skillTag: 'triggeredSpell' } };
  }
  if (id === 'melee_damage_+%') return { stats: ['damage'], kind: 'INC', scope: { delivery: 'melee' } };
  if (id === 'projectile_damage_+%') return { stats: ['damage'], kind: 'INC', scope: { delivery: 'projectile' } };
  if (id === 'bow_accuracy_rating_+%') return { stats: ['accuracy'], kind: 'INC', scope: { weapon: 'bow' } };
  const weapons = ['bow', 'crossbow', 'dagger', 'mace', 'quarterstaff', 'spear', 'sword'] as const;
  for (const weapon of weapons) {
    if (id === `${weapon}_damage_+%`) return { stats: ['damage'], kind: 'INC', scope: { weapon } };
  }
  return undefined;
}

export function globalItemStat(id: string): { stats: Poe2Stat[]; kind: Poe2Modifier['kind']; skillKind?: 'attack' | 'spell'; reservationSkillType?: NonNullable<Poe2Modifier['reservationSkillType']> } | undefined {
  const reservationSkillType = poe2ReservationSkillType(id);
  if (reservationSkillType) return { stats: ['reservationEfficiency'], kind: 'INC', reservationSkillType };
  if (id === 'base_spirit_reservation_efficiency_+%') return { stats: ['spiritReservationEfficiency'], kind: 'INC' };
  if (id === 'base_projectile_speed_+%') return { stats: ['projectileSpeed'], kind: 'INC' };
  if (id === 'quiver_mod_effect_+%') return { stats: ['quiverEffect'], kind: 'INC' };
  if (id === 'base_reservation_efficiency_+%') return { stats: ['reservationEfficiency'], kind: 'INC' };
  if (id === 'global_item_attribute_requirements_+%') {
    return { stats: ['itemAttributeRequirements'], kind: 'INC' };
  }
  if (id === 'base_additional_physical_damage_reduction_%') {
    return { stats: ['physicalDamageReduction'], kind: 'BASE' };
  }
  const pairedAttributes: Record<string, Poe2Stat[]> = {
    additional_strength_and_dexterity: ['strength', 'dexterity'],
    additional_strength_and_intelligence: ['strength', 'intelligence'],
    additional_dexterity_and_intelligence: ['dexterity', 'intelligence'],
  };
  if (Object.hasOwn(pairedAttributes, id)) return { stats: pairedAttributes[id]!, kind: 'BASE' };
  const attributePercent: Record<string, Poe2Stat[]> = {
    'strength_+%': ['strength'], 'dexterity_+%': ['dexterity'],
    'intelligence_+%': ['intelligence'],
    'all_attributes_+%': ['strength', 'dexterity', 'intelligence'],
  };
  if (Object.hasOwn(attributePercent, id)) return { stats: attributePercent[id]!, kind: 'INC' };
  const pairedResistance = /^(fire|cold|lightning|chaos)_and_(fire|cold|lightning|chaos)_damage_resistance_%$/.exec(id);
  if (pairedResistance && pairedResistance[1] !== pairedResistance[2]) return {
    stats: [pairedResistance[1], pairedResistance[2]].map(element => `${element}Resistance` as Poe2Stat),
    kind: 'BASE',
  };
  const scoped: Record<string, { stat: Poe2Stat; kind: Poe2Modifier['kind']; skillKind: 'attack' | 'spell' }> = {
    'elemental_damage_with_attack_skills_+%': { stat: 'elementalDamage', kind: 'INC', skillKind: 'attack' },
    'spell_critical_strike_chance_+%': { stat: 'critChance', kind: 'INC', skillKind: 'spell' },
    'base_spell_critical_strike_multiplier_+': { stat: 'critMultiplier', kind: 'INC', skillKind: 'spell' },
    'attack_critical_strike_chance_+%': { stat: 'critChance', kind: 'INC', skillKind: 'attack' },
    'attack_critical_strike_multiplier_+': { stat: 'critMultiplier', kind: 'INC', skillKind: 'attack' },
  };
  if (Object.hasOwn(scoped, id)) {
    const effect = scoped[id]!;
    return { stats: [effect.stat], kind: effect.kind, skillKind: effect.skillKind };
  }
  if (['wand_mod_all_spell_damage_+%_final', 'staff_mod_all_spell_damage_+%_final',
    'foci_mod_all_spell_damage_+%_final'].includes(id)) {
    return { stats: ['spellDamage'], kind: 'MORE', skillKind: 'spell' };
  }
  const flat: Record<string, Poe2Stat[]> = {
    additional_strength: ['strength'], additional_dexterity: ['dexterity'],
    additional_intelligence: ['intelligence'], additional_all_attributes: ['strength', 'dexterity', 'intelligence'],
    base_maximum_life: ['life'], base_maximum_mana: ['mana'],
    base_maximum_energy_shield: ['energyShield'], base_spirit_from_equipment: ['spirit'], base_spirit: ['spirit'],
    base_physical_damage_reduction_rating: ['armour'], base_evasion_rating: ['evasion'],
    accuracy_rating: ['accuracy'],
    'base_resist_all_elements_%': ['fireResistance', 'coldResistance', 'lightningResistance'],
    'additional_maximum_all_elemental_resistances_%': ['fireMaximumResistance', 'coldMaximumResistance', 'lightningMaximumResistance'],
    'additional_maximum_all_resistances_%': ['fireMaximumResistance', 'coldMaximumResistance', 'lightningMaximumResistance', 'chaosMaximumResistance'],
  };
  if (Object.hasOwn(flat, id)) return { stats: flat[id]!, kind: 'BASE' };
  const resistance = id.match(/^base_(maximum_)?(fire|cold|lightning|chaos)_damage_resistance_%$/);
  if (resistance) return {
    stats: [(`${resistance[2]}${resistance[1] ? 'Maximum' : ''}Resistance`) as Poe2Stat], kind: 'BASE',
  };
  const increased: Record<string, Poe2Stat> = {
    'damage_+%': 'damage',
    'base_cast_speed_+%': 'castSpeed', 'attack_speed_+%': 'attackSpeed',
    'accuracy_rating_+%': 'accuracy', 'spirit_+%': 'spirit', 'physical_damage_reduction_rating_+%': 'armour',
    'evasion_rating_+%': 'evasion', 'energy_shield_+%': 'energyShield',
    'maximum_energy_shield_+%': 'energyShield', 'maximum_life_+%': 'life', 'maximum_mana_+%': 'mana',
    'attack_damage_+%': 'attackDamage', 'spell_damage_+%': 'spellDamage',
    'elemental_damage_+%': 'elementalDamage', 'physical_damage_+%': 'physicalDamage',
    'fire_damage_+%': 'fireDamage', 'cold_damage_+%': 'coldDamage',
    'lightning_damage_+%': 'lightningDamage', 'chaos_damage_+%': 'chaosDamage',
    'base_critical_strike_multiplier_+': 'critMultiplier', 'critical_strike_chance_+%': 'critChance',
  };
  if (id === 'attack_and_cast_speed_+%' || id === 'skill_speed_+%') {
    return { stats: ['attackSpeed', 'castSpeed'], kind: 'INC' };
  }
  return Object.hasOwn(increased, id) ? { stats: [increased[id]!], kind: 'INC' } : undefined;
}
