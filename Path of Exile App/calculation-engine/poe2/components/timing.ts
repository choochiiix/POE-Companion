import { amount, count, equation, increased, more } from './rule.ts';
import type { ComponentSource, Equation } from './rule.ts';
import { timingPairs } from './timing-pairs.ts';

const elapsed = amount('Time elapsed (ms)');
const other = amount('Other net increases (%)', -Number.MAX_SAFE_INTEGER);
const second = 1000;

/** Windows include their start and exclude the expiry instant. */
export function timedWindow(scope: string, ms: number): Equation | undefined {
  if (ms < 0 || !Number.isSafeInteger(ms)) return;
  return equation(
    'window',
    scope,
    'Remaining time is duration minus elapsed, floored at zero.',
    [elapsed],
    ['Duration (s)', 'Remaining (ms)', 'Active (1 = yes)'],
    (time) => [ms / second, Math.max(0, ms - time), Number(time < ms)],
  );
}

function period(scope: string, ms: number): Equation | undefined {
  if (!(ms > 0)) return;
  return equation(
    'period',
    scope,
    'Count completed intervals. The first opportunity is one interval after the origin.',
    [elapsed],
    ['Interval (s)', 'Opportunities per second', 'Completed periods', 'Next in (ms)'],
    (time) => [ms / second, second / ms, Math.floor(time / ms), ms - (time % ms)],
  );
}

function rate(
  scope: string,
  perMinute: number,
  unit: string,
  multiplier?: string,
): Equation | undefined {
  if (perMinute < 0) return;
  const parameters = [amount('Time active (s)')];
  if (multiplier) parameters.push(count(multiplier));
  return equation(
    'per-minute',
    scope,
    'Minute rate ÷ 60' +
      (multiplier ? ' × count' : '') +
      ' × active seconds. Constant inputs and uninterrupted application, before caps or rounding.',
    parameters,
    [unit + ' per second', 'Total ' + unit],
    (time, n = 1) => [(perMinute * n) / 60, (perMinute * n * time) / 60],
  );
}

function percentRate(scope: string, perMinute: number, pool: string, unit: string, per?: string) {
  return equation(
    'relative-rate',
    scope,
    'Pool × percentage per minute ÷ 6,000' +
      (per ? ' × count' : '') +
      ' × seconds. Constant pool, before mitigation and resource caps.',
    [amount(pool), amount('Time active (s)'), ...(per ? [count(per)] : [])],
    [unit + ' per second', 'Total ' + unit],
    (base, time, n = 1) => {
      const perSecond = (base * perMinute * n) / 6000;
      return [perSecond, perSecond * time];
    },
  );
}

function scaled(scope: string, percent: number, per: string, unit: string, additive = false) {
  return equation(
    additive ? 'increased-per-count' : 'more-per-count',
    scope,
    'Scale the percentage by the count before applying it' +
      (additive ? ' in the increased pool.' : ' as one multiplier.'),
    [
      amount((additive ? 'Base' : 'Eligible subtotal') + ' (' + unit + ')'),
      count(per),
      ...(additive ? [other] : []),
    ],
    ['Contribution (%)', 'Modified (' + unit + ')'],
    (base, n, pool = 0) =>
      percent * n + pool < -100
        ? undefined
        : [percent * n, (base * (100 + percent * n + pool)) / 100],
  );
}

function quarter(scope: string, percent: number, metric: string, recoup = false) {
  return equation(
    recoup ? 'recoup-per-quarter' : 'increased-per-quarter',
    scope,
    'Use completed 250 ms periods of the action. ' +
      (recoup
        ? 'Multiply incoming damage by the resulting percentage.'
        : 'Add the contribution to the increase pool.'),
    [
      amount('Action time (ms)'),
      amount(recoup ? 'Eligible damage taken' : 'Base ' + metric),
      ...(recoup ? [] : [other]),
    ],
    ['Completed quarters', 'Contribution (%)', metric],
    (time, base, pool = 0) => {
      const n = Math.floor(time / 250);
      const pct = percent * n;
      if (!recoup && pct + pool < -100) return;
      return [n, pct, (base * (pct + pool + (recoup ? 0 : 100))) / 100];
    },
  );
}

/** Values here have ALREADY had gem quality applied. Only stat-specific unit conversions remain. */
export function resolveComponent(source: ComponentSource): Equation | undefined {
  const { ids, values, section, base, setId } = source;
  if (!ids.length || values.length !== ids.length || !values.every(Number.isSafeInteger)) return;
  if (ids.length > 1) return timingPairs(source);
  const id = ids[0]!;
  const v = values[0]!;
  const quality = section === 'quality' || section === 'alternate-quality';
  const total = quality ? (base[id] ?? 0) + v : v;
  switch (id) {
    case 'active_skill_freeze_duration_+%_final':
    case 'active_skill_quality_duration_+%_final':
    case 'active_skill_electrocute_duration_+%_final':
    case 'active_skill_ignite_duration_+%_final':
    case 'active_skill_shock_duration_+%_final':
    case 'from_stealth_batswarm_duration_+%_final':
    case 'support_consume_power_charge_to_gain_curse_duration_+%_final':
    case 'support_freeze_protection_spirit_cost_freeze_duration_on_self_+%_final':
    case 'support_ice_bite_vs_unique_buff_duration_+%_final':
    case 'support_ignite_protection_spirit_cost_ignite_duration_on_self_+%_final':
    case 'support_pin_pin_duration_+%_final':
    case 'support_pinned_pin_duration_+%_final':
    case 'support_shock_protection_spirit_cost_shock_duration_on_self_+%_final':
      return more('Duration of the indicated effect under the stated condition', v, 'ms');
    case 'support_focus_curse_curse_delay_+%_final':
    case 'support_ritual_curse_curse_delay_+%_final':
      return more('Eruption delay for the supported curse zone', v, 'ms');
    case 'base_poison_duration_+%':
    case 'shade_duration_+%':
    case 'shock_duration_+%':
    case 'skill_effect_duration_+%':
    case 'verisium_infusion_duration_+%':
    case 'freeze_duration_+%':
    case 'base_curse_duration_+%':
    case 'ground_effect_duration_+%':
    case 'skill_detonation_time_+%':
    case 'totem_duration_+%':
      return increased('Duration or detonation time of the indicated effect', v, 'ms');
    case 'curse_delay_+%':
      return increased('Curse activation delay, using the signed delay modifier', v, 'ms');
    case 'perfect_timing_window_ms_+%':
      return increased('Perfect Timing window of the selected skill', v, 'ms');
    case 'warcry_speed_+%':
      return increased(
        'Indicated speed, rate or trigger frequency under the source condition',
        v,
        'units/s',
      );
    case 'unleash_the_elements_trigger_frequency_+%':
      return increased('Unleash the Elements trigger frequency', v, 'triggers/s');
    case 'base_skill_buff_recoup_speed_%_to_apply':
      return increased('Speed of the indicated Recoup effects', v, 'recovery/s');
    case 'combo_falloff_speed_+%':
      return increased('Combo loss rate under the stated condition', v, 'Combo/s');
    case 'skill_enemies_affected_by_non_ailment_damage_over_time_life_regeneration_rate_+%':
      return increased(
        'Life regeneration rate of enemies affected by the supported non-ailment damage over time',
        v,
        'Life/s',
      );
    case 'movement_speed_penalty_+%_while_performing_action':
      return increased('Magnitude of the movement penalty during this action', v, '% penalty');
    case 'base_skill_buff_movement_speed_+%_to_apply':
    case 'bunkerbuster_minion_movement_speed_+%':
    case 'mounted_charge_movement_speed_+%':
      return increased('Movement speed for the specified actor', v, 'm/s');
    case 'skill_buff_grants_damage_over_time_+%_final':
    case 'support_chaotic_assassination_damage_over_time_+%_final_against_full_life_enemies':
    case 'support_drained_ailment_damage_over_time_+%_final_if_ailment_consumed':
    case 'support_swift_affliction_non_ailment_damage_over_time_+%_final_if_duration_below_1_second':
      return more('Eligible damage over time under the specified conditions', v, 'damage/s');
    case 'support_spell_rapid_fire_repeat_use_damage_+%_final':
    case 'support_window_of_opportunity_perfect_timing_damage_+%_final':
      return more('Damage from the qualifying repeat or release only', v, 'damage');
    case 'active_skill_base_slow_debuff_movement_speed_+%_final':
    case 'power_charged_zombie_movement_speed_+%_final':
    case 'skill_base_oil_movement_speed_+%_final_to_apply':
    case 'support_approaching_storms_movement_speed_+%_final':
      return more('Movement or travel speed of the indicated target', v, 'm/s');
    case 'rhoa_movement_speed_penalty_+%_final_while_performing_action':
      return increased('Magnitude of the movement penalty while mounted', v, '% penalty');
    case 'support_mobility_movement_speed_penalty_+%_final_while_performing_action':
      return more('Magnitude of the movement penalty during use', v, '% penalty');
    case 'spellflux_frequency_+%_final':
      return more('Visage frequency', v, 'events/s');
    case 'harvester_minion_resummon_speed_+%_final':
      return more(quality && base[id] === undefined ? 'Isolated quality contribution to undead minion revival speed' : 'Undead minion revival speed with corpse substitution enabled', total, 'revivals/s');
    case 'ignite_duration_+%_per_shotgun_pellet_hit':
      return scaled(
        'Ignite duration for fragments in one hit',
        v,
        'Fragments that hit together',
        'ms',
        true,
      );
    case 'ancestral_cry_duration_+%_final_per_removable_endurance_charge':
      return scaled(
        'Warcry duration using the per-charge modifier',
        total,
        'Endurance Charges consumed',
        'ms',
      );
    case 'incendiary_shot_ignite_duration_+%_final_per_shotgun_pellet_hit':
      return scaled(
        'Ignite duration for fragments in one hit',
        v,
        'Fragments that hit together',
        'ms',
      );
    case 'spellflux_frequency_+%_final_per_socketed_valid_spell':
      return scaled(
        'Puppet frequency for spells this puppet could cast',
        total,
        'Valid socketed spells',
        'casts/s',
      );
    case 'tempest_bell_damage_+%_final_per_time_hit':
      return scaled('Bell shockwave damage', v, 'Hits taken by this Bell', 'damage');
    case 'entangle_base_movement_speed_+%_final_per_applied_stack':
      return scaled('Enemy speed before additional slow limits', v, 'Attached vines', 'm/s');
    case 'spell_totem_totem_duration_+%_final_per_endurance_charge_consumed':
      return scaled(
        'Totem duration after consuming Endurance Charges',
        v,
        'Endurance Charges consumed',
        'ms',
      );
    case 'armour_+%_while_performing_action_per_250_ms_attack_time':
      return quarter('Armour during the supported attack', v, 'Armour');
    case 'evasion_+%_while_performing_action_per_250_ms_attack_time':
      return quarter('Evasion during the supported attack', v, 'Evasion Rating');
    case 'chance_to_aftershock_+%_per_250_ms_attack_time':
      return quarter('Aftershock chance before any final cap', v, 'Aftershock chance (%)');
    case 'damage_taken_%_recouped_as_life_while_performing_attack_per_250_ms_attack_time':
      return quarter(
        'Life recoup from damage taken during the attack',
        v,
        'Total Life recoup',
        true,
      );
    case 'damage_taken_%_recouped_as_mana_while_performing_spell_per_250_ms_cast_time':
      return quarter(
        'Mana recoup from damage taken during the spell',
        v,
        'Total Mana recoup',
        true,
      );
    case 'base_secondary_skill_effect_duration':
    case 'base_skill_effect_duration':
    case 'skill_buff_grants_jagged_edge_base_buff_duration_ms':
    case 'toxic_domain_buff_linger_duration_ms':
    case 'skill_leylines_lifetime_ms':
    case 'base_totem_duration':
    case 'bone_offering_after_shield_loss_buff_duration_ms':
    case 'channelled_skill_suppress_ongoing_rage_cost_for_first_X_ms':
    case 'mana_tempest_effects_linger_X_ms':
    case 'skeletal_cleric_revived_skeletons_immune_for_X_ms':
    case 'active_skill_heavy_stun_decay_after_action_delay_ms':
    case 'base_remnant_duration_ms':
    case 'all_exposure_on_hit_for_duration_ms':
    case 'base_skill_detonation_time':
    case 'chilling_ice_create_chilled_ground_on_freeze_base_duration_ms':
    case 'dangerous_resolve_stack_duration_ms':
    case 'entering_readied_stance_guard_duration_X_ms':
    case 'guard_on_stun_guard_duration_ms':
    case 'sharpened_blades_duration_ms':
    case 'support_daze_break_duration_ms':
    case 'support_dazed_cry_duration_ms':
    case 'support_delayed_reaction_base_hazard_duration_override':
    case 'support_hide_of_helbrym_soak_duration_ms':
    case 'support_holy_descent_consecrated_ground_base_duration_ms':
    case 'support_ice_bite_base_buff_duration':
    case 'support_knights_ferocity_crush_on_hit_ms':
    case 'support_last_gasp_duration_ms':
    case 'support_mothers_declaration_intimidate_enemies_when_they_enter_your_presence_base_duration_ms':
    case 'support_no_energy_shield_recharge_delay_for_duration_ms_on_stunned':
    case 'support_sacrificial_shades_detection_immunity_ms':
    case 'support_thrill_of_the_kill_buff_base_duration_ms':
    case 'support_withered_base_duration_ms':
      return timedWindow(
        'Indicated effect from its qualifying start, before duration modifiers',
        total,
      );
    case 'skill_withering_presence_frequency_ms':
    case 'arctic_tomb_stages_gained_every_x_ms':
    case 'base_active_skill_buff_stack_gain_frequency_ms':
    case 'blood_boil_application_interval_ms':
    case 'breach_flame_spawn_rate_ms':
    case 'critical_chance_against_aura_apply_brittle_every_x_ms':
    case 'wind_dancer_stages_gained_every_x_ms':
    case 'consume_frenzy_power_and_endurance_charge_every_x_ms':
    case 'incinerate_channel_consume_fire_infusion_per_X_ms':
    case 'temporal_rift_snapshot_interval':
    case 'base_skill_seal_gain_interval_ms':
    case 'supported_offerings_grant_you_a_powercharge_every_x_ms':
      return period(
        'Periodic event during uninterrupted eligible time, before resource limits',
        total,
      );
    case 'spark_min_time_between_target_clearing_ms':
    case 'ancestral_call_spirit_strike_interval_ms':
    case 'ancestral_slam_interval_duration':
    case 'support_infernal_ancestors_spells_have_ancestral_boost_when_cast_interval_ms':
    case 'support_vampiric_strikes_empower_after_x_ms':
      if (total <= 0) return;
      return equation(
        'event-spacing',
        'Next eligible event after a previous success',
        'One minimum interval must elapse. A new qualifying event is still required.',
        [elapsed],
        ['Maximum sustained events/s', 'Wait remaining (ms)', 'Ready (1 = yes)'],
        (time) => [second / total, Math.max(total - time, 0), Number(time >= total)],
      );
    case 'aegis_recharge_delay_ms':
    case 'rune_hazard_arming_time_ms':
    case 'rune_hazard_detonate_time_ms':
    case 'remnant_delay_X_ms':
    case 'support_overflowing_channel_become_prepared_after_X_ms_of_channel_time':
    case 'trigger_from_hayhoxis_binding_after_x_ms':
      if (total < 0) return;
      return equation(
        'event-delay',
        'First eligible event after satisfying the indicated delay',
        'Compare uninterrupted elapsed time against the base delay.',
        [elapsed],
        ['Wait remaining (ms)', 'Delay satisfied (1 = yes)'],
        (time) => [Math.max(0, total - time), Number(time >= total)],
      );
    case 'parry_duration_ms_+':
      return equation(
        'flat-duration',
        'Parried Debuff extension',
        'Add the stated duration to the existing Parried Debuff duration.',
        [amount('Base Parried Debuff duration (ms)')],
        ['Modified Parried Debuff duration (ms)'],
        (ms) => (ms + v >= 0 ? [ms + v] : undefined),
      );
    case 'base_spell_cast_time_ms':
    case 'bear_skills_additional_base_attack_time_when_performing_from_default_stance':
    case 'use_time_+_ms_if_shapeshift_required':
      return equation(
        'flat-time',
        'Additional time under the stated condition',
        'Add milliseconds before applying speed or duration modifiers.',
        [amount('Time before this modifier (ms)')],
        ['Modified time (ms)'],
        (ms) => (ms + v >= 0 ? [ms + v] : undefined),
      );
    case 'active_skill_base_elemental_damage_to_deal_per_minute':
      return rate(
        'Combined damage of the distinct absorbed elements',
        v,
        'elemental damage',
        'Absorbed types',
      );
    case 'base_chaos_damage_to_deal_per_minute_if_target_has_decay':
    case 'base_chaos_damage_to_deal_per_minute':
    case 'base_cold_damage_to_deal_per_minute':
    case 'base_fire_damage_to_deal_per_minute':
    case 'base_physical_damage_to_deal_per_minute':
    case 'fungal_terrain_spore_cloud_physical_damage_per_minute':
      return rate('Indicated damage over time on one eligible target', total, 'damage');
    case 'base_decay_to_consume_per_minute':
      return rate('Decay removal on a target with enough Decay available', v, 'Decay removed');
    case 'base_decay_to_inflict_per_minute':
      return rate('Decay inflicted on an eligible target', v, 'Decay inflicted');
    case 'base_skill_buff_life_regeneration_rate_per_minute_to_apply':
    case 'toxic_domain_healing_per_minute_+':
      return rate('Uncapped regeneration for one eligible recipient', total, 'Life');
    case 'blood_boil_phys_damage_per_minute_%_corrupted_blood':
      return equation(
        'relative-rate', quality && base[id] === undefined ? 'Isolated quality contribution for one Blood Boil application' : 'Physical damage for a single one-second application',
        'Corrupted Blood x percentage per minute / 6000 x Blood Boils x min(seconds, 1).',
        [amount('Corrupted Blood per Blood Boil'), amount('Time active (s)'), count('Blood Boils')],
        ['physical damage per second', 'Total physical damage'],
        (pool, time, boils) => { const rate = pool * total * boils / 6000; return [rate, rate * Math.min(time, 1)]; },
      );
    case 'blood_sacrament_enemies_in_presence_gain_%_of_your_maximum_life_as_corrupted_blood_per_second':
      return percentRate('One enemy in your Presence', v * 60, 'Maximum Life', 'Corrupted Blood');
    case 'ceaseless_rage_base_rage_regeneration_per_minute':
    case 'walking_calamity_base_rage_regeneration_per_minute':
      return rate('Rage recovery before applying maximum Rage', total, 'Rage');
    case 'demon_form_life_loss_per_minute_per_stack':
      return rate('Life loss at constant Demonflame count', v, 'Life lost', 'Demonflame');
    case 'pustules_grow_as_though_taking_X_additional_poison_damage_per_minute_when_overgrown':
      return rate(
        'Extra simulated poison input for growth of Overgrown Pustules',
        total,
        'growth damage',
      );
    case 'sacred_ground_life_regeneration_for_allies_per_minute_per_stage':
      return rate('Life regeneration of an eligible ally', v, 'Life', 'Stages');
    case 'skill_alchemists_boon_generate_x_charges_for_any_flask_per_minute':
      return rate('Flask charge generation before whole-charge rounding or cap', total, 'charges');
    case 'skill_leylines_ward_degeneration_per_minute':
      return rate(
        'Runic Ward drain while on a Leyline, with recovery suppressed',
        v,
        'Runic Ward lost',
      );
    case 'skill_mana_degeneration_per_minute':
      return rate('Mana drain before depletion', v, 'Mana spent');
    case 'rapidshot_requiem_number_of_stacks_per_minute':
      return rate('Anguish accumulated before the cap', v, 'Anguish');
    case 'skill_base_ghost_dance_grants_%_evasion_as_es_regeneration_per_minute_if_have_lost_ghost_dance_shroud_recently':
      return percentRate('Ghost Shroud lost Recently', v, 'Evasion Rating', 'Energy Shield');
    case 'skill_base_life_loss_%_per_minute_per_rage_while_not_losing_rage_to_apply':
      return percentRate('While Rage is not being lost', v, 'Maximum Life', 'Life lost', 'Rage');
    case 'skill_buff_grants_base_darkness_regeneration_per_minute_if_have_crit_recently':
      return rate('After dealing a recent critical hit', v, 'Darkness');
    case 'minion_fire_damage_%_of_maximum_life_taken_per_minute':
      return percentRate(
        'One supported minion before mitigation',
        v,
        'Maximum minion Life',
        'Fire damage taken',
      );
    case 'support_greatwood_life_regeneration_rate_per_minute_%_per_totem_in_radius':
      return percentRate(
        'One supported totem',
        v,
        'Maximum totem Life',
        'Life regenerated',
        'Allied totems in effect radius',
      );
    case 'support_vitality_life_regeneration_rate_per_minute_%':
      return percentRate(
        'While a supported skill is active',
        v,
        'Maximum Life',
        'Life regenerated',
      );
    case 'armour_break_for_%_of_poison_damage_over_poison_duration':
    case 'armour_break_for_%_of_ignite_damage_over_ignite_duration':
      return equation(
        'armour-break',
        'Break from one inflicted ailment across its duration',
        'Ailment damage over its duration × break percentage, before target limits.',
        [amount('Eligible ailment damage')],
        ['Armour break'],
        (damage) => [(damage * total) / 100],
      );
    case 'leech_bearer_gains_%_of_base_physical_damage_to_deal_per_second_from_total_life_recovery_per_minute_from_leech':
    case 'leech_bearer_gains_%_of_base_physical_damage_to_deal_per_second_from_life_remnants_life_restored': {
      const limit = base.leech_bearer_maximum_stored_physical_damage;
      if (limit === undefined || limit < 0) return;
      return equation(
        'stored-blood',
        'Eligible recovery from the indicated source',
        'Add the selected fraction of recovery to current blood, capped by this level.',
        [amount('Eligible Life recovered'), amount('Stored blood', 0, limit)],
        ['Blood gained', 'New stored blood'],
        (life, stored) => {
          const gain = Math.min(limit - stored, (life * total) / 100);
          return [gain, stored + gain];
        },
      );
    }
    case 'mana_tempest_mana_cost_%_to_add_to_cost_per_second':
      if (total < 0) return;
      return equation(
        'tempest-spending',
        'Resource spending inside this storm',
        'Sum Life and Mana spent, then apply the resulting cost percentage.',
        [amount('Life spent'), amount('Mana spent')],
        ['Additional Mana cost per second'],
        (life, mana) => [((life + mana) * total) / 100],
      );
    case 'skill_time_of_need_gain_x_life':
      return equation(
        'blessing',
        'Time of Need recovery with no overflow',
        'Recover up to the missing Life. Remove all qualifying curses and elemental ailments.',
        [amount('Missing Life'), count('Curses'), count('Elemental ailments')],
        ['Life restored', 'Effects removed'],
        (life, curses, ailments) => [Math.min(total, life), curses + ailments],
      );
    case 'toxic_pustule_duration_expires_1%_faster_per_x_poison_millidamage_taken':
      if (v <= 0) return;
      return equation(
        'accelerated-expiry',
        'Pustule detonation under the indicated poison exposure',
        'Each full damage threshold in thousandths adds 1% expiry speed. Apply to the remaining timer.',
        [amount('Remaining (ms)'), count('Qualifying poison damage (thousandths)')],
        ['Faster expiry (%)', 'New remaining time (ms)'],
        (time, damage) => {
          const pct = Math.floor(damage / v);
          return [pct, (time * 100) / (100 + pct)];
        },
      );
    case 'blade_vortex_number_of_extractions_per_use_time':
      return equation(
        'impale-use',
        'One extraction interval with eligible targets available',
        'Cap targets by the per-use limit. Corpses are considered only if no target was hit.',
        [count('Eligible Impaled targets')],
        ['Maximum targets this interval', 'Corpse fallback possible (1 = yes)'],
        (n) => [Math.min(n, total), Number(!n)],
      );
    case 'hunters_mark_%_of_phys_damage_over_time_as_build_up':
      return equation(
        'blood-loss-buildup',
        'Heavy Stun buildup on the marked target',
        'Apply the selected percentage to Blood Loss.',
        [amount('Blood Loss')],
        ['Heavy Stun buildup'],
        (loss) => [(loss * total) / 100],
      );
    case 'active_skill_hit_damage_freeze_multiplier_+permyriad_final_per_1%_of_target_ailment_threshold_being_dealt_by_ignite_per_second':
      return equation(
        'ignite-freeze',
        'Freeze buildup from the affected Ignite',
        'For each full 1% of threshold dealt per second apply the permyriad modifier once.',
        [
          amount('Base Freeze buildup'),
          amount('Ignite damage per second'),
          amount('Ailment Threshold', 1),
        ],
        ['Full threshold points', 'Freeze buildup'],
        (start, dot, limit) => {
          const n = Math.floor((100 * dot) / limit);
          return [n, start * (1 + (n * v) / 10000)];
        },
      );
    case 'awakened_forest_spawn_vines_per_X%_cast_time':
    case 'ancestral_warrior_totem_total_use_time_%_as_idle_after_animation':
    case 'support_%_of_total_cast_time_as_base_skill_seal_gain_interval': {
      const pct =
        v + (id === 'ancestral_warrior_totem_total_use_time_%_as_idle_after_animation' ? 100 : 0);
      if (pct <= 0) return;
      return equation(
        'relative-period',
        'Interval based on the indicated cast or attack time',
        'Multiply the action time by ' + pct + '%. Count full intervals since the previous event.',
        [amount('Action time (ms)', 1), elapsed],
        ['Interval (ms)', 'Full periods'],
        (ms, time) => [(ms * pct) / 100, Math.floor((time * 100) / (ms * pct))],
      );
    }
    case 'blade_vortex_blade_rotation_degrees_per_second':
      if (v <= 0) return;
      return equation(
        'blade-orbit',
        'Blade rotation at constant angular speed',
        'Multiply seconds by degrees per second and divide by 360 for full orbits.',
        [amount('Time active (s)')],
        ['Seconds per orbit', 'Full orbits', 'Remaining angle (degrees)'],
        (time) => [360 / v, Math.floor((time * v) / 360), (time * v) % 360],
      );
    case 'blood_sacrament_duration_ms_+_per_100_life_sacrificed':
      return equation(
        'sacrificed-life',
        'Blood Sacrament unrounded duration contribution',
        'Life sacrificed × base milliseconds per 100 ÷ 100. No server rounding assumed.',
        [amount('Life sacrificed')],
        ['Additional duration (s)'],
        (life) => [(life * v) / 100000],
      );
    case 'bunkerbuster_maximum_explosion_delay_ms':
      return equation(
        'deadline',
        'Chosen minion travelling to the target',
        'Detonate on arrival or at the timeout, whichever comes first.',
        [amount('Time to reach target (ms)')],
        ['Detonation after (ms)'],
        (arrival) => [Math.min(v, arrival)],
      );
    case 'display_ailment_bearer_charge_interval':
      if (v !== 1 || setId !== 'UnboundAvatarPlayer') return;
      return equation(
        'unbound-fury',
        'Fury from a qualifying elemental ailment hit',
        'While Unbound, discard new Fury. Otherwise cap the new balance at 100.',
        [
          count('Current Fury', 0, 100),
          count('Fury awarded before cap'),
          count('Already Unbound (0/1)', 0, 1),
        ],
        ['Fury after hit'],
        (prev, gain, on) => [Math.min(100, prev + (on ? 0 : gain))],
      );
    case 'display_charge_speed_is_move_speed':
      return v === 1
        ? increased(
            'Charge uses the movement speed pool, excluding attack speed',
            base['mounted_charge_movement_speed_+%'] ?? 0,
            'm/s',
          )
        : undefined;
    case 'display_sigil_of_power_stage_gain_delay':
      if (v !== 1) return;
      return equation(
        'stage-delay',
        'One second minimum between stage gains',
        'Count complete seconds since the last stage, before the maximum and other requirements.',
        [elapsed],
        ['Possible further stages', 'Wait remaining (ms)'],
        (time) => [Math.floor(time / second), Math.max(0, second - time)],
      );
    case 'electric_spit_empowered_channel_consume_power_charge_per_X_ms':
      if (v <= 0) return;
      if (setId === 'OilBarragePlayer' && base.base_number_of_projectiles !== undefined) {
        const projectiles = base.base_number_of_projectiles;
        return equation(
          'single-volley',
          'Ordinary barrage ends after one group even if charges are available',
          'Apply additional projectiles to one group only. The charge interval belongs to the empowered variant.',
          [count('Additional projectiles')],
          ['Projectiles in one use'],
          (extra) => [projectiles + extra],
        );
      }
      if (setId === 'OilBarrageEmpoweredPlayer')
        return equation(
          'sustain-channel',
          'Empowered barrage with no Power Charge gain during the channel',
          'Spend a charge at each completed interval. Stop at the first missed payment.',
          [elapsed, count('Power Charges available for upkeep')],
          ['Paid', 'Remaining', 'Channel ended (1 = yes)'],
          (time, charges) => {
            const due = Math.floor(time / v);
            return [Math.min(charges, due), Math.max(0, charges - due), Number(due > charges)];
          },
        );
      return;
    case 'entangle_duration_speed_+%_when_wet':
      if (v <= -100) return;
      return equation(
        'expiry-speed',
        'Fissure continuously Overgrown for the remaining time',
        'Divide remaining duration by the expiry speed factor.',
        [amount('Remaining duration (ms)')],
        ['Modified duration (ms)'],
        (ms) => [(ms * 100) / (100 + v)],
      );
    case 'explosive_shot_secondary_explosion_ignite_damage_per_second_%_as_unscaled_fire_damage':
      return equation(
        'unscaled-fire',
        'Secondary explosion only',
        'Apply the percentage of Ignite Magnitude once, without further damage scaling.',
        [amount('Ignite Magnitude')],
        ['Unscalable Fire damage'],
        (magnitude) => [(magnitude * v) / 100],
      );
    case 'leech_bearer_duration_+%_final_per_incubation_+%':
      return equation(
        'blood-duration',
        'Duration from stored blood',
        'Scale by full percentage points of storage used, up to 100% more.',
        [amount('Duration before storage (ms)'), count('Storage filled (%)', 0, 100)],
        ['Duration (ms)'],
        (ms, fill) => [(ms * (100 + Math.min(100, v * fill))) / 100],
      );
    case 'sands_of_time_maximum_active_mimics':
      return equation(
        'sand-mimics',
        'Simultaneous Sand Mimics',
        'Count openings before replacing an existing mimic.',
        [count('Active mimics', 0, v), count('New mimics requested')],
        ['New without replacement'],
        (current, requested) => [Math.min(v - current, requested)],
      );
    case 'skill_added_attack_time_by_distance_ms':
    case 'vicious_hex_explosion_delay_ms_maximum':
      return equation(
        'time-bounds',
        'Timing bounds with unknown distance scaling or variable delay',
        'Add zero and the maximum extra milliseconds to bracket the final time.',
        [amount('Original time (ms)')],
        ['Earliest (ms)', 'Latest (ms)'],
        (ms) => [ms, ms + v],
      );
    case 'spell_cast_time_cannot_be_modified':
      if (v !== 1) return;
      return equation(
        'fixed-cast',
        'Cast time locked against speed modifiers',
        'Divide the available time by unmodified cast time. Ignore cast speed modifiers.',
        [amount('Base cast time (ms)', 1), elapsed],
        ['Casts/s before other limits', 'Full casts'],
        (cast, ms) => [second / cast, Math.floor(ms / cast)],
      );
    case 'time_freeze_resistance_duration_ms':
      if (v <= 0) return;
      return equation(
        'time-freeze-history',
        'Prior Time Freezes on this enemy in the last ' + v / 1000 + ' s',
        'Halve duration once per qualifying previous application.',
        [amount('Initial duration (ms)'), count('Previous applications inside window')],
        ['Modified duration (ms)'],
        (time, n) => [time * Math.pow(0.5, n)],
      );
    case 'cast_while_channelling_gain_X_energy_per_second_while_channelling':
      return rate('While Channelling before costs or capacity limits', v * 60, 'Energy');
    case 'cast_while_channelling_lose_X_energy_per_second_while_not_channelling':
      return equation(
        'energy-decay',
        'Time spent outside the channel',
        'Subtract Energy loss over time. Inactive reservation removes all remaining Energy.',
        [
          amount('Initial Energy'),
          amount('Time outside channel (s)'),
          count('Reservation active (0/1)', 0, 1),
        ],
        ['Remaining Energy'],
        (initial, time, active) => [active ? Math.max(0, initial - time * v) : 0],
      );
    case 'skill_minimum_use_time_ms':
      return equation(
        'action-floor',
        'Minimum time between uses before other restrictions',
        'Clamp use time to the specified minimum and invert for the rate ceiling.',
        [amount('Modified use time (ms)')],
        ['Use time (ms)', 'Maximum uses/s'],
        (time) => [Math.max(v, time), second / Math.max(v, time)],
      );
    case 'spellslinger_invocation_gain_X_centienergy_per_10ms_base_cast_time':
      return equation(
        'cast-energy',
        'Qualifying spells cast',
        'Award centi-Energy per full 10 ms of base cast time, converted to Energy.',
        [count('Base cast time (ms)'), count('Casts of this spell')],
        ['Energy before caps'],
        (ms, casts) => [(Math.floor(ms / 10) * v * casts) / 100],
      );
    case 'support_regenerate_mana_per_minute_on_shock':
      return equation(
        'shock-mana',
        'One four-second regeneration window after a qualifying Shock',
        'Convert the minute rate to a second rate and count at most four seconds.',
        [amount('Time since Shock (s)')],
        ['Mana regenerated'],
        (time) => [(Math.min(4, time) * v) / 60],
      );
    case 'chance_to_gain_endurance_charge_on_perfect_timing_hit_%':
      if (v !== 100) return;
      return equation(
        'perfect-endurance',
        'Qualifying Perfect Timing hit events',
        'Award one Endurance Charge per qualifying event until full.',
        [count('Eligible events'), count('Free charge slots')],
        ['Charges gained'],
        (hits, free) => [Math.min(hits, free)],
      );
    case 'curse_pacify_for_final_%_of_duration':
      if (v < 0 || v > 100) return;
      return equation(
        'pacification',
        'Final portion of the supported curse',
        'The final percentage of curse duration is the pacification window. Expiry is excluded.',
        [amount('Curse duration (ms)'), elapsed],
        ['Begins (ms)', 'Duration (ms)', 'Pacified (1 = yes)'],
        (ms, time) => [
          (ms * (100 - v)) / 100,
          (ms * v) / 100,
          Number(time >= (ms * (100 - v)) / 100 && time < ms),
        ],
      );
    case 'gain_X_perfection_on_successful_perfect_timing':
      return equation(
        'perfection',
        'Perfection since the last failed timing check',
        'A failure clears all stacks. Count subsequent successful supported executions before any cap.',
        [count('Consecutive successes')],
        ['Perfection generated'],
        (n) => [n * v],
      );
    case 'gain_X_tasalios_perfection_on_perfect_timing':
      if (v !== 1 || setId !== 'SupportTasaliosRhythmPlayer') return;
      return equation(
        'rhythm',
        'Next use after consecutive Perfect Timing successes',
        'A failure resets stacks. Limit to three, adding 15% more damage and 50% shorter window per stack.',
        [count('Successes since last failure'), amount('Base damage')],
        ['Stacks', 'Modified damage', 'Window modifier (%)'],
        (streak, hit) => {
          const n = Math.min(3, streak);
          return [n, (hit * (100 + 15 * n)) / 100, -50 * n];
        },
      );
    case 'hazards_trigger_at_end_of_duration_instead':
      if (v !== 1) return;
      return equation(
        'hazard-expiry',
        'Hazard that did not trigger immediately on creation',
        'Ignore enemy contacts, then trigger once when elapsed time reaches its duration.',
        [amount('Duration (ms)', 1), elapsed],
        ['Scheduled triggers due'],
        (ms, time) => [Number(time >= ms)],
      );
    case 'recover_%_life_and_mana_per_minute_for_supported_offering_lifetime':
      return equation(
        'offering-recovery',
        'Regeneration after a supported Offering dies',
        'Apply both per-minute rates over the shorter of time since death and offering lifetime.',
        [
          amount('Maximum Life'),
          amount('Maximum Mana'),
          amount('Lifetime (s)'),
          amount('Since death (s)'),
        ],
        ['Life before cap', 'Mana before cap'],
        (life, mana, duration, time) => {
          const pct = (v * Math.min(time, duration)) / 6000;
          return [life * pct, mana * pct];
        },
      );
    case 'repeat_last_step_of_combo_attack':
      if (v !== 1) return;
      return equation(
        'combo-finish',
        'One completed combo when the repeat is performed',
        'Add one extra final strike to the original sequence.',
        [count('Strikes before the final step'), amount('Damage of one equal final strike')],
        ['Total strikes', 'Damage of both final strikes'],
        (n, hit) => [n + 2, hit * 2],
      );
    case 'support_executioner_gain_one_rare_monster_mod_on_kill_ms':
    case 'support_executioner_gain_two_rare_monster_mod_on_kill_ms': {
      const mods = id === 'support_executioner_gain_one_rare_monster_mod_on_kill_ms' ? 1 : 2;
      return equation(
        'rare-modifier-window',
        'One eligible rare killing blow',
        'Limit the grant to available modifiers and expire the set at its deadline.',
        [count('Available modifiers'), elapsed],
        ['Active modifiers', 'Remaining time (ms)'],
        (n, time) => [time < v ? Math.min(mods, n) : 0, Math.max(0, v - time)],
      );
    }
    case 'support_mothers_ward_base_duration_ms':
      if (v !== 6000 || setId !== 'ArbitersReachPlayer') return;
      return equation(
        'ally-guard',
        'One ally present on each grant with a supported skill active',
        'Grant 10% of your maximum Life every six seconds. Each Guard lasts six seconds.',
        [amount('Your maximum Life'), amount('Since first grant (ms)')],
        ['Guard per grant', 'Grants including first', 'Next in (ms)'],
        (life, ms) => [life / 10, 1 + Math.floor(ms / v), v - (ms % v)],
      );
  }
}
