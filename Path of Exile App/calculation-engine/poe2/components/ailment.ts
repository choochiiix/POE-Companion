import { increased, more, type ComponentSource, type Equation } from './rule.ts';
import { amount, count, equation } from './rule.ts';

const INCREASED: Readonly<Record<string, { scope: string; unit: string }>> = {
  'damage_+%_vs_frozen_enemies': {
    scope: 'This skill hit against a Frozen enemy',
    unit: 'hit damage',
  },
  frozen_monsters_take_increased_damage: {
    scope: 'Enemy Frozen by this skill',
    unit: 'damage taken',
  },
  'poison_effect_+%_vs_non_poisoned_enemies': {
    scope: 'Poison magnitude inflicted on a target that is not Poisoned',
    unit: 'Poison magnitude',
  },
  'exposure_effect_+%': { scope: 'Exposure applied by this skill', unit: 'Exposure magnitude' },
  'impale_magnitude_+%': { scope: 'Impales inflicted by this skill', unit: 'Impale magnitude' },
  'maim_effect_+%': { scope: 'Maim inflicted by this skill', unit: 'Maim effect' },
  'thaumaturgist_mark_hit_damage_electrocute_multiplier_+%': {
    scope: 'Hit buildup against the enemy marked by this skill',
    unit: 'Electrocute buildup',
  },
  'support_physical_damage_taken_while_bleeding_+%': {
    scope: 'Physical damage taken by an enemy Bleeding from this supported skill',
    unit: 'damage taken',
  },
  sunder_armor_break_extra_magnitude: {
    scope: 'Physical damage taken by targets hit by Sunder while Fully Armour Broken',
    unit: 'damage taken',
  },
  'stun_threshold_+%_while_channelling': {
    scope: 'Your Stun Threshold while Channelling this skill',
    unit: 'Stun Threshold',
  },
  'knockback_distance_+%': {
    scope: 'Knockback distance caused by this skill',
    unit: 'knockback distance',
  },
  'base_debuff_slow_magnitude_+%': {
    scope: 'Slow magnitude inflicted by supported skills',
    unit: 'slow magnitude',
  },
  'support_thrill_of_the_kill_buff_shock_chance_+%': {
    scope: 'Your chance to Shock while Thrill of the Kill Buff is active',
    unit: 'Shock chance',
  },
  'wolf_warcry_buff_freeze_buildup_+%': {
    scope: 'Freeze buildup inflicted by Allies while this Warcry buff applies',
    unit: 'Freeze buildup',
  },
  'mounted_charge_banner_hit_damage_stun_multiplier_+%': {
    scope: 'Stun buildup from Hits while this Banner aura applies',
    unit: 'Stun buildup',
  },
  'mounted_charge_banner_stun_threshold_+%': {
    scope: 'Your Stun Threshold while this Banner aura applies',
    unit: 'Stun Threshold',
  },
  'marked_enemy_armour_break_taken_+%': {
    scope: 'Armour Break applied to enemies Marked by this skill',
    unit: 'Armour Break',
  },
};

const MORE: Readonly<Record<string, { scope: string; unit: string }>> = {
  'gem_quality_earthquake_damaging_ailment_effect_+%_final': {
    scope: 'Damaging Ailment magnitude inflicted by this Earthquake skill',
    unit: 'ailment magnitude',
  },
  'active_skill_bleeding_effect_+%_final': {
    scope: 'Magnitude of Bleeding inflicted by this skill',
    unit: 'Bleeding magnitude',
  },
  'active_skill_consume_enemy_fully_broken_armour_to_gain_hit_damage_stun_multiplier_+%': {
    scope: 'Stun buildup from this skill after consuming Fully Broken Armour',
    unit: 'Stun buildup',
  },
  'blade_vortex_poisoned_blades_have_poison_effect_+%_final': {
    scope: 'Poison magnitude inflicted by Blade Vortex blades extracted from Poisoned targets',
    unit: 'Poison magnitude',
  },
  'aftershock_area_of_effect_+%_final_from_support_dual_cascade_aftershocks': {
    scope: 'Aftershock Area of Effect from skills supported by Dual Cascade Aftershocks',
    unit: 'area of effect',
  },
  'locust_dash_self_hit_stun_multiplier_+%_final': {
    scope: 'Stun buildup applied to you by damage from this skill',
    unit: 'Stun buildup',
  },
  'knockback_distance_+%_final_vs_unique_enemies': {
    scope: 'Knockback distance caused by this skill against Unique enemies',
    unit: 'knockback distance',
  },
  'active_skill_consume_enemy_freeze_to_gain_damage_+%_final': {
    scope: 'Damage dealt by this skill after it consumes Freeze on the enemy',
    unit: 'damage',
  },
  'active_skill_aftershock_damage_+%_final': {
    scope: "Damage dealt by this skill's Aftershocks",
    unit: 'Aftershock damage',
  },
  'aftershock_damage_+%_final_from_support_dual_cascade_aftershocks': {
    scope: 'Aftershock damage dealt by supported skills',
    unit: 'Aftershock damage',
  },
  'skill_wrath_aura_shared_damage_+%_to_other_shocked_enemies_in_presence': {
    scope: 'Additional Hits dealt to other Shocked enemies in the Wrath aura Presence',
    unit: 'hit damage',
  },
  'active_skill_damaging_ailment_effect_+%_final': {
    scope: 'Magnitude of damaging ailments inflicted by this skill',
    unit: 'ailment magnitude',
  },
  'seismic_cry_slam_skill_aftershock_damage_+%_final': {
    scope: 'Damage dealt by Empowered Attack Aftershocks from this skill',
    unit: 'Aftershock damage',
  },
  'stun_threshold_+%_final_while_performing_action': {
    scope: 'Your Heavy Stun Threshold while Channelling this skill',
    unit: 'Heavy Stun Threshold',
  },
  'wind_dancer_knockback_+%_final_per_stage': {
    scope: 'Knockback distance from this skill per Wind Dancer Stage lost',
    unit: 'knockback distance',
  },
  'wyvern_devour_empowered_flame_breath_rage_consumption_+%': {
    scope: 'Rage consumption per second of Empowered Flame Breath',
    unit: 'Rage per second',
  },
  'active_skill_damage_+%_final_against_heavy_stunned_enemies': {
    scope: 'Damage dealt by this skill to Heavy Stunned enemies',
    unit: 'damage',
  },
  'ailment_bearer_elemental_damage_+%_final': {
    scope: "Elemental damage dealt while this skill's Unbound condition is active",
    unit: 'Elemental damage',
  },
  'boneshatter_damage_+%_final_if_created_from_unique': {
    scope: 'Hit damage from Boneshatter Shockwaves originating from a Unique enemy',
    unit: 'Shockwave hit damage',
  },
  'ice_crystal_shatter_detonation_area_of_effect_+%_final': {
    scope: 'Area of Effect of this skill when Ice Crystal is Shattered',
    unit: 'area of effect',
  },
  'active_skill_shock_effect_+%_final': {
    scope: 'Magnitude of Shock inflicted by this skill',
    unit: 'Shock magnitude',
  },
  'active_skill_chill_as_though_damage_+%_final': {
    scope: 'Chill magnitude inflicted by this skill, using its damage-as-though multiplier',
    unit: 'Chill magnitude',
  },
  'freezing_mark_hit_damage_freeze_multiplier_+%_final': {
    scope: "Freeze buildup from hits against this skill's Marked enemy",
    unit: 'Freeze buildup',
  },
  'active_skill_drenched_magnitude_+%_final': {
    scope: 'Drenched magnitude applied by this skill',
    unit: 'Drenched magnitude',
  },
  'support_steadfast_ailment_threshold_+%_final_while_channelling': {
    scope: 'Your Ailment Threshold while Channelling the supported skill',
    unit: 'Ailment Threshold',
  },
  'base_skill_buff_ailment_threshold_+%_final_to_apply': {
    scope: 'Your Elemental Ailment Threshold while this skill aura buff is active',
    unit: 'Ailment Threshold',
  },
  'ignite_effect_+%_final_if_heat_is_consumed': {
    scope: 'Ignite magnitude inflicted by this skill when it consumes Heat',
    unit: 'Ignite magnitude',
  },
  'active_skill_minion_hit_damage_stun_multiplier_+%_final': {
    scope: 'Stun buildup caused by hits from minions summoned by this skill',
    unit: 'Stun buildup',
  },
  'enemies_in_presence_freeze_threshold_+%_final': {
    scope: "Freeze Threshold of enemies in this skill's Presence",
    unit: 'Freeze Threshold',
  },
  'runic_fortress_stun_threshold_+%_final': {
    scope: "Your Stun Threshold while this skill's buff is active",
    unit: 'Stun Threshold',
  },
  'skill_overwhelming_pressure_aura_enemy_ailment_threshold_+%_final': {
    scope: 'Elemental Ailment Threshold of enemies in this skill aura',
    unit: 'ailment threshold',
  },
  'skill_overwhelming_pressure_aura_enemy_stun_threshold_+%_final': {
    scope: 'Stun Threshold of enemies in this skill aura',
    unit: 'Stun Threshold',
  },
  'support_winterblast_chill_effect_+%_final': {
    scope: 'Chill effect inflicted by supported skills',
    unit: 'Chill effect',
  },
  'support_knights_legacy_heavy_stun_threshold_+%_final_while_performing_action': {
    scope: 'Your Heavy Stun Threshold while using supported skills',
    unit: 'Heavy Stun Threshold',
  },
  'support_stability_heavy_stun_threshold_+%_final_while_performing_action': {
    scope: 'Your Heavy Stun Threshold while using supported skills',
    unit: 'Heavy Stun Threshold',
  },
  'support_steadfast_stun_threshold_+%_final_while_channelling': {
    scope: 'Your Stun Threshold while Channelling supported skills',
    unit: 'Stun Threshold',
  },
  'support_unbreakable_light_stun_threshold_+%_final_while_performing_action': {
    scope: 'Your Light Stun Threshold while using supported skills',
    unit: 'Light Stun Threshold',
  },
  'support_crazed_minions_minion_hit_damage_freeze_multiplier_+%_final_if_revived_recently': {
    scope: 'Freeze buildup caused by supported minions that have Revived Recently',
    unit: 'Freeze buildup',
  },
  'support_morrigans_refuge_damage_+%_final_vs_frozen_enemies': {
    scope: 'Supported skill damage when it consumes Freeze on the enemy',
    unit: 'damage',
  },
  'ignite_effect_+%_final_against_frozen_enemies': {
    scope: 'Ignite magnitude inflicted by supported skills on Frozen targets',
    unit: 'Ignite magnitude',
  },
  'mixed_maladies_bleed_effect_+%_final_vs_poisoned': {
    scope: 'Bleeding magnitude inflicted by supported skills against Poisoned enemies',
    unit: 'Bleeding magnitude',
  },
  'mixed_maladies_poison_effect_+%_final_vs_bleeding': {
    scope: 'Poison magnitude inflicted by supported skills against Bleeding enemies',
    unit: 'Poison magnitude',
  },
  'hit_damage_electrocute_multiplier_+%_final_granted_while_within_stormshroud': {
    scope: 'Electrocute buildup inflicted by you and Allies while within the Storm',
    unit: 'Electrocute buildup',
  },
  'galvanic_field_shock_chance_+%_final': {
    scope: 'Your chance to Shock while this Galvanic Field buff is active',
    unit: 'Shock chance',
  },
  'support_arms_length_knockback_distance_+%_final': {
    scope: 'Knockback distance caused by supported skills',
    unit: 'knockback distance',
  },
};

/** Exact-source scalar rules for ailment effect, buildup and related threshold modifiers. */
export function resolveComponent(source: ComponentSource): Equation | undefined {
  if (
    source.ids.length === 3 &&
    source.raw.length === 3 &&
    source.values.length === 3 &&
    source.ids.includes('active_skill_all_elemental_exposure_magnitude') &&
    source.ids.includes('active_skill_all_elemental_exposure_compounding_magnitude') &&
    source.ids.includes('active_skill_all_elemental_exposure_compounding_magnitude_cap')
  ) {
    const initial =
      source.values[source.ids.indexOf('active_skill_all_elemental_exposure_magnitude')] ??
      Number.NaN;
    const perPulse =
      source.values[
        source.ids.indexOf('active_skill_all_elemental_exposure_compounding_magnitude')
      ] ?? Number.NaN;
    const cap =
      source.values[
        source.ids.indexOf('active_skill_all_elemental_exposure_compounding_magnitude_cap')
      ] ?? Number.NaN;
    if (
      ![initial, perPulse, cap].every(Number.isFinite) ||
      initial < 0 ||
      perPulse < 0 ||
      cap < initial
    )
      return;
    return equation(
      'compounding-exposure',
      'Elemental Exposure magnitude applied by this skill after its pulses',
      'min(initial Exposure + pulse count × Exposure per pulse, sourced maximum Exposure)',
      [count('Pulses applied', 0, 100000)],
      ['Elemental Exposure magnitude (%)'],
      (pulses) => [Math.min(initial + pulses * perPulse, cap)],
    );
  }
  if (
    source.ids.length === 3 &&
    source.raw.length === 3 &&
    source.values.length === 3 &&
    source.ids.includes('infusion_remnants_%_chance_to_spawn_cold_infusion_on_freezing_an_enemy') &&
    source.ids.includes('infusion_remnants_%_chance_to_spawn_fire_infusion_on_igniting_an_enemy') &&
    source.ids.includes(
      'infusion_remnants_%_chance_to_spawn_lightning_infusion_on_shocking_an_enemy',
    )
  ) {
    const cold =
      source.values[
        source.ids.indexOf('infusion_remnants_%_chance_to_spawn_cold_infusion_on_freezing_an_enemy')
      ] ?? Number.NaN;
    const fire =
      source.values[
        source.ids.indexOf('infusion_remnants_%_chance_to_spawn_fire_infusion_on_igniting_an_enemy')
      ] ?? Number.NaN;
    const lightning =
      source.values[
        source.ids.indexOf(
          'infusion_remnants_%_chance_to_spawn_lightning_infusion_on_shocking_an_enemy',
        )
      ] ?? Number.NaN;
    if (
      ![cold, fire, lightning].every(Number.isFinite) ||
      [cold, fire, lightning].some((chance) => chance < 0)
    )
      return;
    return equation(
      'remnant-chance-per-monster-power',
      'Expected Infusion Remnants from Freeze, Ignite, and Shock events',
      'Only the Cold chance scales with Monster Power. Cap each chance at 100% and multiply by the eligible event count.',
      [
        count('Targets Frozen', 0, 1000000),
        count('Eligible non-Ignited targets Ignited', 0, 1000000),
        count('Eligible non-Shocked targets Shocked', 0, 1000000),
        amount('Target Monster Power', 0),
      ],
      ['Expected Cold Remnants', 'Expected Fire Remnants', 'Expected Lightning Remnants'],
      (freezes, ignites, shocks, power) => [
        (freezes * Math.min(100, power * cold)) / 100,
        (ignites * Math.min(100, fire)) / 100,
        (shocks * Math.min(100, lightning)) / 100,
      ],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('passions_rebuke_base_flicker_count') &&
    source.ids.includes('passions_rebuke_extra_flickers_per_sacrificial_flame_stack')
  ) {
    const base =
      source.values[source.ids.indexOf('passions_rebuke_base_flicker_count')] ?? Number.NaN;
    const perStack =
      source.values[
        source.ids.indexOf('passions_rebuke_extra_flickers_per_sacrificial_flame_stack')
      ] ?? Number.NaN;
    if (![base, perStack].every(Number.isFinite) || base < 0 || perStack < 0) return;
    return equation(
      'flickers-per-flame-stack',
      "Teleports and Strikes from Passion's Rebuke per Sacrificial Flame",
      'Sourced base flicker count + Sacrificial Flame stacks × sourced additional flickers per stack',
      [count('Sacrificial Flame stacks', 0, 100000)],
      ['Teleport and Strike count'],
      (stacks) => [base + stacks * perStack],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('active_skill_fire_damage_+%_final') &&
    source.ids.includes('living_bomb_damage_threshold_%_of_ailment_threshold')
  ) {
    const fire =
      source.values[source.ids.indexOf('active_skill_fire_damage_+%_final')] ?? Number.NaN;
    const threshold =
      source.values[source.ids.indexOf('living_bomb_damage_threshold_%_of_ailment_threshold')] ??
      Number.NaN;
    if (![fire, threshold].every(Number.isFinite) || fire < -100 || threshold < 0) return;
    return equation(
      'more-and-threshold',
      'Living Bomb Fire damage and damage threshold for its Ailment Threshold explosion',
      'Fire subtotal × (1 + sourced more percent / 100); explosion threshold = enemy Ailment Threshold × sourced percent / 100',
      [amount('Eligible Fire damage subtotal'), amount('Enemy Ailment Threshold')],
      ['Modified Fire damage subtotal', 'Explosion damage threshold'],
      (damage, ailmentThreshold) => [
        (damage * (100 + fire)) / 100,
        (ailmentThreshold * threshold) / 100,
      ],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('active_skill_hundred_times_generates_glory_per_ignite') &&
    source.ids.includes('active_skill_hundred_times_generates_glory_per_shock')
  ) {
    const igniteGlory =
      source.values[source.ids.indexOf('active_skill_hundred_times_generates_glory_per_ignite')] ??
      Number.NaN;
    const shockGlory =
      source.values[source.ids.indexOf('active_skill_hundred_times_generates_glory_per_shock')] ??
      Number.NaN;
    if (![igniteGlory, shockGlory].every(Number.isFinite) || igniteGlory < 0 || shockGlory < 0)
      return;
    return equation(
      'glory-from-ailments',
      'Glory generated by this skill on Shock and Ignite',
      'Ignites × sourced Glory per Ignite + Shocks × sourced Glory per Shock (source values are hundredths of Glory)',
      [count('Targets Ignited', 0, 1000000), count('Targets Shocked', 0, 1000000)],
      ['Glory generated'],
      (ignites, shocks) => [(ignites * igniteGlory) / 100 + (shocks * shockGlory) / 100],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('consume_X_heat_on_skill_use') &&
    source.ids.includes('ignite_effect_+%_final_if_heat_is_consumed')
  ) {
    const heatRequired =
      source.values[source.ids.indexOf('consume_X_heat_on_skill_use')] ?? Number.NaN;
    const ignite =
      source.values[source.ids.indexOf('ignite_effect_+%_final_if_heat_is_consumed')] ?? Number.NaN;
    if (![heatRequired, ignite].every(Number.isFinite) || heatRequired < 0 || ignite < -100) return;
    return equation(
      'conditional-ignite-magnitude',
      'Ignite magnitude from this skill when it can consume the required Heat',
      'Eligible Ignite magnitude × (1 + sourced more percent / 100) when available Heat meets the sourced cost; otherwise unchanged',
      [amount('Eligible Ignite magnitude'), count('Heat available', 0, 100000)],
      ['Modified Ignite magnitude'],
      (base, heat) => [(base * (heat >= heatRequired ? 100 + ignite : 100)) / 100],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('active_skill_bleeding_effect_+%_final') &&
    source.ids.includes('active_skill_hit_damage_stun_multiplier_+%_final')
  ) {
    const bleeding = source.ids.indexOf('active_skill_bleeding_effect_+%_final');
    const stun = source.ids.indexOf('active_skill_hit_damage_stun_multiplier_+%_final');
    const bleedPercent = source.values[bleeding] ?? Number.NaN;
    const stunPercent = source.values[stun] ?? Number.NaN;
    if (
      ![bleedPercent, stunPercent].every(Number.isFinite) ||
      bleedPercent < -100 ||
      stunPercent < -100
    )
      return;
    return equation(
      'more',
      "This skill's Bleeding magnitude and hit Stun buildup",
      'Apply each sourced more multiplier to its own eligible subtotal: subtotal × (1 + percent / 100)',
      [amount('Bleeding magnitude subtotal'), amount('Hit Stun buildup subtotal')],
      ['Modified Bleeding magnitude', 'Modified hit Stun buildup'],
      (bleed, buildup) => [
        (bleed * (100 + bleedPercent)) / 100,
        (buildup * (100 + stunPercent)) / 100,
      ],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('support_%_chance_to_shock_nearby_enemy_on_shock') &&
    source.ids.includes('shock_nearby_enemy_base_area_of_effect_radius')
  ) {
    const chance =
      source.values[source.ids.indexOf('support_%_chance_to_shock_nearby_enemy_on_shock')] ??
      Number.NaN;
    const radius =
      source.values[source.ids.indexOf('shock_nearby_enemy_base_area_of_effect_radius')] ??
      Number.NaN;
    if (chance < 0 || chance > 100 || !Number.isFinite(radius) || radius < 0) return;
    return equation(
      'nearby-shock-expectation',
      'Additional Shock applications from Shocking supported skill Hits',
      'Shocking hits × nearby targets within sourced radius × sourced chance / 100',
      [
        count('Shocking hits', 0, 1000000),
        count('Additional eligible enemies in radius', 0, 1000000),
      ],
      ['Expected additional Shocks', 'Nearby radius (m)'],
      (hits, nearby) => [(hits * nearby * chance) / 100, radius],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('support_bursting_plague_store_%_poison_applied_magnitude_towards_burst') &&
    source.ids.includes('support_bursting_plague_max_value_%_of_max_life')
  ) {
    const storedPercent =
      source.values[
        source.ids.indexOf('support_bursting_plague_store_%_poison_applied_magnitude_towards_burst')
      ] ?? Number.NaN;
    const lifeCap =
      source.values[source.ids.indexOf('support_bursting_plague_max_value_%_of_max_life')] ??
      Number.NaN;
    if (![storedPercent, lifeCap].every(Number.isFinite) || storedPercent < 0 || lifeCap < 0)
      return;
    return equation(
      'plague-burst-cap',
      'Plague stored by supported Poisons on the enemy',
      'min(Poison damage per second × sourced storage percent / 100, enemy maximum Life × sourced cap percent / 100)',
      [
        amount('Poison damage per second applied by supported skills'),
        amount('Enemy maximum Life'),
      ],
      ['Plague stored damage'],
      (poisonDps, life) => [Math.min((poisonDps * storedPercent) / 100, (life * lifeCap) / 100)],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('support_minions_ignite_for_%_max_life') &&
    source.ids.includes('infernal_legion_minion_burning_effect_radius')
  ) {
    const lifePercent =
      source.values[source.ids.indexOf('support_minions_ignite_for_%_max_life')] ?? Number.NaN;
    const radius =
      source.values[source.ids.indexOf('infernal_legion_minion_burning_effect_radius')] ??
      Number.NaN;
    if (![lifePercent, radius].every(Number.isFinite) || lifePercent < 0 || radius < 0) return;
    return equation(
      'minion-life-ignite',
      'Base Fire damage used to Ignite nearby enemies from supported minions',
      'Minion maximum Life × sourced life percent / 100; applies within sourced radius',
      [amount('Supported minion maximum Life')],
      ['Base Fire damage for Ignite', 'Ignite radius (m)'],
      (life) => [(life * lifePercent) / 100, radius],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('support_ruthless_big_hit_max_count') &&
    source.ids.includes('support_ruthless_big_hit_stun_damage_+%_final')
  ) {
    const every =
      source.values[source.ids.indexOf('support_ruthless_big_hit_max_count')] ?? Number.NaN;
    const percent =
      source.values[source.ids.indexOf('support_ruthless_big_hit_stun_damage_+%_final')] ??
      Number.NaN;
    if (
      ![every, percent].every(Number.isFinite) ||
      every < 1 ||
      !Number.isSafeInteger(every) ||
      percent < -100
    )
      return;
    return equation(
      'periodic-ruthless-stun',
      'Stun Buildup from supported Attacks on every sourced interval use',
      'On interval use: eligible buildup × (1 + sourced percent / 100); otherwise eligible buildup unchanged',
      [amount('Eligible Stun Buildup'), count('Supported Attack use number', 1, 1000000)],
      ['Modified Stun Buildup'],
      (buildup, use) => [buildup * (use % every === 0 ? (100 + percent) / 100 : 1)],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('support_concoct_bleed_effect_+%_final_per_life_flask_charge_consumed') &&
    source.ids.includes('consume_%_of_maximum_life_flask_charges_on_skill_use')
  ) {
    const bleedPercent =
      source.values[
        source.ids.indexOf('support_concoct_bleed_effect_+%_final_per_life_flask_charge_consumed')
      ] ?? Number.NaN;
    const consumedPercent =
      source.values[source.ids.indexOf('consume_%_of_maximum_life_flask_charges_on_skill_use')] ??
      Number.NaN;
    if (
      ![bleedPercent, consumedPercent].every(Number.isFinite) ||
      bleedPercent < 0 ||
      consumedPercent < 0 ||
      consumedPercent > 100
    )
      return;
    return equation(
      'concoct-per-flask-charge',
      'Bleeding magnitude from supported skills and Life Flask charges consumed on use',
      'Eligible Bleeding magnitude × (1 + actual consumed charges × sourced per-charge percent / 100); only exact integer charge costs are accepted because rounding is unresolved',
      [
        amount('Eligible Bleeding magnitude'),
        count('Life Flask charges consumed'),
        count('Maximum Life Flask charges'),
      ],
      ['Modified Bleeding magnitude'],
      (base, consumed, maximum) => {
        const exact = (maximum * consumedPercent) / 100;
        return Number.isSafeInteger(exact) && consumed === exact
          ? [(base * (100 + consumed * bleedPercent)) / 100]
          : undefined;
      },
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('minion_on_death_heal_nearby_minions_for_%_of_life') &&
    source.ids.includes('minion_on_death_heal_radius')
  ) {
    const healPercent =
      source.values[source.ids.indexOf('minion_on_death_heal_nearby_minions_for_%_of_life')] ??
      Number.NaN;
    const radius = source.values[source.ids.indexOf('minion_on_death_heal_radius')] ?? Number.NaN;
    if (![healPercent, radius].every(Number.isFinite) || healPercent < 0 || radius < 0) return;
    return equation(
      'minion-death-heal',
      'Healing to allied minions when a supported minion dies',
      'Supported minion maximum Life × sourced healing percentage / 100, for allied minions within sourced radius',
      [amount('Supported minion maximum Life'), count('Allied minions within radius', 0, 100000)],
      ['Life healed per allied minion', 'Total Life healed', 'Heal radius (m)'],
      (life, allies) => [
        (life * healPercent) / 100,
        ((life * healPercent) / 100) * allies,
        radius / 10,
      ],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes(
      'try_consuming_shock_or_electrocute_to_trigger_shocking_rift_in_radius_on_hit',
    ) &&
    source.ids.includes('consume_shock_or_electrocute_of_X_enemies_to_trigger_shocking_rift')
  ) {
    const radius =
      source.values[
        source.ids.indexOf(
          'try_consuming_shock_or_electrocute_to_trigger_shocking_rift_in_radius_on_hit',
        )
      ] ?? Number.NaN;
    const minimum =
      source.values[
        source.ids.indexOf('consume_shock_or_electrocute_of_X_enemies_to_trigger_shocking_rift')
      ] ?? Number.NaN;
    if (!Number.isFinite(radius) || radius < 0 || !Number.isSafeInteger(minimum) || minimum < 1)
      return;
    const radiusMetres = radius / 10;
    return equation(
      'shock-consumption-trigger',
      'Trigger the matching Shocking Rift on Hit if enough Shocked or Electrocuted enemies are nearby',
      'Trigger when nearby eligible enemies ≥ sourced minimum; consume their Shock when triggered',
      [count('Shocked or Electrocuted enemies within the sourced radius', 0, 1000000)],
      ['Shocking Rift triggered (0 or 1)', 'Shocks consumed', 'Trigger radius (m)'],
      (enemies) => (enemies >= minimum ? [1, enemies, radiusMetres] : [0, 0, radiusMetres]),
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('flame_link_minimum_fire_attack_damage') &&
    source.ids.includes('flame_link_maximum_fire_attack_damage')
  ) {
    const min =
      source.values[source.ids.indexOf('flame_link_minimum_fire_attack_damage')] ?? Number.NaN;
    const max =
      source.values[source.ids.indexOf('flame_link_maximum_fire_attack_damage')] ?? Number.NaN;
    if (![min, max].every(Number.isFinite) || min < 0 || max < min) return;
    return equation(
      'added-attack-damage-range',
      'Added Fire Attack damage granted to the linked target',
      "Add the sourced minimum and maximum Fire damage to the linked target's eligible Attack damage range",
      [
        amount('Linked target minimum Attack damage'),
        amount('Linked target maximum Attack damage'),
      ],
      ['Modified minimum Attack damage', 'Modified maximum Attack damage'],
      (baseMin, baseMax) => [baseMin + min, baseMax + max],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('flame_wall_minimum_added_fire_damage') &&
    source.ids.includes('flame_wall_maximum_added_fire_damage')
  ) {
    const min =
      source.values[source.ids.indexOf('flame_wall_minimum_added_fire_damage')] ?? Number.NaN;
    const max =
      source.values[source.ids.indexOf('flame_wall_maximum_added_fire_damage')] ?? Number.NaN;
    if (![min, max].every(Number.isFinite) || min < 0 || max < min) return;
    return equation(
      'added-fire-damage-range',
      'Added Fire damage for projectiles that pass through this Flame Wall',
      'Add the sourced minimum and maximum Fire damage to the eligible projectile hit range',
      [amount('Projectile minimum hit damage'), amount('Projectile maximum hit damage')],
      ['Modified minimum hit damage', 'Modified maximum hit damage'],
      (baseMin, baseMax) => [baseMin + min, baseMax + max],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('freezing_mark_hit_damage_freeze_multiplier_+%_final') &&
    source.ids.includes('quality_display_freezing_mark_is_gem')
  ) {
    const buildup =
      source.values[source.ids.indexOf('freezing_mark_hit_damage_freeze_multiplier_+%_final')] ??
      Number.NaN;
    const flag =
      source.values[source.ids.indexOf('quality_display_freezing_mark_is_gem')] ?? Number.NaN;
    if (!Number.isFinite(buildup) || buildup < -100 || flag !== 1) return;
    return more(
      'Freeze buildup from Hits against the enemy Marked by Freezing Mark',
      buildup,
      'Freeze buildup',
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('spike_slam_max_spikes') &&
    source.ids.includes('quality_display_earthshatter_is_gem')
  ) {
    const cap = source.values[source.ids.indexOf('spike_slam_max_spikes')] ?? Number.NaN;
    const flag =
      source.values[source.ids.indexOf('quality_display_earthshatter_is_gem')] ?? Number.NaN;
    if (!Number.isSafeInteger(cap) || cap < 0 || flag !== 1) return;
    return equation(
      'earthen-pillar-capacity',
      'Remaining Earthen Pillar capacity for Earthshatter',
      'max(0, sourced Earthen Pillar limit − current Earthen Pillars)',
      [count('Current Earthen Pillars', 0, 100000)],
      ['Remaining Earthen Pillar capacity'],
      (current) => [Math.max(0, cap - current)],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes(
      'skill_herald_bleeding_enemies_explode_for_%_blood_loss_as_unscalable_physical_damage',
    ) &&
    source.ids.includes('quality_display_herald_of_blood_is_gem')
  ) {
    const portion =
      source.values[
        source.ids.indexOf(
          'skill_herald_bleeding_enemies_explode_for_%_blood_loss_as_unscalable_physical_damage',
        )
      ] ?? Number.NaN;
    const flag =
      source.values[source.ids.indexOf('quality_display_herald_of_blood_is_gem')] ?? Number.NaN;
    if (!Number.isFinite(portion) || portion < 0 || flag !== 1) return;
    return equation(
      'bleed-explosion-from-blood-loss',
      'Unscalable Physical Attack damage from this Herald of Blood explosion',
      "Exploded enemy's Blood Loss × sourced percentage / 100",
      [amount('Exploded enemy Blood Loss')],
      ['Unscalable Physical Attack damage'],
      (bloodLoss) => [(bloodLoss * portion) / 100],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('frost_wall_maximum_life') &&
    source.ids.includes('frozen_locus_crystal_display_stat')
  ) {
    const life = source.values[source.ids.indexOf('frost_wall_maximum_life')] ?? Number.NaN;
    const flag =
      source.values[source.ids.indexOf('frozen_locus_crystal_display_stat')] ?? Number.NaN;
    if (!Number.isFinite(life) || life < 0 || flag !== 1) return;
    return equation(
      'crystal-life-pool',
      'Maximum Life pool of Ice Crystals created by this skill',
      'Ice Crystal count × sourced maximum Life per Crystal',
      [count('Ice Crystals created', 0, 100000)],
      ['Combined maximum Ice Crystal Life'],
      (crystals) => [crystals * life],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('gain_1_sacrificial_flame_on_skill_use') &&
    source.ids.includes('take_x_fire_damage_per_sacrificial_flame_stack_on_skill_use')
  ) {
    const stackGain =
      source.values[source.ids.indexOf('gain_1_sacrificial_flame_on_skill_use')] ?? Number.NaN;
    const damagePerStack =
      source.values[
        source.ids.indexOf('take_x_fire_damage_per_sacrificial_flame_stack_on_skill_use')
      ] ?? Number.NaN;
    if (![stackGain, damagePerStack].every(Number.isFinite) || stackGain < 0 || damagePerStack < 0)
      return;
    return equation(
      'sacrificial-flame-cost',
      'Sacrificial Flame gained and Fire damage taken when using this skill',
      'Gain sourced stacks, then take Fire damage per resulting stack',
      [count('Sacrificial Flame stacks before use', 0, 100000)],
      ['Sacrificial Flame stacks after use', 'Fire damage taken'],
      (stacks) => [stacks + stackGain, (stacks + stackGain) * damagePerStack],
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('gain_X_guard_on_heavy_stun') &&
    source.ids.includes('gain_X_guard_on_stun')
  ) {
    const onStun = source.values[source.ids.indexOf('gain_X_guard_on_stun')] ?? Number.NaN;
    const onHeavy = source.values[source.ids.indexOf('gain_X_guard_on_heavy_stun')] ?? Number.NaN;
    if (![onStun, onHeavy].every(Number.isFinite) || onStun < 0 || onHeavy < 0) return;
    return equation(
      'guard-per-stun',
      'Guard gained by the supported skill on Stuns, with an additional amount on Heavy Stuns',
      'All Stuns × sourced Guard per Stun + Heavy Stuns × additional sourced Guard per Heavy Stun',
      [count('Stuns', 0, 1000000), count('Heavy Stuns (included in Stuns)', 0, 1000000)],
      ['Guard gained'],
      (stuns, heavy) => (heavy <= stuns ? [stuns * onStun + heavy * onHeavy] : undefined),
    );
  }
  if (
    source.ids.length === 2 &&
    source.raw.length === 2 &&
    source.values.length === 2 &&
    source.ids.includes('minion_on_death_heal_nearby_minions_for_%_of_life_and_remove_ailments') &&
    source.ids.includes('minion_on_death_heal_radius')
  ) {
    const lifePercent =
      source.values[
        source.ids.indexOf('minion_on_death_heal_nearby_minions_for_%_of_life_and_remove_ailments')
      ] ?? Number.NaN;
    const radius = source.values[source.ids.indexOf('minion_on_death_heal_radius')] ?? Number.NaN;
    if (![lifePercent, radius].every(Number.isFinite) || lifePercent < 0 || radius < 0) return;
    return equation(
      'minion-death-heal',
      'Healing and Ailment removal for Allied Minions near a Supported Minion death',
      'Each eligible Allied Minion within sourced radius recovers the sourced percentage of the dead Supported Minion maximum Life and has all Ailments removed',
      [
        count('Allied Minions within radius', 0, 100000),
        amount('Dead Supported Minion maximum Life', 0),
      ],
      [
        'Total Life recovered by nearby Allied Minions',
        'Allied Minions with Ailments removed',
        'Radius (m)',
      ],
      (allies, life) => [(allies * life * lifePercent) / 100, allies, radius / 10],
    );
  }
  if (source.gemType !== 'active' && source.gemType !== 'support' && source.gemType !== 'spirit')
    return;
  if (source.ids.length !== 1 || source.raw.length !== 1 || source.values.length !== 1) return;
  const id = source.ids[0] ?? '';
  const percent = source.values[0] ?? Number.NaN;
  if (!Number.isFinite(percent)) return;
  const guaranteedEvents: Readonly<Record<string, { event: string; effect: string }>> = {
    always_ignite: { event: 'Eligible Hits', effect: 'Ignites inflicted' },
    always_light_stun: { event: 'Eligible Hits', effect: 'Light Stuns inflicted' },
    global_bleed_on_hit: { event: 'Eligible Hits', effect: 'Bleeds inflicted' },
    base_all_damage_can_pin: { event: 'Eligible Hits', effect: 'Pin applications' },
    base_consume_enemy_freeze_on_hit: {
      event: 'Hits against Frozen enemies',
      effect: 'Freeze consumptions',
    },
    base_consume_enemy_shock_on_hit: {
      event: 'Hits against Shocked enemies',
      effect: 'Shock consumptions',
    },
    consume_ignite_on_hit: { event: 'Hits against Ignited enemies', effect: 'Ignite consumptions' },
    inflict_all_exposure_on_hit: {
      event: 'Eligible Hits',
      effect: 'Elemental Exposure applications',
    },
    never_freeze: { event: 'Eligible Hits', effect: 'Freeze applications prevented' },
    never_ignite: { event: 'Eligible Hits', effect: 'Ignite applications prevented' },
    cannot_cause_bleeding: { event: 'Eligible Hits', effect: 'Bleeding applications prevented' },
    cannot_daze: { event: 'Eligible Hits', effect: 'Daze applications prevented' },
    cannot_heavy_stun: { event: 'Eligible Hits', effect: 'Heavy Stuns prevented' },
    cannot_impale: { event: 'Eligible Hits', effect: 'Impale applications prevented' },
    cannot_extract_impale: {
      event: 'Eligible Hits against Impaled enemies',
      effect: 'Impale extractions prevented',
    },
    cannot_knockback: { event: 'Eligible Hits', effect: 'Knockbacks prevented' },
    cannot_pin: { event: 'Eligible Hits', effect: 'Pin applications prevented' },
    cannot_stun: { event: 'Eligible Hits', effect: 'Stuns prevented' },
    cannot_inflict_maim: { event: 'Eligible Hits', effect: 'Maim applications prevented' },
    spells_have_culling_strike: {
      event: 'Eligible Spell Hits against Cullable enemies',
      effect: 'Culls',
    },
    always_shock_wet_enemies: { event: 'Hits against Wet enemies', effect: 'Shocks inflicted' },
    apply_coated_in_blood_on_killing_a_bleeding_enemy: {
      event: 'Hits that kill Bleeding enemies',
      effect: 'Blood-Soaked applications',
    },
    apply_coated_in_sand_on_killing_a_blinded_enemy: {
      event: 'Hits that kill Blinded enemies',
      effect: 'Sand-Ingrained applications',
    },
    blind_on_hit_vs_enemies_on_full_life: {
      event: 'Hits against enemies on Full Life',
      effect: 'Blind applications',
    },
    culling_strike_vs_rare_or_unique_enemy: {
      event: 'Hits against Cullable Rare or Unique enemies',
      effect: 'Culls',
    },
    global_knockback: { event: 'Eligible Hits', effect: 'Knockbacks' },
    support_empowered_culling_strike: {
      event: 'Hits with an Empowered skill against Cullable enemies',
      effect: 'Culls',
    },
    support_hinder_dots_also_apply_hinder: {
      event: 'Enemies taking Chaos damage over time from supported skills',
      effect: 'Hinder applications',
    },
    aftershocks_create_jagged_ground: {
      event: 'Aftershocks caused by supported skills',
      effect: 'Jagged Ground areas created',
    },
    shocks_reflected_to_self: {
      event: 'Shocks inflicted by supported skills',
      effect: 'Shocks reflected to you',
    },
    anvil_grants_X_forged_in_flame_on_strike_hit: {
      event: 'Strike Hits against the Anvil',
      effect: 'Forged in Flame gained',
    },
    crushing_blow_vs_ignited_and_fully_armour_broken: {
      event: 'Hits against Ignited and Fully Armour Broken enemies',
      effect: 'Crushing Blows',
    },
    intimidate_on_heavy_stun_vs_ignited_and_fully_armour_broken: {
      event: 'Heavy Stuns against Ignited and Fully Armour Broken enemies',
      effect: 'Permanent Intimidates applied',
    },
    tornado_hinder: { event: 'Enemies inside this skill’s storm', effect: 'Hinder applications' },
    has_freeze_cull: {
      event: 'Enemies Primed for Freeze hit by this skill',
      effect: 'Freezes inflicted',
    },
    destroy_frost_wall_segment_on_hit: {
      event: 'Ice Crystal segments hit by this skill',
      effect: 'Ice Crystal segments destroyed',
    },
    fully_break_enemies_armour_on_heavy_stun: {
      event: 'Heavy Stuns caused by supported skills',
      effect: 'Armour Break applications to Fully Broken',
    },
    daze_on_hit_vs_enemies_at_full_life: {
      event: 'Hits against enemies on Full Life',
      effect: 'Daze applications',
    },
    remove_ailment_when_applying_relevant_ailment: {
      event: 'Supported-skill Ailment applications',
      effect: 'Matching Ailments removed from you',
    },
    grounding_rod_create_rod_on_electrocuting_enemy: {
      event: 'Enemies Electrocuted by supported skills',
      effect: 'Grounding Rods applied',
    },
    support_rupture_aggravate_bleeding_on_hitting_heavy_stunned_enemy: {
      event: 'Hits against Heavy Stunned enemies',
      effect: 'Bleeding Aggravations',
    },
    plunging_blade_explosion_inflict_bleeding_on_hit_when_coated_in_blood: {
      event: 'Hits from the Blood-Coated explosion',
      effect: 'Bleeding applications',
    },
    consume_armour_break_to_trigger_battershout_explosion: {
      event: 'Enemies with Fully Broken Armour in the explosion range',
      effect: 'Battershout explosions',
    },
    consume_enemy_freeze_to_trigger_morrigan_ward: {
      event: 'Freeze consumptions by supported skills',
      effect: 'Nature’s Exchange triggers',
    },
    pillar_of_flame_consume_ignite_to_create_X_pillars: {
      event: 'Ignites consumed from enemies hit by supported skills',
      effect: 'Flame Pillars created',
    },
    'trigger_on_hit_vs_frozen_enemy_%': {
      event: 'Hits against Frozen enemies',
      effect: 'Skill triggers',
    },
    'trigger_on_heavy_stun_%': { event: 'Heavy Stuns', effect: 'Skill triggers' },
  };
  const guaranteed = guaranteedEvents[id];
  if (guaranteed && percent === 1) {
    const multiplier = id === 'inflict_all_exposure_on_hit' ? 3 : 1;
    return equation(
      'guaranteed-event-count',
      guaranteed.effect + ' for this skill',
      'Eligible event count × sourced guaranteed applications per event; an All Exposure Hit applies Fire, Cold and Lightning Exposure',
      [count(guaranteed.event, 0, 1000000)],
      [guaranteed.effect],
      (events) => [events * multiplier],
    );
  }
  if (
    id === 'support_consume_X_frenzy_charge_to_create_chilled_ground_around_buried_blades' &&
    percent === 1
  )
    return equation(
      'chilled-ground-from-frenzy-charge',
      'Chilled Ground created by Buried Blades triggered by supported skills',
      'Each eligible Buried Blade consumes one Frenzy Charge when available; triggers = min(eligible blades, available charges)',
      [
        count('Eligible Buried Blades triggered', 0, 100000),
        count('Available Frenzy Charges', 0, 100000),
      ],
      ['Frenzy Charges consumed', 'Chilled Ground areas created'],
      (blades, charges) => {
        const triggers = Math.min(blades, charges);
        return [triggers, triggers];
      },
    );
  if (
    id === 'support_creeping_chill_consume_X_power_charges_to_trigger_on_ice_crystals' &&
    percent === 1
  )
    return equation(
      'creeping-chill-from-crystal',
      'Creeping Chill triggers on Ice Crystals created by supported skills',
      'Each eligible Ice Crystal consumes one Power Charge when available; triggers = min(crystals, available charges)',
      [
        count('Eligible Ice Crystals created', 0, 100000),
        count('Available Power Charges', 0, 100000),
      ],
      ['Power Charges consumed', 'Creeping Chill triggers'],
      (crystals, charges) => {
        const triggers = Math.min(crystals, charges);
        return [triggers, triggers];
      },
    );
  if (id === 'base_consume_enemy_daze_to_always_hit' && percent === 1)
    return equation(
      'consume-daze-and-guarantee-hit',
      'Supported Skill Hits against Dazed enemies',
      'Each eligible Hit consumes one Daze and cannot be evaded',
      [count('Hits against Dazed enemies', 0, 1000000)],
      ['Dazes consumed', 'Hits that cannot be evaded'],
      (hits) => [hits, hits],
    );
  if (id === 'bleed_chance_+%_vs_full_life_enemy')
    return equation(
      'bleed-chance',
      'Supported hit on an enemy at full Life',
      'Add this increase to the shared chance pool. The ordinary final chance caps at 100%.',
      [amount('Base Bleeding chance (%)', 0, 100), amount('Other net chance increases (%)', -100)],
      ['Net increase (%)', 'Final Bleeding chance (%)'],
      (chance, other) => [percent + other, Math.min(100, (chance * (100 + percent + other)) / 100)],
    );
  const inc = INCREASED[id];
  if (inc) return increased(inc.scope, percent, inc.unit);
  if (id === 'gem_quality_flameblast_damaging_ailment_effect_per_stage_+%_final')
    return equation(
      'more-per-stage',
      'Damaging Ailment magnitude inflicted by Flameblast per Stage',
      'Eligible damaging Ailment magnitude × (1 + sourced more percent × Stages / 100)',
      [amount('Eligible damaging Ailment magnitude'), count('Flameblast Stages', 0, 100000)],
      ['Modified damaging Ailment magnitude'],
      (base, stages) => [(base * (100 + percent * stages)) / 100],
    );
  if (id === 'arohongui_blood_moon_hit_damage_freeze_multiplier_+%_while_at_maximum_stages')
    return equation(
      'increased-freeze-buildup-at-maximum-stages',
      'Freeze buildup inflicted by Arohongui Blood Moon at maximum Stages',
      'Base Freeze buildup × (1 + (other increases + sourced increase per Stage × 10 maximum Stages) / 100)',
      [
        amount('Base Freeze buildup'),
        amount('Other net Freeze buildup increases (%)', -Number.MAX_SAFE_INTEGER),
      ],
      ['Net Freeze buildup increase (%)', 'Modified Freeze buildup'],
      (base, other) =>
        other + percent * 10 >= -100
          ? [other + percent * 10, (base * (100 + other + percent * 10)) / 100]
          : undefined,
    );
  if (id === 'flame_link_minions_take_damage_+%_final')
    return more('Damage taken by Minions Linked to this skill', percent, 'damage taken');
  const final = MORE[id];
  if (final) return more(final.scope, percent, final.unit);
  const physicalArmour = 'armour_break_physical_damage_%_dealt_as_armour_break';
  const fireArmour = 'armour_break_fire_damage_%_dealt_as_armour_break';
  if (id === physicalArmour || id === fireArmour) {
    const type = id === physicalArmour ? 'Physical' : 'Fire';
    return equation(
      'armour-break-from-hit',
      "Armour broken by this skill's " + type + ' damage',
      'Eligible ' + type + ' damage dealt × sourced percent / 100',
      [amount('Eligible ' + type + ' damage dealt')],
      ['Armour broken'],
      (damage) => [(damage * percent) / 100],
    );
  }
  if (id === 'apply_ruptured_bleeding_as_%_of_physical_damage_dealt')
    return equation(
      'ruptured-bleeding-from-hit',
      'Ruptured Bleeding applied when this skill hits an already Bleeding target',
      'Physical hit damage dealt × sourced percent / 100',
      [amount('Physical hit damage dealt')],
      ['Ruptured Bleeding magnitude'],
      (damage) => [(damage * percent) / 100],
    );
  if (id === 'cold_damage_can_inflict_bleeding')
    return equation(
      'bleed-basis-from-physical-and-cold',
      'Bleeding magnitude basis when this skill lets Cold damage contribute to Bleeding',
      'Eligible Physical hit damage + eligible Cold hit damage',
      [amount('Eligible Physical hit damage'), amount('Eligible Cold hit damage')],
      ['Bleeding magnitude basis'],
      (physical, cold) => [physical + cold],
    );
  if (id === 'support_chaotic_freeze_dots_allow_enemies_to_be_frozen_by_chaos_damage')
    return equation(
      'freeze-buildup-from-chaos-hit',
      'Freeze buildup from supported Chaos Hits against a target taking damage over time from supported skills',
      'Eligible Chaos hit damage ÷ enemy Freeze Threshold × 100',
      [amount('Eligible Chaos hit damage'), amount('Enemy Freeze Threshold', 0.000001)],
      ['Freeze buildup (% of threshold)'],
      (damage, threshold) => [(damage / threshold) * 100],
    );
  if (id === 'all_exposure_on_hit_magnitude')
    return equation(
      'exposure-resistance',
      'Enemy Total Elemental Resistances after this skill applies Exposure',
      'Current Total Elemental Resistance − sourced Exposure magnitude',
      [amount('Enemy Total Elemental Resistance (%)', -100, 100)],
      ['Total Elemental Resistance after Exposure (%)'],
      (resistance) => [resistance - percent],
    );
  if (
    id === 'withered_on_hit_chance_%_for_every_100%_target_ailment_threshold_dealt_as_chaos_damage'
  )
    return equation(
      'wither-chance-from-threshold',
      'Chance for this supported skill to inflict Withered on Hit',
      'Chaos hit damage ÷ enemy Ailment Threshold × sourced chance-per-threshold ratio',
      [amount('Chaos hit damage'), amount('Enemy Ailment Threshold', 0.000001)],
      ['Wither chance (%)'],
      (chaosDamage, threshold) => [(chaosDamage / threshold) * percent],
    );
  if (id === 'skill_herald_bleeding_enemies_explode_for_%_blood_loss_as_unscalable_physical_damage') {
    const quality = source.section === 'quality' || source.section === 'alternate-quality';
    const base = quality ? source.base[id] : 0;
    const total = percent + (base ?? 0);
    return equation(
      'bleed-explosion-from-blood-loss',
      'Unscalable Physical Attack damage dealt by this skill when it explodes a Bleeding enemy',
      quality && base === undefined
        ? 'Accumulated Blood Loss x quality increment / 100; the base percentage is unavailable.'
        : quality
          ? 'Accumulated Blood Loss x (verified base percentage + quality increment) / 100.'
          : 'Accumulated Blood Loss x sourced percentage / 100.',
      [amount('Exploded enemy Blood Loss')],
      [quality && base === undefined ? 'Added unscalable Physical Attack damage' : 'Unscalable Physical Attack damage'],
      (loss) => [(loss * total) / 100],
    );
  }
  if (
    id === 'inflict_exposure_on_hit_%_chance' ||
    id === 'hinder_chance_%_on_spreading_poioson' ||
    id === 'archon_of_chayula_withered_on_hit_for_4_seconds_%_chance' ||
    id === 'base_chance_to_poison_on_hit_%' ||
    id === 'spells_chance_to_hinder_on_hit' ||
    id === 'base_chance_to_daze_%' ||
    id === 'maim_on_hit_%' ||
    id === 'base_aggravate_bleeding_on_attack_hit_chance_%' ||
    id === 'chance_to_crush_on_hit_%' ||
    id === 'base_chance_to_freeze_%' ||
    id === 'support_%_chance_to_trigger_deadly_current_on_shock_or_electrocute' ||
    id === 'support_%_chance_trigger_flesh_chunks_on_applying_bleed' ||
    id === 'grounding_shocks_chance_%_to_create_orb_on_shocking_enemy' ||
    id === 'gain_archon_elemental_when_you_ignite_enemy_chance_%' ||
    id === 'support_volcanic_eruption_%_chance_to_trigger_vs_ignited_enemies' ||
    id === 'skill_grants_%_chance_to_summon_azmerian_swarm_on_kill_affected_by_elemental_ailment' ||
    id ===
      'skill_grants_%_chance_to_summon_azmerian_swarm_on_hitting_unique_or_rare_enemy_affected_by_elemental_ailment' ||
    id === 'chance_%_to_gain_abyssal_modifier_for_20_sec_on_cull' ||
    id === 'sanguine_revelry_%_change_to_create_remnant_on_killing_bleeding_enemy' ||
    id === 'slam_aftershock_chance_%' ||
    id === 'mana_remnants_chance_to_spawn_orb_on_killing_enemy_with_elemental_ailment_%' ||
    id === 'thunderous_leap_%_chance_for_shocked_ground_when_detonating' ||
    id === 'infusion_remnants_%_chance_to_spawn_lightning_infusion_on_shocking_an_enemy' ||
    id === 'spells_chance_to_hinder_on_hit_%' ||
    id === 'fungal_terrain_hinder_on_hit_%' ||
    id === 'aggravate_bleeding_on_pin_chance_%' ||
    id === 'trigger_on_heavy_stun_%' ||
    id === 'trigger_on_hit_vs_frozen_enemy_%'
  ) {
    if (percent < 0 || percent > 100) return;
    const effect =
      id === 'inflict_exposure_on_hit_%_chance'
        ? 'Exposure applications'
        : id === 'hinder_chance_%_on_spreading_poioson'
          ? 'Hinder applications on Poison spread'
          : id === 'base_chance_to_poison_on_hit_%'
            ? 'Poison applications'
            : id === 'spells_chance_to_hinder_on_hit'
              ? 'Hinder applications on Hit'
              : id === 'base_chance_to_daze_%'
                ? 'Daze applications on Hit'
                : id === 'maim_on_hit_%'
                  ? 'Maim applications on Hit'
                  : id === 'base_aggravate_bleeding_on_attack_hit_chance_%'
                    ? 'Bleeding Aggravations on Attack Hit'
                    : id === 'chance_to_crush_on_hit_%'
                      ? 'Crushes on Hit'
                      : id === 'base_chance_to_freeze_%'
                        ? 'Freezes on Hit'
                        : id ===
                            'support_%_chance_to_trigger_deadly_current_on_shock_or_electrocute'
                          ? 'Coursing Current triggers'
                          : id === 'support_%_chance_trigger_flesh_chunks_on_applying_bleed'
                            ? 'Flesh Chunk triggers'
                            : id === 'grounding_shocks_chance_%_to_create_orb_on_shocking_enemy'
                              ? 'Static Shock orbs'
                              : id === 'gain_archon_elemental_when_you_ignite_enemy_chance_%'
                                ? 'Elemental Archon gains'
                                : id ===
                                    'support_volcanic_eruption_%_chance_to_trigger_vs_ignited_enemies'
                                  ? 'Volcanic Eruption triggers'
                                  : id ===
                                      'skill_grants_%_chance_to_summon_azmerian_swarm_on_kill_affected_by_elemental_ailment'
                                    ? 'Azmerian Swarms summoned'
                                    : id ===
                                        'skill_grants_%_chance_to_summon_azmerian_swarm_on_hitting_unique_or_rare_enemy_affected_by_elemental_ailment'
                                      ? 'Azmerian Swarms summoned'
                                      : id ===
                                          'sanguine_revelry_%_change_to_create_remnant_on_killing_bleeding_enemy'
                                        ? 'Remnants spawned'
                                        : id === 'slam_aftershock_chance_%'
                                          ? 'Additional Aftershocks'
                                          : id ===
                                              'mana_remnants_chance_to_spawn_orb_on_killing_enemy_with_elemental_ailment_%'
                                            ? 'Mana Remnants spawned'
                                            : id ===
                                                'thunderous_leap_%_chance_for_shocked_ground_when_detonating'
                                              ? 'Shocked Ground patches created'
                                              : id ===
                                                  'infusion_remnants_%_chance_to_spawn_lightning_infusion_on_shocking_an_enemy'
                                                ? 'Lightning Remnants spawned'
                                                : id === 'spells_chance_to_hinder_on_hit_%' ||
                                                    id === 'fungal_terrain_hinder_on_hit_%'
                                                  ? 'Hinder applications on Hit'
                                                  : id === 'aggravate_bleeding_on_pin_chance_%'
                                                    ? 'Bleeding Aggravations on Pin'
                                                    : id === 'trigger_on_heavy_stun_%'
                                                      ? 'Skill triggers on Heavy Stun'
                                                      : id === 'trigger_on_hit_vs_frozen_enemy_%'
                                                        ? 'Skill triggers on Hit against Frozen enemy'
                                                        : id ===
                                                            'chance_%_to_gain_abyssal_modifier_for_20_sec_on_cull'
                                                          ? 'Abyssal Modifiers gained'
                                                          : 'Withered applications on Hit';
    const event =
      id === 'inflict_exposure_on_hit_%_chance'
        ? 'eligible Hits'
        : id === 'hinder_chance_%_on_spreading_poioson'
          ? 'Poison spreads'
          : id === 'support_%_chance_to_trigger_deadly_current_on_shock_or_electrocute'
            ? 'Shocking or Electrocution events'
            : id === 'support_%_chance_trigger_flesh_chunks_on_applying_bleed'
              ? 'Bleeding applications'
              : id === 'grounding_shocks_chance_%_to_create_orb_on_shocking_enemy'
                ? 'Shocking or Electrocution events'
                : id === 'gain_archon_elemental_when_you_ignite_enemy_chance_%'
                  ? 'Ignites'
                  : id === 'support_volcanic_eruption_%_chance_to_trigger_vs_ignited_enemies'
                    ? 'Hits against Ignited enemies'
                    : id ===
                        'skill_grants_%_chance_to_summon_azmerian_swarm_on_kill_affected_by_elemental_ailment'
                      ? 'Kills of ailmented enemies'
                      : id ===
                          'skill_grants_%_chance_to_summon_azmerian_swarm_on_hitting_unique_or_rare_enemy_affected_by_elemental_ailment'
                        ? 'Hits on Rare or Unique ailmented enemies'
                        : id ===
                            'sanguine_revelry_%_change_to_create_remnant_on_killing_bleeding_enemy'
                          ? 'Kills of Bleeding enemies'
                          : id === 'slam_aftershock_chance_%'
                            ? 'Supported Slam uses'
                            : id ===
                                'mana_remnants_chance_to_spawn_orb_on_killing_enemy_with_elemental_ailment_%'
                              ? 'Kills of enemies affected by Elemental Ailments'
                              : id === 'thunderous_leap_%_chance_for_shocked_ground_when_detonating'
                                ? 'Thunderous Leap detonations'
                                : id ===
                                    'infusion_remnants_%_chance_to_spawn_lightning_infusion_on_shocking_an_enemy'
                                  ? 'Shocks of previously non-Shocked enemies'
                                  : id === 'spells_chance_to_hinder_on_hit_%' ||
                                      id === 'fungal_terrain_hinder_on_hit_%'
                                    ? 'Eligible Hits'
                                    : id === 'aggravate_bleeding_on_pin_chance_%'
                                      ? 'Pins on Bleeding enemies'
                                      : id === 'trigger_on_heavy_stun_%'
                                        ? 'Heavy Stuns'
                                        : id === 'trigger_on_hit_vs_frozen_enemy_%'
                                          ? 'Hits against Frozen enemies'
                                          : id ===
                                              'chance_%_to_gain_abyssal_modifier_for_20_sec_on_cull'
                                            ? 'Enemies Culled'
                                            : id ===
                                                'base_aggravate_bleeding_on_attack_hit_chance_%'
                                              ? 'Attack Hits against Bleeding enemies'
                                              : 'eligible Hits';
    const isWither = id === 'archon_of_chayula_withered_on_hit_for_4_seconds_%_chance';
    const isAbyssal = id === 'chance_%_to_gain_abyssal_modifier_for_20_sec_on_cull';
    return equation(
      'chance-per-event',
      effect + ' from this skill' + (isWither ? ' (4 second duration)' : ''),
      'Expected applications = eligible events × sourced chance / 100; this is an expectation, not a guaranteed integer count',
      [count('Number of ' + event, 0, 1000000)],
      isWither
        ? ['Expected ' + effect, 'Wither duration (seconds)']
        : isAbyssal
          ? [
              'Expected ' + effect,
              'Abyssal Modifier duration (seconds)',
              'Maximum active modifiers from this source',
            ]
          : ['Expected ' + effect],
      (events) =>
        isWither
          ? [(events * percent) / 100, 4]
          : isAbyssal
            ? [Math.min(1, (events * percent) / 100), 20, 1]
            : [(events * percent) / 100],
    );
  }
  if (id === 'support_frostfire_ignite_effect_+%_final_per_freeze_consumption')
    return equation(
      'more-per-consumption',
      'Ignite magnitude from supported skills per Freeze consumed',
      'Eligible Ignite magnitude × (1 + Freeze consumptions × sourced percent / 100)',
      [amount('Eligible Ignite magnitude'), count('Freeze consumptions', 0, 1000)],
      ['Modified Ignite magnitude'],
      (base, consumed) => [(base * (100 + consumed * percent)) / 100],
    );
  if (id === 'support_incision_bleeding_effect_+%_final_per_incision_consumed_recently_up_to_30%')
    return equation(
      'more-per-incision',
      'Bleeding magnitude from supported skills per Incision consumed Recently',
      'Eligible Bleeding magnitude × (1 + min(Incisions consumed, floor(30 / sourced percent)) × sourced percent / 100)',
      [amount('Eligible Bleeding magnitude'), count('Incisions consumed Recently', 0, 10000)],
      ['Modified Bleeding magnitude'],
      (base, consumed) =>
        percent > 0
          ? [(base * (100 + Math.min(consumed, Math.floor(30 / percent)) * percent)) / 100]
          : [base],
    );
  if (id === 'support_lockdown_distance_based_pin_damage_+%_final')
    return equation(
      'distance-scaled-pin-buildup',
      'Pin buildup from supported skills based on distance to enemy',
      'Buildup × (1 + sourced percent / 100 × clamp((12 m − distance) / 10 m, 0, 1))',
      [amount('Eligible Pin buildup'), amount('Distance to enemy (m)', 0, 1000)],
      ['Modified Pin buildup'],
      (buildup, distance) => [
        buildup * (1 + (percent / 100) * Math.max(0, Math.min(1, (12 - distance) / 10))),
      ],
    );
  if (
    id ===
    'support_stormfire_targets_shocked_by_this_take_%_of_damage_from_ignite_as_lightning_damage'
  )
    return equation(
      'ignite-fire-to-lightning-damage',
      'Additional Lightning damage dealt by supported Ignite on a target Shocked by the supported skill',
      'Eligible Fire damage from the Ignite × sourced percentage / 100',
      [amount('Eligible Fire damage from Ignite')],
      ['Additional Lightning damage'],
      (fire) => [(fire * percent) / 100],
    );
  if (id === 'minion_damage_+%_final_per_different_elemental_ailment_on_target')
    return equation(
      'more-per-ailment-type',
      "Hit damage dealt by this skill's Swarms for distinct Elemental Ailment types on target",
      'Eligible hit damage × (1 + sourced percent × ailment type count / 100)',
      [amount('Eligible hit damage'), count('Distinct Elemental Ailment types on target', 0, 5)],
      ['Modified hit damage'],
      (damage, types) => [(damage * (100 + percent * types)) / 100],
    );
  if (id === 'crushing_earth_stun_buildup_+%_final_per_stage')
    return equation(
      'more-per-stage',
      'Stun buildup dealt by Crushing Earth per Stage',
      'Eligible Stun buildup × (1 + sourced percent × Stages / 100)',
      [amount('Eligible Stun buildup'), count('Crushing Earth Stages', 0, 100)],
      ['Modified Stun buildup'],
      (buildup, stages) => [(buildup * (100 + percent * stages)) / 100],
    );
  if (id === 'earthshatter_damage_+%_final_per_spike')
    return equation(
      'more-per-pillar',
      'Hit damage dealt by this Earthshatter per Earthen Pillar',
      'Eligible hit damage × (1 + sourced percent × Earthen Pillars / 100)',
      [amount('Eligible hit damage'), count('Earthen Pillars contributing to this hit', 0, 100)],
      ['Modified hit damage'],
      (damage, pillars) => [(damage * (100 + percent * pillars)) / 100],
    );
  if (id === 'poisonous_concoction_damage_+%_final_per_active_poison_consumed')
    return equation(
      'more-per-poison-consumed',
      'Hit damage from Poisonous Concoction per Poison consumed from the enemy',
      'Eligible hit damage × (1 + sourced percent × consumed Poison count / 100)',
      [amount('Eligible hit damage'), count('Poisons consumed from the enemy', 0, 10000)],
      ['Modified hit damage'],
      (damage, poisons) => [(damage * (100 + percent * poisons)) / 100],
    );
  if (id === 'runic_fortress_stun_threshold_+%_final_per_10_ward_spent')
    return equation(
      'threshold-per-ward',
      'Your Stun Threshold while the Runic Fortress buff is active',
      'Base Stun Threshold × (1 + floor(Runic Ward spent / 10) × sourced percent / 100)',
      [amount('Base Stun Threshold'), count('Runic Ward spent', 0, 100000)],
      ['Modified Stun Threshold'],
      (base, ward) => [(base * (100 + Math.floor(ward / 10) * percent)) / 100],
    );
  if (
    id ===
    'skill_grants_%_chance_to_summon_azmerian_swarm_on_hitting_unique_or_rare_enemy_affected_by_elemental_ailment'
  )
    return equation(
      'chance-per-eligible-hit',
      'Chance to summon an Azmerian Swarm on Hits against Rare or Unique enemies affected by an Elemental Ailment',
      'Expected summons = eligible Hits × sourced chance / 100',
      [count('Eligible Hits', 0, 1000000)],
      ['Expected Azmerian Swarms summoned'],
      (hits) => [(hits * percent) / 100],
    );
  if (id === 'unique_flame_pillar_fire_damage_equal_to_%_of_remaining_ignite_damage')
    return equation(
      'fire-damage-from-remaining-ignite',
      'Unscalable Fire damage dealt by this Flame Pillar from consumed Ignite',
      'Highest expected remaining Ignite damage × sourced percentage / 100',
      [amount('Highest expected remaining Ignite damage')],
      ['Unscalable Fire damage'],
      (ignite) => [(ignite * percent) / 100],
    );
  if (id === 'consume_freeze_on_hit_to_inflict_corrupted_blood_%_damage_dealt')
    return equation(
      'corrupted-blood-from-hit',
      'Corrupted Blood damage applied by supported skills when consuming Freeze',
      'Eligible hit damage × sourced percentage / 100',
      [amount('Eligible hit damage')],
      ['Corrupted Blood magnitude'],
      (damage) => [(damage * percent) / 100],
    );
  if (id === 'consume_maim_on_hit_to_break_%_armour')
    return equation(
      'armour-break-from-maim',
      'Armour broken when supported skills consume Maim on Hit',
      'Current target Armour × sourced percentage / 100',
      [amount('Target Armour', 0)],
      ['Armour broken'],
      (armour) => [(armour * percent) / 100],
    );
  if (id === 'chilled_ground_applies_%_freeze_multiplier_taken')
    return more(
      'Freeze buildup from hits against enemies in Chilled Ground created by supported skills',
      -percent,
      'Freeze buildup',
    );
  if (id === 'faster_poison_%_per_current_rage')
    return equation(
      'poison-damage-rate',
      'Poison damage dealt by supported skills based on current Rage',
      'Poison duration ÷ (1 + sourced faster-damage percent × Rage / 100)',
      [amount('Base Poison duration (seconds)'), count('Current Rage', 0, 10000)],
      ['Modified Poison duration (seconds)'],
      (duration, rage) => [duration / (1 + (percent * rage) / 100)],
    );
  if (id === 'freeze_applies_%_physical_damage_taken_as_armour_break')
    return equation(
      'armour-break-from-frozen-hit',
      'Armour broken by supported skill Physical damage against a Frozen target',
      'Eligible Physical damage dealt × sourced percentage / 100',
      [amount('Eligible Physical damage dealt')],
      ['Armour broken'],
      (damage) => [(damage * percent) / 100],
    );
  if (id === 'support_break_%_armour_on_freeze_or_electrocute')
    return equation(
      'armour-break-on-elemental-ailment',
      'Armour broken by supported skills on Freezing or Electrocuting a target',
      'Target Armour × sourced percentage / 100 when Freeze or Electrocute is applied',
      [amount('Target Armour', 0)],
      ['Armour broken'],
      (armour) => [(armour * percent) / 100],
    );
  if (
    id === 'armour_break_physical_damage_%_dealt_as_armour_break_vs_parried_enemies' ||
    id === 'crushed_target_%_physical_damage_taken_as_armour_break'
  )
    return equation(
      'armour-break-from-physical-hit',
      'Armour broken by Physical damage from supported skills against the stated debuffed target',
      'Eligible Physical damage dealt × sourced percentage / 100',
      [amount('Eligible Physical damage dealt')],
      ['Armour broken'],
      (damage) => [(damage * percent) / 100],
    );
  if (id === 'chaos_damage_%_dealt_as_armour_break')
    return equation(
      'armour-break-from-chaos-hit',
      'Armour broken by Chaos damage dealt by supported skills',
      'Eligible Chaos damage dealt × sourced percentage / 100',
      [amount('Eligible Chaos damage dealt')],
      ['Armour broken'],
      (damage) => [(damage * percent) / 100],
    );
  if (
    id === 'apply_X_armour_break_to_targets_when_applying_parry_with_supported_skills' ||
    id === 'final_strike_apply_X_armour_break_on_hit' ||
    id === 'pinned_enemies_take_X_armour_break_when_hit' ||
    id === 'support_sand_disk_break_X_armour_on_hit'
  ) {
    const trigger = id.includes('parry')
      ? 'Parries applied'
      : id.includes('final_strike')
        ? 'Final Strike Hits'
        : id.includes('pinned')
          ? 'Hits against Pinned enemies'
          : 'Hits from Sand Disks';
    return equation(
      'flat-armour-break-on-event',
      'Armour broken by this skill on ' + trigger,
      'Eligible events × sourced Armour Break per event',
      [count(trigger, 0, 1000000)],
      ['Armour broken'],
      (events) => [events * percent],
    );
  }
  if (id === 'support_demolisher_physical_damage_taken_+%_on_fully_armour_breaking_up_to_20%')
    return equation(
      'physical-damage-taken-per-armour-break',
      'Physical damage taken after Fully Breaking Armour with supported skills',
      'Current increase + number of Fully Broken Armour applications × sourced percent, capped at 20%',
      [
        amount('Current increased Physical damage taken (%)', 0, 20),
        count('Fully Broken Armour applications', 0, 100000),
      ],
      ['Modified increased Physical damage taken (%)'],
      (current, breaks) => [Math.min(20, current + percent * breaks)],
    );
  if (id === 'on_kill_effect_occur_twice_chance_%_vs_bleeding_enemies') {
    if (percent < 0 || percent > 100) return;
    return equation(
      'expected-on-kill-procs',
      'Expected On-Kill effect occurrences from Supported Skill kills of Bleeding enemies',
      'Kills × (1 + sourced chance / 100)',
      [count('Bleeding enemies killed', 0, 1000000)],
      ['Expected On-Kill effect occurrences'],
      (kills) => [kills * (1 + percent / 100)],
    );
  }
  if (id === 'chance_to_trigger_fiery_death_on_ignited_enemy_death_%') {
    if (percent < 0 || percent > 100) return;
    return equation(
      'chance-per-eligible-death',
      'Expected explosions when enemies Ignited by supported skills die',
      'Eligible deaths × sourced explosion chance / 100',
      [count('Deaths of enemies Ignited by supported skills', 0, 1000000)],
      ['Expected explosions'],
      (deaths) => [(deaths * percent) / 100],
    );
  }
  if (
    id === 'support_slam_chance_for_one_additional_aftershock_%' ||
    id === 'support_slam_chance_for_two_additional_aftershocks_%' ||
    id === 'support_slam_chance_for_three_additional_aftershocks_%'
  ) {
    if (percent < 0 || percent > 100) return;
    const extra =
      id === 'support_slam_chance_for_one_additional_aftershock_%'
        ? 1
        : id === 'support_slam_chance_for_two_additional_aftershocks_%'
          ? 2
          : 3;
    return equation(
      'expected-additional-aftershocks',
      'Expected additional Aftershocks from supported Slam uses',
      'Slam uses × sourced chance / 100 × sourced additional Aftershock count',
      [count('Supported Slam uses', 0, 1000000)],
      ['Expected additional Aftershocks'],
      (uses) => [((uses * percent) / 100) * extra],
    );
  }
  if (id === 'bleeding_monsters_movement_velocity_+%')
    return increased(
      'Movement speed of enemies Bleeding from supported skills',
      percent,
      'movement speed',
    );
  if (id === 'spearfield_maim_slows_an_additional_%')
    return equation(
      'additional-maim-slow',
      'Additional movement slow from Maim inflicted by this skill',
      'Existing Maim slow + sourced additional percentage points',
      [amount('Existing Maim slow (%)', 0, 100)],
      ['Total Maim slow (%)'],
      (slow) => [Math.min(100, slow + percent)],
    );
  if (id === 'support_ignite_proliferation_radius')
    return equation(
      'ignite-proliferation-range',
      'Ignite proliferation from supported skills to enemies that stay nearby',
      'Eligible nearby enemies within sourced radius that remain in range for the sourced minimum duration',
      [count('Eligible nearby enemies staying in range', 0, 100000)],
      [
        'Potential Ignite spread targets',
        'Proliferation radius (m)',
        'Required time in range (seconds)',
      ],
      (enemies) => [enemies, percent / 10, 0.5],
    );
  if (id === 'base_freezing_enemy_chills_enemies_in_radius')
    return equation(
      'chill-nearby-enemies-on-freeze',
      'Enemies Chilled when this skill Freezes an enemy',
      'Eligible enemies in radius are Chilled; sourced radius is in decimetres',
      [count('Eligible nearby enemies within radius', 0, 100000)],
      ['Enemies Chilled', 'Chill radius (m)'],
      (enemies) => [enemies, percent / 10],
    );
  if (id === 'support_frozen_fragments_create_ice_fragment_every_X_life_lost')
    return equation(
      'ice-fragments-from-life-lost',
      'Ice Fragments triggered by Life lost from Ice Crystals created by supported skills',
      'floor(total sourced Crystal Life lost ÷ sourced Life-loss interval)',
      [amount('Total Life lost by eligible Ice Crystals')],
      ['Ice Fragments triggered'],
      (lifeLost) => (percent > 0 ? [Math.floor(lifeLost / percent)] : undefined),
    );
  if (id === 'arohongui_blood_moon_bleed_chance_%_per_stage')
    return equation(
      'bleed-chance-per-stage',
      'Chance for Arohongui Blood Moon to inflict Bleeding per Stage',
      'min(100%, base Bleeding chance + sourced chance per Stage × current Stages)',
      [
        amount('Base Bleeding chance (%)', 0, 100),
        count('Current Arohongui Blood Moon Stages', 0, 100000),
      ],
      ['Bleeding chance (%)'],
      (base, stages) => [Math.min(100, base + percent * stages)],
    );
  if (id === 'aftershock_radius_+_per_previous_aftershock')
    return equation(
      'aftershock-radius-per-prior',
      "Radius of this skill's successive Aftershocks",
      'Base radius + min(previous Aftershock count × sourced radius increment, 3 m cap)',
      [
        amount('Base Aftershock radius (m)', 0),
        count('Previous Aftershocks from this skill', 0, 100000),
      ],
      ['Current Aftershock radius (m)'],
      (base, previous) => [base + Math.min((previous * percent) / 10, 3)],
    );
  if (
    id === 'anvil_area_of_effect_+%_final_per_1_unit_of_knockback' ||
    id === 'tempest_bell_area_of_effect_+%_final_per_1_unit_of_knockback'
  )
    return equation(
      'area-per-knockback',
      id === 'anvil_area_of_effect_+%_final_per_1_unit_of_knockback'
        ? 'Area of Effect of the Anvil shockwave based on triggering Hit knockback'
        : 'Area of Effect of the Tempest Bell shockwave based on triggering Hit knockback',
      'Base Area of Effect × (1 + sourced more percent × knockback distance / 0.1 m / 100)',
      [
        amount('Base Area of Effect'),
        amount('Knockback distance the triggering Hit would cause (m)', 0),
      ],
      ['Modified Area of Effect'],
      (area, knockback) => [area * (1 + (percent * knockback) / 10)],
    );
  if (id === 'number_of_dual_cascade_aftershocks')
    return equation(
      'dual-cascade-aftershock-count',
      'Aftershocks caused by each supported Slam use',
      'Initial Aftershock + sourced additional Aftershocks per use',
      [count('Supported Slam uses', 0, 1000000)],
      ['Total Aftershocks'],
      (uses) => [uses * (1 + 3 * percent)],
    );
  if (
    id === 'support_chilly_blades_chilled_ground_radius' ||
    id === 'minion_cathas_brilliance_blind_aura_radius'
  ) {
    const kind =
      id === 'support_chilly_blades_chilled_ground_radius' ? 'Chilled Ground' : 'Blind Aura';
    return equation(
      'effect-radius-target-count',
      'Enemies affected by the ' + kind + ' created by this source',
      'All eligible enemies within the sourced radius (stored in decimetres)',
      [count('Eligible enemies within radius', 0, 100000)],
      ['Enemies affected', 'Radius (m)'],
      (enemies) => [enemies, percent / 10],
    );
  }
  if (id === 'support_impact_shockwave_base_non_slam_aftershock_on_heavy_stun_radius')
    return equation(
      'impact-shockwave-count',
      'Non-Slam Aftershocks caused by supported skills when they Heavy Stun',
      'Each eligible Heavy Stun causes one Aftershock affecting enemies in the sourced radius',
      [count('Heavy Stuns caused by supported skills', 0, 1000000)],
      ['Impact Aftershocks', 'Radius (m)'],
      (stuns) => [stuns, percent / 10],
    );
  if (id === 'cast_when_stunned_gain_X_centienergy_when_stunned')
    return equation(
      'energy-from-stun',
      'Centienergy gained by this Meta skill when you are Stunned',
      'Stun events × sourced Centienergy per Stun',
      [count('Times you are Stunned', 0, 1000000)],
      ['Centienergy gained'],
      (stuns) => [stuns * percent],
    );
  if (id === 'warcry_grant_break_X_armour_on_hit')
    return equation(
      'empowered-attack-armour-break',
      'Armour broken by Empowered Attacks granted by this Warcry',
      'Empowered Attack Hits × sourced Armour Break per Hit',
      [count('Empowered Attack Hits', 0, 1000000)],
      ['Armour broken'],
      (hits) => [hits * percent],
    );
  if (id === 'base_bleed_chance_is_poison_chance_instead')
    return equation(
      'substitute-poison-chance-for-bleed',
      'Bleeding chance of supported skills using their base Poison chance',
      'Use the supported skill base Poison chance as its base Bleeding chance',
      [amount('Supported skill base Poison chance (%)', 0, 100)],
      ['Base Bleeding chance (%)'],
      (chance) => [chance],
    );
  if (id === 'base_poison_chance_is_bleed_chance_instead')
    return equation(
      'substitute-bleed-chance-for-poison',
      'Poison chance of supported skills using their base Bleeding chance',
      'Use the supported skill base Bleeding chance as its base Poison chance',
      [amount('Supported skill base Bleeding chance (%)', 0, 100)],
      ['Base Poison chance (%)'],
      (chance) => [chance],
    );
  if (id === 'base_lightning_damage_can_electrocute' && percent === 1)
    return equation(
      'electrocution-buildup-from-lightning-hit',
      'Electrocution buildup from Lightning damage dealt by this skill',
      'Eligible Lightning hit damage ÷ target Electrocution Threshold × 100',
      [amount('Eligible Lightning hit damage'), amount('Target Electrocution Threshold', 0.000001)],
      ['Electrocution buildup (% of threshold)'],
      (damage, threshold) => [(damage / threshold) * 100],
    );
  if (id === 'active_skill_never_freeze_shock_ignite' && percent === 1)
    return equation(
      'prevent-elemental-ailments',
      'Freeze, Shock and Ignite applications prevented by this skill',
      'Each eligible Hit prevents one attempted application of each listed Elemental Ailment',
      [count('Hits that would otherwise attempt these ailments', 0, 1000000)],
      [
        'Freeze applications prevented',
        'Shock applications prevented',
        'Ignite applications prevented',
      ],
      (hits) => [hits, hits, hits],
    );
  if (id === 'use_owners_culling_threshold_instead_of_your_own')
    return equation(
      'owner-culling-threshold',
      'Cull threshold used by this Minion',
      'The Minion uses the owner’s sourced Culling Strike threshold',
      [amount('Owner Culling Strike threshold (%)', 0, 100)],
      ['Minion Culling Strike threshold (%)'],
      (threshold) => [threshold],
    );
  if (id === 'haemocrystals_X_additional_crystals_on_consuming_aggravated_bleed')
    return equation(
      'extra-haemocrystals-on-aggravated-bleed',
      'Additional Haemocrystals fired when supported skills consume Aggravated Bleeding',
      'Eligible consumptions × sourced additional projectile count',
      [count('Aggravated Bleeding consumptions', 0, 100000)],
      ['Additional Haemocrystals fired'],
      (events) => [events * percent],
    );
  if (id === 'ice_crystal_explosion_impales_X_times_on_hit')
    return equation(
      'ice-crystal-cold-impales',
      'Cold Impales inflicted by Ice Crystals created by supported skills',
      'Eligible Ice Crystal Hits × sourced Impales per Hit',
      [count('Eligible Ice Crystal Hits', 0, 1000000)],
      ['Cold Impales inflicted'],
      (hits) => [hits * percent],
    );
  if (id === 'consume_all_freeze_on_ignite')
    return equation(
      'consume-freeze-on-ignite',
      'Freeze consumptions removed when supported skills Ignite enemies',
      'Ignited targets × remaining Freeze consumptions per target',
      [
        count('Targets Ignited by supported skills', 0, 100000),
        count('Remaining Freeze consumptions per target', 0, 100000),
      ],
      ['Freeze consumptions removed'],
      (targets, remaining) => [targets * remaining],
    );
  if (id === 'whirling_slash_knockback_distance_+%_final_per_stage')
    return equation(
      'knockback-more-per-stage',
      'Knockback distance of Whirling Slash per Stage',
      'Base knockback distance × (1 + sourced percent × Stages / 100)',
      [amount('Base knockback distance'), count('Stages', 0, 100000)],
      ['Modified knockback distance'],
      (distance, stages) => [(distance * (100 + percent * stages)) / 100],
    );
  if (id === 'wind_dancer_knockback_+%_final_per_stage')
    return equation(
      'knockback-more-per-stage-lost',
      'Knockback distance from this skill per Wind Dancer Stage lost',
      'Base knockback distance × (1 + sourced percent × Stages lost / 100)',
      [amount('Base knockback distance'), count('Wind Dancer Stages lost', 0, 100000)],
      ['Modified knockback distance'],
      (distance, stages) => [(distance * (100 + percent * stages)) / 100],
    );
  if (id === 'extract_up_to_X_additional_impale_stacks_on_hit')
    return equation(
      'additional-impales-extracted',
      'Additional Impale stacks extracted by this skill on Hit',
      'Eligible Hits × sourced additional Impales per Hit',
      [count('Eligible Hits', 0, 1000000)],
      ['Additional Impales extracted'],
      (hits) => [hits * percent],
    );
  if (id === 'frost_darts_explode_creates_X_mortars')
    return equation(
      'ice-chunks-per-explosion',
      'Ice Chunks created by Frost Darts explosions',
      'Explosion count × sourced Ice Chunks per explosion',
      [count('Frost Darts explosions', 0, 1000000)],
      ['Ice Chunks created'],
      (explosions) => [explosions * percent],
    );
  if (id === 'support_frozen_fragments_create_ice_fragment_every_X_life_lost')
    return equation(
      'ice-fragment-per-life-lost',
      'Ice Fragments triggered as supported Ice Crystals lose Life',
      'floor(total Crystal Life lost / sourced Life-loss interval)',
      [amount('Total Ice Crystal Life lost', 0)],
      ['Ice Fragments triggered'],
      (lost) => [Math.floor(lost / percent)],
    );
  if (id === 'support_apply_daze_on_armour_break')
    return equation(
      'daze-on-armour-break',
      'Daze applications when supported skills Fully Break Armour',
      'One Daze per Fully Broken Armour application',
      [count('Fully Broken Armour applications', 0, 1000000)],
      ['Daze applications'],
      (breaks) => [breaks * percent],
    );
  if (id === 'support_apply_daze_on_warcry')
    return equation(
      'daze-on-warcry',
      'Enemies Dazed by this supported Warcry',
      'One Daze per enemy affected by the Warcry',
      [count('Enemies affected by Warcry', 0, 1000000)],
      ['Daze applications'],
      (enemies) => [enemies * percent],
    );
  if (id === 'tempest_bell_physical_damage_%_as_elemental_per_ailment')
    return equation(
      'extra-elemental-damage-per-ailment',
      'Extra damage gained by this Bell for each matching Elemental Ailment type',
      'Physical damage subtotal × sourced percentage / 100 × distinct matching Elemental Ailment types',
      [
        amount('Eligible Physical damage subtotal'),
        count('Distinct matching Elemental Ailment types', 0, 5),
      ],
      ['Total extra damage'],
      (physical, types) => [((physical * percent) / 100) * types],
    );
  if (id === 'inflict_exposure_for_x_ms_on_ignite' || id === 'inflict_exposure_for_x_ms_on_shock')
    return equation(
      'exposure-duration',
      id === 'inflict_exposure_for_x_ms_on_ignite'
        ? 'Exposure duration applied by supported skills when they Ignite a target'
        : 'Exposure duration applied by supported skills when they Shock a target',
      'max(0, sourced Exposure duration in milliseconds ÷ 1000 − time since last application)',
      [amount('Seconds since last application', 0, 3600)],
      ['Exposure duration remaining (seconds)'],
      (elapsed) => [Math.max(0, percent / 1000 - elapsed)],
    );
  if (id === 'support_apply_exposure_for_X_ms_on_freeze')
    return equation(
      'exposure-duration',
      'Exposure duration applied by supported skills when they Freeze a target',
      'max(0, sourced Exposure duration in milliseconds ÷ 1000 − time since last application)',
      [amount('Seconds since last application', 0, 3600)],
      ['Exposure duration remaining (seconds)'],
      (elapsed) => [Math.max(0, percent / 1000 - elapsed)],
    );
  if (id === 'support_tempered_valour_banner_applies_%_elemental_exposure_per_1000_armour')
    return equation(
      'exposure-per-armour',
      'Elemental Exposure applied by supported Banners based on your Armour',
      'min(player Armour / 1000 × sourced Exposure percent, 50% maximum)',
      [amount('Player Armour', 0)],
      ['Elemental Exposure magnitude (%)'],
      (armour) => [Math.min(50, (armour / 1000) * percent)],
    );
  if (id === 'active_skill_all_elemental_exposure_compounding_magnitude_cap')
    return equation(
      'exposure-cap-increase',
      'Maximum Elemental Exposure applied by this skill',
      'Existing maximum Elemental Exposure + sourced maximum increase',
      [amount('Existing maximum Elemental Exposure (%)', 0)],
      ['Modified maximum Elemental Exposure (%)'],
      (cap) => [cap + percent],
    );
  if (id === 'active_skill_life_gained_on_cull')
    return equation(
      'life-gained-on-cull',
      'Life gained when this skill Culls an enemy',
      'Life gained per Culling Strike × sourced Life gain',
      [count('Enemies Culled by this skill', 0, 1000000)],
      ['Life gained'],
      (culls) => [culls * percent],
    );
  if (id === 'lightning_conduit_x_additional_strikes_if_consumed_a_shock')
    return equation(
      'conditional-additional-bolts',
      'Additional Lightning Conduit bolts when a Shocked enemy is in the target area',
      'Return sourced additional bolt count when the Shocked-enemy condition is met; otherwise zero',
      [count('Shocked enemies in target area', 0, 1000000)],
      ['Additional bolts'],
      (shocked) => (shocked > 0 ? [percent] : [0]),
    );
  if (
    id === 'frost_bomb_exposure_does_not_apply_to_enemies_of_level_higher_than_X' ||
    id === 'thunderstorm_wet_debuff_cannot_apply_to_targets_above_level'
  )
    return equation(
      'enemy-level-gate',
      id === 'frost_bomb_exposure_does_not_apply_to_enemies_of_level_higher_than_X'
        ? 'Frost Bomb Exposure eligibility by enemy level'
        : 'Thunderstorm Drench eligibility by enemy level',
      'Effect is eligible only when enemy level ≤ sourced maximum level',
      [count('Enemy level', 1, 10000)],
      ['Effect eligible (0 or 1)'],
      (level) => [level <= percent ? 1 : 0],
    );
  if (id === 'consume_parry_debuff_on_hit_to_gain_X_frenzy_charges')
    return equation(
      'frenzy-charges-from-parry',
      'Frenzy Charges gained by consuming Parried with this skill',
      'Parried consumptions × sourced Frenzy Charges per consumption',
      [count('Parried consumptions', 0, 100000)],
      ['Frenzy Charges gained'],
      (consumed) => [consumed * percent],
    );
  if (id === 'skill_attrition_culling_strike_at_x_or_more_stacks')
    return equation(
      'culling-presence-time-gate',
      'Culling Strike eligibility against Rare or Unique enemies from Attrition',
      'Culling is active once cumulative time in your Presence reaches the sourced seconds threshold',
      [amount('Cumulative time enemy has been in your Presence (seconds)', 0)],
      ['Culling Strike eligible (0 or 1)'],
      (seconds) => [seconds >= Math.max(0, percent) ? 1 : 0],
    );
  if (id === 'skill_maximum_culling_dashes')
    return equation(
      'cullable-target-capacity',
      'Additional Cullable targets this skill can dash to and strike',
      'max(0, sourced additional target capacity − eligible targets already dashed to)',
      [count('Eligible targets already dashed to', 0, 1000000)],
      ['Additional Cullable targets remaining'],
      (already) => [Math.max(0, percent - already)],
    );
  if (id === 'frost_wall_maximum_life')
    return equation(
      'created-entity-life-pool',
      'Maximum Life pool of entities created by this skill',
      'Created entity count × sourced maximum Life per entity',
      [count('Ice Crystals or Pillars created', 0, 100000)],
      ['Combined maximum entity Life'],
      (entities) => [entities * percent],
    );
  const limitLabel: Readonly<Record<string, string>> = {
    base_maximum_number_of_frost_bombs: 'Frost Bombs',
    base_number_of_frozen_locus_allowed: 'Ice Crystals',
    base_number_of_runic_aftershocks_allowed: 'active Runic Aftershocks',
    spike_slam_max_spikes: 'Earthen Pillars',
    crushing_earth_max_stages: 'Crushing Earth Stages',
    number_of_additional_poison_stacks: 'additional Poison stacks',
    flame_pillar_support_maximum_pillars_per_skill_use: 'Flame Pillars per skill use',
  };
  const limit = limitLabel[id];
  if (limit) {
    const isAdditional = id === 'number_of_additional_poison_stacks';
    return equation(
      'stack-limit-capacity',
      'Remaining capacity for ' + limit + ' from this source',
      isAdditional
        ? 'Base stack limit + sourced additional Poison stack capacity − current stacks'
        : 'Sourced maximum count − current count, floored at zero',
      isAdditional
        ? [count('Base Poison stack limit', 0, 100000), count('Current Poison stacks', 0, 100000)]
        : [count('Current ' + limit, 0, 100000)],
      ['Remaining ' + limit],
      isAdditional
        ? (base, current) => [Math.max(0, base + percent - current)]
        : (current) => [Math.max(0, percent - current)],
    );
  }
  if (id === 'herald_of_agony_poison_spread_on_kill_radius_base_magnitude_to_grant')
    return equation(
      'poison-spread-capacity',
      'Poison spreads when this skill kills an enemy',
      'Each Poison stack on the killed enemy spreads to one eligible nearby enemy within sourced radius',
      [
        count('Poison stacks on the killed enemy', 0, 100000),
        count('Eligible nearby enemies within radius', 0, 100000),
      ],
      ['Poison spread applications', 'Spread radius (m)'],
      (poisons, enemies) => [Math.min(poisons, enemies), percent / 10],
    );
  if (
    id === 'active_skill_generates_mp_%_glory_per_heavy_stun' ||
    id === 'active_skill_generates_mp_%_glory_per_ignite'
  ) {
    const event =
      id === 'active_skill_generates_mp_%_glory_per_heavy_stun' ? 'Heavy Stun' : 'Ignite';
    return equation(
      'glory-from-monster-power',
      'Glory generated by this skill on ' + event,
      'Target Monster Power × sourced percentage / 100',
      [amount('Target Monster Power', 0)],
      ['Glory generated'],
      (power) => [(power * percent) / 100],
    );
  }
  if (
    id === 'active_skill_hundred_times_generates_glory_per_ignite' ||
    id === 'active_skill_hundred_times_generates_glory_per_shock'
  ) {
    const event =
      id === 'active_skill_hundred_times_generates_glory_per_ignite' ? 'Ignites' : 'Shocks';
    return equation(
      'glory-per-ailment',
      'Glory generated by this skill per ' + event.slice(0, -1),
      'Sourced hundredths of Glory per event × eligible event count / 100',
      [count('Number of eligible ' + event, 0, 1000000)],
      ['Glory generated'],
      (events) => [(events * percent) / 100],
    );
  }
  if (id === 'inflict_impale_X_times_on_hit')
    return equation(
      'impales-per-hit',
      'Impales inflicted by this skill on eligible Hits',
      'Eligible Hits × sourced Impale count per Hit',
      [count('Eligible Hits', 0, 1000000)],
      ['Impales inflicted'],
      (hits) => [hits * percent],
    );
  if (id === 'inflict_X_impales_on_hit_per_monster_power')
    return equation(
      'impales-per-monster-power',
      'Impales inflicted by this skill based on target Monster Power',
      'Eligible Hits × target Monster Power × sourced Impales per Power',
      [count('Eligible Hits', 0, 1000000), amount('Target Monster Power', 0)],
      ['Impales inflicted'],
      (hits, power) => [hits * power * percent],
    );
  if (
    id === 'cast_on_freeze_gain_X_centienergy_per_monster_power_on_freeze' ||
    id === 'cast_on_ignite_gain_X_centienergy_per_monster_power_on_ignite' ||
    id === 'cast_on_shock_gain_X_centienergy_per_monster_power_on_shock' ||
    id === 'elemental_invocation_gain_X_centienergy_per_monster_power_on_freeze' ||
    id === 'elemental_invocation_gain_X_centienergy_per_monster_power_on_ignite' ||
    id === 'elemental_invocation_gain_X_centienergy_per_monster_power_on_shock'
  ) {
    const centiEnergy = percent / 100;
    const isIgnite = id.includes('ignite');
    return equation(
      'energy-per-ailment-power',
      'Energy gained from this skill for each Power of an enemy you ' +
        (isIgnite ? 'Ignite' : id.includes('freeze') ? 'Freeze' : 'Shock'),
      isIgnite
        ? 'Eligible events × Monster Power × sourced Energy per Power × (Ignite damage / enemy Ailment Threshold)'
        : 'Eligible events × Monster Power × sourced centiEnergy / 100',
      isIgnite
        ? [
            count('Eligible enemies Ignited', 0, 1000000),
            amount('Target Monster Power', 0),
            amount('Ignite damage as percent of enemy Ailment Threshold', 0, 100),
          ]
        : [count('Eligible ailment applications', 0, 1000000), amount('Target Monster Power', 0)],
      ['Energy gained'],
      isIgnite
        ? (events, power, thresholdPercent) => [
            (events * power * centiEnergy * thresholdPercent) / 100,
          ]
        : (events, power) => [events * power * centiEnergy],
    );
  }
  if (
    id === 'cast_on_melee_stun_gain_X_centienergy_per_monster_power_on_heavy_stun' ||
    id === 'cast_on_melee_stun_gain_X_centienergy_per_monster_power_on_stun'
  )
    return equation(
      'energy-per-stun-power',
      'Energy gained from Melee Stuns based on enemy Monster Power',
      'Eligible Stuns × enemy Monster Power × sourced Energy per Power',
      [count('Eligible Melee Stuns', 0, 1000000), amount('Target Monster Power', 0)],
      ['Energy gained'],
      (stuns, power) => [stuns * power * percent],
    );
  if (
    id ===
    'viper_strike_on_first_hit_from_stealth_empower_the_next_X_melee_attacks_to_trigger_poison_nova'
  )
    return equation(
      'empowered-attack-count',
      'Melee Attacks empowered by Viper Strike from Stealth',
      'max(0, sourced empowered attack count − empowered Melee Attacks already used)',
      [count('Empowered Melee Attacks already used', 0, 100000)],
      ['Empowered Melee Attacks remaining'],
      (used) => [Math.max(0, percent - used)],
    );
  if (id === 'herald_of_blood_bleeding_effect_granted_+%')
    return increased(
      'Magnitude of Bleeding you inflict while the Herald of Blood buff is active',
      percent,
      'Bleeding magnitude',
    );
  if (
    id === 'crushing_earth_damage_+%_final_per_stage' ||
    id === 'crushing_fear_damage_+%_final_per_power_of_culled_enemy' ||
    id === 'damage_+%_final_per_sacrificial_flame_stack' ||
    id ===
      'curse_repulsion_shockwave_hit_damage_stun_multiplier_+%_final_per_fragility_on_special_object'
  ) {
    const countName =
      id === 'crushing_earth_damage_+%_final_per_stage'
        ? 'Crushing Earth Stages'
        : id === 'crushing_fear_damage_+%_final_per_power_of_culled_enemy'
          ? 'Power of the killed target'
          : id === 'damage_+%_final_per_sacrificial_flame_stack'
            ? 'Sacrificial Flame stacks'
            : 'Fragility stacks on the target';
    const metric =
      id ===
      'curse_repulsion_shockwave_hit_damage_stun_multiplier_+%_final_per_fragility_on_special_object'
        ? 'Stun Buildup'
        : 'damage';
    return equation(
      'more-per-count',
      metric + ' from this skill for each ' + countName,
      'Eligible subtotal × (1 + sourced percent × count / 100)',
      [amount('Eligible ' + metric + ' subtotal'), count(countName, 0, 100000)],
      ['Modified ' + metric],
      (base, n) => [(base * (100 + percent * n)) / 100],
    );
  }
  if (
    id === 'crushing_earth_area_of_effect_+%_final_per_stage' ||
    id === 'crushing_fear_area_of_effect_+%_final_per_power_of_culled_enemy'
  ) {
    const countName =
      id === 'crushing_earth_area_of_effect_+%_final_per_stage'
        ? 'Crushing Earth Stages'
        : 'Power of the killed target';
    return equation(
      'more-area-per-count',
      'Area of Effect from this skill per ' + countName,
      'Eligible area × (1 + sourced percent × count / 100)',
      [amount('Eligible Area of Effect'), count(countName, 0, 100000)],
      ['Modified Area of Effect'],
      (area, n) => [(area * (100 + percent * n)) / 100],
    );
  }
  if (id === 'damage_+%_final_per_5%_heavy_stun_threshold_buildup')
    return equation(
      'more-per-heavy-stun-buildup',
      'Damage from this skill per 5% Heavy Stun buildup on you',
      'Eligible damage × (1 + sourced percent × floor(Heavy Stun buildup / 5) / 100)',
      [amount('Eligible damage'), amount('Heavy Stun buildup on you (%)', 0, 100)],
      ['Modified damage'],
      (damage, buildup) => [(damage * (100 + percent * Math.floor(buildup / 5))) / 100],
    );
  if (id === 'blade_vortex_damage_+%_final_per_additional_impale_extracted')
    return equation(
      'more-per-extracted-impale',
      'Damage dealt by Blade Vortex blades per additional Impale extracted to create them',
      'Eligible blade damage × (1 + sourced percent × additional extracted Impales / 100)',
      [amount('Eligible blade damage'), count('Additional Impales extracted', 0, 100000)],
      ['Modified blade damage'],
      (damage, impales) => [(damage * (100 + percent * impales)) / 100],
    );
  if (id === 'flame_link_added_fire_attack_damage_from_life_%')
    return equation(
      'added-attack-fire-from-life',
      'Added Fire Attack damage granted to the linked target from your maximum Life',
      'Your maximum Life × sourced percentage / 100',
      [amount('Your maximum Life')],
      ['Added Fire Attack damage'],
      (life) => [(life * percent) / 100],
    );
  if (id === 'knockback_distance_+%_final_vs_unique_enemies')
    return more(
      'Knockback distance caused by this skill against Unique enemies',
      percent,
      'knockback distance',
    );
  if (id === 'active_skill_knockback_distance_+%_final')
    return more('Knockback distance caused by this skill', percent, 'knockback distance');
  if (id === 'active_skill_consume_enemy_fully_broken_armour_to_gain_hit_damage_stun_multiplier_+%')
    return more(
      'Stun buildup from this skill after consuming Fully Broken Armour',
      percent,
      'Stun buildup',
    );
  if (id === 'locust_dash_self_hit_stun_multiplier_+%_final')
    return more('Stun buildup applied to you by damage from this skill', percent, 'Stun buildup');
  if (id === 'slam_aftershocks_+_if_sprinted_recently')
    return equation(
      'aftershock-count-if-sprinted',
      'Additional Aftershocks caused by this skill after you Sprinted Recently',
      'Sourced additional Aftershock count × whether the Sprint condition is met',
      [count('Sprinted Recently (0 = no, 1 = yes)', 0, 1)],
      ['Additional Aftershocks'],
      (sprinted) => [percent * sprinted],
    );
  if (id === 'passions_rebuke_extra_flickers_per_sacrificial_flame_stack')
    return equation(
      'flickers-per-flame-stack',
      "Additional Teleports and Strikes from Passion's Rebuke per Sacrificial Flame",
      'Base sourced flicker count + Sacrificial Flame stacks × sourced additional flickers per stack',
      [count('Sacrificial Flame stacks', 0, 100000)],
      ['Teleport and Strike count'],
      (stacks) => [2 + stacks * percent],
    );
  if (id === 'shattering_spite_area_+%_per_lance_with_at_least_5_lances')
    return equation(
      'increased-area-per-lance',
      'Area of Effect when at least five Bloodstone Lances are present',
      'Base Area of Effect × (1 + sourced percent × Lance count / 100); requires at least five Lances',
      [amount('Base Area of Effect'), count('Bloodstone Lances', 5, 100000)],
      ['Modified Area of Effect'],
      (area, lances) => [(area * (100 + percent * lances)) / 100],
    );
  if (id === 'shattering_spite_life_leech_%_with_10_lances')
    return equation(
      'life-leech-from-explosion',
      'Life Leeched from Shattering Spite explosions with at least ten Lances',
      'Eligible Physical Attack damage × sourced leech percentage / 100',
      [amount('Eligible Physical Attack damage'), count('Bloodstone Lances', 10, 100000)],
      ['Life Leeched'],
      (damage) => [(damage * percent) / 100],
    );
  if (id === 'lightning_conduit_damage_+%_final_per_5%_increased_damage_taken_from_shock')
    return equation(
      'lightning-conduit-more-per-shock-effect',
      'Hit damage from Lightning Conduit per 5% Shock Effect on the enemy',
      'Eligible hit damage × (1 + sourced percent × floor(Shock Effect / 5) / 100)',
      [amount('Eligible Lightning Conduit hit damage'), amount('Shock Effect on enemy (%)', 0)],
      ['Modified hit damage'],
      (damage, shockEffect) => [(damage * (100 + percent * Math.floor(shockEffect / 5))) / 100],
    );
  if (id === 'poisonous_concoction_area_of_effect_+%_final_per_active_poison_consumed')
    return equation(
      'more-area-per-poison-consumed',
      'Area of Effect of Poisonous Concoction per Poison consumed from enemy',
      'Eligible area subtotal × (1 + sourced percent × consumed Poisons / 100)',
      [amount('Eligible Area of Effect subtotal'), count('Poisons consumed', 0, 10000)],
      ['Modified Area of Effect'],
      (area, poisons) => [(area * (100 + percent * poisons)) / 100],
    );
  if (
    id ===
    'skill_main_hand_total_attack_fire_damage_permyriad_to_add_as_unscalable_damage_to_oil_ground_ignite'
  )
    return equation(
      'oil-ground-ignite-damage',
      'Unscalable Ignite damage added by Oil Ground from the main-hand Attack',
      'Eligible main-hand Attack Fire damage × value / 10,000',
      [amount('Eligible main-hand Attack Fire damage')],
      ['Unscalable Ignite damage'],
      (damage) => [(damage * percent) / 10000],
    );
  if (id === 'living_bomb_damage_threshold_%_of_ailment_threshold')
    return equation(
      'ailment-threshold-damage-gate',
      'Damage threshold at which this Living Bomb explodes',
      'Enemy Ailment Threshold × sourced percentage / 100',
      [amount('Enemy Ailment Threshold')],
      ['Explosion damage threshold'],
      (threshold) => [(threshold * percent) / 100],
    );
  if (id === 'graven_stakes_explosion_hit_damage_+%_final_per_impale_on_attached_target')
    return equation(
      'more-per-impale',
      'Explosion damage from Graven Stakes for each Impale on the attached target',
      'Eligible explosion damage × (1 + sourced percent × Impale count / 100)',
      [amount('Eligible explosion damage'), count('Impales on attached target', 0, 100000)],
      ['Modified explosion damage'],
      (damage, impales) => [(damage * (100 + percent * impales)) / 100],
    );
  if (id === 'new_shock_nova_distance_based_damage_+%_final')
    return equation(
      'distance-scaled-shock-nova-damage',
      'Hit damage from Shock Nova based on distance from you',
      'Eligible damage × (1 + sourced maximum more percent × clamp(distance / outer ring radius, 0, 1) / 100)',
      [
        amount('Eligible hit damage'),
        amount('Distance from you (m)', 0),
        amount('Outer ring radius (m)', 0.000001),
      ],
      ['Modified hit damage'],
      (damage, distance, radius) => [
        damage * (1 + (percent * Math.max(0, Math.min(1, distance / radius))) / 100),
      ],
    );
  if (id === 'support_culling_strike_threshold_+%_on_cull_for_seconds_from_code')
    return equation(
      'increased-culling-threshold',
      'Your Culling Strike threshold after culling with a supported skill',
      'Base threshold × (1 + sourced increase / 100), active for 20 seconds',
      [amount('Base Culling Strike threshold (%)')],
      ['Modified Culling Strike threshold (%)', 'Duration (seconds)'],
      (threshold) => [(threshold * (100 + percent)) / 100, 20],
    );
  if (id === 'recover_%_maximum_life_on_cull' || id === 'recover_%_maximum_mana_on_cull') {
    const resource = id === 'recover_%_maximum_life_on_cull' ? 'Life' : 'Mana';
    return equation(
      'resource-recovered-on-cull',
      resource + ' recovered when this supported skill Culls an enemy',
      'Maximum ' + resource + ' × sourced percentage / 100 × Culls',
      [amount('Maximum ' + resource), count('Enemies Culled', 0, 1000000)],
      [resource + ' recovered over the sourced duration', 'Recovery duration (seconds)'],
      (maximum, culls) => [((maximum * percent) / 100) * culls, 4],
    );
  }
  if (id === 'support_recover_%_maximum_energy_shield_killing_shocked_enemies')
    return equation(
      'energy-shield-recovery-on-shock-kill',
      'Energy Shield recovered when this supported skill kills a Shocked enemy',
      'Maximum Energy Shield × sourced percentage / 100 × eligible kills',
      [amount('Maximum Energy Shield'), count('Eligible kills of Shocked enemies', 0, 1000000)],
      ['Energy Shield recovered'],
      (maximum, kills) => [((maximum * percent) / 100) * kills],
    );
  if (id === 'skill_consume_frenzy_charge_to_armour_break_for_%_of_physical_damage')
    return equation(
      'armour-break-from-frenzy-charge',
      'Armour broken by supported skills when consuming a Frenzy Charge on use',
      'Eligible Physical damage dealt × sourced percentage / 100 × charges consumed',
      [amount('Eligible Physical damage dealt'), count('Frenzy Charges consumed', 0, 100)],
      ['Armour broken'],
      (damage, charges) => [((damage * percent) / 100) * charges],
    );
  if (id === 'gain_x_rage_on_hit_bleeding_enemy')
    return equation(
      'rage-per-bleeding-hit',
      'Rage gained by supported skills on Hits against Bleeding enemies',
      'Eligible Hits against Bleeding enemies × sourced Rage per Hit',
      [count('Eligible Hits against Bleeding enemies', 0, 1000000)],
      ['Rage gained'],
      (hits) => [hits * percent],
    );
  if (id === 'wing_blast_chance_to_gain_power_charge_on_stun_%')
    return equation(
      'power-charge-chance-per-monster-power',
      'Expected Power Charges from Wing Blast Heavy Stuns',
      'Eligible Heavy Stuns × target Monster Power × sourced chance / 100',
      [count('Eligible Heavy Stuns', 0, 1000000), amount('Target Monster Power', 0)],
      ['Expected Power Charges gained'],
      (stuns, power) => [(stuns * power * percent) / 100],
    );
  if (
    id === 'surpassing_chance_%_to_gain_endurance_charge_per_monster_power_on_full_armour_break' ||
    id === 'surpassing_chance_x%_to_gain_endurance_charge_per_monster_power_on_heavy_stun'
  ) {
    const event = id.includes('heavy_stun') ? 'Heavy Stuns' : 'enemies Fully Armour Broken';
    return equation(
      'endurance-charge-chance-per-power',
      'Expected Endurance Charges from supported skills per enemy Monster Power on ' + event,
      'Eligible events × target Monster Power × sourced chance / 100',
      [count('Eligible ' + event, 0, 1000000), amount('Target Monster Power', 0)],
      ['Expected Endurance Charges gained'],
      (events, power) => [(events * power * percent) / 100],
    );
  }
  if (
    id === 'support_stunforged_gain_X_forged_in_flame_on_striking_anvil_enemy' ||
    id === 'support_stunforged_gain_X_forged_in_flame_on_striking_rare_anvil_enemy' ||
    id === 'support_stunforged_gain_X_forged_in_flame_on_striking_unique_anvil_enemy'
  ) {
    const rarity = id.includes('unique')
      ? 'Unique'
      : id.includes('rare')
        ? 'Rare'
        : 'Normal or Magic';
    return equation(
      'forged-in-flame-per-anvil-hit',
      'Forged in Flame gained when striking an Anvil against ' + rarity + ' targets',
      'Anvil Hits against targets of the stated rarity × sourced Forged in Flame per Hit',
      [count('Eligible Anvil Hits', 0, 1000000)],
      ['Forged in Flame gained'],
      (hits) => [hits * percent],
    );
  }
  if (
    id ===
    'supported_skill_grants_shatter_fang_to_you_and_allies_in_presence_for_base_X_ms_on_freeze'
  )
    return equation(
      'cold-damage-gain-on-freeze',
      'Cold damage gained by you and Allies in your Presence when supported skills Freeze a target',
      'Base damage subtotal × floor(Rage / 2) / 100; buff lasts sourced milliseconds / 1000',
      [amount('Eligible base damage subtotal'), count('Your Rage', 0, 100000)],
      ['Additional Cold damage', 'Buff duration (seconds)'],
      (base, rage) => [(base * Math.floor(rage / 2)) / 100, percent / 1000],
    );
  if (id === 'support_ailment_effect_+%_final_while_afflicted_by_relevant_ailment')
    return more(
      "Magnitude of this supported skill's ailment when you are afflicted with that same ailment",
      percent,
      'ailment magnitude',
    );
  if (id === 'support_concoct_bleed_effect_+%_final_per_life_flask_charge_consumed')
    return equation(
      'more-per-charge',
      'Bleeding magnitude from the supported skill, based on Life Flask charges consumed',
      'Eligible Bleeding magnitude × (1 + min(consumed charges, 10) × sourced percent / 100)',
      [amount('Eligible Bleeding magnitude'), count('Life Flask charges consumed')],
      ['Modified Bleeding magnitude'],
      (base, charges) => [(base * (100 + Math.min(charges, 10) * percent)) / 100],
    );
  if (id === 'skill_base_oil_exposure_-_to_total_elemental_resistance')
    return equation(
      'exposure-resistance-penalty',
      "Enemy Total Elemental Resistances while affected by this skill's Exposure",
      'Exposure resistance penalty magnitude is increased by the sourced percentage points',
      [amount('Existing Exposure penalty magnitude (%)')],
      ['Total Exposure penalty magnitude (%)'],
      (current) => [current + percent],
    );
  return undefined;
}
