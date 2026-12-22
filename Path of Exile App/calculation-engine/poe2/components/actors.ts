import {
  amount,
  count,
  equation,
  increased,
  more,
  type ComponentSource,
  type Equation,
} from './rule.ts';

const moreStats = new Set([
  'active_skill_minion_damage_+%_final',
  'active_skill_minion_life_+%_final',
  'skill_buff_grants_minion_damage_+%_final',
  'power_charged_zombie_hit_damage_+%_final',
  'support_command_skill_damage_+%_final',
  'support_crazed_minions_minion_damage_+%_final_if_revived_recently',
  'support_danse_macabre_offering_skill_damage_+%_final_if_consumed_additional_skeleton',
  'support_meat_shield_minion_damage_+%_final',
  'support_minion_damage_with_non_command_skills_+%_final',
  'support_minion_defensive_stance_minion_damage_taken_+%_final',
  'support_trap_damage_+%_final',
  'support_totem_life_+%_final',
  'support_trusty_companion_minion_life_+%_final',
  'damage_+%_final_from_lich_apparition_cloned_skill',
  'fortifying_cry_guard_gained_+%_final',
  'gem_quality_ancestral_cry_global_fire_damage_granted_+%_final',
  'gem_quality_marked_enemy_damage_dealt_+%_final',
  'support_empowered_damage_+%_final',
  'bunkerbuster_minion_damage_taken_+%',
  'active_skill_minion_damage_taken_+%_final',
  'power_charged_zombie_damage_taken_-%_final',
  'active_skill_minion_mana_cost_+%_final',
  'active_skill_minion_movement_velocity_+%_final',
  'glory_generated_from_unique_monsters_+%_final',
  'izaros_prototype_triggered_hazards_damage_+%_final',
  'support_lingering_mirage_damage_+%_final',
  'support_feeding_frenzy_minion_damage_+%_final',
  'feeding_frenzy_minion_damage_+%_final',
  'feeding_frenzy_minion_damage_taken_+%_final',
  'support_minion_damage_+%_final',
  'concussive_trap_gas_cloud_total_%_expansion',
]);
const increasedStats = new Set([
  'minion_rage_effect_+%',
  'raise_zombie_empowerment_effect_+%',
  'remnant_effect_+%',
  'skill_buff_grants_enemy_immobilisation_buildup_+%',
  'minion_skill_area_of_effect_+%',
  'mana_remnants_global_mana_regeneration_rate_granted_+%',
  'cast_on_crit_global_critical_hit_chance_granted_+%',
  'triggered_skill_damage_+%',
  'energy_generated_+%',
  'area_of_effect_+%_per_totem_in_radius_from_support_greatwood',
  'empowered_medallion_amulet_effect_of_bonuses_+%',
  'companion_all_attributes_+%',
  'remnant_pickup_range_+%',
  'sacrifice_minion_life_granted_+%',
  'totem_skill_area_of_effect_+%',
]);
const countStats = new Set([
  'base_number_of_totems_allowed',
  'base_number_of_zombies_allowed',
  'base_number_of_dominated_spectres_allowed',
  'base_number_of_wardbound_minions_allowed',
  'base_number_of_verisium_octopus_minions_allowed',
  'base_number_of_raging_spirits_allowed',
  'volcano_base_number_of_geysers_allowed',
  'number_of_wolves_allowed',
  'orb_of_storms_maximum_number_of_hits',
  'orb_of_storms_base_maximum_number_of_orbs',
  'voltaic_barrier_trigger_maximum_number_of_extra_targets',
  'base_cultural_banner_spawned_object_limit',
  'deadeye_meta_marks_number_of_enemies_to_mark',
  'non_modifiable_totem_limit',
  'max_number_of_extra_targets',
  'wyvern_devour_max_extra_corpses_to_consume',
]);
const countPerUseStats = new Set([
  'skill_wolf_pack_size',
  'skill_werewolf_pack_size',
  'freezing_trap_number_of_secondary_explosions',
  'volatile_dead_base_number_of_corpses_to_consume',
  'feast_of_flesh_number_of_corpses',
  'mana_tempest_empowered_spells_split_to_X_additional_targets',
  'verisium_comet_number_of_minions_to_create',
  'base_cultural_banner_initial_spawned_object_count',
]);

const moreStatScope: Readonly<Record<string, { scope: string; unit: string }>> = {
  'active_skill_minion_damage_+%_final': {
    scope: 'Minions created by the selected skill deal damage.',
    unit: 'minion damage',
  },
  'active_skill_minion_life_+%_final': {
    scope: 'Minions created by the selected skill have maximum Life.',
    unit: 'minion maximum Life',
  },
  'skill_buff_grants_minion_damage_+%_final': {
    scope: 'Minions affected by this skill buff deal damage.',
    unit: 'minion damage',
  },
  'power_charged_zombie_hit_damage_+%_final': {
    scope: 'Power-charged Zombies deal damage with their Hits.',
    unit: 'Zombie Hit damage',
  },
  'support_command_skill_damage_+%_final': {
    scope: 'Command Skills used by Minions from supported skills deal damage.',
    unit: 'Command Skill damage',
  },
  'support_crazed_minions_minion_damage_+%_final_if_revived_recently': {
    scope: 'Supported Minions deal damage while they have Revived Recently.',
    unit: 'minion damage',
  },
  'support_danse_macabre_offering_skill_damage_+%_final_if_consumed_additional_skeleton': {
    scope: 'Supported Offering Skills deal damage when they consume an additional Skeleton.',
    unit: 'Offering Skill damage',
  },
  'support_meat_shield_minion_damage_+%_final': {
    scope: 'Minions from supported skills deal damage.',
    unit: 'minion damage',
  },
  'support_minion_damage_with_non_command_skills_+%_final': {
    scope: 'Supported Minions deal damage with non-Command Skills.',
    unit: 'minion damage',
  },
  'support_minion_defensive_stance_minion_damage_taken_+%_final': {
    scope: 'Minions from supported skills take damage while Defensive Stance applies.',
    unit: 'damage taken',
  },
  'support_trap_damage_+%_final': {
    scope: 'Supported Skills deal Trap damage.',
    unit: 'Trap damage',
  },
  'support_totem_life_+%_final': {
    scope: 'Totems created by supported skills have maximum Life.',
    unit: 'Totem maximum Life',
  },
  'support_trusty_companion_minion_life_+%_final': {
    scope: 'Minions from supported skills have maximum Life.',
    unit: 'minion maximum Life',
  },
  'damage_+%_final_from_lich_apparition_cloned_skill': {
    scope: 'The skill cloned by Lich Apparition deals damage.',
    unit: 'cloned skill damage',
  },
  'fortifying_cry_guard_gained_+%_final': {
    scope: 'Fortifying Cry grants Guard.',
    unit: 'Guard gained',
  },
  'gem_quality_ancestral_cry_global_fire_damage_granted_+%_final': {
    scope: 'Fire damage granted globally by Ancestral Cry.',
    unit: 'Fire damage',
  },
  'gem_quality_marked_enemy_damage_dealt_+%_final': {
    scope: 'The enemy marked by this skill deals damage.',
    unit: 'marked enemy damage dealt',
  },
  'support_empowered_damage_+%_final': {
    scope: 'Skills Empowered by supported skills deal damage.',
    unit: 'Empowered Skill damage',
  },
  'bunkerbuster_minion_damage_taken_+%': {
    scope: 'The selected Minion takes damage.',
    unit: 'damage taken',
  },
  'active_skill_minion_damage_taken_+%_final': {
    scope: 'Minions created by the selected skill take damage.',
    unit: 'damage taken',
  },
  'power_charged_zombie_damage_taken_-%_final': {
    scope: 'Power-charged Zombies take damage.',
    unit: 'damage taken',
  },
  'active_skill_minion_mana_cost_+%_final': {
    scope: 'Spells cast by the selected Minion have Mana costs.',
    unit: 'Minion Spell Mana cost',
  },
  'active_skill_minion_movement_velocity_+%_final': {
    scope: 'Minions created by the selected skill move.',
    unit: 'minion movement speed',
  },
  'glory_generated_from_unique_monsters_+%_final': {
    scope: 'This skill generates Glory from Unique Monsters.',
    unit: 'Glory generated',
  },
  'izaros_prototype_triggered_hazards_damage_+%_final': {
    scope: 'Hazards detonated by Izaro’s Prototype deal damage.',
    unit: 'detonated hazard damage',
  },
  'support_lingering_mirage_damage_+%_final': {
    scope: 'Lingering Mirages deal damage.',
    unit: 'Mirage damage',
  },
  'support_feeding_frenzy_minion_damage_+%_final': {
    scope: 'Minions from supported skills deal damage while Feeding Frenzy applies.',
    unit: 'minion damage',
  },
  'feeding_frenzy_minion_damage_+%_final': {
    scope: 'Minions affected by Feeding Frenzy deal damage.',
    unit: 'minion damage',
  },
  'feeding_frenzy_minion_damage_taken_+%_final': {
    scope: 'Minions affected by Feeding Frenzy take damage.',
    unit: 'damage taken',
  },
  'support_minion_damage_+%_final': {
    scope: 'Minions from supported skills deal damage.',
    unit: 'minion damage',
  },
  'concussive_trap_gas_cloud_total_%_expansion': {
    scope: 'Gas clouds created by Concussive Trap gain Area of Effect.',
    unit: 'gas cloud area',
  },
};

// Surpassing Chance: 100% grants one occurrence; the remainder is an ordinary chance.
// Reference: https://poe2db.tw/us/Surpassing_Chance

function scalar(s: ComponentSource): number | undefined {
  if (s.ids.length !== 1 || s.raw.length !== 1 || s.values.length !== 1) return;
  const n = s.values[0];
  return typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER
    ? n
    : undefined;
}

/** Actor and trigger arithmetic tied to exact selected component stat IDs. */
export function resolveComponent(source: ComponentSource): Equation | undefined {
  const id = source.ids[0];
  const actor =
    source.gemType === 'support'
      ? 'Supported skills'
      : source.gemType === 'spirit'
        ? 'Skills granted by this Spirit gem'
        : 'Selected skill';
  if (
    source.ids.length !== source.values.length ||
    source.ids.some((x) => !x) ||
    source.values.some((n) => !Number.isFinite(n))
  )
    return;
  const pair = (a: string, b: string) =>
    source.ids.length === 2 && source.ids[0] === a && source.ids[1] === b;
  const pairEither = (a: string, b: string) => pair(a, b) || pair(b, a);
  const v = source.values;
  if (pair('shielding_cry_grant_X_guard_per_5_mp', 'shielding_cry_grant_X_guard_per_5_mp_mp_cap')) {
    const [guard, cap] = v;
    if (guard! < 0 || cap! < 0) return;
    return equation(
      'guard-per-power-cap',
      `${actor}: when Shielding Cry counts enemy Power in range`,
      `Guard = floor(min(total counted enemy Power, ${cap}) / 5) × ${guard}; Power above cap is ignored`,
      [count('Total counted enemy Power in range')],
      ['Guard granted'],
      (p) => [Math.floor(Math.min(p, cap!) / 5) * guard!],
    );
  }
  if (
    pairEither(
      'skill_wolf_mark_damage_taken_+%_cap',
      'skill_wolf_mark_damage_taken_+%_per_nearby_enemy',
    )
  ) {
    const per = v[source.ids.indexOf('skill_wolf_mark_damage_taken_+%_per_nearby_enemy')]!;
    const cap = v[source.ids.indexOf('skill_wolf_mark_damage_taken_+%_cap')]!;
    if (per < 0 || cap < 0) return;
    return equation(
      'mark-nearby-enemy-increased',
      `${actor}: damage taken by the Marked target; enemies within 6 metres of that target`,
      `Increase = min(nearby enemy count × ${per}%, ${cap}%); apply as an increased damage-taken term`,
      [count('Enemies within 6 metres of the Marked target')],
      ['Increased damage taken (%)'],
      (n) => [Math.min(n * per, cap)],
    );
  }
  if (
    pairEither(
      'wolf_warcry_buff_cold_damage_min_per_5_power_up_to_cap',
      'wolf_warcry_buff_cold_damage_max_per_5_power_up_to_cap',
    ) ||
    pairEither(
      'wolf_warcry_empowered_attack_cold_damage_min_per_5_power_up_to_cap',
      'wolf_warcry_empowered_attack_cold_damage_max_per_5_power_up_to_cap',
    )
  ) {
    const minId = source.ids.find((x) => x.includes('_min_per_5_power'))!;
    const maxId = source.ids.find((x) => x.includes('_max_per_5_power'))!;
    const min = v[source.ids.indexOf(minId)]!;
    const max = v[source.ids.indexOf(maxId)]!;
    const cap = source.base[`${minId}_cap`] ?? source.base[`${maxId}_cap`];
    if (min < 0 || max < min || (cap !== undefined && (!Number.isFinite(cap) || cap < 0))) return;
    const capFormula =
      cap === undefined
        ? 'no numeric cap is present on this exact selected stat set'
        : `total Power is capped at ${cap}`;
    return equation(
      'cold-damage-per-power',
      `${actor}: added Cold damage per 5 counted enemy Power`,
      `Added range = floor(min(counted Power${cap === undefined ? '' : `, ${cap}`}) / 5) × [${min}, ${max}]; ${capFormula}`,
      [count('Counted enemy Power')],
      ['Minimum added Cold damage', 'Maximum added Cold damage'],
      (p) => {
        const groups = Math.floor(Math.min(p, cap ?? Number.MAX_SAFE_INTEGER) / 5);
        return [groups * min, groups * max];
      },
    );
  }
  if (
    pairEither('warcry_empowers_per_X_monster_power', 'warcry_empowers_per_X_monster_power_mp_cap')
  ) {
    const step = v[source.ids.indexOf('warcry_empowers_per_X_monster_power')]!;
    const cap = v[source.ids.indexOf('warcry_empowers_per_X_monster_power_mp_cap')]!;
    if (step <= 0 || cap < 0) return;
    return equation(
      'warcry-empower-count',
      `${actor}: Warcry counted enemy Power in range`,
      `Empowered actions = floor(min(counted enemy Power, ${cap}) / ${step})`,
      [count('Counted enemy Power in range')],
      ['Actions empowered'],
      (p) => [Math.floor(Math.min(p, cap) / step)],
    );
  }
  if (
    pairEither(
      'shielding_cry_an_additional_empowered_attack_per_X_mp',
      'shielding_cry_an_additional_empowered_attack_per_X_mp_mp_cap',
    )
  ) {
    const step = v[source.ids.indexOf('shielding_cry_an_additional_empowered_attack_per_X_mp')]!;
    const cap =
      v[source.ids.indexOf('shielding_cry_an_additional_empowered_attack_per_X_mp_mp_cap')]!;
    if (step <= 0 || cap < 0) return;
    return equation(
      'shield-wave-count',
      `${actor}: counted enemy Power in range`,
      `Shield Wave triggers = floor(min(counted enemy Power, ${cap}) / ${step})`,
      [count('Counted enemy Power in range')],
      ['Shield Wave triggers'],
      (p) => [Math.floor(Math.min(p, cap) / step)],
    );
  }
  if (
    pair('skill_wolf_mark_damage_taken_+%_cap', 'skill_wolf_mark_damage_taken_+%_per_nearby_enemy')
  )
    return;
  if (
    pair(
      'wolf_lunar_blessing_beam_attack_extra_beams_to_trigger',
      'active_skill_base_secondary_area_of_effect_radius',
    )
  ) {
    const beams = v[0]!;
    const radius = v[1]! / 10;
    if (!Number.isSafeInteger(beams) || beams < 0 || radius < 0) return;
    return equation(
      'moonbeam-target-limit',
      `${actor}: on target Hit, other targets must be within the stated radius`,
      `Maximum other targets hit = min(extra beams, eligible targets within ${radius} metres)`,
      [count(`Eligible other targets within ${radius} metres`)],
      ['Other targets hit'],
      (n) => [Math.min(n, beams)],
    );
  }
  if (
    pair(
      'minion_critical_strike_chance_+%_per_recent_attack_crit_up_to_cap',
      'minion_critical_strike_chance_+%_per_recent_attack_crit_cap',
    ) ||
    pair(
      'minion_critical_strike_multiplier_+_per_recent_attack_crit_up_to_cap',
      'minion_critical_strike_multiplier_+_per_recent_attack_crit_cap',
    )
  ) {
    const per = v[0]!;
    const cap = v[1]!;
    if (per < 0 || cap < 0) return;
    const unit = source.ids[0]!.includes('multiplier') ? 'critical bonus' : 'critical hit chance';
    return equation(
      'minion-critical-per-recent-crit',
      `${actor}: Companions from Supported Skills; you critically struck recently with an Attack`,
      `Increase = min(recent qualifying Attack critical strikes × ${per}%, ${cap}%)`,
      [count('Qualifying Attack critical strikes Recently')],
      [`Increased ${unit} (%)`],
      (n) => [Math.min(n * per, cap)],
    );
  }
  if (
    pair(
      'generic_ongoing_trigger_maximum_energy',
      'generic_ongoing_trigger_triggers_at_maximum_energy',
    )
  ) {
    const maximum = v[0]!;
    if (maximum <= 0 || v[1] !== 1) return;
    return equation(
      'energy-trigger-threshold',
      'One gain event on a Meta Skill that triggers at maximum Energy',
      'On reaching ' +
        maximum +
        ' Energy, trigger once and lose all Energy. The event cannot start a second cycle.',
      [amount('Current Energy'), amount('Energy gained from this event')],
      ['Trigger opportunities', 'Energy remaining'],
      (current, gain) => {
        if (current >= maximum) return;
        return current + gain >= maximum ? [1, 0] : [0, current + gain];
      },
    );
  }
  if (
    pair(
      'support_deatheater_consume_up_to_X_corpses_on_entering_stealth',
      'support_deatheater_corpse_search_radius',
    )
  ) {
    const max = v[0]!;
    const radius = v[1]! / 10;
    if (!Number.isSafeInteger(max) || max < 0 || radius < 0) return;
    return equation(
      'corpse-consumption-radius-cap',
      `${actor}: on entering Stealth`,
      `Consumed corpses = min(available corpses within ${radius} metres, ${max})`,
      [count(`Available corpses within ${radius} metres`)],
      ['Corpses consumed'],
      (n) => [Math.min(n, max)],
    );
  }
  if (
    pair(
      'support_deatheater_recover_%_maximum_life_per_corpse',
      'support_deatheater_recover_%_maximum_mana_per_corpse',
    )
  ) {
    const life = v[0]!;
    const mana = v[1]!;
    if (life < 0 || mana < 0) return;
    return equation(
      'corpse-recovery',
      `${actor}: on supported skill use; one recovery grant for each Corpse consumed`,
      `Life recovery = max Life × ${life}% × corpses / 100; Mana recovery = max Mana × ${mana}% × corpses / 100`,
      [amount('Maximum Life'), amount('Maximum Mana'), count('Corpses consumed')],
      ['Life recovered', 'Mana recovered'],
      (maxLife, maxMana, corpses) => [
        (maxLife * life * corpses) / 100,
        (maxMana * mana * corpses) / 100,
      ],
    );
  }
  if (
    pair(
      'gain_X_guard_on_entering_readied_stance',
      'gain_%_of_maximum_life_as_guard_on_entering_readied_stance',
    )
  ) {
    const flat = v[0]!;
    const percent = v[1]!;
    if (flat < 0 || percent < 0) return;
    return equation(
      'stance-guard-gain',
      `${actor}: when entering Ready Stance with Supported Skills`,
      `Guard = ${flat} + maximum Life × ${percent}% / 100`,
      [amount('Maximum Life')],
      ['Guard gained'],
      (life) => [flat + (life * percent) / 100],
    );
  }
  if (pair('active_skill_minion_damage_+%_final', 'active_skill_minion_life_+%_final')) {
    const damage = v[0]!;
    const life = v[1]!;
    if (damage < -100 || life < -100) return;
    return equation(
      'minion-damage-life',
      `${actor}: minions created by the selected skill`,
      `Modified minion damage = base × (1 + ${damage}/100); modified maximum Life = base × (1 + ${life}/100)`,
      [amount('Base minion damage'), amount('Base minion maximum Life')],
      ['Modified minion damage', 'Modified minion maximum Life'],
      (baseDamage, baseLife) => [baseDamage * (1 + damage / 100), baseLife * (1 + life / 100)],
    );
  }
  if (
    pair(
      'ward_remnants_chance_to_spawn_orb_on_killing_enemy_%',
      'ward_remnants_chance_to_spawn_remnant_on_immobilise_%',
    )
  ) {
    const kill = v[0]!;
    const immobilise = v[1]!;
    if (kill < 0 || kill > 100 || immobilise < 0 || immobilise > 100) return;
    return equation(
      'remnant-spawn-chance',
      `${actor}: separate kill and Immobilise qualifying events`,
      `Expected Remnants = kills × ${kill}/100 + Immobilisations × ${immobilise}/100`,
      [count('Qualifying kills'), count('Qualifying Immobilisations')],
      ['Expected Remnants spawned'],
      (kills, immobilisations) => [(kills * kill) / 100 + (immobilisations * immobilise) / 100],
    );
  }
  if (
    pair('infernal_familiar_minion_burns_for_%_max_life', 'infernal_familiar_minion_burn_radius')
  ) {
    const percent = v[0]!;
    const radius = v[1]! / 10;
    if (percent < 0 || radius < 0) return;
    return equation(
      'minion-life-burn',
      `${actor}: Ignite enemies within the stated radius`,
      `Base Fire damage = minion maximum Life × ${percent}/100; eligible targets are within ${radius} metres`,
      [amount('Minion maximum Life'), count(`Eligible enemies within ${radius} metres`)],
      ['Base Fire damage per enemy', 'Eligible enemy count'],
      (life, enemies) => [(life * percent) / 100, enemies],
    );
  }
  if (
    pair(
      'skill_buff_grants_caltrops_on_dodge_X_triggers',
      'skill_buff_grants_caltrops_on_travel_skill_X_triggers',
    )
  ) {
    const dodge = v[0]!;
    const travel = v[1]!;
    if (!Number.isSafeInteger(dodge) || dodge < 0 || !Number.isSafeInteger(travel) || travel < 0)
      return;
    return equation(
      'caltrops-event-count',
      `${actor}: while the buff applies`,
      `Caltrops = Dodge events × ${dodge} + Travel Skill events × ${travel}`,
      [count('Dodge events'), count('Travel Skill uses')],
      ['Caltrops scattered'],
      (d, t) => [d * dodge + t * travel],
    );
  }
  if (
    pair(
      'support_minion_pact_user_life_%_removed_from_nearby_minion',
      'support_minion_pact_damage_+%_final',
    )
  ) {
    const lifePercent = v[0]!;
    const damagePercent = v[1]!;
    if (lifePercent < 0 || damagePercent < -100) return;
    return equation(
      'minion-pact-cost-and-damage',
      `${actor}: on use; requires a nearby Minion and your maximum Life`,
      `Life removed from nearby Minion = your maximum Life × ${lifePercent}/100; supported damage multiplier = 1 + ${damagePercent}/100`,
      [amount('Your maximum Life'), amount('Eligible supported damage')],
      ['Minion Life removed', 'Modified supported damage'],
      (life, damage) => [(life * lifePercent) / 100, damage * (1 + damagePercent / 100)],
    );
  }
  if (pair('wild_beast_energy_per_hit', 'wild_beast_maximum_energy')) {
    const gain = v[0]!;
    const maximum = v[1]!;
    if (gain < 0 || maximum < 0) return;
    return equation(
      'fury-per-skill-hit-cap',
      `${actor}: on Attack Hit, at most once per Skill use`,
      `Energy gained = min(min(Hits, 1) × ${gain}, remaining capacity to ${maximum})`,
      [count('Hits from this Skill use'), amount('Current Energy')],
      ['Energy gained', 'Energy after this use'],
      (hits, current) => {
        if (current > maximum) return undefined;
        const actual = Math.min(Math.min(1, hits) * gain, maximum - current);
        return [actual, current + actual];
      },
    );
  }
  if (
    source.ids.length === 3 &&
    source.ids[0] === 'skill_grant_X_frenzy_charges_against_normal_and_magic_monsters' &&
    source.ids[1] === 'skill_grant_X_frenzy_charges_against_rare_monsters' &&
    source.ids[2] === 'skill_grant_X_frenzy_charges_against_unique_monsters'
  ) {
    if (v.some((n) => !Number.isSafeInteger(n) || n < 0)) return;
    return equation(
      'charges-by-rarity',
      `${actor}: on qualifying kill; select the killed monster's rarity`,
      'Charges gained equal the configured amount for Normal/Magic, Rare, or Unique rarity',
      [count('Monster rarity (0 Normal/Magic, 1 Rare, 2 Unique)', 0, 2)],
      ['Frenzy Charges gained'],
      (rarity) =>
        rarity <= 0 ? [v[0]!] : rarity === 1 ? [v[1]!] : rarity === 2 ? [v[2]!] : undefined,
    );
  }
  if (
    source.ids.length === 3 &&
    source.ids[0] === 'skill_grant_X_power_charges_against_normal_and_magic_monsters' &&
    source.ids[1] === 'skill_grant_X_power_charges_against_rare_monsters' &&
    source.ids[2] === 'skill_grant_X_power_charges_against_unique_monsters'
  ) {
    if (v.some((n) => !Number.isSafeInteger(n) || n < 0)) return;
    return equation(
      'charges-by-rarity',
      `${actor}: on qualifying kill; select the killed monster's rarity`,
      'Charges gained equal the configured amount for Normal/Magic, Rare, or Unique rarity',
      [count('Monster rarity (0 Normal/Magic, 1 Rare, 2 Unique)', 0, 2)],
      ['Power Charges gained'],
      (rarity) =>
        rarity <= 0 ? [v[0]!] : rarity === 1 ? [v[1]!] : rarity === 2 ? [v[2]!] : undefined,
    );
  }
  const value = scalar(source);
  if (!id || value === undefined) return;

  if (id === 'wild_beast_energy_per_hit') {
    if (value < 0) return;
    const maximum = source.base.wild_beast_maximum_energy;
    return equation(
      'wild-beast-energy-on-hit',
      `${actor}: gain Fury on Attack Hit; no more than once per Skill use`,
      `Energy gained per Skill use = min(qualifying Attack Hits, 1) × ${value}${maximum === undefined ? '' : `, capped at ${maximum} total Energy`}`,
      [count('Qualifying Attack Hits in this Skill use'), amount('Current Energy')],
      ['Energy gained', 'Energy after use'],
      (hits, current) => {
        if (maximum !== undefined && current > maximum) return undefined;
        const gain = Math.min(hits, 1) * value;
        const actual = maximum === undefined ? gain : Math.min(gain, maximum - current);
        return [actual, current + actual];
      },
    );
  }
  if (id === 'skill_maximum_energy_+%') {
    if (value < -100) return;
    return equation(
      'maximum-energy-increase',
      `${actor}: Supported Meta Gem maximum Energy`,
      `Modified maximum Energy = base maximum Energy × (1 + ${value}/100)`,
      [amount('Base maximum Energy')],
      ['Modified maximum Energy'],
      (base) => [base * (1 + value / 100)],
    );
  }
  if (id === 'trigger_skills_refund_half_energy_spent_chance_%') {
    if (value < 0 || value > 100) return;
    return equation(
      'trigger-energy-refund',
      `${actor}: each skill triggered by a Supported Meta Skill`,
      `Expected refund = energy spent × ${value}/100 × 1/2`,
      [amount('Energy spent')],
      ['Expected Energy refunded'],
      (spent) => [(spent * value) / 200],
    );
  }
  if (id === 'energy_generated_+%') {
    return increased(`${actor}: Energy generated by supported skills`, value, 'Energy generated');
  }
  if (id === 'generic_ongoing_trigger_maximum_energy') {
    const initial = source.section.endsWith('quality') ? source.base[id] : 0;
    if (initial === undefined || initial + value <= 0) return;
    const maximum = initial + value;
    return equation(
      'energy-cap',
      'Energy stored before using an Invocation',
      'Add the incoming Energy up to ' + maximum + '. The Invocation still requires manual use.',
      [amount('Current Energy', 0, maximum), amount('Incoming Energy')],
      ['Energy stored', 'Excess beyond capacity'],
      (current, gain) => [Math.min(current + gain, maximum), Math.max(0, current + gain - maximum)],
    );
  }
  if (id === 'generic_ongoing_trigger_triggers_at_maximum_energy') {
    if (value !== 1 || source.section !== 'static') return;
    const element =
      source.setId === 'MetaCastFireSpellOnHitPlayer'
        ? 'Fire '
        : source.setId === 'MetaCastLightningSpellOnHitPlayer'
          ? 'Lightning '
          : '';
    return equation(
      'energy-trigger',
      'One gain event on a Meta Skill with eligible ' + element + 'Spells',
      'Use the effective maximum for this socket group. On reaching it, lose all Energy and offer one trigger per linked spell. Check child cooldowns and costs separately.',
      [
        amount('Maximum Energy', 0.01),
        amount('Current Energy'),
        amount('Energy gained from this event'),
        count('Socketed ' + element + 'Spells', 1),
      ],
      ['Trigger opportunities', 'Energy remaining'],
      (maximum, current, gain, spells) => {
        if (current >= maximum) return;
        return current + gain >= maximum ? [spells, 0] : [0, current + gain];
      },
    );
  }
  if (
    id === 'cast_on_damage_taken_gain_X_centienergy_when_hit' ||
    id === 'cast_on_death_gain_X_centienergy_on_death' ||
    id === 'cast_on_dodge_roll_gain_X_centienergy_per_unit_travelled_while_dodge_rolling' ||
    id === 'cast_on_melee_kill_gain_X_centienergy_per_monster_power_on_melee_kill' ||
    id === 'cast_on_crit_gain_X_centienergy_per_monster_power_on_crit' ||
    id === 'cast_fire_spell_on_hit_gain_X_centienergy_per_monster_power_on_hit' ||
    id === 'cast_lightning_spell_on_hit_gain_X_centienergy_per_monster_power_on_hit' ||
    id === 'melee_kill_invocation_gain_X_centienergy_per_monster_power_on_melee_kill' ||
    id === 'cast_on_minion_death_gain_1_energy_per_X_minion_relative_defensiveness_%' ||
    id === 'barrier_invocation_gain_1_energy_per_X_energy_shield_damage_taken_when_hit' ||
    id === 'feral_invocation_gain_1_energy_per_X_mana_spent'
  ) {
    if (value <= 0) return;
    if (id === 'cast_on_death_gain_X_centienergy_on_death')
      return equation(
        'energy-on-death',
        `${actor}: when you die`,
        `Death grants ${value / 100} Energy; trigger crossings use current Energy and this Meta Skill's maximum`,
        [amount('Current Energy'), amount('Maximum Energy')],
        ['Trigger count', 'Energy remaining'],
        (current, maximum) => {
          if (maximum <= 0 || current > maximum) return undefined;
          const total = current + value / 100;
          return [Math.floor(total / maximum), total % maximum];
        },
      );
    if (id.includes('dodge_roll'))
      return equation(
        'energy-per-distance',
        `${actor}: while Dodge Rolling`,
        `Energy gained = metres travelled × ${value / 100} Energy per metre`,
        [amount('Metres travelled while Dodge Rolling')],
        ['Energy gained'],
        (n) => [(n * value) / 100],
      );
    if (id.includes('per_monster_power'))
      return equation(
        'energy-per-monster-power',
        `${actor}: on the event named by selected component; requires target Power`,
        `Energy gained = target Power × ${value / 100} Energy per Power`,
        [amount('Target Power')],
        ['Energy gained'],
        (n) => [(n * value) / 100],
      );
    if (id.includes('minion_relative_defensiveness'))
      return equation(
        'energy-per-minion-defensiveness',
        `${actor}: when a Minion dies; requires its relative defensiveness`,
        `Energy gained = floor(relative defensiveness / ${value}) Energy`,
        [amount('Minion relative defensiveness (%)')],
        ['Energy gained'],
        (n) => [Math.floor(n / value)],
      );
    if (id.includes('energy_shield_damage_taken'))
      return equation(
        'energy-per-es-damage',
        `${actor}: when Hit; uses Energy Shield lost to damage taken`,
        `Energy gained = floor(Energy Shield lost / ${value})`,
        [amount('Energy Shield lost to damage')],
        ['Energy gained'],
        (n) => [Math.floor(n / value)],
      );
    if (id.includes('mana_spent'))
      return equation(
        'energy-per-mana-spent',
        `${actor}: on mana spend`,
        `Energy gained = floor(Mana spent / ${value})`,
        [amount('Mana spent')],
        ['Energy gained'],
        (n) => [Math.floor(n / value)],
      );
    if (id === 'cast_on_damage_taken_gain_X_centienergy_when_hit')
      return equation(
        'energy-on-hit',
        `${actor}: when you take Damage from a Hit`,
        `Energy gained = ${value / 100} Energy per qualifying Hit`,
        [count('Qualifying Hits')],
        ['Energy gained'],
        (n) => [(n * value) / 100],
      );
    if (
      id === 'cast_on_melee_kill_gain_X_centienergy_per_monster_power_on_melee_kill' ||
      id === 'melee_kill_invocation_gain_X_centienergy_per_monster_power_on_melee_kill'
    )
      return equation(
        'energy-on-melee-kill',
        `${actor}: on a Melee Hit kill; requires enemy Power`,
        `Energy gained = enemy Power × ${value / 100} Energy per Power`,
        [amount('Enemy Power killed')],
        ['Energy gained'],
        (n) => [(n * value) / 100],
      );
  }
  if (moreStats.has(id)) {
    const detail = moreStatScope[id];
    if (!detail) return;
    const percent = id.includes('damage_taken_-%_final') ? -value : value;
    return more(detail.scope, percent, detail.unit);
  }
  if (id === 'minion_damage_taken_+%') {
    return equation(
      'minion-damage-taken-pool',
      'Minions from the selected source; combine this increased/reduced Damage Taken term with the other applicable terms.',
      'Damage taken = incoming damage × max(0, 1 + (other increased/reduced Damage Taken + this source value) / 100). This stat is in the additive Damage Taken pool, not a more/less multiplier.',
      [
        amount('Incoming damage'),
        amount('Other net increased/reduced Damage Taken (%)', -Number.MAX_SAFE_INTEGER),
      ],
      ['Damage taken'],
      (incoming, other) => [incoming * Math.max(0, 1 + (other + value) / 100)],
    );
  }
  if (increasedStats.has(id)) {
    const unit = id.includes('area_of_effect')
      ? 'area of effect'
      : id.includes('regeneration')
        ? 'mana regeneration rate'
        : id.includes('buildup')
          ? 'immobilisation buildup'
          : 'effect';
    return increased(`${actor}: selected actor/effect ${unit}`, value, unit);
  }
  if (
    id === 'minion_1%_damage_+%_per_X_player_strength' ||
    id === 'minion_1%_area_of_effect_+%_per_X_player_dexterity'
  ) {
    if (value <= 0) return;
    const stat = id.includes('strength') ? 'Strength' : 'Dexterity';
    const unit = id.includes('damage') ? 'minion damage' : 'minion area of effect';
    return equation(
      'minion-per-attribute',
      `${actor}: minions; use your ${stat}`,
      `Increase = floor(${stat} / ${value})%`,
      [count(`Your ${stat}`)],
      [`Increased ${unit} (%)`],
      (n) => [Math.floor(n / value)],
    );
  }
  if (id === 'dynamic_minion_skills_used_in_8_seconds_damage_+%_final') {
    if (value < -100) return;
    return equation(
      'minion-more-per-recent-skill',
      `${actor}: Squire damage; each different skill used in the past 8 seconds`,
      `Damage multiplier = 1 + ${value}% × different qualifying Skills / 100`,
      [count('Different Skills used in past 8 seconds'), amount('Eligible damage')],
      ['Modified damage'],
      (n, base) => [base * (1 + (value * n) / 100)],
    );
  }
  if (
    id === 'support_splinter_totem_damage_+%_final_each_splinter' ||
    id === 'support_splinter_totem_area_of_effect_+%_final_each_splinter'
  ) {
    if (value < -100) return;
    const unit = id.includes('damage') ? 'damage' : 'area of effect';
    return equation(
      'splintered-totem-more',
      `${actor}: Totem created by Supported Skill after it splinters`,
      `${unit} = eligible ${unit} × (1 + ${value}% × splinter count / 100)`,
      [count('Times this Totem has splintered'), amount(`Eligible ${unit}`)],
      [`Modified ${unit}`],
      (n, base) =>
        base * (1 + (value * n) / 100) >= 0 ? [base * (1 + (value * n) / 100)] : undefined,
    );
  }
  if (id === 'warcry_echo_area_of_effect_+%_final_per_repeat') {
    if (value < -100) return;
    return equation(
      'warcry-echo-more-area',
      `${actor}: Supported Skill area for each time it has Echoed`,
      `Area = base area × (1 + ${value}% × repeats / 100)`,
      [count('Times Echoed'), amount('Base area')],
      ['Modified area'],
      (n, base) =>
        base * (1 + (value * n) / 100) >= 0 ? [base * (1 + (value * n) / 100)] : undefined,
    );
  }
  if (
    id === 'skill_riptide_explosion_damage_+%_final_per_target_monster_power' ||
    id === 'infernal_cry_explosion_fire_damage_+%_final_per_corpse_power' ||
    id === 'damage_+%_final_per_skill_socketed_into_minion_gem' ||
    id === 'grave_command_damage_+%_final_per_undead_minion' ||
    id === 'harbinger_of_madness_damage_+%_final_per_power_of_source_enemy' ||
    id === 'spell_totem_damage_+%_final_per_power_charge_consumed' ||
    id === 'spell_totem_maximum_life_+%_final_per_endurance_charge_consumed' ||
    id === 'damage_+%_final_per_totem_in_radius_from_support_greatwood' ||
    id === 'support_djinn_lineage_damage_+%_final_per_different_command_in_last_8_seconds' ||
    id === 'support_undead_minion_damage_+%_final_per_different_persistent_undead_minion'
  ) {
    if (value < -100) return;
    const unit = id.includes('maximum_life')
      ? 'maximum Life'
      : id.includes('fire_damage')
        ? 'Fire damage'
        : 'damage';
    return equation(
      'more-per-count',
      `${actor}: ${unit} per ${id.includes('power') ? 'qualifying Power' : 'qualifying count'}; user supplies count`,
      `Modified ${unit} = base × (1 + ${value}% × count / 100)`,
      [count('Qualifying count'), amount(`Base ${unit}`)],
      [`Modified ${unit}`],
      (n, base) =>
        base * (1 + (value * n) / 100) >= 0 ? [base * (1 + (value * n) / 100)] : undefined,
    );
  }
  if (countStats.has(id)) {
    if (!Number.isSafeInteger(value) || value < 0) return;
    return equation(
      'actor-cap',
      `${actor}: cap/count granted by selected component`,
      `Allowed simultaneous count = min(requested count, selected component value ${value})`,
      [count('Requested simultaneous actor count')],
      ['Allowed actor count'],
      (requested) => [Math.min(requested, value)],
    );
  }
  if (
    [
      'trigger_toad_spawn_chance_%',
      'attack_trigger_on_kill_%',
      'life_remnants_chance_to_spawn_orb_on_killing_enemy_%',
      'chance_%_to_spawn_another_infusion_remnant',
    ].includes(id)
  ) {
    if (value < 0 || value > 100) return;
    return equation(
      'trigger-probability',
      `${actor}: conditional on each qualifying event named by the selected skill`,
      `Expected procs = eligible events × ${value} / 100; assumes independent trials`,
      [count('Eligible event count')],
      ['Expected triggered events'],
      (n) => [(n * value) / 100],
    );
  }
  if (
    id ===
    'tangmazu_raven_added_to_your_flock_every_x_msec_a_rare_or_unique_enemy_is_in_your_presence'
  ) {
    if (value <= 0) return;
    return equation(
      'conditional-rate',
      `${actor}: while a Rare or Unique enemy is in your Presence`,
      `Ravens added = floor(qualifying time in milliseconds / ${value})`,
      [amount('Qualifying time (seconds)')],
      ['Ravens added'],
      (seconds) => [Math.floor((seconds * 1000) / value)],
    );
  }
  if (id === 'cast_on_damage_taken_threshold') {
    if (value <= 0) return;
    return equation(
      'trigger-threshold',
      `${actor}: after accumulated qualifying Lightning Hit Damage reaches threshold`,
      `Crossings = floor(damage / ${value}); remainder is progress toward the next trigger`,
      [amount('Accumulated qualifying Lightning Hit Damage')],
      ['Trigger count', 'Progress (damage)'],
      (damage) => [Math.floor(damage / value), damage % value],
    );
  }
  if (id === 'wild_beast_maximum_energy') {
    if (value < 0) return;
    return equation(
      'wild-beast-energy-cap',
      `${actor}: Savage Fury maximum Energy`,
      `Energy after gain is capped at ${value}; accepted gain is limited by remaining capacity`,
      [amount('Current Energy'), amount('Incoming Energy')],
      ['Accepted Energy', 'Energy after gain', 'Remaining capacity'],
      (current, incoming) =>
        current > value
          ? undefined
          : [
              Math.min(incoming, value - current),
              Math.min(value, current + incoming),
              Math.max(0, value - current - incoming),
            ],
    );
  }
  if (id === 'command_minion_target_ally_below_x_life') {
    if (value < 0) return;
    return equation(
      'command-minion-life-threshold',
      `${actor}: a Minion ally can be targeted only below the selected Life threshold`,
      `Eligible target iff current Life ≤ ${value}`,
      [amount('Ally current Life')],
      ['Can target ally (0 or 1)'],
      (life) => [life <= value ? 1 : 0],
    );
  }
  if (id === 'wardbound_minion_maximum_number_of_casts') {
    if (!Number.isSafeInteger(value) || value < 0) return;
    const quality = source.section === 'quality' || source.section === 'alternate-quality';
    const base = source.base[id];
    if (quality && base !== undefined && (!Number.isSafeInteger(base) || base < 0)) return;
    const cap = quality && base !== undefined ? base + value : quality ? undefined : value;
    return equation(
      'wardbound-cast-lifetime',
      `${actor}: each Wardbound Minion disperses after its configured Spell-cast allowance`,
      quality
        ? cap === undefined
          ? `Allowance = selected level base + quality bonus ${value}; supply level base`
          : `Allowance = ${base} base casts + ${value} quality casts`
        : `Allowance = ${value} casts`,
      quality && cap === undefined
        ? [amount('Base Spell-cast allowance'), count('Completed Spell casts')]
        : [count('Completed Spell casts')],
      ['Remaining Spell casts'],
      (...inputs) => {
        const total = cap ?? inputs[0]! + value;
        const completed = cap === undefined ? inputs[1]! : inputs[0]!;
        return [Math.max(0, total - completed)];
      },
    );
  }
  if (id === 'maximum_corpse_beetles_allowed') {
    if (!Number.isSafeInteger(value) || value < 0) return;
    const quality = source.section === 'quality' || source.section === 'alternate-quality';
    const base = source.base[id];
    if (quality && base !== undefined && (!Number.isSafeInteger(base) || base < 0)) return;
    const cap = quality && base !== undefined ? base + value : quality ? undefined : value;
    return equation(
      'corpse-beetle-cap',
      `${actor}: maximum simultaneous Corpse Beetles`,
      quality
        ? cap === undefined
          ? `Cap = base level limit + quality bonus ${value}; supply base limit`
          : `Cap = ${base} base + ${value} quality bonus`
        : `Cap = ${value}`,
      quality && cap === undefined
        ? [amount('Base Corpse Beetle cap'), count('Requested simultaneous Corpse Beetles')]
        : [count('Requested simultaneous Corpse Beetles')],
      ['Allowed Corpse Beetles'],
      (...inputs) => {
        const maximum = cap ?? inputs[0]! + value;
        const requested = cap === undefined ? inputs[1]! : inputs[0]!;
        return [Math.min(requested, maximum)];
      },
    );
  }
  if (countPerUseStats.has(id)) {
    if (!Number.isSafeInteger(value) || value < 0) return;
    const noun = id.includes('wolf')
      ? 'Wolves'
      : id.includes('explosions')
        ? 'secondary explosions'
        : id.includes('corpses')
          ? 'Corpses'
          : id.includes('targets')
            ? 'additional targets'
            : id.includes('banner')
              ? 'objects'
              : 'Minions';
    return equation(
      'actor-count-per-use',
      `${actor}: on each use/placement of the selected skill`,
      `${noun} per use = ${value}; total = uses × ${value}`,
      [count('Skill uses or placements')],
      [`${noun} created/affected`],
      (uses) => [uses * value],
    );
  }
  if (id === 'skill_hollow_shell_spent_ward_%_to_grant_as_guard') {
    if (value < 0 || value > 100) return;
    const quality = source.section === 'quality' || source.section === 'alternate-quality';
    const base = source.base[id];
    if (quality && base !== undefined && (base < 0 || base > 100)) return;
    const grant = quality && base !== undefined ? base + value : value;
    return equation(
      'hollow-shell-ward-to-guard',
      `${actor}: on Pulse; spends Runic Ward and grants Allies Guard`,
      quality
        ? base === undefined
          ? `Guard granted = Runic Ward spent × (base grant percentage + quality addition ${value}) / 100; supply selected gem level's base percentage`
          : `Guard granted = Runic Ward spent × (${base} base percentage + ${value} quality addition) / 100`
        : `Guard granted = Runic Ward spent × ${value}/100`,
      quality && base === undefined
        ? [amount('Runic Ward spent by Pulse'), amount('Base Guard grant (%)', 0, 100)]
        : [amount('Runic Ward spent by Pulse')],
      ['Guard granted to Allies'],
      (...inputs) => {
        const basePct = quality ? (base ?? inputs[1]) : grant;
        if (basePct === undefined) return undefined;
        return [(inputs[0]! * (basePct + (quality ? value : 0))) / 100];
      },
    );
  }
  if (id === 'skill_buff_grants_gain_X_guard_per_darkness_consumed') {
    if (value < 0) return;
    return equation(
      'guard-per-darkness',
      `${actor}: when the buff consumes Darkness`,
      `Guard gained = Darkness consumed × ${value}`,
      [count('Darkness consumed')],
      ['Guard gained'],
      (n) => [n * value],
    );
  }
  if (
    id === 'orb_of_storms_maximum_number_of_hits' ||
    id === 'voltaic_barrier_trigger_maximum_number_of_extra_targets' ||
    id === 'max_number_of_extra_targets' ||
    id === 'verisium_comet_number_of_minions_to_create' ||
    id === 'base_cultural_banner_initial_spawned_object_count' ||
    id === 'base_cultural_banner_spawned_object_limit'
  ) {
    if (!Number.isSafeInteger(value) || value < 0) return;
    return equation(
      'actor-event-count',
      `${actor}: event count/cap configured by this selected component`,
      `Count/cap = ${value}; when applying it as a cap, clamp a requested count to this value`,
      [count('Requested event or actor count')],
      ['Allowed event or actor count'],
      (n) => [Math.min(n, value)],
    );
  }
  if (
    id === 'midnight_star_gain_ice_seeds_equal_to_enemy_power_on_kill_with_critical_hit' ||
    id === 'tangmazu_raven_added_to_your_flock_every_x_power_of_enemies_killed'
  ) {
    if (value < 0) return;
    const unit = id.includes('raven') ? 'Ravens' : 'Arctic Petals';
    return equation(
      'actor-per-kill-power',
      `${actor}: on the required qualifying critical kill`,
      `${unit} gained = enemy Power × ${value}`,
      [count('Enemy Power killed')],
      [`${unit} gained`],
      (n) => [n * value],
    );
  }
  if (
    id === 'mantra_of_illusions_bonus_illusions_when_consuming_power_charge' ||
    id === 'skill_cross_slash_triggered_summon_+_wolves_if_unique'
  ) {
    if (!Number.isSafeInteger(value) || value < 0) return;
    const unit = id.includes('wolves') ? 'Wolves' : 'Images';
    return equation(
      'conditional-summon-count',
      `${actor}: when ${id.includes('wolves') ? 'the Marked target is Unique' : 'a Power Charge is consumed'}`,
      `Additional ${unit} = qualifying events × ${value}`,
      [count(id.includes('wolves') ? 'Marked Unique targets killed' : 'Power Charges consumed')],
      [`Additional ${unit}`],
      (events) => [events * value],
    );
  }
  if (
    id === 'base_chance_to_not_consume_corpse_%' ||
    id === 'chance_to_be_trigger_elemental_expression_%' ||
    id === 'infusion_remnants_%_chance_to_spawn_cold_infusion_on_freezing_an_enemy' ||
    id === 'infusion_remnants_%_chance_to_spawn_fire_infusion_on_igniting_an_enemy' ||
    id === 'support_%_chance_trigger_flesh_chunks_on_windblade_stack_hit' ||
    id === 'gain_executioner_buff_chance_%_per_monster_power_on_killing_blow' ||
    id ===
      'unique_chance_to_spawn_harbinger_of_madness_orb_on_hitting_rare_or_unique_enemy_with_melee_attacks_%' ||
    id ===
      'support_puppet_master_surpassing_chance_%_to_gain_1_puppeteer_stack_when_one_of_your_minions_is_revived'
  ) {
    if (value < 0 || value > 100) return;
    return equation(
      'conditional-event-probability',
      `${actor}: on the qualifying event named by this component`,
      `Expected successful events = qualifying events × ${value}/100; each event is an independent trial`,
      [count('Qualifying events')],
      ['Expected successful events'],
      (n) => [(n * value) / 100],
    );
  }
  if (
    id === 'create_verisium_remmant_on_kill_enemy_%' ||
    id === 'support_seraphs_heart_enemy_hits_%_chance_to_treat_all_resistances_as_90%' ||
    id === 'support_hardy_totems_trigger_splinter_explosion_on_death_chance_%' ||
    id === 'your_marks_spread_to_a_nearby_enemies_on_consume_%_chance' ||
    id === 'support_%_chance_trigger_flesh_chunks_on_slice' ||
    id === 'empowered_skills_treat_enemy_resistances_as_negated_on_elemental_damage_hit_%_chance' ||
    id === '%_chance_to_apply_hounded_by_wisps_on_hit' ||
    id ===
      'skill_grants_%_chance_to_summon_ancestral_raging_spirit_on_hit_with_ancestrally_boosted_fire_spell'
  ) {
    if (value < 0 || value > 100) return;
    return equation(
      'conditional-proc-chance',
      `${actor}: only on the qualifying event named by the selected component`,
      `Expected successful procs = qualifying events × ${value}/100`,
      [count('Qualifying events')],
      ['Expected successful procs'],
      (n) => [(n * value) / 100],
    );
  }
  if (
    id ===
    'support_corrupting_cry_%_life_cost_per_supported_skill_trigger_or_use_recently_up_to_30%'
  ) {
    if (value < 0) return;
    return equation(
      'recent-life-cost-cap',
      `${actor}: supported skill use or trigger; count uses/triggers Recently`,
      `Life cost = maximum Life × min(cost percent × qualifying events, 30%)/100`,
      [amount('Maximum Life'), count('Uses or triggers Recently')],
      ['Life cost', 'Life cost as percent of maximum Life'],
      (life, n) => [(life * Math.min(value * n, 30)) / 100, Math.min(value * n, 30)],
    );
  }
  if (
    id === 'marked_enemies_leech_physical_attack_damage_taken_as_life_to_you_permyriad' ||
    id === 'marked_enemies_leech_physical_attack_damage_taken_as_mana_to_you_permyriad'
  ) {
    if (value < 0) return;
    const resource = id.includes('_life_') ? 'Life' : 'Mana';
    return equation(
      'marked-target-leech',
      `${actor}: Physical Attack damage from your Hits taken by an enemy Marked by Supported Skills`,
      `${resource} leeched = eligible Physical Attack damage × ${value}/10000`,
      [amount('Eligible Physical Attack damage taken')],
      [`${resource} leeched`],
      (damage) => [(damage * value) / 10000],
    );
  }
  if (
    id === 'harbinger_of_madness_additional_damage_from_%_source_enemy_life' ||
    id === 'lingering_illusion_clone_base_maximum_life_%_of_owner_maximum_life'
  ) {
    if (value < 0) return;
    const unit = id.includes('damage') ? 'added Physical damage' : 'Illusion maximum Life';
    const baseName = id.includes('damage') ? 'Source enemy maximum Life' : 'Owner maximum Life';
    return equation(
      'actor-life-share',
      `${actor}: requires the specified source/owner maximum Life`,
      `${unit} = ${baseName} × ${value}/100`,
      [amount(baseName)],
      [unit],
      (life) => [(life * value) / 100],
    );
  }
  if (
    id === 'gain_X_life_flask_charges_on_using_corpse' ||
    id === 'gain_X_mana_flask_charges_on_using_corpse'
  ) {
    if (value < 0) return;
    const resource = id.includes('life') ? 'Life' : 'Mana';
    return equation(
      'flask-charges-per-corpse',
      `${actor}: supported skill consumes Corpses`,
      `Flask charges gained = Corpses consumed × ${value}`,
      [count('Corpses consumed')],
      [`${resource} Flask Charges gained`],
      (n) => [n * value],
    );
  }
  if (id === 'gain_X_glory_when_an_enemy_is_killed') {
    if (value < 0) return;
    return equation(
      'glory-per-kill',
      `${actor}: on each kill attributed to you`,
      `Glory gained = kills × ${value}`,
      [count('Qualifying kills')],
      ['Glory gained'],
      (n) => [n * value],
    );
  }
  if (id === 'support_loyalty_parent_damage_takes_%_from_companion_life') {
    if (value < 0 || value > 100) return;
    return equation(
      'companion-damage-transfer',
      `${actor}: damage from Hits while a Supported Companion has Life`,
      `Damage redirected to companion Life = incoming damage × ${value}/100; remainder stays on you`,
      [amount('Incoming Hit damage')],
      ['Damage taken from Companion Life', 'Damage remaining on you'],
      (damage) => [(damage * value) / 100, (damage * (100 - value)) / 100],
    );
  }
  if (id === 'warcry_triggers_corrupting_cry' || id === 'warcry_triggers_paquates_pact') {
    if (value < 0) return;
    const skill = id.includes('paquates') ? 'Twisted Pact' : 'Corrupted Cry';
    return equation(
      'warcry-trigger-per-enemy',
      `${actor}: on use; qualifying enemies in range`,
      `${skill} triggers = qualifying enemies × ${value}`,
      [count('Qualifying enemies in range')],
      [`${skill} triggers`],
      (n) => [n * value],
    );
  }
  if (
    id === 'support_warcries_empower_x_additional_per_5_total_ice_crystals_or_fragments_destroyed'
  ) {
    if (value < 0) return;
    return equation(
      'warcry-empower-per-crystal-threshold',
      `${actor}: when Supported Warcries destroy Ice Crystals and Fragments`,
      `Additional empowered Attacks = ${value} if at least 5 are destroyed, else 0`,
      [count('Ice Crystals and Ice Fragments destroyed')],
      ['Additional Attacks empowered'],
      (n) => [n >= 5 ? value : 0],
    );
  }
  if (id === 'transfer_hexes_to_X_nearby_enemies_on_kill') {
    if (!Number.isSafeInteger(value) || value < 0) return;
    return equation(
      'hex-spread-target-cap',
      `${actor}: when a Cursed enemy dies; recipients within 3 metres`,
      `Hex recipients = min(eligible nearby enemies, ${value})`,
      [count('Eligible nearby enemies within 3 metres')],
      ['Enemies receiving Hexes'],
      (n) => [Math.min(n, value)],
    );
  }
  if (id === 'support_splinter_totem_X_times') {
    if (!Number.isSafeInteger(value) || value < 0) return;
    return equation(
      'totem-splinter-cap',
      `${actor}: Totem created by Supported Skill`,
      `Total splinter actions = min(requested actions, ${value})`,
      [count('Requested splinter actions')],
      ['Splinter actions'],
      (n) => [Math.min(n, value)],
    );
  }
  if (id === 'support_splinter_totem_splinter_after_X_actions') {
    if (!Number.isSafeInteger(value) || value <= 0) return;
    return equation(
      'totem-splinter-interval',
      `${actor}: Totem created by Supported Skill`,
      `Splinter events = floor(completed actions / ${value})`,
      [count('Completed Totem actions')],
      ['Splinter events'],
      (n) => [Math.floor(n / value)],
    );
  }
  const eventFactor: Record<string, string> = {
    curse_triggers_decaying_hex: 'Cursed targets',
    curse_triggers_wasting_hex: 'Cursed targets',
    support_bone_spire_trigger_on_hit: 'Hits against Pinned enemies',
    support_catalysing_elements_triggers_elemental_discharge:
      'matching boosts from Elemental Ground Surfaces',
    support_crater_trigger_fissure_on_landing: 'Supported Skill landings',
    support_explosive_growth_trigger_explosion_on_plant_growth: 'plants that Overgrow',
    support_trigger_blood_nova_on_attack_hit: 'Attack Hits',
    support_trigger_brambleslam_on_slam: 'Supported Slam uses',
    support_trigger_empowered_fire_explosion_on_kill: 'Empowered Melee Killing Blows',
    support_trigger_mana_flare_on_crit: 'Critical Hits',
    support_vaal_lineage_trigger_detonate_on_landing: 'landings',
    supported_skill_triggers_living_lightning_on_dealing_lightning_damage: 'Lightning Damage Hits',
    support_last_gasp_minion_soul_eater_while_undying: 'Minions reduced to 0 Life',
    skill_buff_grants_covenant_of_ktash_grants_soul_eater_to_minions_on_kill: 'qualifying kills',
    skill_triggered_by_owl_feathers: 'consumed Primal Owl Feathers while Dodge Rolling',
    skill_triggered_manually_by_other_skill: 'Fortifying Cry uses',
    skill_triggered_on_hit_while_have_vivid_stag_wisps:
      'Attack Hits while Vivid Stag Wisps are present',
    weaponmaster_trigger_buried_blade_on_slam: 'Slam uses',
    support_empowers_x_additional_other_skills: 'Supported Skill uses',
    support_on_power_charge_gain_next_X_spells_trigger_charged_spark_on_use:
      'Power Charges generated with Supported Skills',
  };
  if (eventFactor[id] && value >= 0) {
    const event = eventFactor[id]!;
    return equation(
      'trigger-count',
      `${actor}: on qualifying ${event}`,
      `Triggered events = ${event} count × ${value}`,
      [count(`Qualifying ${event}`)],
      ['Triggered events'],
      (n) => [n * value],
    );
  }
  if (
    id === 'deal_thorns_damage_on_hit_for_X_hits_after_thorns_trigger' ||
    id === 'deal_thorns_damage_twice_on_hit_for_X_hits_after_thorns_trigger' ||
    id === 'trigger_spiked_gauntlets_for_X_hits_after_thorns_trigger'
  ) {
    if (!Number.isSafeInteger(value) || value < 0) return;
    const per = id.includes('twice') ? 2 : 1;
    return equation(
      'thorns-retaliation-hit-counter',
      `${actor}: after Thorns Retaliation`,
      `Affected next hits = min(supported hits, ${value}); each affected hit applies ${per} Thorns hit(s)`,
      [count('Supported hits after Retaliation')],
      ['Affected hits', 'Total Thorns hits or triggered bursts'],
      (n) => {
        const affected = Math.min(n, value);
        return [affected, affected * per];
      },
    );
  }
  if (id === 'recoup_mana_%_on_minion_death') {
    if (value < 0 || value > 100) return;
    return equation(
      'mana-recoup-on-minion-death',
      `${actor}: on death of a Persistent Reviving Minion created by Supported Skill`,
      `Mana recouped = maximum Mana × ${value}/100 per qualifying death`,
      [amount('Maximum Mana'), count('Qualifying Minion deaths')],
      ['Mana recouped'],
      (mana, deaths) => [(mana * value * deaths) / 100],
    );
  }
  if (id === 'skill_offering_targets_an_additional_skeleton') {
    if (!Number.isSafeInteger(value) || value < 0) return;
    return equation(
      'offering-extra-target',
      `${actor}: offering effects apply only when an additional skeletal Minion is targeted`,
      `Additional skeletal targets = ${value} when available`,
      [count('Additional eligible skeletal Minions available')],
      ['Additional skeletal targets'],
      (n) => [Math.min(n, value)],
    );
  }
  if (id === 'hazards_cant_trigger_x_seconds_after_creation') {
    if (value < 0) return;
    return equation(
      'hazard-trigger-delay',
      `${actor}: each hazard cannot trigger during its initial delay`,
      `Hazard armed time = creation time + ${value} seconds`,
      [amount('Seconds since hazard creation')],
      ['Can trigger now (0 or 1)'],
      (elapsed) => [elapsed >= value ? 1 : 0],
    );
  }
  if (id === 'kill_enemy_on_hit_if_under_10%_life') {
    return equation(
      'culling-threshold',
      `${actor}: on Hit against an enemy below 10% Life`,
      'Enemy is culled when current Life fraction is below 0.10',
      [amount('Enemy current Life fraction (0 to 1)')],
      ['Enemy killed by culling (0 or 1)'],
      (fraction) => [fraction < 0.1 ? 1 : 0],
    );
  }
  if (id === 'bear_slam_spend_X_rage_for_stronger_slam') {
    if (value < 0) return;
    return equation(
      'rage-slam-threshold',
      `${actor}: on use when enough Rage is available`,
      `Enraged Slam is available at ${value} Rage; spend ${value} if possible`,
      [count('Current Rage')],
      ['Enraged Slam available (0 or 1)', 'Rage remaining'],
      (rage) => (rage >= value ? [1, rage - value] : [0, rage]),
    );
  }
  if (id === 'base_skill_buff_banner_accuracy_+%_to_apply') {
    return increased(
      `${actor}: Accuracy Rating granted by this Banner Aura`,
      value,
      'Accuracy Rating',
    );
  }
  if (id === 'meta_skill_base_costs_equals_%_total_base_costs_from_all_socketed_skills') {
    if (value < 0) return;
    return equation(
      'meta-skill-base-cost',
      `${actor}: base cost from all socketed skills`,
      `Meta Skill base cost = sum of socketed Skill base costs × ${value}/100`,
      [amount('Sum of socketed Skill base costs')],
      ['Meta Skill base cost'],
      (sum) => [(sum * value) / 100],
    );
  }
  if (
    id === 'blood_sacrament_life_%_to_sacrifice' ||
    id === 'self_sacrifice_%_of_maximum_life_to_sacrifice'
  ) {
    if (value < 0 || value > 100) return;
    return equation(
      'life-sacrifice-amount',
      `${actor}: on skill use`,
      `Life sacrificed = maximum Life × ${value}/100`,
      [amount('Maximum Life')],
      ['Life sacrificed'],
      (life) => [(life * value) / 100],
    );
  }
  if (id === 'mounted_charge_banner_base_movement_velocity_+%')
    return increased(`${actor}: mounted movement speed from Banner Aura`, value, 'movement speed');
  if (id === 'gain_executioner_buff_chance_%_per_monster_power_on_killing_blow') {
    if (value < 0 || value > 100) return;
    return equation(
      'chance-per-power',
      `${actor}: on Killing Blow; chance scales with enemy Power`,
      `Chance = min(enemy Power × ${value}%, 100%)`,
      [count('Enemy Power')],
      ['Chance (%)'],
      (power) => [Math.min(power * value, 100)],
    );
  }
  if (id === 'wardbound_minions_summon_minion_for_every_X_runic_ward_spent') {
    if (value <= 0) return;
    return equation(
      'actor-per-spend',
      `${actor}: on skill use; requires Runic Ward spent on that use`,
      `Minions = 1 + floor(max(0, spent Ward - 1) / ${value}); one minion is guaranteed on use`,
      [amount('Runic Ward spent on this use')],
      ['Wardbound Minions summoned'],
      (ward) => [1 + Math.floor(Math.max(0, ward - 1) / value)],
    );
  }
  if (
    id === 'bunkerbuster_minion_permillage_max_life_as_fire_damage' ||
    id === 'corpse_explosion_monster_life_permillage_physical' ||
    id === 'corpse_explosion_monster_life_permillage_chaos'
  ) {
    if (value < 0) return;
    const type = id.includes('fire') ? 'Fire' : id.includes('chaos') ? 'Chaos' : 'Physical';
    const quality = source.section === 'quality' || source.section === 'alternate-quality';
    const base = quality ? source.base[id] : 0;
    if (base !== undefined && (!Number.isFinite(base) || base < 0)) return;
    const total = value + (base ?? 0);
    return equation(
      'actor-life-damage',
      `${actor}: hit/explosion; requires relevant minion/corpse maximum Life`,
      `Damage = maximum Life × ${total} / 1000; source value is per mille`,
      [amount('Actor maximum Life')],
      [`${quality && base === undefined ? 'Added' : 'Base'} ${type} damage`],
      (life) => [(life * total) / 1000],
    );
  }
  if (id === 'viper_bite_%_chance_to_summon_additional_snake') {
    if (value < 0 || value > 100) return;
    return equation(
      'additional-snake-probability',
      `${actor}: when Viper's Bite creates its normal serpent; the extra serpent must attack a different target at least 2 metres away`,
      `Expected additional serpents = qualifying attacks × ${value}/100`,
      [count('Qualifying attacks')],
      ['Expected additional serpents'],
      (n) => [(n * value) / 100],
    );
  }
  if (id === 'chance_%_to_create_additional_remnant') {
    if (value < 0) return;
    // The source is an ordinary chance for ONE additional Remnant. Only
    // explicitly Surpassing stats can roll more than one extra per event.
    const chance = Math.min(100, value);
    return equation(
      'additional-remnant-chance',
      `${actor} per qualifying Remnant creation event`,
      'One extra Remnant per successful event. Limit the roll to 100%.',
      [count('Qualifying Remnant creation events')],
      ['Effective chance (%)', 'Expected additional Remnants'],
      (events) => [chance, (events * chance) / 100],
    );
  }
  if (id === 'trap_rearm_surpassing_%_chance') {
    if (value < 0) return;
    const guaranteed = Math.floor(value / 100);
    const chance = value % 100;
    return equation(
      'surpassing-rearm-chance',
      `${actor}: per eligible Trap rearm event`,
      `Surpassing Chance grants ${guaranteed} guaranteed extra rearm(s) plus ${chance}% chance of one more`,
      [count('Eligible Trap rearm events')],
      ['Guaranteed extra rearms', 'Expected further rearms', 'Expected extra rearms total'],
      (events) => [events * guaranteed, (events * chance) / 100, (events * value) / 100],
    );
  }
  if (id === 'phantasmal_eye_spawn_surpassing_chance_on_kill_%_per_monster_power') {
    if (value < 0) return;
    return equation(
      'foul-eye-surpassing-chance',
      `${actor}: kill under Watcher's Gaze by you or your Minion`,
      `Surpassing chance = enemy Power × ${value}%; each 100% grants one guaranteed Foul Eye and the remainder is a chance for one more`,
      [count('Qualifying kills'), count('Enemy Power per kill')],
      ['Guaranteed Foul Eyes', 'Expected further Foul Eyes', 'Expected total Foul Eyes'],
      (kills, power) => {
        const surplus = power * value;
        const guaranteedEach = Math.floor(surplus / 100);
        const chanceEach = surplus % 100;
        return [kills * guaranteedEach, (kills * chanceEach) / 100, (kills * surplus) / 100];
      },
    );
  }
  if (id === 'grim_remnant_max_health_stored') {
    if (value < 0) return;
    return equation(
      'grim-remnant-life-storage-cap',
      `${actor}: collected Minion Life stored by Grim Feast`,
      `Total stored Minion Life is capped at ${value}`,
      [amount('Stored Minion Life before cap')],
      ['Stored Minion Life'],
      (requested) => [Math.min(requested, value)],
    );
  }
  if (id === 'remnant_pickup_range_+%') {
    if (value <= -100) return;
    return equation(
      'remnant-pickup-distance',
      `${actor}: Remnants created by this skill`,
      `Modified pickup distance = base distance × (1 + ${value}/100)`,
      [amount('Base pickup distance (metres)')],
      ['Modified pickup distance (metres)'],
      (n) => [n * (1 + value / 100)],
    );
  }
  if (
    id === 'base_reduce_enemy_cold_resistance_%' ||
    id === 'base_reduce_enemy_lightning_resistance_%'
  ) {
    if (value < 0) return;
    const element = id.includes('cold') ? 'Cold' : 'Lightning';
    return equation(
      'resistance-penetration',
      `${actor}: selected skill penetrates target ${element} Resistance`,
      'Subtract ' +
        value +
        ' points from positive resistance for this hit, stopping at zero. Negative resistance stays unchanged.',
      [amount('Target ' + element + ' Resistance (%)', -Number.MAX_SAFE_INTEGER)],
      ['Effective ' + element + ' Resistance (%)'],
      (resistance) => [resistance <= 0 ? resistance : Math.max(0, resistance - value)],
    );
  }
  if (id === 'warcry_grant_damage_+%_to_exerted_attacks')
    return increased(`${actor}: damage of attacks Exerted by this Warcry`, value, 'damage');
  if (id === 'minion_elemental_resistance_30%') {
    return equation(
      'fixed-minion-resistance',
      `${actor}: Squire elemental resistance`,
      `Adds 30 percentage points to all Elemental Resistances`,
      [amount('Existing Elemental Resistance (%)')],
      ['Modified Elemental Resistance (%)'],
      (n) => [n + 30],
    );
  }
  if (id === 'combined_life_+%_instead_applies_%_to_monster_difficulty_tankiness_+%') {
    return increased(
      `${actor}: Squire Toughness from all applicable maximum Life increases/reductions`,
      value,
      'Toughness',
    );
  }
  if (id === 'mantra_of_illusions_cloned_skill_mana_cost_%') {
    if (value < 0) return;
    return equation(
      'image-skill-mana-cost',
      `${actor}: when creating an Image from a socketed Skill`,
      `Mana spent = socketed Skill mana cost × ${value}/100`,
      [amount('Socketed Skill mana cost')],
      ['Mana spent'],
      (cost) => [(cost * value) / 100],
    );
  }
  if (
    id === 'support_on_endurance_charge_gain_next_X_attacks_trigger_seviras_wrath_beam_on_use' ||
    id === 'support_on_frenzy_charge_gain_next_X_attacks_trigger_empowered_moonbeam_on_use' ||
    id === 'support_on_power_charge_gain_next_X_spells_trigger_charged_spark_on_use'
  ) {
    if (!Number.isSafeInteger(value) || value < 0) return;
    const attack = id.includes('attacks');
    const action = attack ? 'Attacks' : 'Spell casts';
    return equation(
      'charge-gained-trigger-budget',
      `${actor}: after gaining the named Charge with a Supported Skill`,
      `Triggered actions = min(eligible subsequent ${action}, ${value})`,
      [count(`Eligible subsequent ${action}`)],
      ['Triggered actions'],
      (n) => [Math.min(n, value)],
    );
  }
  if (
    id === 'trigger_doom_blast_when_curse_is_removed' ||
    id === 'trigger_doom_blast_when_target_is_killed'
  ) {
    if (!Number.isSafeInteger(value) || value < 0) return;
    const event = id.includes('removed') ? 'Curses removed' : 'Cursed targets killed';
    return equation(
      'doom-blast-trigger-count',
      `${actor}: on qualifying ${event}`,
      `Doom Blast triggers = ${event} × ${value}`,
      [count(event)],
      ['Doom Blast triggers'],
      (n) => [n * value],
    );
  }
  if (id === 'support_lineage_remnants_grant_cdr_buff_on_collection') {
    if (!Number.isSafeInteger(value) || value < 0) return;
    return equation(
      'remnant-buff-count',
      `${actor}: when a Remnant created by Supported Skill is collected`,
      `Buff grants = collected eligible Remnants × ${value}`,
      [count('Eligible Remnants collected')],
      ['Buff grants'],
      (n) => [n * value],
    );
  }
  if (id === 'support_planned_trap_cannot_be_triggered_by_enemies') {
    return equation(
      'enemy-trigger-eligibility',
      `${actor}: Supported Traps`,
      'Enemy-triggered Trap events are prevented; other trigger sources are not evaluated',
      [count('Enemy-trigger attempts')],
      ['Enemy-trigger events accepted'],
      () => [0],
    );
  }
  if (id === 'mercenary_companion_level_equals_player_level_minus_1') {
    return equation(
      'companion-level',
      `${actor}: Squire level follows Player level`,
      'Squire level = max(1, Player level - 1)',
      [count('Player level', 1)],
      ['Squire level'],
      (level) => [Math.max(1, level - 1)],
    );
  }
  if (id === 'sacrificial_lamb_minion_always_detonatable') {
    return equation(
      'minion-detonation-eligibility',
      `${actor}: Minion created by Supported Skill`,
      'Every supplied Minion created by the Supported Skill is eligible to be Detonated',
      [count('Minions created by Supported Skill')],
      ['Detonatable Minions'],
      (minions) => [minions],
    );
  }
  if (id === 'breach_hand_mine_trigger_radius') {
    if (value < 0) return;
    const radius = value / 10;
    return equation(
      'mine-trigger-radius',
      `${actor}: Hand Mines trigger when an enemy enters the radius`,
      `A mine can trigger when an enemy is within ${radius} metres`,
      [amount('Enemy distance from Mine (metres)')],
      ['Can trigger (0 or 1)'],
      (distance) => [distance <= radius ? 1 : 0],
    );
  }
  if (id === 'cyclone_blood_wave_scale_display_stat') {
    return equation(
      'wave-rate-from-attack-speed',
      `${actor}: Cyclone Blood wave creation rate`,
      'Wave creation rate follows the Attack Speed supplied by the user; no independent speed modifier is applied here',
      [amount('Attack rate (attacks per second)')],
      ['Wave creation rate (waves per second)'],
      (rate) => [rate],
    );
  }
  if (id === 'display_cannot_gain_stone_ward_buildup_while_you_have_stone_ward_guard') {
    return equation(
      'stone-ward-buildup-gate',
      `${actor}: while you have Guard granted by Stone Ward`,
      'Stored mitigated damage contributing to Stone Ward Buildup is zero while this condition holds',
      [amount('Mitigated damage that would otherwise grant buildup')],
      ['Buildup-generating damage'],
      () => [0],
    );
  }
  if (id === 'display_modifiers_to_totem_life_effect_these_minions') {
    return equation(
      'totem-life-modifier-transfer',
      `${actor}: Minions created by this skill inherit applicable Totem Life modifiers`,
      `Minion maximum Life = base Minion Life × (1 + applicable Totem Life modifier / 100)`,
      [amount('Base Minion maximum Life'), amount('Applicable Totem Life modifier (%)')],
      ['Modified Minion maximum Life'],
      (life, modifier) => [life * (1 + modifier / 100)],
    );
  }
  if (id === 'link_skills_can_target_minions') {
    return equation(
      'link-target-eligibility',
      `${actor}: target the supplied candidate for this Link Skill`,
      'Target is eligible only when it is a Damageable Minion',
      [count('Candidate is a Damageable Minion (0 or 1)')],
      ['Eligible Link target (0 or 1)'],
      (candidate) => [candidate],
    );
  }
  if (id === 'modifiers_to_warcry_damage_also_apply_to_this') {
    return equation(
      'warcry-damage-modifier-transfer',
      `${actor}: apply modifiers to Warcry damage to this skill`,
      'Modified damage = base damage × (1 + supplied net Warcry damage modifier / 100)',
      [amount('Base damage'), amount('Net Warcry damage modifier (%)', -100)],
      ['Modified damage'],
      (base, modifier) => [base * (1 + modifier / 100)],
    );
  }
  if (id === 'cast_on_dodge_dodge_roll_distance_granted_+') {
    if (value < 0) return;
    return equation(
      'dodge-roll-distance-addition',
      `${actor}: Dodge Roll distance while the buff applies`,
      `The source stores distance in decimetres: modified distance = base distance + ${value}/10 metres`,
      [amount('Base Dodge Roll distance (metres)')],
      ['Modified Dodge Roll distance (metres)'],
      (distance) => [distance + value / 10],
    );
  }
  if (id === 'final_strike_is_ancestrally_boosted') {
    return equation(
      'final-strike-selection',
      `${actor}: Supported Skill's final strike only`,
      'Number of Empowered final strikes is one if at least one use occurs, otherwise zero',
      [count('Supported Skill uses')],
      ['Ancestrally Boosted final strikes'],
      (uses) => [uses > 0 ? 1 : 0],
    );
  }
  if (id === 'spells_consume_x_endurance_charges_to_become_ancestrally_boosted') {
    return equation(
      'endurance-charge-boost-gate',
      `${actor}: Supported Fire Spell use; requires an available Endurance Charge`,
      'Ancestrally Boosted spell count = min(spell uses, available Endurance Charges)',
      [count('Fire Spell uses'), count('Available Endurance Charges')],
      ['Ancestrally Boosted spell uses'],
      (uses, charges) => [Math.min(uses, charges)],
    );
  }
  if (id === 'strikes_are_ancestrally_boosted' || id === 'double_ancestral_boost_effect') {
    const factor = id.includes('double') ? 2 : 1;
    return equation(
      'ancestral-boost-count',
      `${actor}: Supported Strikes`,
      `Ancestral Boost applications per eligible Strike = ${factor}`,
      [count('Eligible Strike uses')],
      ['Ancestral Boost applications'],
      (uses) => [uses * factor],
    );
  }
  if (id === 'rip_support_life_remnant_creation_radius') {
    if (value < 0) return;
    const radius = value / 10;
    return equation(
      'remnant-creation-radius',
      `${actor}: Remnants created around the slain Enemy`,
      `A drop position is eligible when it is within ${radius} metres of the slain Enemy`,
      [amount('Drop position distance from slain Enemy (metres)')],
      ['Within creation radius (0 or 1)'],
      (distance) => [distance <= radius ? 1 : 0],
    );
  }
  if (
    id === 'support_on_endurance_charge_gain_next_X_attacks_trigger_seviras_wrath_beam_on_use' ||
    id === 'support_on_frenzy_charge_gain_next_X_attacks_trigger_empowered_moonbeam_on_use'
  ) {
    if (!Number.isSafeInteger(value) || value < 0) return;
    return equation(
      'charge-buff-trigger-budget',
      `${actor}: after gaining the specified Charge with a Supported Skill`,
      `Beam triggers = min(eligible subsequent Attack uses, ${value})`,
      [count('Eligible subsequent Attack uses')],
      ['Beam triggers'],
      (n) => [Math.min(n, value)],
    );
  }
  if (id === 'ancestral_aid_required_count_of_recent_blocks') {
    if (!Number.isSafeInteger(value) || value < 0) return;
    return equation(
      'recent-block-use-gate',
      `${actor}: Supported Skill becomes usable after the required recent Blocks`,
      `Usable iff recent Blocks ≥ ${value}`,
      [count('Recent Blocks')],
      ['Can use (0 or 1)'],
      (n) => [n >= value ? 1 : 0],
    );
  }
  if (
    id === 'midnight_star_gain_ice_seeds_equal_to_enemy_power_on_kill_with_critical_hit' ||
    id === 'midnight_star_gain_x_ice_seeds_when_you_critically_hit_a_rare_or_unique_enemy'
  ) {
    if (value < 0) return;
    return equation(
      'arctic-petals-on-crit-kill',
      `${actor}: on a Critical Hit against Rare or Unique target; seed rule follows selected component`,
      `Arctic Petals gained = qualifying target Power × ${value}`,
      [count('Qualifying target Power')],
      ['Arctic Petals gained'],
      (n) => [n * value],
    );
  }
  if (id === 'blade_vortex_blade_hits_vs_normal_and_magic_monsters_use_+%_durability') {
    if (value <= -100) return;
    return equation(
      'blade-durability-usage',
      `${actor}: blade hits against Normal or Magic enemies`,
      `Hits before disintegration = base durability / (1 + ${value}/100); negative use means slower durability loss`,
      [amount('Base blade durability (hits)')],
      ['Hits before disintegration'],
      (durability) => [durability / (1 + value / 100)],
    );
  }
  if (
    id === 'hits_ignore_enemy_monster_physical_damage_reduction' ||
    id === 'hits_ignore_enemy_fire_resistance'
  ) {
    const type = id.includes('physical') ? 'Physical Damage Reduction' : 'Fire Resistance';
    return equation(
      'ignore-target-reduction',
      `${actor}: eligible supported Hit ignores target ${type}`,
      `Damage after ignoring target ${type} = eligible Hit damage; other modifiers are outside this calculation`,
      [amount('Eligible Hit damage')],
      ['Damage after ignored target reduction'],
      (damage) => [damage],
    );
  }
  if (id === 'can_only_damage_low_life_enemies') {
    return equation(
      'low-life-damage-gate',
      `${actor}: Supported Skill can damage a target only when it is Low Life`,
      'Damage is eligible only when the target Life fraction is at or below the supplied Low Life threshold',
      [
        amount('Target current Life fraction (0 to 1)'),
        amount('Low Life threshold fraction (0 to 1)'),
        amount('Damage before gate'),
      ],
      ['Damage after gate'],
      (current, threshold, damage) => (current <= threshold ? [damage] : [0]),
    );
  }
  if (id === 'cannot_be_empowered_by_warcries') {
    return equation(
      'warcry-empower-disabled',
      `${actor}: this Skill cannot be Empowered by Warcries`,
      'Empowerment contributions from Warcries are zero',
      [amount('Warcry empowerment contribution')],
      ['Applied empowerment'],
      () => [0],
    );
  }
  if (id === 'killing_blows_will_slice_enemies') {
    return equation(
      'slice-on-kill-count',
      `${actor}: on qualifying Killing Blows`,
      'Dismemberments = qualifying Killing Blows',
      [count('Qualifying Killing Blows')],
      ['Dismemberments'],
      (kills) => [kills],
    );
  }
  if (id === 'consume_enemy_fully_broken_armour_to_trigger_armour_implosion') {
    return equation(
      'armour-implosion-trigger-count',
      `${actor}: on Hit against fully Broken Armour`,
      'Implosions = qualifying Hits against fully Broken Armour',
      [count('Qualifying Hits')],
      ['Armour Implosions'],
      (hits) => [hits],
    );
  }
  if (id === 'triggered_on_reaching_max_valour') {
    return equation(
      'valour-trigger-gate',
      `${actor}: when Valour reaches its maximum`,
      'Trigger occurs if current Valour is at least the supplied maximum threshold',
      [count('Current Valour'), count('Maximum Valour')],
      ['Triggered (0 or 1)'],
      (current, maximum) => [maximum > 0 && current >= maximum ? 1 : 0],
    );
  }
  if (id === 'support_minion_damage_spirit_cost_minion_damage_+%_while_missing_mana') {
    if (value < 0) return;
    return increased(
      `${actor}: Minion damage while you are not on full Mana and the Supported Skill is active`,
      value,
      'minion damage',
    );
  }
  if (id === 'companion_maximum_life_+%') {
    return increased(`${actor}: summoned Companion maximum Life`, value, 'maximum Life');
  }
  if (id === 'support_empowered_damage_+%_final') {
    if (value < -100) return;
    return more(`${actor}: damage of Skills Empowered by Supported Skills`, value, 'damage');
  }
  if (id === 'gain_X_volatility_on_empowered_skill_use') {
    if (value < 0) return;
    return equation(
      'volatility-per-use',
      `${actor}: when a Supported Skill is used while Empowered`,
      `Volatility gained = qualifying uses × ${value}`,
      [count('Qualifying Empowered uses')],
      ['Volatility gained'],
      (n) => [n * value],
    );
  }
  if (id === 'cultural_banner_kalguur_buff_grant_X_guard') {
    if (value < 0) return;
    return equation(
      'guard-per-banner-buff',
      `${actor}: per Ally buffed by the Banner`,
      `Guard granted per Ally = ${value}`,
      [count('Allies buffed')],
      ['Total Guard granted'],
      (n) => [n * value],
    );
  }
  if (id === 'support_echoing_cry_warcry_monster_power_+%_final') {
    if (value < -100) return;
    return more(
      `${actor}: Power counted for enemies by the Supported Warcry`,
      value,
      'enemy Power',
    );
  }
  if (id === 'support_minion_pact_damage_+%_final') {
    if (value < -100) return;
    return more(
      `${actor}: Supported Skills after the nearby Minion Life cost is paid`,
      value,
      'damage',
    );
  }
  if (id === 'jagged_ground_enemy_damage_taken_+%') {
    return increased(
      `${actor}: damage taken by enemies in Jagged Ground created by Supported Skill`,
      value,
      'damage taken',
    );
  }
  if (id === 'offering_spells_effect_+%_if_consumed_additional_skeleton') {
    return increased(
      `${actor}: Offering Skill buff effect if an additional skeletal Minion is consumed`,
      value,
      'Offering buff effect',
    );
  }
  if (id === 'pinned_enemies_have_enemy_critical_strike_chance_+%_against_self') {
    return increased(
      `${actor}: your Critical Hit Chance against enemies Pinned by Supported Skills`,
      value,
      'critical hit chance',
    );
  }
  if (id === 'pinned_enemies_have_physical_damage_taken_+%') {
    return increased(
      `${actor}: Physical damage taken by enemies while Pinned by Supported Skills`,
      value,
      'Physical damage taken',
    );
  }
  if (id === 'trap_detonation_radius_+%') {
    return more(
      `${actor}: Trigger range of traps thrown by Supported Skills`,
      value,
      'Trigger range',
    );
  }
  if (id === 'base_skill_cannot_generate_energy') {
    return equation(
      'no-energy-generation',
      `${actor}: Meta Skills cannot gain Energy from this skill`,
      'Energy generated by this skill is zero regardless of attempted amount',
      [amount('Energy this skill would otherwise generate')],
      ['Energy generated'],
      () => [0],
    );
  }
  if (id === 'minions_deal_no_damage') {
    return equation(
      'minion-damage-disabled',
      `${actor}: Minions from Supported Skills`,
      'Damage dealt by these Minions is zero',
      [amount('Damage before this restriction')],
      ['Damage dealt'],
      () => [0],
    );
  }
  if (id === 'minions_cannot_be_damaged') {
    return equation(
      'minion-damage-immunity',
      `${actor}: Minions from Supported Skills`,
      'Damage taken by these Minions is zero',
      [amount('Incoming damage')],
      ['Damage taken'],
      () => [0],
    );
  }
  if (id === 'number_of_totems_allowed_is_1' || id === 'non_modifiable_totem_limit') {
    if (!Number.isSafeInteger(value) || value < 0) return;
    return equation(
      'fixed-totem-limit',
      `${actor}: non-modifiable Totem limit from this effect`,
      `Allowed Totems = min(requested Totems, ${value})`,
      [count('Requested Totems')],
      ['Allowed Totems'],
      (n) => [Math.min(n, value)],
    );
  }
  if (id === 'recovery_from_flasks_applies_to_allies_in_presence_%') {
    if (value < 0 || value > 100) return;
    return equation(
      'flask-recovery-to-allies',
      `${actor}: while Allies are in your Presence`,
      `Recovery granted to Allies = your Flask recovery × ${value}/100`,
      [amount('Recovery from your Flasks')],
      ['Recovery granted to Allies'],
      (recovery) => [(recovery * value) / 100],
    );
  }
  if (id === 'grim_remnant_health_stored_in_globe_%') {
    if (value < 0) return;
    return equation(
      'grim-remnant-storage',
      `${actor}: when storing a Remnant from a Minion`,
      `Stored Minion Life = min(Minion maximum Life × ${value}/100, remaining storage capacity)`,
      [amount('Minion maximum Life'), amount('Remaining storage capacity')],
      ['Minion Life stored'],
      (life, remaining) => [Math.min((life * value) / 100, remaining)],
    );
  }
  if (id === 'hunters_mark_%_of_max_threshold_to_trigger_explosion_on_death') {
    if (value < 0 || value > 100) return;
    return equation(
      'mark-heavy-stun-threshold',
      `${actor}: Marked enemy dies; requires Blood Loss Heavy Stun buildup`,
      `Explosion eligibility requires buildup at least ${value}% of the target's Heavy Stun threshold`,
      [amount('Blood Loss Heavy Stun buildup'), amount('Target Heavy Stun threshold')],
      ['Explosion triggered (0 or 1)'],
      (buildup, threshold) =>
        threshold <= 0 ? undefined : [buildup / threshold >= value / 100 ? 1 : 0],
    );
  }
  if (id === 'bear_warcry_gain_X_centirage_per_enemy_power') {
    if (value < 0) return;
    return equation(
      'rage-per-enemy-power',
      `${actor}: per enemy Power counted in range`,
      `Rage gained = total counted enemy Power × ${value}/100 Rage per Power`,
      [count('Total counted enemy Power in range')],
      ['Rage gained'],
      (power) => [(power * value) / 100],
    );
  }
  if (id === 'apply_X_stacks_of_critical_weakness_on_hit_vs_enemies_on_full_life') {
    if (!Number.isSafeInteger(value) || value < 0) return;
    return equation(
      'critical-weakness-on-full-life-hit',
      `${actor}: on Hit against enemy at full Life`,
      `Stacks applied = eligible Hits against enemies at full Life × ${value}; other Hits apply none`,
      [count('Hits against enemies at full Life')],
      ['Critical Weakness stacks applied'],
      (hits) => [hits * value],
    );
  }
  if (
    id === 'companion_deflection_rating_+_per_10_summoner_deflection_rating' ||
    id === 'companion_evasion_rating_+_per_10_summoner_evasion_rating'
  ) {
    if (value < 0) return;
    const unit = id.includes('deflection') ? 'Deflection' : 'Evasion';
    return equation(
      'companion-rating-per-player-rating',
      `${actor}: Companion from Supported Skill`,
      `Companion ${unit} gained = floor(your ${unit} Rating / 10) × ${value}`,
      [count(`Your ${unit} Rating`)],
      [`Companion ${unit} Rating gained`],
      (rating) => [Math.floor(rating / 10) * value],
    );
  }
  if (id === 'mercenary_companion_attributes_per_socketed_gem_of_attribute') {
    if (value < 0) return;
    return equation(
      'companion-attributes-per-gem',
      `${actor}: Squire; each socketed Gem counts for its required Attribute, single-Attribute Gems count twice`,
      `Each qualifying Attribute gain = Gems requiring it × ${value}; single-Attribute gems contribute 2 counts`,
      [count('Gem requirement count for one Attribute (single-Attribute Gems counted twice)')],
      ['Attribute gained'],
      (n) => [n * value],
    );
  }
  if (id === 'temper_weapon_empowers_per_strike') {
    if (!Number.isSafeInteger(value) || value < 0) return;
    return equation(
      'empowered-attacks-per-strike',
      `${actor}: while Channelling, each anvil strike grants Empowerment to next attacks`,
      `Attacks empowered = strikes × ${value}`,
      [count('Anvil strikes while Channelling')],
      ['Melee Attacks empowered'],
      (n) => [n * value],
    );
  }
  if (id === 'ward_remnants_chance_to_spawn_orb_on_killing_enemy_%') {
    if (value < 0 || value > 100) return;
    return equation(
      'ward-remnant-kill-chance',
      `${actor}: on each qualifying kill`,
      `Expected Remnants = qualifying kills × ${value}/100`,
      [count('Qualifying kills')],
      ['Expected Remnants'],
      (n) => [(n * value) / 100],
    );
  }
  if (
    id === 'totem_elemental_resistance_%' ||
    id === 'totem_chaos_resistance_%' ||
    id === 'minion_elemental_resistance_%' ||
    id === 'minion_fire_damage_resistance_%' ||
    id === 'totem_maximum_all_elemental_resistances_%'
  ) {
    const unit = id.includes('maximum')
      ? 'Maximum Elemental Resistance'
      : id.includes('chaos')
        ? 'Chaos Resistance'
        : id.includes('fire')
          ? 'Fire Resistance'
          : 'Elemental Resistance';
    return equation(
      'actor-resistance-addition',
      `${actor}: resistance of the named Totem/Minion`,
      `Modified resistance = existing resistance + ${value} percentage points; no maximum-resistance cap is inferred`,
      [amount(`Existing ${unit} (%)`)],
      [`Modified ${unit} (%)`],
      (existing) => [existing + value],
    );
  }
  if (id === 'ancestral_cry_non_skill_physical_to_fire_convert_%') {
    if (value < 0 || value > 100) return;
    return equation(
      'boosted-attack-conversion',
      `${actor}: boosted Attacks only`,
      `Converted Physical damage = eligible Physical damage × ${value}/100`,
      [amount('Eligible Physical damage')],
      ['Physical damage converted to Fire'],
      (damage) => [(damage * value) / 100],
    );
  }
  if (id === 'ancestral_cry_triggers_shockwave_every_X_units_travelled') {
    if (value <= 0) return;
    return equation(
      'shockwave-per-distance',
      `${actor}: while travelling; shockwave interval uses source distance units`,
      `Shockwaves triggered = floor(distance travelled / ${value}); fractional remainder does not trigger`,
      [amount('Distance travelled (source units)')],
      ['Shockwaves triggered'],
      (distance) => [Math.floor(distance / value)],
    );
  }
  if (
    id === 'support_greatwood_maximum_number_of_active_totems_in_radius_for_effects' ||
    id === 'support_greatwood_number_of_active_totems_in_base_radius_to_track'
  ) {
    if (!Number.isSafeInteger(value) || value < 0) return;
    if (id.includes('track')) {
      const radius = value / 10;
      return equation(
        'greatwood-totem-radius',
        `${actor}: count allied Totems inside the source-defined base radius`,
        `Tracked Totem count is the number within ${radius} metres`,
        [amount('Distance to Totem (metres)'), count('Active allied Totems')],
        ['Totems within base radius'],
        (distance, totems) => [distance <= radius ? totems : 0],
      );
    }
    return equation(
      'greatwood-totem-effect-cap',
      `${actor}: allied Totems in effect radius`,
      `Counted Totems = min(active Totems in radius, ${value})`,
      [count('Active allied Totems in radius')],
      ['Totems counted'],
      (n) => [Math.min(n, value)],
    );
  }
  if (
    id === 'gain_unholy_might_for_X_ms_on_command' ||
    id === 'minion_gain_unholy_might_for_X_ms_on_command'
  ) {
    if (value < 0) return;
    return equation(
      'command-buff-duration',
      `${actor}: when a Minion from the Supported Skill is Commanded`,
      `Total buff-seconds = Commands × ${value / 1000}`,
      [count('Commands issued')],
      ['Unholy Might buff-seconds'],
      (commands) => [(commands * value) / 1000],
    );
  }
  if (id === 'zombie_base_decay_rate_permyriad' || id === 'zombie_decay_rate_increase_+%_final') {
    if (value < 0) return;
    if (id === 'zombie_base_decay_rate_permyriad')
      return equation(
        'minion-life-decay',
        `${actor}: Husk loses maximum Life over time`,
        `Life lost each second = maximum Life × ${value}/10000`,
        [amount('Husk maximum Life')],
        ['Life lost per second'],
        (life) => [(life * value) / 10000],
      );
    return more(`${actor}: Husk life loss rate per second`, value, 'life loss rate');
  }
  if (
    [
      'life_remnants_gain_per_globe',
      'mana_remnants_mana_gain_per_globe',
      'ward_remnants_gain_per_globe',
    ].includes(id)
  ) {
    if (value < 0) return;
    const unit = id.startsWith('life_') ? 'Life' : id.startsWith('mana_') ? 'Mana' : 'Runic Ward';
    return equation(
      'remnant-recovery',
      `${actor}: when this skill's Remnants are collected`,
      `Recovery = collected Remnants × ${value} ${unit} per Remnant`,
      [count('Remnants collected')],
      [`${unit} recovered`],
      (n) => [n * value],
    );
  }
  if (id === 'sanguine_revelry_remnant_restore_%_permyriad_of_max_life_per_5_current_rage') {
    if (value < 0) return;
    return equation(
      'rage-remnant-recovery',
      `${actor}: when collecting a Remnant; uses current Rage`,
      `Life recovered = maximum Life × value / 1,000,000 × floor(current Rage / 5)`,
      [amount('Maximum Life'), count('Current Rage')],
      ['Life recovered'],
      (life, rage) => [((life * value) / 1000000) * Math.floor(rage / 5)],
    );
  }
  if (id === 'warcry_grant_X_rage_per_5_power') {
    if (value < 0) return;
    return equation(
      'rage-per-power',
      `${actor}: for counted enemies in range`,
      `Rage = floor(total counted enemy Power / 5) × ${value}; ignores uncounted enemies`,
      [count('Total Power of counted enemies')],
      ['Rage granted'],
      (power) => [Math.floor(power / 5) * value],
    );
  }
  return undefined;
}
