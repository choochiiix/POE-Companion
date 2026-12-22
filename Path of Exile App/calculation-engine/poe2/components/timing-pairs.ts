import { amount, count, equation } from './rule.ts';
import type { ComponentSource, Equation } from './rule.ts';

const time = amount('Elapsed time (ms)');
const damage = amount('Eligible damage');
const duration = amount('Base duration (ms)');
const increase = amount('Other net increases (%)', -Number.MAX_SAFE_INTEGER);

function eclipse(
  rate: number,
  growth: number | undefined,
  grace: number,
  step: number | undefined,
) {
  if (
    growth === undefined ||
    step === undefined ||
    step <= 0 ||
    grace < 0 ||
    rate < 0 ||
    growth < 0
  )
    return;
  return equation(
    'darkness-drain',
    'Eclipse maintained continuously, ignoring replenishment and depletion',
    'After grace, add the stated percentage of the initial drain each interval. Sum complete intervals and the fraction remaining.',
    [time],
    ['Grace left (ms)', 'Current Darkness/s', 'Cumulative Darkness spent'],
    (ms) => {
      if (ms < grace) return [grace - ms, 0, 0];
      const active = ms - grace;
      const n = Math.floor(active / step);
      const current = (rate * (100 + growth * n)) / 6000;
      const completed = (step * n * rate * (100 + (growth * (n - 1)) / 2)) / 6000000;
      return [0, current, completed + (current * (active % step)) / 1000];
    },
  );
}

function growth(scope: string, per: number, cap: number, units: string, additive = false) {
  if (per < 0 || cap < 0) return;
  return equation(
    'growth',
    scope,
    'Count full seconds. Clamp the growing modifier to its maximum' +
      (additive ? ' before combining other increases.' : ', then apply one more multiplier.'),
    [amount('Initial ' + units), time, ...(additive ? [increase] : [])],
    ['Contribution (%)', 'Modified ' + units],
    (base, ms, pool = 0) => {
      const pct = Math.min(Math.floor(ms / 1000) * per, cap);
      return pct + pool < -100 ? undefined : [pct, (base * (100 + pct + pool)) / 100];
    },
  );
}

function periodic(scope: string, period: number, maximum: number) {
  if (period <= 0 || maximum <= 0) return;
  return equation(
    'capped-intervals',
    scope,
    'Count completed intervals from zero with no losses, removals or resets. Limit to the stated cap.',
    [time],
    ['Interval (s)', 'Events/s before cap', 'Events by now', 'Time to cap (ms)'],
    (ms) => [
      period / 1000,
      1000 / period,
      Math.min(maximum, Math.floor(ms / period)),
      maximum * period,
    ],
  );
}

function radiusWindow(scope: string, radius: number, ms: number) {
  if (ms <= 0 || radius <= 0) return;
  return equation(
    'radius-window',
    scope,
    'Radius units are tenths of a metre. Require distance within radius and time strictly before expiry.',
    [amount('Distance at application (m)'), time],
    ['Remaining inside window (ms)', 'In scope (1 = yes)'],
    (distance, elapsed) => {
      const remaining = distance * 10 <= radius ? Math.max(0, ms - elapsed) : 0;
      return [remaining, Number(remaining > 0)];
    },
  );
}

function timedGain(scope: string, pct: number, ms: number, unit: string, multiplier = false) {
  if (ms <= 0 || pct < 0) return;
  return equation(
    multiplier ? 'timed-more' : 'timed-gain',
    scope,
    'Apply the percentage only while the buff has time remaining. ' +
      (multiplier ? 'Include original damage.' : 'Show only the additional pool.'),
    [damage, time],
    ['Remaining (ms)', unit],
    (base, elapsed) => [
      Math.max(0, ms - elapsed),
      (base * ((multiplier ? 100 : 0) + (elapsed < ms ? pct : 0))) / 100,
    ],
  );
}

export function timingPairs(source: ComponentSource): Equation | undefined {
  const { ids, values, base, setId } = source;
  const a = values[0]!;
  const b = values[1]!;
  const c = values[2]!;
  const d = values[3]!;
  switch (ids.join('|')) {
    case 'active_skill_damage_+%_final|active_skill_quality_duration_+%_final':
      if (a < -100 || b < -100) return;
      return equation(
        'duration-damage',
        'Both quality multipliers on this component',
        'Apply each signed more or less factor to its own subtotal.',
        [damage, duration],
        ['Modified damage', 'Duration (ms)'],
        (hit, ms) => [(hit * (100 + a)) / 100, (ms * (100 + b)) / 100],
      );
    case 'active_skill_damage_+%_final|perfect_timing_window_ms_+%':
      if (a < -100) return;
      return equation(
        'perfect-window',
        'Damage and Perfect Timing window on the same skill',
        'Apply more damage separately from the window length increases.',
        [damage, amount('Base window (ms)'), increase],
        ['Modified damage', 'Window (ms)'],
        (hit, ms, pool) =>
          b + pool < -100 ? undefined : [(hit * (100 + a)) / 100, (ms * (100 + b + pool)) / 100],
      );
    case 'eclipse_base_darkness_drain_per_minute|eclipse_duration_until_darkness_drain_starts_ms': {
      const rate = base.eclipse_base_darkness_drain_per_minute;
      const grace = base.eclipse_duration_until_darkness_drain_starts_ms;
      if (rate === undefined || grace === undefined) return;
      return eclipse(
        rate + a,
        base['eclipse_darkness_drain_+%'],
        grace + b,
        base.eclipse_darkness_drain_update_delay_ms,
      );
    }
    case 'eclipse_base_darkness_drain_per_minute|eclipse_darkness_drain_+%|eclipse_duration_until_darkness_drain_starts_ms|eclipse_darkness_drain_update_delay_ms':
      return eclipse(a, b, c, d);
    case 'active_skill_ground_effect_radius_+%_final_per_second|active_skill_ground_effect_radius_+%_final_per_second_max|quality_display_active_skill_ground_effect_radius_+%_final_per_second_max_is_gem':
      if (c !== 1) return;
      return growth('Radius of the indicated ground effect from this gem', a, b, 'radius (m)');
    case 'active_skill_ground_effect_radius_+%_final_per_second|active_skill_ground_effect_radius_+%_final_per_second_max':
    case 'support_chilly_blade_ground_effect_radius_+%_per_second|support_chilly_blade_ground_effect_radius_+%_max':
    case 'support_ground_effect_radius_+%_final_per_second|support_ground_effect_radius_+%_final_per_second_max':
      return growth('Radius of the indicated ground effect', a, b, 'radius (m)');
    case 'base_active_skill_buff_stack_gain_frequency_ms|maximum_number_of_arctic_armour_stationary_stacks':
      return periodic('Uninterrupted stationary Arctic Armour starting with zero stages', a, b);
    case 'base_skill_effect_duration|quality_display_base_skill_effect_duration_is_gem':
      if (b !== 1 || a < 0) return;
      return equation(
        'gem-window',
        'Effect from the selected gem',
        'The gem marker validates the source. Time remaining falls to zero at expiry.',
        [time],
        ['Duration (s)', 'Remaining (ms)', 'Active (1 = yes)'],
        (ms) => [a / 1000, Math.max(0, a - ms), Number(ms < a)],
      );
    case 'base_skill_effect_duration|quality_display_active_skill_base_area_of_effect_radius_is_gem':
      if (setId !== 'SoulOfferingPlayer' || b !== 1 || a < 0) return;
      return equation(
        'gem-window',
        'Soul Offering spike duration',
        'The pinned Soul Offering data uses this quality marker on its duration line. Time remaining falls to zero at expiry.',
        [time],
        ['Duration (s)', 'Remaining (ms)', 'Active (1 = yes)'],
        (ms) => [a / 1000, Math.max(0, a - ms), Number(ms < a)],
      );
    case 'feast_of_flesh_recover_X_life_per_corpse_consumed|feast_of_flesh_recover_X_mana_per_corpse_consumed|feast_of_flesh_recovery_duration':
      if (c <= 0) return;
      return equation(
        'corpse-recovery',
        'Simultaneous corpse consumption before recovery caps',
        'Multiply each recovery by corpses consumed. Divide by the shared duration for the mean rate.',
        [count('Corpses consumed')],
        ['Life', 'Mana', 'Average Life/s', 'Average Mana/s'],
        (n) => [a * n, b * n, (a * n * 1000) / c, (b * n * 1000) / c],
      );
    case 'self_sacrifice_recover_%_of_sacrificed_life_as_energy_shield|self_sacrifice_energy_shield_recovery_duration_ms':
      if (b <= 0) return;
      return equation(
        'sacrifice-recovery',
        'One Life sacrifice with uninterrupted recovery',
        'Recover the stated percentage of sacrificed Life over the specified duration.',
        [amount('Life sacrificed')],
        ['Total Energy Shield', 'Average Energy Shield/s'],
        (life) => [(life * a) / 100, (life * a * 10) / b],
      );
    case 'serpent_bearer_gains_venom_per_minute|serpent_bearer_maximum_stored_poison_damage':
      if (a < 0 || b <= 0) return;
      return equation(
        'venom-storage',
        'Venom accumulated during a continuous Sprint',
        'Add Venom at the minute rate up to capacity. Stored Venom supplies base physical damage.',
        [amount('Initial Venom', 0, b), amount('Sprint time (s)')],
        ['Venom gained', 'Base physical damage'],
        (start, seconds) => {
          const gain = Math.min(b - start, (a * seconds) / 60);
          return [gain, start + gain];
        },
      );
    case 'skill_attrition_hit_damage_+%_final_vs_rare_or_unique_enemy_per_second_ever_in_presence_up_to_max|skill_attrition_presence_max_seconds':
      // The ID says per second. The pinned 1.0.0 description explicitly says every TWO seconds.
      if (a !== 1 || b < 0) return;
      return equation(
        'attrition',
        'Rare or unique enemy, including earlier time in your Presence',
        'Add 1% more for every completed two seconds, up to the selected level cap.',
        [damage, amount('Cumulative presence (s)')],
        ['More hit damage (%)', 'Modified hit damage'],
        (hit, sec) => {
          const pct = Math.min(b, Math.floor(sec / 2) * a);
          return [pct, (hit * (100 + pct)) / 100];
        },
      );
    case 'base_secondary_skill_effect_duration|base_skill_effect_duration':
    case 'rune_hazard_arming_time_ms|rune_hazard_detonate_time_ms':
      return equation(
        'paired-timers',
        'Independent duration adjustments in listed stat order',
        'Add each adjustment once to its matching timer. Do not sum the two bonuses onto one timer.',
        ids[0] === 'rune_hazard_arming_time_ms'
          ? [
              amount('Base arming time (ms)', Math.max(0, -a)),
              amount('Base detonation time (ms)', Math.max(0, -b)),
            ]
          : [amount('Base secondary duration (ms)'), amount('Base primary duration (ms)')],
        ['First timer (ms)', 'Second timer (ms)'],
        (first, next) => [first + a, next + b],
      );
    case 'base_skill_effect_duration|minion_movement_speed_+%':
      return equation(
        'construct-quality',
        'Bone Construct duration and minion movement',
        'Add flat duration and combine movement speed with other increases.',
        [duration, amount('Base movement speed (m/s)'), increase],
        ['Duration (ms)', 'Movement (m/s)'],
        (ms, speed, pool) =>
          b + pool < -100 ? undefined : [ms + a, (speed * (100 + b + pool)) / 100],
      );
    case 'base_skill_effect_duration|skill_lunar_blessing_extend_buff_by_X_ms_per_rage':
      return equation(
        'rage-duration',
        'Lunar Blessing duration',
        'Extend the base timer by the selected amount per Rage spent.',
        [count('Rage spent')],
        ['Extended duration (ms)'],
        (rage) => [a + b * rage],
      );
    case 'blood_slash_number_of_waves|cyclone_blood_coating_wave_frequency_ms':
    case 'sand_disk_base_number_of_disks_to_create|cyclone_sand_coating_disk_frequency_ms':
      if (a <= 0 || b <= 0) return;
      return equation(
        'wave-count',
        'Continuous channel after the previous wave or disk group',
        'One group per completed interval. Multiply groups by the creation count.',
        [time],
        ['Created per second', 'Created since previous group'],
        (ms) => [(1000 * a) / b, Math.floor(ms / b) * a],
      );
    case 'flamewalker_ignite_proliferation_radius|active_skill_ignite_proliferation_delay_ms':
      return equation(
        'proliferation',
        'Another enemy continuously inside the Ignite spread radius',
        'Require distance in tenths of a metre and continuous time meeting the spread delay.',
        [amount('Greatest distance in window (m)'), time],
        ['Eligible for spread (1 = yes)'],
        (dist, ms) => [Number(dist * 10 <= a && ms >= b)],
      );
    case 'midnight_star_attempt_to_consume_x_ice_seeds_to_create_an_ice_crystal_each_time_you_gain_ice_seeds|unique_nattblom_crystals_per_trigger':
      if (a <= 0 || b <= 0) return;
      return equation(
        'petals',
        'One Arctic Petal gain event before crystal limits',
        'Consume one full batch if affordable. Create the given crystals once per triggering event.',
        [count('Petals after gain')],
        ['Petals remaining', 'Crystals created'],
        (n) => (n < a ? [n, 0] : [n - a, b]),
      );
    case 'redblade_forge_stack_interval_ms|active_skill_base_area_of_effect_radius':
      if (a <= 0 || b <= 0) return;
      return equation(
        'forge-period',
        'Continuous time inside the Molten Sphere radius',
        'Award one stack per complete interval while in range. Radius units are tenths of a metre.',
        [amount('Greatest distance in window (m)'), time],
        ['Stacks generated before cap'],
        (dist, ms) => [dist * 10 <= b ? Math.floor(ms / a) : 0],
      );
    case 'sand_vortex_duration_+%_final_per_newly_created_disk_radius|sand_vortex_maximum_duration_+%_final_per_newly_created_disk_radius':
      return equation(
        'disk-duration',
        'Sand Disks created during this effect',
        'Each full metre of new disk radius adds a percentage to the duration multiplier, up to the cap.',
        [duration, count('Full metres of new disk radius')],
        ['Modified duration (ms)'],
        (ms, metres) => [(ms * (100 + Math.min(b, metres * a))) / 100],
      );
    case 'solaris_spear_pulse_delay_ms|solaris_spear_number_of_pulses':
      return periodic('Pulses of one uninterrupted ground spear', a, b);
    case 'walking_calamity_meteor_frequency_+%_per_enemy_in_walking_calamity_radius|walking_calamity_meteor_frequency_+%_cap':
      return equation(
        'starfall-rate',
        'Enemies in Walking Calamity radius',
        'Exclude the first enemy. Cap this contribution before adding other increases.',
        [amount('Base frequency (/s)'), count('Enemies'), increase],
        ['Contribution (%)', 'Frequency (/s)'],
        (frequency, n, pool) => {
          const pct = Math.min(b, a * Math.max(0, n - 1));
          return pct + pool < -100 ? undefined : [pct, (frequency * (100 + pct + pool)) / 100];
        },
      );
    case 'base_curse_duration_+%|mark_effect_+%':
      return equation(
        'curse-mark-quality',
        'Supported curse and supported mark treated separately',
        'Add each quality contribution to the appropriate increases including the base support terms.',
        [
          duration,
          amount('Other curse duration increases (%)', -100),
          amount('Base mark effect'),
          amount('Other mark effect increases (%)', -100),
        ],
        ['Curse duration (ms)', 'Mark effect'],
        (ms, curse, effect, mark) => [
          (ms * (100 + curse + a)) / 100,
          (effect * (100 + mark + b)) / 100,
        ],
      );
    case 'active_skill_base_secondary_area_of_effect_radius|base_secondary_skill_effect_duration':
      return radiusWindow('Allied buff from one explosion', a, b);
    case 'support_shocking_leap_shocked_ground_duration_ms|support_shocking_leap_shocked_ground_radius':
      return radiusWindow('Shocked Ground from one qualifying critical hit per use', b, a);
    case 'support_fiery_demise_buff_grant_minimum_added_fire_damage|support_fiery_demise_buff_grant_maximum_added_fire_damage|support_fiery_demise_base_buff_duration':
      if (a < 0 || b < a || c <= 0) return;
      return equation(
        'timed-fire',
        'Attack after a qualifying killing blow',
        'While active, add both Fire endpoints to the corresponding base values before multipliers.',
        [amount('Base Fire minimum'), amount('Base Fire maximum'), time],
        ['Fire minimum', 'Fire maximum'],
        (min, max, ms) => (max < min ? undefined : ms < c ? [min + a, max + b] : [min, max]),
      );
    case 'base_warcry_echo_X_times|warcry_echo_delay_ms_from_support':
      return periodic('Echoes following the original warcry', b, a);
    case 'conditional_skill_additional_usages_after_meeting_requirement|conditional_skill_additional_usages_duration_ms':
      return equation(
        'extra-uses-window',
        'Following a use that met all requirements',
        'Consume only additional uses. Discard unspent uses at expiry.',
        [count('Additional uses already spent', 0, a), time],
        ['Additional uses left'],
        (n, ms) => [ms < b ? a - n : 0],
      );
    case 'create_life_remnant_on_melee_kill_bleeding_enemy_%|rip_support_life_regeneration_rate_+%|rip_support_buff_base_duration':
      if (a !== 100 || b <= 0 || c <= 0) return;
      return equation(
        'remnant-regeneration',
        'One eligible kill per collected remnant, simultaneous collections',
        'Create one per kill. Timed regeneration contributions stack to 100% increased.',
        [
          count('Eligible kills'),
          count('Remnants collected from those kills'),
          time,
          amount('Base Life regeneration/s'),
          increase,
        ],
        ['Remnants created', 'Increase (%)', 'Life/s'],
        (kills, collected, ms, regen, pool) => {
          if (collected > kills) return;
          const pct = ms < c ? Math.min(100, collected * b) : 0;
          if (pct + pool < -100) return;
          return [kills, pct, (regen * (100 + pool + pct)) / 100];
        },
      );
    case 'doedre_cursed_ground_toad_spawn_interval_ms|max_toads_per_doedre_cursed_ground':
      return periodic('Witchtoads on one Cursed Ground patch', a, b);
    case 'skill_area_of_effect_+%_per_second_of_storm_current_lifetime_up_to_cap|skill_area_of_effect_+%_from_storm_current_lifetime_cap':
      return growth('Storm area from its current lifetime', a, b, 'area (m²)', true);
    case 'support_arcane_surge_gain_buff_on_%_of_maximum_mana_use_threshold|support_arcane_surge_base_duration_ms':
      if (a <= 0 || b <= 0) return;
      return equation(
        'arcane-surge',
        'First threshold crossing, without refresh',
        'Compare accumulated supported spending with the maximum Mana threshold. Expire after the buff duration.',
        [amount('Maximum Mana', 1), amount('Mana spent'), amount('Since crossing if reached (ms)')],
        ['Additional Mana required', 'Arcane Surge remaining (ms)'],
        (maximum, spent, ms) => {
          const missing = Math.max(0, (maximum * a) / 100 - spent);
          return [missing, missing > 0 ? 0 : Math.max(0, b - ms)];
        },
      );
    case 'support_blazing_crits_gain_%_fire_damage_with_attacks_on_critical_hit|support_blazing_crits_base_duration_ms':
      return timedGain('Attack during the critical hit buff', a, b, 'Additional Fire damage');
    case 'support_chanelling_damage_+%_final_per_second_channelling|support_channelling_damage_cap':
      return growth('Uninterrupted supported channel', a, b, 'damage');
    case 'support_create_jagged_ground_if_consumed_endurance_charge|support_jagged_ground_base_duration_ms':
      if (a !== 1) return;
      return equation(
        'jagged-ground-window',
        'Supported use that can consume an Endurance Charge',
        'Create ground only on spending a charge. Remove at expiry.',
        [count('Charges consumed'), time],
        ['Jagged Ground remaining (ms)'],
        (n, ms) => [n > 0 ? Math.max(0, b - ms) : 0],
      );
    case 'support_fury_buff_grant_%_added_physical_damage|support_fury_base_buff_duration':
      return timedGain('Damage during the Heavy Stun buff', a, b, 'Additional physical damage');
    case 'support_healing_runes_maximum_ward_spent_per_pulse_%|support_healing_runes_healing_pulse_interval_ms|support_healing_runes_healing_per_ward_spent_%':
      if (b <= 0 || a < 0 || a > 100) return;
      return equation(
        'rune-heal',
        'Uninterrupted Healing Runes, no ward replenishment',
        'Spend up to the percentage of maximum Ward each full interval. Total healing scales with actual loss.',
        [amount('Maximum Runic Ward'), amount('Initial Runic Ward'), time],
        ['Pulses', 'Ward spent', 'Total ally healing before caps'],
        (max, initial, ms) => {
          if (initial > max) return;
          const n = Math.floor(ms / b);
          const spent = Math.min(initial, (max * a * n) / 100);
          return [n, spent, (spent * c) / 100];
        },
      );
    case 'support_innervate_buff_grant_%_added_lightning_attack_damage|support_innervate_buff_base_duration_ms':
      return timedGain(
        'Damage during the Shock or Electrocution buff',
        a,
        b,
        'Additional Lightning damage',
      );
    case 'support_measured_speed_maximum_stacks|support_measured_speed_disabled_ms':
      if (a <= 0 || b <= 0) return;
      return equation(
        'lockout-window',
        'Usage limit evaluated at the most recent use',
        'Reach the use threshold in four seconds to start the lockout from that use.',
        [count('Uses in that four-second window'), amount('Time since that use (ms)')],
        ['Lockout remaining (ms)'],
        (n, ms) => [n >= a ? Math.max(0, b - ms) : 0],
      );
    case 'support_stunning_magic_grant_spell_damage_+%_final_buff_on_heavy_stunning|support_stunning_magic_buff_duration_ms':
      return timedGain(
        'Spell cast during the Heavy Stun buff',
        a,
        b,
        'Modified spell damage',
        true,
      );
    case 'support_trigger_buried_blade_on_hit_%|support_trigger_buried_blade_on_hit_base_minimum_interval_ms':
      if (a < 0 || a > 100 || b <= 0) return;
      return equation(
        'trigger-roll',
        'One qualifying hit after a prior Buried Blade trigger',
        'Suppress rolls before the minimum interval. The first eligible hit uses the source chance.',
        [amount('Since previous trigger (ms)')],
        ['Chance on this hit (%)', 'Minimum wait (ms)'],
        (ms) => [ms >= b ? a : 0, Math.max(0, b - ms)],
      );
    case 'targets_electrocuted_by_you_gain_1_jolt_per_second|jolt_lightning_damage_taken_+%_per_stack':
      if (a !== 1) return;
      return equation(
        'jolts',
        'One supported Electrocution, no refresh',
        'Gain one Jolt per full second to six. Retain the final count for one more effect duration.',
        [duration, time, amount('Base Lightning damage taken'), increase],
        ['Jolts', 'Increased damage taken (%)', 'Lightning damage taken'],
        (duration, ms, lightning, pool) => {
          const n = ms >= duration * 2 ? 0 : Math.min(6, Math.floor(Math.min(duration, ms) / 1000));
          if (n * b + pool < -100) return;
          return [n, n * b, (lightning * (100 + n * b + pool)) / 100];
        },
      );
  }
}
