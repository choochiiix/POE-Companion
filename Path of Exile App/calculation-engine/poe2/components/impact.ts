import type { ComponentSource, Equation } from './rule.ts';
import { amount, count, equation, increased, more } from './rule.ts';

const increasedIds = new Set([
  'damage_+%',
  'herald_of_ash_fire_damage_+%',
  'herald_of_ice_cold_damage_+%',
  'herald_of_thunder_lightning_damage_+%',
  'pain_offering_damage_+%',
  'skill_buff_grants_critical_strike_chance_+%_while_not_at_maximum_darkness',
  'enemy_additional_critical_strike_multiplier_against_self',
  'base_critical_strike_multiplier_+',
]);
const moreIds = new Set([
  'machinations_damage_+%_final',
  'plant_skill_damage_+%_final_when_wet',
  'wind_dancer_damage_+%_final_per_stage',
  'world_cutter_damage_+%_final_per_additional_stage',
  'skill_elemental_conflux_active_element_damage_+%_final',
  'active_skill_damage_+%_final_if_detonated_by_detonator',
  'channelled_slam_damage_+%_final_per_stage',
  'eye_of_winter_first_hit_damage_+%_final',
  'incinerate_damage_+%_final_per_stage',
  'skill_kill_zone_damage_+%_final_per_flicker',
  'support_infusion_inhibitor_damage_+%_final_if_you_have_infusion',
  'support_overflowing_channel_damage_+%_final',
]);
for (const id of [
  'skill_buff_grants_spell_damage_+%_final',
  'triskelion_cascade_next_skill_damage_+%_final',
  'archon_of_chayula_physical_and_chaos_damage_+%_final',
  'shield_wall_damage_+%_final_when_slammed',
  'wing_blast_shockwave_damage_+%_final_if_created_from_unique',
  'skill_used_by_sand_mimic_spell_damage_+%_final',
  'spellflux_spell_damage_+%_final_if_matching_flux_cast',
  'support_cold_inhibitor_fire_and_lightning_damage_+%_final_if_you_have_a_cold_infusion',
  'support_fire_inhibitor_cold_and_lightning_damage_+%_final_if_you_have_a_fire_infusion',
  'support_lightning_inhibitor_fire_and_cold_damage_+%_final_if_you_have_a_lightning_infusion',
  'support_sunblast_hazard_hazard_damage_+%_final',
  'branching_fissure_damage_+%_final',
  'skill_used_by_fractured_mimic_spell_damage_+%_final',
  'base_skill_buff_attack_damage_+%_final_to_apply',
  'base_skill_buff_damage_+%_final_to_apply',
  'hazard_damage_+%_final_for_first_500_ms_when_not_killed_by_self',
  'ice_crystals_damage_+%_final_for_first_500_ms_when_not_killed_by_self',
  'shield_wall_damage_+%_final_for_first_500_ms_when_not_killed_by_self',
  'sandstorm_swipe_storm_damage_+%_final_per_stage',
  'demon_form_spell_damage_+%_final_per_stack',
  'ember_fusillade_damage_+%_final_per_ember_fired',
  'djinn_damage_+%_final_per_number_of_damaging_skills_my_parent_has_used_recently',
  'locust_dash_damage_+%_final_per_stack',
  'twister_damage_+%_final_per_whirling_slash_stage',
  'volcano_initial_explosion_damage_+%_final_per_additional_stage',
])
  moreIds.add(id);
moreIds.add('wild_beast_damage_+%_final');
const stageIds = new Set([
  'wind_dancer_damage_+%_final_per_stage',
  'world_cutter_damage_+%_final_per_additional_stage',
  'channelled_slam_damage_+%_final_per_stage',
  'incinerate_damage_+%_final_per_stage',
  'skill_kill_zone_damage_+%_final_per_flicker',
  'demon_form_spell_damage_+%_final_per_stack',
  'ember_fusillade_damage_+%_final_per_ember_fired',
  'djinn_damage_+%_final_per_number_of_damaging_skills_my_parent_has_used_recently',
  'sandstorm_swipe_storm_damage_+%_final_per_stage',
  'locust_dash_damage_+%_final_per_stack',
  'twister_damage_+%_final_per_whirling_slash_stage',
  'volcano_initial_explosion_damage_+%_final_per_additional_stage',
]);
const moreScopes: Readonly<Record<string, string>> = {
  'machinations_damage_+%_final': 'Triggered Trap damage when the selected source applies',
  'plant_skill_damage_+%_final_when_wet': 'Overgrown vine damage while Overgrown',
  'wind_dancer_damage_+%_final_per_stage': 'Wind Dancer damage per confirmed stage lost',
  'world_cutter_damage_+%_final_per_additional_stage':
    'Worldcutter damage per confirmed additional stage',
  'skill_elemental_conflux_active_element_damage_+%_final':
    'Damage with the element currently affected by Elemental Conflux',
  'active_skill_damage_+%_final_if_detonated_by_detonator':
    'Damage when the skill is detonated by a Detonator',
  'channelled_slam_damage_+%_final_per_stage': 'Hit damage per confirmed channelled slam stage',
  'eye_of_winter_first_hit_damage_+%_final': 'Eye of Winter first Hit against each enemy per use',
  'incinerate_damage_+%_final_per_stage': 'Incinerate damage per confirmed stage',
  'skill_kill_zone_damage_+%_final_per_flicker': 'Damage per previous Strike during this skill use',
  'support_infusion_inhibitor_damage_+%_final_if_you_have_infusion':
    'Supported damage while you have an Infusion',
  'support_overflowing_channel_damage_+%_final': 'Damage while Overchannel is active',
  'support_cold_inhibitor_fire_and_lightning_damage_+%_final_if_you_have_a_cold_infusion':
    'Supported Fire and Lightning damage while you have a Cold Infusion',
  'support_fire_inhibitor_cold_and_lightning_damage_+%_final_if_you_have_a_fire_infusion':
    'Supported Cold and Lightning damage while you have a Fire Infusion',
  'support_lightning_inhibitor_fire_and_cold_damage_+%_final_if_you_have_a_lightning_infusion':
    'Supported Fire and Cold damage while you have a Lightning Infusion',
  'hexblast_damage_+%_final_while_curse_is_50%_expired':
    'Hexblast damage when at least half the removed Curse duration has expired',
  'shield_wall_damage_+%_final_when_slammed': 'Shield Wall damage if destroyed by your skill',
  'wing_blast_shockwave_damage_+%_final_if_created_from_unique':
    'Wing Blast shockwave hit damage when originating from a Unique enemy',
  'skill_used_by_fractured_mimic_spell_damage_+%_final':
    'Spell damage when cast by a Fractured Mimic',
  'skill_used_by_sand_mimic_spell_damage_+%_final': 'Spell damage when cast by a Sand Mimic',
  'hazard_damage_+%_final_for_first_500_ms_when_not_killed_by_self':
    'Hazard damage in its first 500 ms when not killed by you',
  'ice_crystals_damage_+%_final_for_first_500_ms_when_not_killed_by_self':
    'Ice Crystal damage in its first 500 ms when not killed by you',
  'shield_wall_damage_+%_final_for_first_500_ms_when_not_killed_by_self':
    'Shield Wall damage in its first 500 ms when not killed by you',
  'triskelion_cascade_next_skill_damage_+%_final':
    'Damage of the next empowered skill from Triskelion Cascade',
  'archon_of_chayula_physical_and_chaos_damage_+%_final':
    'Physical and Chaos damage while the Archon of Chayula grant applies',
  'base_skill_buff_attack_damage_+%_final_to_apply':
    'Attack damage dealt by targets under this curse',
  'base_skill_buff_damage_+%_final_to_apply': 'Damage dealt by targets under this curse',
  'branching_fissure_damage_+%_final': 'Damage of Fissures branched by this support',
  'support_sunblast_hazard_hazard_damage_+%_final':
    'Damage dealt by hazards created by supported skills',
};
const rangeIds = new Set([
  'attack_minimum_added_cold_damage',
  'attack_maximum_added_cold_damage',
  'attack_minimum_added_lightning_damage',
  'attack_maximum_added_lightning_damage',
  'attack_minimum_added_physical_damage',
  'attack_maximum_added_physical_damage',
  'attack_minimum_added_fire_damage',
  'attack_maximum_added_fire_damage',
  'spell_minimum_base_fire_damage',
  'spell_maximum_base_fire_damage',
  'spell_minimum_base_cold_damage',
  'spell_maximum_base_cold_damage',
  'spell_minimum_base_lightning_damage',
  'spell_maximum_base_lightning_damage',
  'secondary_minimum_base_fire_damage',
  'secondary_maximum_base_fire_damage',
  'secondary_minimum_base_cold_damage',
  'secondary_maximum_base_cold_damage',
  'secondary_minimum_base_physical_damage',
  'secondary_maximum_base_physical_damage',
  'arctic_tomb_minimum_added_cold_damage_per_stage',
  'arctic_tomb_maximum_added_cold_damage_per_stage',
]);
for (const type of ['physical', 'cold', 'fire', 'lightning']) {
  rangeIds.add(`main_hand_weapon_minimum_${type}_damage`);
  rangeIds.add(`main_hand_weapon_maximum_${type}_damage`);
  rangeIds.add(`off_hand_weapon_minimum_${type}_damage`);
  rangeIds.add(`off_hand_weapon_maximum_${type}_damage`);
  rangeIds.add(`secondary_minimum_base_${type}_damage`);
  rangeIds.add(`secondary_maximum_base_${type}_damage`);
}
rangeIds.add('skill_buff_grants_jagged_edge_melee_attack_minimum_added_physical_damage');
rangeIds.add('skill_buff_grants_jagged_edge_melee_attack_maximum_added_physical_damage');
rangeIds.add('skill_buff_minimum_added_attack_lightning_damage_to_grant');
rangeIds.add('skill_buff_maximum_added_attack_lightning_damage_to_grant');
rangeIds.add('scavenged_plating_thorns_minimum_physical_damage');
rangeIds.add('scavenged_plating_thorns_maximum_physical_damage');
const qualityDisplayIds = new Set([
  'quality_display_trinity_is_gem',
  'quality_display_active_skill_pins_as_though_dealt_damage_+%_final_is_gem',
  'quality_display_spear_puncture_is_gem',
  'quality_display_ember_fusilade_is_gem',
  'quality_display_sandstorm_swipe_is_gem',
]);

export function resolveComponent(source: ComponentSource): Equation | undefined {
  const usable = source.ids.map((id, i) => ({ id, value: source.values[i]! }));
  const flagsValid = usable.every((x) => !qualityDisplayIds.has(x.id) || x.value === 1);
  const terms = usable.filter((x) => !qualityDisplayIds.has(x.id));
  const id = terms.length === 1 ? terms[0]!.id : undefined;
  const value = terms.length === 1 ? terms[0]!.value : undefined;
  if (
    flagsValid &&
    terms.length === 1 &&
    id !== undefined &&
    value !== undefined &&
    Number.isFinite(value)
  ) {
    if (id === 'active_skill_pins_as_though_dealt_damage_+%_final' && value >= 0)
      return equation(
        'pin-effective-damage',
        'Pin buildup for the sourced skill hit',
        'Pin-effective hit damage = eligible hit damage × (1 + sourced percent / 100)',
        [amount('Eligible hit damage')],
        ['Pin-effective damage'],
        (base) => [base * (1 + value / 100)],
      );
    if (increasedIds.has(id)) {
      if (id === 'skill_buff_grants_critical_strike_chance_+%_while_not_at_maximum_darkness')
        return increased(
          'Critical Hit chance while Darkness is below maximum',
          value,
          'critical chance',
        );
      if (
        id === 'enemy_additional_critical_strike_multiplier_against_self' ||
        id === 'base_critical_strike_multiplier_+'
      )
        return equation(
          'critical-damage-bonus-addition',
          'Critical Damage Bonus added by the sourced effect',
          'Final critical damage bonus (%) = existing bonus + sourced percentage points',
          [amount('Existing Critical Damage Bonus (%)', 0)],
          ['Final Critical Damage Bonus (%)'],
          (existing) => [existing + value],
        );
      return increased('Damage eligible for this sourced buff', value, 'damage');
    }
    if (moreIds.has(id)) {
      if (stageIds.has(id))
        return equation(
          'more-per-stage',
          moreScopes[id] ?? 'Damage for confirmed stages of this sourced effect',
          'Eligible subtotal × (1 + sourced percent × stages / 100)',
          [amount('Eligible subtotal (damage)'), count('Applicable stages')],
          ['Modified subtotal (damage)'],
          (base, stages) =>
            value * stages < -100 ? undefined : [(base * (100 + value * stages)) / 100],
        );
      const conditional =
        id === 'machinations_damage_+%_final' ||
        id === 'plant_skill_damage_+%_final_when_wet' ||
        id === 'active_skill_damage_+%_final_if_detonated_by_detonator' ||
        id === 'support_infusion_inhibitor_damage_+%_final_if_you_have_infusion';
      return conditional
        ? equation(
            'more',
            'Sourced eligible damage when its named condition applies',
            'Eligible subtotal × (1 + sourced percent / 100)',
            [amount('Eligible subtotal (damage)')],
            ['Modified subtotal (damage)'],
            (base) => (value < -100 ? undefined : [(base * (100 + value)) / 100]),
          )
        : more(moreScopes[id] ?? 'Damage from the explicitly sourced effect', value, 'damage');
    }
    if (id === 'base_additional_damage_from_distance_+%_final' && value >= 0)
      return equation(
        'more-by-distance',
        'Eligible damage based on the travelled-distance fraction',
        'Eligible subtotal × (1 + maximum sourced percent × distance fraction / 100)',
        [amount('Eligible subtotal (damage)'), amount('Travel fraction from 0 to 1', 0, 1)],
        ['Modified subtotal (damage)'],
        (base, fraction) => [base * (1 + (value * fraction) / 100)],
      );
    if (id === 'trinity_damage_+%_final_to_grant_per_50_resonance' && value >= 0)
      return equation(
        'more-per-resonance',
        'Elemental hit damage with confirmed Trinity resonance',
        'The pinned label grants 1% more per 30 Affinity; eligible elemental subtotal × (1 + sourced percent × Affinity / 30 / 100)',
        [amount('Eligible elemental subtotal (damage)'), count('Relevant Affinity')],
        ['Modified elemental subtotal (damage)'],
        (base, resonance) => [base * (1 + (value * resonance) / 3000)],
      );
    if (
      id ===
      'support_elemental_damage_+%_final_per_different_elemental_skill_used_in_the_past_8_seconds'
    )
      return equation(
        'more-per-element',
        'Supported elemental damage when matching element types were used in the past 8 seconds',
        'Eligible elemental subtotal × (1 + sourced percent × confirmed distinct elemental types / 100)',
        [
          amount('Eligible elemental subtotal (damage)'),
          count('Distinct eligible elemental types used in past 8 seconds', 0, 3),
        ],
        ['Modified elemental subtotal (damage)'],
        (base, types) => [base * (1 + (value * types) / 100)],
      );
    if (id === 'support_far_combat_attack_damage_+%_final_from_distance')
      return equation(
        'more-by-distance',
        'Supported attack damage based on confirmed target distance',
        'No bonus within 3.5 m; linear ramp to full sourced bonus at 7 m; full bonus beyond 7 m',
        [amount('Eligible attack damage'), amount('Target distance (m)', 0, 100)],
        ['Modified attack damage'],
        (base, distance) => [
          base * (1 + (value * Math.min(1, Math.max(0, (distance - 3.5) / 3.5))) / 100),
        ],
      );
    if (id === 'wind_blast_damage_+%_final_from_distance')
      return equation(
        'more-by-distance',
        'Wind Blast damage based on confirmed target distance',
        'Full sourced bonus within 1.5 m, linear falloff to zero at 4 m',
        [amount('Eligible damage'), amount('Target distance (m)', 0, 100)],
        ['Modified damage'],
        (base, distance) => [
          base * (1 + (value * Math.max(0, 1 - Math.max(0, distance - 1.5) / 2.5)) / 100),
        ],
      );
    if (
      id === 'maximum_critical_strike_chance_is_%_from_support_garukhans_resolve' &&
      value >= 0 &&
      value <= 100
    )
      return equation(
        'critical-chance-cap',
        'Critical Hit chance for supported skills',
        'Final critical chance = min(uncapped chance, sourced maximum)',
        [amount('Uncapped critical chance (%)', 0, 100)],
        ['Capped critical chance (%)'],
        (chance) => [Math.min(chance, value)],
      );
    if (id === 'global_cannot_crit')
      return equation(
        'critical-hit-disabled',
        'Critical Hits are disabled by the selected source',
        'Critical Hit chance is zero while this source applies',
        [amount('Uncapped critical chance (%)', 0, 100)],
        ['Critical chance (%)'],
        () => [0],
      );
    if (id === 'base_spell_%_chance_to_echo' && value >= 0 && value <= 100)
      return equation(
        'echo-expectation',
        'Expected spell casts from the sourced Echo chance',
        'Expected total casts = initial cast × (1 + echo chance)',
        [count('Initial casts', 0, 100000)],
        ['Expected casts'],
        (casts) => [casts * (1 + value / 100)],
      );
    if (id === 'chance_for_exerted_attacks_to_not_reduce_count_%' && value >= 0 && value <= 100)
      return equation(
        'exertion-preservation-expectation',
        'Expected empowered attacks not consumed by this source',
        'Expected preserved count = exerted attacks × sourced chance',
        [count('Empowered attack count', 0, 100000)],
        ['Expected preserved attacks'],
        (n) => [(n * value) / 100],
      );
    if (id === 'time_rip_damage_share_%' && value >= 0)
      return equation(
        'damage-transfer',
        'Damage transferred from temporal visage to original target',
        'Transferred damage = damage dealt to visage × sourced share',
        [amount('Damage dealt to visage')],
        ['Damage also dealt to original target'],
        (damage) => [(damage * value) / 100],
      );
    if (id === 'twister_gain_%_elemental_damage_of_corresponding_type' && value >= 0)
      return equation(
        'gain-corresponding-elemental-damage',
        'Elemental Squall/Cyclone/Twister damage gained as its corresponding element',
        'Added corresponding-type damage = eligible base damage × sourced percentage',
        [amount('Eligible base damage')],
        ['Added corresponding-type damage'],
        (damage) => [(damage * value) / 100],
      );
    if (id === 'support_thrill_of_the_kill_buff_grant_%_added_lightning_damage' && value >= 0)
      return equation(
        'gain-damage-as-lightning',
        'Buffed damage gained as extra Lightning damage',
        'Extra Lightning damage = eligible damage gained × sourced percentage',
        [amount('Eligible damage gained')],
        ['Extra Lightning damage'],
        (damage) => [(damage * value) / 100],
      );
    if (id === 'chance_for_extra_damage_roll_with_lightning_damage_%' && value >= 0 && value <= 100)
      return equation(
        'lucky-roll',
        'Lightning damage rolls for Hits when this source applies',
        'Expected roll = ordinary mean + chance × (two-roll lucky mean − ordinary mean)',
        [
          amount('Ordinary expected roll'),
          amount('Expected roll when rolling twice and taking the higher'),
        ],
        ['Expected damage roll'],
        (mean, lucky) => (lucky >= mean ? [mean + (value / 100) * (lucky - mean)] : undefined),
      );
  }
  const numericIds = source.ids
    .map((id, i) => ({ id, value: source.values[i]! }))
    .filter((x) => rangeIds.has(x.id));
  const displayFlagsValid = source.ids.every(
    (id, i) => rangeIds.has(id) || (qualityDisplayIds.has(id) && source.values[i]! === 1),
  );
  if (source.ids.length >= 2 && numericIds.length === 2 && displayFlagsValid) {
    const lo = numericIds.find((x) => x.id.includes('minimum'));
    const hi = numericIds.find((x) => x.id.includes('maximum'));
    if (!lo || !hi || lo.value < 0 || hi.value < lo.value) return;
    const perStage = source.ids.some((x) => x.includes('per_stage'));
    const type =
      source.ids
        .find((x) => /_(physical|cold|fire|lightning)_damage/.test(x))
        ?.match(/_(physical|cold|fire|lightning)_damage/)?.[1] ?? 'sourced';
    if (perStage)
      return equation(
        'added-damage-range',
        'Same-type damage range after adding the Arctic Tomb per-stage component',
        'Add per-stage sourced endpoints to the other same-type component, then scale both endpoints by the supplied number of hits. The midpoint is the expected value under an explicit uniform damage-roll assumption.',
        [
          count('Arctic Tomb stages'),
          amount('Other same-type minimum damage'),
          amount('Other same-type maximum damage'),
          count('Affected hits'),
        ],
        ['Minimum damage per hit', 'Maximum damage per hit', 'Expected total damage'],
        (stages, otherMin, otherMax, hits) => {
          if (otherMax < otherMin) return;
          const min = otherMin + lo.value * stages,
            max = otherMax + hi.value * stages;
          return [min, max, (hits * (min + max)) / 2];
        },
      );
    return equation(
      'damage-range',
      `Sourced ${type} hit component combined with another same-type component`,
      'Sum compatible same-type endpoints. The midpoint is the expected value under an explicit uniform damage-roll assumption.',
      [
        amount(`Other ${type} minimum damage`),
        amount(`Other ${type} maximum damage`),
        count('Affected hits'),
      ],
      ['Minimum damage per hit', 'Maximum damage per hit', 'Expected total damage'],
      (otherMin, otherMax, hits) => {
        if (otherMax < otherMin) return;
        const min = otherMin + lo.value,
          max = otherMax + hi.value;
        return [min, max, (hits * (min + max)) / 2];
      },
    );
  }
  if (
    source.ids.length === 1 &&
    source.values.length === 1 &&
    source.values[0]! === 1 &&
    source.ids[0]! === 'attack_damage_is_lucky_if_surrounded'
  )
    return equation(
      'lucky-roll',
      'Attack damage with Hits from supported skills while surrounded',
      'Lucky expected roll = higher of two independent rolls; expected value requires roll bounds',
      [
        amount('Ordinary expected roll'),
        amount('Expected roll when rolling twice and taking the higher'),
      ],
      ['Expected damage roll'],
      (mean, lucky) => (lucky >= mean ? [lucky] : undefined),
    );
  if (source.ids.length === 1 && source.values.length === 1) {
    const [id] = source.ids;
    const n = source.values[0]!;
    if (id === 'apply_X_stacks_of_critical_weakness_on_hit' && n >= 0 && Number.isSafeInteger(n))
      return equation(
        'on-hit-stacks',
        'Critical Weakness stacks inflicted by applicable landed Hits',
        'Inflicted stacks = sourced stacks per qualifying landed Hit × qualifying hit count; no target cap or expiry is inferred',
        [count('Qualifying landed Hits')],
        ['Critical Weakness stacks inflicted'],
        (hits) => [n * hits],
      );
    if (id === 'final_strike_number_of_spirit_strikes' && n >= 0 && Number.isSafeInteger(n))
      return equation(
        'additional-target-count',
        'Additional nearby Spirit Strike targets on the final strike',
        'Additional targets = min(available nearby enemies, sourced additional target count)',
        [count('Available nearby enemies')],
        ['Additional targets selected', 'Unused additional target capacity'],
        (enemies) => [Math.min(enemies, n), Math.max(0, n - enemies)],
      );
    if (id === 'active_skill_pins_as_though_dealt_damage_+%_final' && n >= 0)
      return equation(
        'pin-effective-damage',
        'Pin buildup for the sourced skill hit',
        'Pin-effective hit damage = eligible hit damage × (1 + sourced percent / 100)',
        [amount('Eligible hit damage')],
        ['Pin-effective damage'],
        (base) => [base * (1 + n / 100)],
      );
    if (id === 'hexblast_damage_+%_final_while_curse_is_50%_expired' && n >= -100)
      return equation(
        'more',
        'Hexblast damage when at least half of removed Curse duration has expired',
        'Eligible damage subtotal × (1 + sourced percent / 100)',
        [amount('Eligible subtotal (damage)')],
        ['Modified subtotal (damage)'],
        (base) => [base * (1 + n / 100)],
      );
    if (id === 'support_momnetum_damage_+%_final_with_momentum') return;
    if (id === 'cascade_attack_base_total_distance' && n >= 0)
      return equation(
        'wave-distance',
        'Total wave travel distance for the sourced cascade attack',
        'Source stat is in decimetres. Wave is eligible while traveled distance is below the sourced total; remaining distance is clamped at zero.',
        [amount('Distance already travelled (m)', 0)],
        ['Wave travel limit (m)', 'Remaining travel (m)', 'Wave still travelling (0 or 1)'],
        (travelled) => [n / 10, Math.max(0, n / 10 - travelled), Number(travelled < n / 10)],
      );
    if (id === 'time_rip_damage_share_%' && n >= 0)
      return equation(
        'damage-transfer',
        'Damage transferred from temporal visage to original target',
        'Transferred damage = damage dealt to visage × sourced percentage',
        [amount('Damage to visage')],
        ['Transferred damage'],
        (damage) => [(damage * n) / 100],
      );
    if (id === 'cast_when_hit_%' && n >= 0 && n <= 100)
      return equation(
        'trigger-expectation',
        'Expected trigger count from this chance when the spell can trigger',
        'Expected triggers = qualifying hit events × sourced chance',
        [count('Qualifying hit events')],
        ['Expected triggers'],
        (hits) => [(hits * n) / 100],
      );
    if (id === 'cover_in_ash_on_hit_%' && n >= 0 && n <= 100)
      return equation(
        'on-hit-proc-expectation',
        'Expected Ash applications from applicable landed Hits',
        'Expected applications = landed Hits × sourced chance',
        [count('Applicable landed Hits')],
        ['Expected Ash applications'],
        (hits) => [(hits * n) / 100],
      );
    if (id === 'curse_pain_synchronisation_base_recorded_damage_%_to_apply' && n >= 0 && n <= 100)
      return equation(
        'deferred-life-loss',
        'Target Life lost when the debuff expires, based on recorded hit damage',
        'Life loss = eligible damage dealt while debuffed × sourced percentage',
        [amount('Recorded eligible hit damage')],
        ['Deferred target Life loss'],
        (damage) => [(damage * n) / 100],
      );
    if (id === 'dark_whispers_cry_share_%_damage' && n >= 0 && n <= 100)
      return equation(
        'linked-life-loss',
        'Chaos damage taken by one linked target transferred as Life loss to other linked targets',
        'Life lost per other target = source target damage × sourced percentage',
        [amount('Chaos damage taken by source target')],
        ['Life lost per other linked target'],
        (damage) => [(damage * n) / 100],
      );
    if (id === 'base_spell_%_chance_to_echo' && n >= 0 && n <= 100)
      return equation(
        'echo-expectation',
        'Expected casts from the sourced Echo chance',
        'Expected total casts = initial casts × (1 + chance)',
        [count('Initial casts')],
        ['Expected casts'],
        (x) => [x * (1 + n / 100)],
      );
    if (id === 'support_spell_echo_number_of_echo_cascades' && n >= 0 && Number.isSafeInteger(n))
      return equation(
        'echo-count',
        'Additional Echoes of supported spells',
        'Expected total cast count = initial casts × (1 + sourced Echo count)',
        [count('Initial casts')],
        ['Total casts'],
        (x) => [x * (1 + n)],
      );
    if (id === 'runic_tempering_hit_per_rune' && n > 0)
      return equation(
        'runic-plate-loss',
        'Runic Plates lost for confirmed Backlash count',
        'Plates lost = floor(Backlashes / sourced threshold)',
        [count('Backlashes')],
        ['Plates lost'],
        (x) => [Math.floor(x / n)],
      );
    if (
      id === 'elemental_sundering_number_of_explosion_allowed' &&
      n >= 0 &&
      Number.isSafeInteger(n)
    )
      return equation(
        'ailment-consumption-cap',
        'Ailments consumed by Elemental Sundering',
        'Consumed ailments = min(available ailments, sourced cap)',
        [count('Available ailments')],
        ['Ailments consumed'],
        (x) => [Math.min(x, n)],
      );
    if (id === 'herald_of_thunder_storm_max_hits' && n >= 0 && Number.isSafeInteger(n))
      return equation(
        'follow-up-hit-count',
        'Attack Hits whose targets receive the next Herald of Thunder bolts after qualifying kill',
        'Affected Attack Hits = min(remaining qualifying Attack Hits, sourced follow-up hit cap)',
        [count('Qualifying Attack Hits remaining after the kill')],
        ['Attack Hits affected by follow-up bolts', 'Unused follow-up hit capacity'],
        (hits) => [Math.min(hits, n), Math.max(0, n - hits)],
      );
    if (id === 'maximum_critical_strike_chance_is_%_from_support_garukhans_resolve') return;
    if (id === 'global_always_hit')
      return equation(
        'hit-accuracy-cap',
        'Hit chance when the sourced skill cannot be evaded',
        'Accuracy hits = attempted eligible attacks because this skill cannot be evaded. Block and other hit prevention are not included.',
        [count('Attempted eligible attacks')],
        ['Accuracy hit chance (%)', 'Hits that pass evasion'],
        (attempts) => [100, attempts],
      );
    if (id === 'all_damage_gained_as_cold_instead')
      return equation(
        'damage-type-redirect',
        'Extra damage gained by supported skills when the source redirects all non-Cold gained damage',
        'Redirected gained damage = sum of eligible non-Cold gained damage components',
        [
          amount('Gained physical damage'),
          amount('Gained fire damage'),
          amount('Gained lightning damage'),
          amount('Gained chaos damage'),
        ],
        ['Extra Cold damage'],
        (physical, fire, lightning, chaos) => [physical + fire + lightning + chaos],
      );
    if (id === 'support_ice_bite_buff_grant_%_added_cold_attack_damage')
      return equation(
        'gain-damage-as-cold',
        'Ice Bite buff after the supported skill Freezes a target',
        'Extra Cold attack damage = eligible damage gained × sourced percentage',
        [amount('Eligible damage gained')],
        ['Extra Cold attack damage'],
        (damage) => [(damage * n) / 100],
      );
    if (id === 'runic_boosted_attack_damage_%_gained_as_physical' && n >= 0)
      return equation(
        'gain-damage-as-physical',
        'Physical damage gained by Runically Boosted Skills',
        'Extra physical = eligible runically boosted damage × sourced percentage',
        [amount('Eligible damage')],
        ['Extra physical damage'],
        (damage) => [(damage * n) / 100],
      );
    if (id === 'hit_damage_immobilisation_multiplier_+%' && n >= 0)
      return equation(
        'immobilisation-buildup-increase',
        'Immobilisation buildup from this Hit',
        'Modified buildup = base buildup × (1 + sourced increase / 100)',
        [amount('Base Immobilisation buildup')],
        ['Modified Immobilisation buildup'],
        (base) => [base * (1 + n / 100)],
      );
    if (
      id === 'skill_grants_apply_X_decay_on_hit_with_non_herald_attacks' &&
      n >= 0 &&
      Number.isSafeInteger(n)
    )
      return equation(
        'decay-stacks-on-hit',
        'Decay inflicted by applicable landed non-Herald attack Hits',
        'Sourced Decay units per qualifying landed Hit × qualifying hit count; stacking, duration and damage are not inferred',
        [count('Qualifying landed non-Herald attack Hits')],
        ['Decay units inflicted'],
        (hits) => [n * hits],
      );
    if (id === 'apply_x_wind_blade_stacks_on_hit' && n >= 0 && Number.isSafeInteger(n))
      return equation(
        'wind-blade-stacks-on-hit',
        'Wind Blade stacks inflicted by applicable landed Hits',
        'Sourced stacks per qualifying landed Hit × qualifying hit count; no stack cap or expiry is inferred',
        [count('Qualifying landed Hits')],
        ['Wind Blade stacks inflicted'],
        (hits) => [n * hits],
      );
    if (id === 'apply_X_incision_on_hit' && n >= 0 && Number.isSafeInteger(n))
      return equation(
        'incision-on-hit',
        'Incision applications caused by applicable landed Hits',
        'Applications = sourced applications per qualifying landed Hit × qualifying hit count; effect magnitude and stacking are not inferred',
        [count('Qualifying landed Hits')],
        ['Incision applications'],
        (hits) => [n * hits],
      );
    if (id === 'apply_weakness_for_%_of_max_health_on_hit' && n >= 0)
      return equation(
        'weakness-from-life',
        'Weakness magnitude inflicted on the target by this Hit',
        'Magnitude = target maximum Life × sourced percentage; Heavy Stun doubles the magnitude',
        [amount('Target maximum Life'), amount('Target is Heavy Stunned (0 or 1)', 0, 1)],
        ['Weakness magnitude'],
        (life, stunned) => [((life * n) / 100) * (stunned ? 2 : 1)],
      );
    if (id === 'imbue_weapon_max_exerts' && n >= 0 && Number.isSafeInteger(n))
      return equation(
        'exertion-cap',
        'Remaining Empowered Attack capacity from this weapon imbue',
        'Available capacity = max(0, sourced maximum − current Empowered Attacks)',
        [count('Current Empowered Attacks')],
        ['Maximum Empowered Attacks', 'Available capacity'],
        (current) => [n, Math.max(0, n - current)],
      );
    if (id === 'living_lightning_maximum_number_of_attacks' && n >= 0 && Number.isSafeInteger(n))
      return equation(
        'living-lightning-attack-cap',
        'Remaining Living Conduit bolt capacity before the sourced limit disperses it',
        'Remaining bolts = max(0, sourced maximum − bolts already fired)',
        [count('Bolts already fired')],
        ['Sourced bolt limit', 'Bolts remaining before limit'],
        (fired) => [n, Math.max(0, n - fired)],
      );
    if (
      id === 'maximum_critical_strike_chance_is_%_from_support_garukhans_resolve' &&
      n >= 0 &&
      n <= 100
    )
      return equation(
        'critical-chance-cap',
        'Critical Hit chance for supported skills',
        'Final critical chance = min(uncapped chance, sourced maximum)',
        [amount('Uncapped critical chance (%)', 0, 100)],
        ['Capped critical chance (%)'],
        (chance) => [Math.min(chance, n)],
      );
    if (id === 'phantasmal_eye_spawn_chance_on_hit_%_against_rare_unique' && n >= 0 && n <= 100)
      return equation(
        'on-hit-trigger-expectation',
        'Foul Eye trigger against a Rare or Unique target under Watcher’s Gaze',
        'Expected triggers = qualifying landed Hits × sourced chance',
        [count('Qualifying landed Hits')],
        ['Expected Foul Eye triggers'],
        (hits) => [(hits * n) / 100],
      );
    if (id === 'offering_spells_effect_+%_final' && n >= -100)
      return increased('Buff effect from supported Offering skills', n, 'buff effect');
    if (id === 'perforate_area_of_effect_+%_final_with_two_handed_weapon' && n >= -100)
      return equation(
        'area-more',
        'Perforate area of effect while using a two-handed weapon',
        'Area of effect = eligible area × (1 + sourced percent / 100)',
        [amount('Eligible area')],
        ['Modified area'],
        (area) => [area * (1 + n / 100)],
      );
    if (id === 'support_spell_cascade_area_of_effect_+%_for_cascade' && n >= -100)
      return more('Cascades from supported skills: area of effect modifier', n, 'area of effect');
    if (id === 'offering_spells_effect_+%' && n >= -100)
      return increased('Buff effect from supported Offering skills', n, 'buff effect');
    if (id === 'echoed_spell_area_of_effect_+%' && n >= -100)
      return increased(
        'Area of effect for repeats from supported Echo spells',
        n,
        'area of effect',
      );
    if (id === 'instability_on_critical_%_chance' && n >= 0 && n <= 100)
      return equation(
        'on-critical-proc-expectation',
        'Volatility granted by supported skills on Critical Hit',
        'Expected Volatility grants = qualifying Critical Hits × sourced chance',
        [count('Qualifying Critical Hits')],
        ['Expected Volatility grants'],
        (hits) => [(hits * n) / 100],
      );
    if (id === 'sword_slam_maximum_number_of_stages' && n >= 0 && Number.isSafeInteger(n))
      return equation(
        'maximum-stage-count',
        'Remaining Sword Slam stage capacity while channelling',
        'Remaining capacity = max(0, sourced maximum − current stages)',
        [count('Current stages')],
        ['Maximum stages', 'Stages remaining'],
        (current) => [n, Math.max(0, n - current)],
      );
    if (id === 'trinity_resonance_to_grant') return;
  }
  if (
    source.ids.length === 2 &&
    source.values.length === 2 &&
    source.ids[0]! === 'apply_X_critical_weakness_when_your_marks_activate' &&
    source.ids[1]! === 'critical_weakness_effect_+%'
  )
    return equation(
      'mark-critical-weakness',
      'Critical Weakness stacks inflicted when the Mark activates',
      'Add sourced stacks up to the user-supplied cap. Apply the sourced increased magnitude to each stack and sum.',
      [
        count('Critical Weakness stacks before activation'),
        count('Critical Weakness stack cap'),
        amount('Existing Critical Weakness total magnitude (%)'),
        amount('Base magnitude per new stack (%)'),
      ],
      [
        'Stacks added',
        'Stacks after activation',
        'Magnitude per new stack (%)',
        'Total Critical Weakness magnitude (%)',
      ],
      (current, cap, existingMagnitude, baseMagnitude) => {
        if (current > cap) return;
        const added = Math.min(cap - current, source.values[0]!);
        const perStack = (baseMagnitude * (100 + source.values[1]!)) / 100;
        return [added, current + added, perStack, existingMagnitude + added * perStack];
      },
    );
  if (
    source.ids.length === 2 &&
    source.values.length === 2 &&
    source.ids[0]! === 'trinity_resonance_to_grant' &&
    source.ids[1]! === 'trinity_loss_per_hit'
  )
    return equation(
      'trinity-affinity-change',
      'On-hit Trinity affinity change for an elemental hit',
      'Gain up to the sourced affinity amount in the highest-damage type, capped at the supplied maximum; lose up to the sourced loss from each other type.',
      [
        count('Current affinity in highest-damage element'),
        count('Current affinity in other element A'),
        count('Current affinity in other element B'),
        count('Maximum affinity per element'),
      ],
      [
        'Affinity gained in highest element',
        'New highest-element affinity',
        'New other-element A affinity',
        'New other-element B affinity',
      ],
      (highest, otherA, otherB, cap) =>
        highest > cap || otherA > cap || otherB > cap
          ? undefined
          : [
              Math.min(source.values[0]!, cap - highest),
              Math.min(cap, highest + source.values[0]!),
              Math.max(0, otherA - source.values[1]!),
              Math.max(0, otherB - source.values[1]!),
            ],
    );
  if (
    source.ids.length === 2 &&
    source.values.length === 2 &&
    source.ids[0]! === 'hunters_mark_buildup_%_as_explosion_damage_+%_final' &&
    source.ids[1]! === 'hunters_mark_explosion_area_of_effect_+%_final_from_buildup'
  )
    return equation(
      'mark-explosion-buildup-scaling',
      'Hunter’s Mark explosion damage and area from confirmed Heavy Stun buildup caused by Blood Loss',
      'Both sourced bonuses scale linearly to their caps with buildup fraction',
      [amount('Buildup fraction from 0 to 1', 0, 1)],
      ['More damage (%)', 'More area of effect (%)'],
      (fraction) => [source.values[0]! * fraction, source.values[1]! * fraction],
    );
  if (
    source.ids.length === 2 &&
    source.ids[0]! === 'support_momentum_distance_travelled_to_gain_momentum' &&
    source.ids[1]! === 'support_momnetum_damage_+%_final_with_momentum'
  )
    return equation(
      'momentum-more',
      'Remaining supported-skill damage after meeting Momentum travel threshold during this use',
      'If distance moved reaches the sourced threshold, multiply the eligible remaining-use subtotal by (1 + sourced percent / 100)',
      [amount('Distance moved during this use (m)'), amount('Eligible remaining-use damage')],
      ['Modified remaining-use damage'],
      (distance, base) => [
        base * (distance >= source.values[0]! / 10 ? 1 + source.values[1]! / 100 : 1),
      ],
    );
  if (
    source.ids.length === 2 &&
    source.ids[0]! === 'support_randomise_lower_damage_+%_final' &&
    source.ids[1]! === 'support_randomise_higher_damage_+%_final' &&
    source.values[0]! >= -100 &&
    source.values[1]! >= source.values[0]!
  )
    return equation(
      'random-damage-bounds',
      'Damage bounds for skills triggered by supported skills',
      'Apply the sourced less and more endpoints independently to the unmodified damage',
      [amount('Unmodified damage')],
      ['Minimum damage', 'Maximum damage'],
      (base) => [
        (base * (100 + source.values[0]!)) / 100,
        (base * (100 + source.values[1]!)) / 100,
      ],
    );
  if (
    source.ids.length === 2 &&
    source.ids[0]! === 'cascadeable_spells_occur_from_offering' &&
    source.ids[1]! === 'cascadeable_offering_support_offering_casted_spell_damage_+%_final'
  )
    return equation(
      'offering-cascade-damage',
      'Spell damage when its area affects a supported Offering',
      'Damage = ordinary spell damage × (1 + sourced Offering-area more modifier / 100)',
      [amount('Eligible spell damage')],
      ['Damage to Offering area'],
      (base) => [base * (1 + source.values[1]! / 100)],
    );
  if (
    source.ids.length === 2 &&
    source.ids[0]! === 'support_buried_blade_fountain_melee_weapon_damage_+%_final' &&
    source.ids[1]! === 'buried_blade_damage_font_radius'
  ) {
    const percent = source.values[0]!;
    return equation(
      'buried-blade-more',
      'Melee weapon damage per Supported Buried Blade within the sourced radius; maximum five blades',
      'Eligible melee weapon damage × (1 + sourced percent × min(nearby blades, 5) / 100); radius stat uses decimetres',
      [
        amount('Eligible melee weapon damage'),
        count('Supported Buried Blades within radius (2 m)', 0, 100),
      ],
      ['Modified melee weapon damage'],
      (base, blades) => [base * (1 + (percent * Math.min(blades, 5)) / 100)],
    );
  }
  if (
    source.ids.length === 2 &&
    source.ids[0]! === 'dark_whispers_cry_damage_shared_per_affected_target_+%_final' &&
    source.ids[1]! === 'dark_whispers_cry_damage_shared_per_affected_target_+%_final_min'
  ) {
    const perTarget = source.values[0]!;
    const floor = source.values[1]!;
    return equation(
      'linked-life-loss-reduction',
      'Life lost per linked target under Dark Whispers of the Damned',
      'Per-target multiplier = max(sourced floor, 100% + percent per linked target × target count)',
      [amount('Life loss before link penalty'), count('Other linked targets', 0, 100)],
      ['Life lost after link penalty'],
      (life, targets) => [(life * Math.max(100 + floor, 100 + perTarget * targets)) / 100],
    );
  }
  if (
    source.ids.length === 1 &&
    source.values.length === 1 &&
    Number.isSafeInteger(source.values[0]!) &&
    source.values[0]! >= 0
  ) {
    const limits: Readonly<Record<string, string>> = {
      bell_hit_limit: 'Bell destruction hit limit',
      anvil_hit_limit: 'Anvil destruction hit limit',
      blade_vortex_maximum_number_of_hits_per_blade: 'Non-weapon Blade hit lifetime',
      tornado_shot_number_of_hits_allowed: 'Tornado/Vortex hit lifetime',
      broken_stance_hit_limit: 'Broken Stance hit lifetime',
      herald_of_thunder_storm_max_hits: 'Herald of Thunder follow-up attack-hit count',
      empyrean_descent_number_of_explosions: 'Empyrean Descent Star count',
      hexblast_maximum_number_of_explosions: 'Hexblast maximum explosions per cast',
      volcano_slam_unscalable_limit: 'Volcano lifetime slam limit',
    };
    const limitName = limits[source.ids[0]!];
    if (limitName) {
      const cap = source.values[0]!;
      if (source.section === 'quality' || source.section === 'alternate-quality')
        return equation(
          'hit-or-effect-limit',
          limitName,
          'Final limit = user-supplied base limit + this already quality-scaled limit modifier; remaining = max(0, final limit − current use count)',
          [
            count('Base limit before this quality modifier'),
            count('Hits or uses already consumed'),
          ],
          ['Final limit (count)', 'Remaining before limit'],
          (base, used) => [base + cap, Math.max(0, base + cap - used)],
        );
      return equation(
        'hit-or-effect-limit',
        limitName,
        'Remaining = max(0, sourced limit − current use count); no damage or hit rate is inferred',
        [count('Hits or uses already consumed')],
        ['Sourced limit (count)', 'Remaining before limit'],
        (used) => [cap, Math.max(0, cap - used)],
      );
    }
  }
  if (
    source.ids.length === 1 &&
    source.values.length === 1 &&
    source.ids[0]! === 'lightning_damage_roll_always_min_or_max'
  )
    // Endpoints are equiprobable; lucky repeats the endpoint roll and keeps the higher result.
    // Reference: https://poe2db.tw/us/Only_Minimum_or_Maximum_Damage
    return equation(
      'endpoint-roll',
      'Lightning damage outcomes for supported skill Hits',
      'Minimum and maximum are each 50% per roll; a lucky outcome repeats the endpoint roll and keeps the higher value',
      [
        amount('Minimum lightning damage'),
        amount('Maximum lightning damage'),
        count('Endpoint rolls (1 ordinary, 2 lucky)', 1, 2),
      ],
      ['Expected lightning damage'],
      (min, max, rolls) =>
        min <= max ? [min * 0.5 ** rolls + max * (1 - 0.5 ** rolls)] : undefined,
    );
  if (source.ids.length === 1 && source.values.length === 1 && source.values[0]! === 1) {
    const [id] = source.ids;
    if (id === 'display_statset_no_hit_damage')
      return equation(
        'automatic-block-and-parry',
        'While this Buff is active, an incoming Hit is automatically Blocked and its attacker Parried',
        'Each eligible incoming Hit is blocked and creates one Parried application',
        [count('Eligible incoming Hits')],
        ['Blocked Hits', 'Parried applications'],
        (hits) => [hits, hits],
      );
    if (id === 'display_thrown_weapon_is_unusable')
      return equation(
        'thrown-weapon-availability',
        'Attack availability while the thrown weapon is unavailable until recalled',
        'Available attacks = intended attacks × recalled flag',
        [count('Intended attacks'), amount('Weapon recalled (0 or 1)', 0, 1)],
        ['Available attacks'],
        (attacks, recalled) => [attacks * recalled],
      );
    if (
      id === 'additive_thorns_damage_modifiers_apply_to_attack_damage' ||
      id === 'apply_modifiers_to_damage_with_shades' ||
      id === 'thorns_damage_modifiers_apply_to_spell_damage'
    )
      return equation(
        'damage-modifier-routing',
        'Sourced modifier family applies to this exact attack/spell component',
        'Modified component damage = base damage × (1 + supplied net applicable increased modifier / 100)',
        [amount('Base component damage'), amount('Net applicable increased damage (%)', -100)],
        ['Modified component damage'],
        (base, increase) => [(base * (100 + increase)) / 100],
      );
    if (id === 'spell_damage_modifiers_apply_to_skill_dot')
      return equation(
        'spell-modifier-routing',
        'Spell Damage modifiers apply to this skill debuff’s Damage over Time',
        'Modified DoT = base DoT × (1 + supplied net applicable Spell Damage modifier / 100)',
        [
          amount('Base debuff damage per time unit'),
          amount('Net applicable Spell Damage modifier (%)', -100),
        ],
        ['Modified debuff damage per time unit'],
        (base, increase) => [(base * (100 + increase)) / 100],
      );
    if (id === 'attacks_roll_crits_twice')
      // If both bifurcated rolls succeed, Critical Damage Bonus applies twice.
      // Reference: https://poe2db.tw/us/Bifurcated_Critical_Hits
      return equation(
        'bifurcated-critical',
        'Supported attack Critical Hit chance rolls twice; if both succeed, Critical Damage Bonus applies twice',
        'Critical chance = 1 − (1 − p)²; expected damage multiplier = 1 + 2 × p × critical bonus, where p and bonus are fractions',
        [
          amount('Single-roll Critical Hit chance (%)', 0, 100),
          amount('Critical Damage Bonus (%)', 0),
        ],
        ['Bifurcated Critical Hit chance (%)', 'Expected damage multiplier'],
        (p, bonus) => [100 * (1 - (1 - p / 100) ** 2), 1 + (((2 * p) / 100) * bonus) / 100],
      );
  }
  return undefined;
}
