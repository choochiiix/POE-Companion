import type { ComponentSource, Equation } from './rule.ts';
import { amount, count, equation, increased, more } from './rule.ts';

const RATE_IDS = new Set([
  'minion_attack_speed_+%',
  'minion_cast_speed_+%',
  'pain_offering_attack_and_cast_speed_+%',
  'base_cooldown_speed_+%',
  'skill_speed_+%',
  'base_skill_aura_buff_cooldown_recovery_speed_+%_to_apply',
  'base_skill_aura_buff_skill_speed_+%_to_apply',
  'base_skill_buff_banner_attack_speed_+%_to_apply',
  'charge_mastery_skill_speed_+%_with_frenzy_charges',
  'contingency_plan_trap_cooldown_speed_granted_+%',
  'demon_form_grants_cast_speed_+%',
  'mounted_charge_buff_cultural_banner_cooldown_speed_+%',
  'summon_totem_cast_speed_+%',
  'support_cooldown_reduction_cooldown_recovery_+%',
  'support_crescendo_non_final_strike_attack_speed_+%',
  'support_rigwald_attack_speed_+%_in_weapon_set_one',
  'support_rigwald_attack_speed_+%_in_weapon_set_two',
  'totem_skill_attack_speed_+%',
  'totem_skill_cast_speed_+%',
  'totems_attack_speed_+%_per_active_totem',
  'totems_spells_cast_speed_+%_per_active_totem',
  'minion_command_skill_cooldown_speed_+%',
  'active_skill_cooldown_speed_+%_while_in_stealth',
  'bleeding_monsters_attack_speed_+%',
]);
const MORE_IDS = new Set([
  'active_skill_attack_speed_+%_final',
  'active_skill_minion_attack_speed_+%_final',
  'flicker_strike_repeat_attack_speed_+%_final',
  'eviscerate_attack_speed_+%_final_while_flickering',
  'supplementary_stat_container_attack_speed_+%_final',
  'base_cooldown_speed_+%_final',
  'skill_consume_frenzy_charge_to_gain_skill_speed_+%_final',
  'support_spell_totem_cast_speed_+%_final',
  'support_measured_speed_attack_speed_+%_final_per_stack',
  'ground_effects_apply_cooldown_speed_+%_final',
  'base_skill_debuff_action_speed_+%_final_to_inflict',
  'support_ailment_cooldown_ailment_chance_+%_final',
]);
const INTERVAL_IDS = new Set([
  'base_cooldown_modifiable_repeat_interval_ms',
  'base_secondary_cooldown_modifiable_repeat_interval_ms',
  'skill_combat_frenzy_x_ms_cooldown',
  'dangerous_resolve_explosion_cooldown_ms',
  'support_lundaras_gale_base_repeat_interval_ms',
  'support_stunforged_forged_in_flame_base_gain_cooldown_ms',
  'ancestral_advantage_cooldown_ms',
  'ward_remnants_spawn_remnant_on_immobilise_cooldown_ms',
]);

function idSetMatches(source: ComponentSource, ids: readonly string[]): boolean {
  return source.ids.length === ids.length && ids.every((id, i) => source.ids[i] === id);
}

function numeric(source: ComponentSource, i = 0): number | undefined {
  const n = source.values[i];
  return Number.isFinite(n) ? n : undefined;
}

/** Resolve only explicitly recognized tempo stat tuples from the selected source row. */
export function resolveComponent(source: ComponentSource): Equation | undefined {
  if (source.raw.length !== source.ids.length || source.values.length !== source.ids.length) return;
  if (source.ids.length === 1) {
    const id = source.ids[0];
    if (id === undefined) return;
    const value = numeric(source);
    if (value === undefined) return;

    if (RATE_IDS.has(id)) {
      const unit = id.includes('cooldown')
        ? 'Cooldown Recovery Rate'
        : id.includes('cast_speed')
          ? 'Cast Speed'
          : id.includes('skill_speed')
            ? 'Skill Speed'
            : id.includes('action_speed')
              ? 'Action Speed'
              : id.includes('totem')
                ? 'Totem Skill Rate'
                : 'Attack Speed';
      if (
        id === 'totems_attack_speed_+%_per_active_totem' ||
        id === 'totems_spells_cast_speed_+%_per_active_totem'
      ) {
        const actor =
          id === 'totems_spells_cast_speed_+%_per_active_totem'
            ? 'Spells cast by Summoned Totems'
            : 'Attacks by Summoned Totems';
        return equation(
          'speed-per-active-totem',
          `${actor}, each active totem contributes the source's increased ${unit}`,
          `Net increase = per-totem increase × active totem count, modified rate = base rate × (1 + net increase / 100)`,
          [amount('Base rate (actions per second)'), count('Active totems')],
          ['Net increase (%)', 'Modified rate (actions per second)'],
          (base, n) => [n * value, base * (1 + (n * value) / 100)],
        );
      }
      if (unit === 'Cooldown Recovery Rate') {
        return equation(
          'cooldown-recovery-increase',
          `For ${source.gemType === 'support' ? 'supported skills' : 'the skill named by this source'}, apply its stated condition and cooldown scope`,
          'Modified cooldown period = base period × 100 / (100 + other net cooldown recovery rate + this source value). This translates recovery rate into elapsed cooldown time.',
          [
            amount('Base cooldown period (seconds)'),
            amount('Other net cooldown recovery rate (%)', -99.999999),
          ],
          ['Modified cooldown period (seconds)'],
          (period, other) => {
            const recovery = 100 + other + value;
            return recovery > 0 ? [(period * 100) / recovery] : undefined;
          },
        );
      }
      const target = id.includes('minion')
        ? 'minions from this skill'
        : id.includes('totem')
          ? 'Totems created by this skill'
          : id.includes('trap')
            ? 'Traps affected by Contingency Plan'
            : id.includes('banner')
              ? 'Standards created by the mounted charge buff'
              : source.gemType === 'support'
                ? 'Skills linked to this support'
                : source.gemType === 'spirit'
                  ? 'skills affected by this Spirit gem'
                  : 'this skill';
      const condition = id.includes('stealth')
        ? 'only if used while the player has Stealth'
        : id.includes('demon_form')
          ? 'only while the player is in Demon Form'
          : id.includes('weapon_set_one')
            ? 'only when used in Weapon Set I'
            : id.includes('weapon_set_two')
              ? 'only when used in Weapon Set II'
              : id.includes('last_gasp')
                ? 'only while the supported minion life condition is met'
                : id.includes('trinity_skill')
                  ? 'only while all resonance values meet the threshold'
                  : 'under the condition stated by the source';
      return increased(`For ${target}, ${condition}, apply ${unit}`, value, 'actions per second');
    }
    if (MORE_IDS.has(id)) {
      const scope =
        id === 'active_skill_attack_speed_+%_final'
          ? 'Attacks performed by this skill'
          : id === 'active_skill_minion_attack_speed_+%_final'
            ? 'Attacks by minions from this skill'
            : id === 'support_measured_speed_attack_speed_+%_final_per_stack'
              ? 'Attacks by supported skills, per recent use stack'
              : id === 'supplementary_stat_container_attack_speed_+%_final'
                ? 'Attack sequence affected by this stat, with the displayed more or less sign'
                : id === 'base_cooldown_speed_+%_final'
                  ? 'Cooldown Recovery Rate of supported skills, with the stated less modifier'
                  : id === 'support_spell_totem_cast_speed_+%_final'
                    ? 'Cast rate of supported skills used by the applicable totem context'
                    : id === 'ground_effects_apply_cooldown_speed_+%_final'
                      ? 'Cooldown Recovery Rate of enemies standing on Suppressive Ground'
                      : id === 'base_skill_debuff_action_speed_+%_final_to_inflict'
                        ? 'Action Speed of enemies affected by this skill debuff'
                        : id === 'skill_consume_frenzy_charge_to_gain_skill_speed_+%_final'
                          ? 'Skill rate while this supported skill consumes a Frenzy Charge'
                          : 'The source-named attack sequence while its stated condition holds';
      if (id === 'support_measured_speed_attack_speed_+%_final_per_stack') {
        return equation(
          'attack-speed-more-per-stack',
          scope,
          'More Attack Speed (%) = more per stack × recent supported-skill uses, apply as one multiplicative factor',
          [count('Supported-skill uses Recently')],
          ['More Attack Speed (%)'],
          (n) => [n * value],
        );
      }
      if (id === 'support_ailment_cooldown_ailment_chance_+%_final')
        return more(
          'Chance to inflict the eligible ailment before the chance cap',
          value,
          '% chance',
        );
      const unit =
        id === 'base_skill_debuff_action_speed_+%_final_to_inflict'
          ? 'action speed'
          : id === 'ground_effects_apply_cooldown_speed_+%_final' ||
              id === 'base_cooldown_speed_+%_final'
            ? 'cooldown recovery rate'
            : 'actions/s';
      return more(scope, value, unit);
    }
    if (id === 'base_cooldown_count') {
      return equation(
        'cooldown-uses',
        'For the selected skill, add the stated uses to its base maximum, user must confirm this gem effect applies',
        'Base cooldown uses + the source value, no cap inferred',
        [count('Base cooldown uses')],
        ['Maximum cooldown uses'],
        (base) => [base + value],
      );
    }
    if (id === 'gain_cooldown_charge_after_activating_x_wind_blades') {
      if (value <= 0 || !Number.isSafeInteger(value)) return;
      return equation(
        'wind-blades-cooldown-use',
        'For the skill that grants this effect, after causing Wind Blades to activate',
        'Recovered cooldown uses = floor(total Wind Blades activated / source threshold)',
        [count('Wind Blades activated')],
        ['Cooldown uses recovered'],
        (n) => [Math.floor(n / value)],
      );
    }
    if (id === 'restore_%_life_on_skill_use_per_1000_ms_cooldown') {
      if (value < 0) return;
      return equation(
        'life-recovered-from-cooldown-duration',
        'For the supported skill when it is used and enters cooldown',
        'Life recovered = maximum Life × source percent / 100 × cooldown duration (seconds)',
        [amount('Maximum Life'), amount('Cooldown duration (seconds)')],
        ['Life recovered'],
        (life, seconds) => [((life * value) / 100) * seconds],
      );
    }
    if (id === 'support_uhtreds_chalice_buff_on_skill_use_duration_ms_per_1000_ms_cooldown') {
      if (value < 0) return;
      return equation(
        'buff-duration-per-cooldown',
        'When a supported skill is used and enters cooldown',
        'Buff duration (seconds) = cooldown duration (seconds) × source milliseconds / 1000',
        [amount('Supported skill cooldown duration (seconds)')],
        ['Overflowing Chalice duration (seconds)'],
        (seconds) => [(seconds * value) / 1000],
      );
    }
    if (id === 'attack_speed_+%_applies_to_critical_bonus') {
      if (value !== 1) return;
      return equation(
        'attack-speed-increase-applies-to-crit-bonus',
        'For this skill, when its supported critical hit deals damage',
        'Final Critical Damage Bonus (%) = base bonus + other increased bonus + eligible increased Attack Speed. Attack Speed more or less modifiers are not included.',
        [
          amount('Base Critical Damage Bonus (%)'),
          amount('Other increased Critical Damage Bonus (%)', -Number.MAX_SAFE_INTEGER),
          amount('Eligible net increased Attack Speed (%)', -Number.MAX_SAFE_INTEGER),
        ],
        ['Final Critical Damage Bonus (%)'],
        (base, other, speedIncrease) => [base + other + speedIncrease],
      );
    }
    if (id === 'display_no_cooldown_use_if_empowered') {
      if (value !== 1) return;
      return equation(
        'empowered-cooldown-use-exemption',
        'When the selected skill is Empowered',
        'Cooldown uses consumed = 0 while Empowered, otherwise the skill use spends one cooldown use',
        [count('Is the skill Empowered? Enter 1 for yes or 0 for no', 0, 1)],
        ['Cooldown uses consumed'],
        (empowered) => [empowered === 1 ? 0 : 1],
      );
    }
    if (id === 'display_this_skill_cooldown_does_not_recover_during_buff') {
      if (value !== 1) return;
      return equation(
        'cooldown-paused-during-buff',
        'For this skill while the source-named buff or lodged-hammer state is active',
        'Elapsed time to cooldown recovery = base cooldown duration + time spent in the non-recovering state during that cooldown',
        [
          amount('Base cooldown duration (seconds)'),
          amount('Overlapping buff or lodged-state duration (seconds)'),
        ],
        ['Elapsed time until cooldown recovers (seconds)'],
        (base, blocked) => [base + blocked],
      );
    }
    if (id === 'attack_speed_cannot_be_modified') {
      if (value !== 1) return;
      return equation(
        'attack-speed-immutable',
        'For Supercharged Slam Aftershock, Attack Speed modifiers cannot change its base Attack rate',
        'Actual Attack rate remains its base rate. The hypothetical requested rate is shown only to quantify the blocked adjustment.',
        [
          amount('Base Attack rate (attacks per second)'),
          amount('Attempted net Attack Speed modifier (%)', -99.999999),
        ],
        [
          'Actual Attack rate (attacks per second)',
          'Hypothetical rate if modifiers applied (attacks per second)',
        ],
        (base, modifier) => [base, (base * (100 + modifier)) / 100],
      );
    }
    if (id === 'skill_reset_a_cooldown_charge_only_from_empty_on_kill_with_any_skill') {
      if (value !== 1) return;
      return equation(
        'kill-resets-empty-cooldown',
        'When the player kills an enemy while not in Stealth and this skill has no cooldown uses available',
        'On a kill, cooldown uses become their maximum only if the skill starts empty and the player is not in Stealth',
        [
          count('Cooldown uses currently available'),
          count('Maximum cooldown uses'),
          count('Is the player in Stealth? Enter 1 for yes or 0 for no', 0, 1),
          count('Enemy killed? Enter 1 for yes or 0 for no', 0, 1),
        ],
        ['Cooldown uses after the event'],
        (available, maximum, stealth, killed) => {
          if (available > maximum) return undefined;
          return [killed === 1 && stealth === 0 && available === 0 ? maximum : available];
        },
      );
    }
    if (
      id === 'cooldown_recovery_modifiers_also_apply_to_repeat_interval' ||
      id === 'support_lundaras_gale_cooldown_recovery_modifiers_also_apply_to_repeat_interval'
    ) {
      if (value !== 1) return;
      const object = id.startsWith('support_lundaras')
        ? 'Gale trigger frequency'
        : 'the repeat frequency named in the source';
      return equation(
        'cooldown-recovery-applies-to-period',
        `For ${object} when its source-listed cooldown modifiers apply`,
        'New period = base period × 100 / (100 + applicable cooldown recovery increase). Events in a window starting at t=0 = floor(window / new period) + 1',
        [
          amount('Base repeat period (seconds)'),
          amount('Net applicable cooldown recovery rate (%)', -99.999999),
          amount('Observation window (seconds)'),
        ],
        ['Modified repeat period (seconds)', 'Events in observation window'],
        (period, recovery, window) => {
          const nextPeriod = (period * 100) / (100 + recovery);
          return nextPeriod > 0 ? [nextPeriod, Math.floor(window / nextPeriod) + 1] : undefined;
        },
      );
    }
    if (id === 'skill_combat_frenzy_x_ms_cooldown' && source.section === 'alternate-quality') {
      const period = (source.base[id] ?? NaN) + value;
      if (!Number.isFinite(period) || period <= 0) return;
      return equation(
        'combat-frenzy-delay',
        'Frenzy Charge on a qualifying Freeze, Electrocution or Pin',
        'Add the signed quality adjustment to the level delay. Check the next event against that delay.',
        [amount('Since last gain (ms)')],
        ['Delay (ms)', 'Wait remaining (ms)', 'Gain possible (1 = yes)'],
        (ms) => [period, Math.max(0, period - ms), Number(ms >= period)],
      );
    }
    if (INTERVAL_IDS.has(id)) {
      // A negative quality delta cannot be turned into a positive period
      // by taking its absolute value. The Swarm delta exceeds its base.
      if (value <= 0 || source.section.endsWith('quality')) return;
      return equation(
        'interval-ms-to-seconds',
        'Repeat, trigger or gain after the previous event',
        'Count full periods since the last event, before any other resource or target requirements.',
        [amount('Elapsed time (ms)')],
        ['Interval (s)', 'Complete periods', 'Next in (ms)'],
        (elapsed) => [value / 1000, Math.floor(elapsed / value), value - (elapsed % value)],
      );
    }
    if (
      id === 'staff_unleash_cooldown_%_of_cast_time' ||
      id === 'triskelion_cascade_cooldown_%_of_cast_time'
    ) {
      if (value < 0) return;
      return equation(
        'cooldown-from-cast-time',
        'When the source-named empowered skill is used, user supplies that skill cast time',
        'Added cooldown = empowered skill cast time × source percent / 100',
        [amount('Empowered skill cast time (seconds)')],
        ['Added cooldown (seconds)'],
        (castTime) => [(castTime * value) / 100],
      );
    }
    if (id === 'support_double_number_of_cooldown_uses') {
      if (value !== 1) return;
      return equation(
        'double-cooldown-uses',
        'For each supported skill when this support is linked and active',
        'Base maximum cooldown uses × 2',
        [count('Base cooldown uses')],
        ['Maximum cooldown uses'],
        (base) => [base * 2],
      );
    }
    if (
      id === 'attack_speed_modifiers_apply_to_over_time_cost' ||
      id === 'cast_speed_modifiers_apply_to_over_time_cost'
    ) {
      if (value !== 1) return;
      const unit = id.startsWith('attack_speed') ? 'Attack' : 'Cast';
      return equation(
        'speed-modifies-over-time-cost',
        `For this skill's cost while its over-time effect is active, ${unit.toLowerCase()} Speed modifiers affect its cost rate`,
        'Modified cost rate = base cost rate × modified action rate / base action rate, while per-use or finite-use cost stays outside this equation',
        [
          amount('Base cost rate (resource per second)'),
          amount(`Base ${unit.toLowerCase()} rate (actions per second)`),
          amount(`Modified ${unit.toLowerCase()} rate (actions per second)`, 0.000001),
        ],
        ['Modified cost rate (resource per second)'],
        (cost, baseRate, modifiedRate) => [(cost * modifiedRate) / baseRate],
      );
    }
    if (
      id === 'display_no_cooldown_use_if_empowered' ||
      id === 'display_this_skill_cooldown_does_not_recover_during_buff'
    )
      return;
    if (id === 'support_last_gasp_attack_and_cast_speed_+%_while_undying') {
      return increased(
        'For minions created by supported skills while they are Undying, apply this increased Attack and Cast Speed value for the period the Undying condition is active.',
        value,
        'minion actions per second',
      );
    }
    if (id === 'warcry_bypass_cooldown_spending_X_rage_instead_of_endurance_charge') {
      if (value < 0 || !Number.isSafeInteger(value)) return;
      return equation(
        'warcry-rage-cooldown-bypass',
        "When using a supported Warcry with enough Rage to pay this support's source-specific cost",
        'If current Rage ≥ source value, the Warcry bypasses its cooldown and spends the source value in Rage. If Rage is insufficient, bypass eligibility is false and no Rage is spent by this rule.',
        [count('Current Rage')],
        ['Can bypass cooldown (0 or 1)', 'Rage after this rule'],
        (rage) => [rage >= value ? 1 : 0, rage >= value ? rage - value : rage],
      );
    }
  }

  if (
    idSetMatches(source, [
      'alchemists_boon_attack_speed_granted_+%_during_life_flask',
      'alchemists_boon_cast_speed_granted_+%_during_mana_flask',
    ])
  ) {
    const attack = numeric(source, 0),
      cast = numeric(source, 1);
    if (attack === undefined || cast === undefined) return;
    return equation(
      'alchemists-boon-conditional-speed',
      "For the player using Alchemist's Boon while each respective flask effect is active",
      'Life Flask condition adds the first increased Attack Speed value. Mana Flask condition adds the second increased Cast Speed value.',
      [
        amount('Base Attack rate while a Life Flask effect is active'),
        amount('Base Cast rate while a Mana Flask effect is active'),
        amount('Other increased Attack Speed (%)', -Number.MAX_SAFE_INTEGER),
        amount('Other increased Cast Speed (%)', -Number.MAX_SAFE_INTEGER),
      ],
      [
        'Attack rate with Life Flask effect (actions per second)',
        'Cast rate with Mana Flask effect (actions per second)',
      ],
      (attackBase, castBase, otherAttack, otherCast) => [
        (attackBase * (100 + otherAttack + attack / 10)) / 100,
        (castBase * (100 + otherCast + cast / 10)) / 100,
      ],
    );
  }

  if (
    idSetMatches(source, [
      'totem_skill_skill_speed_+%_per_second_of_totem_current_lifetime_up_to_cap',
      'totem_skill_skill_speed_+%_from_totem_current_lifetime_cap',
    ])
  ) {
    const perSecond = numeric(source, 0),
      cap = numeric(source, 1);
    if (perSecond === undefined || cap === undefined || perSecond < 0 || cap < 0) return;
    return equation(
      'totem-lifetime-speed',
      'For a totem created by the supported skill, user confirms its age and that it remains active',
      'Increase (%) = min(age in seconds × increase per second, stated cap)',
      [amount('Totem age (seconds)')],
      ['Increased Skill Speed (%)'],
      (age) => [Math.min(age * perSecond, cap)],
    );
  }

  if (idSetMatches(source, ['active_skill_minion_1%_attack_speed_+%_per_X_player_dexterity'])) {
    const dex = numeric(source, 0);
    if (dex === undefined || dex <= 0 || !Number.isSafeInteger(dex)) return;
    return equation(
      'minion-speed-per-dexterity',
      'For minions created by this skill',
      'Pinned text specifies 1% increased Attack Speed per the source value of player Dexterity. Increase (%) = floor(player Dexterity / Dexterity step)',
      [count('Player Dexterity')],
      ['Increased Attack Speed (%)'],
      (playerDex) => [Math.floor(playerDex / dex)],
    );
  }

  if (
    idSetMatches(source, [
      'base_cooldown_modifiable_repeat_interval_ms',
      'sword_assault_buried_blades_to_consume_per_interval',
    ])
  ) {
    const ms = numeric(source, 0),
      blades = numeric(source, 1);
    if (ms === undefined || blades === undefined || ms <= 0 || blades <= 0) return;
    return equation(
      'buried-blade-interval',
      'For Sword Assault while eligible Buried Blades are available',
      'Consume one batch per complete interval while sufficient Buried Blades remain.',
      [amount('Elapsed time (ms)'), count('Available blades')],
      ['Interval (s)', 'Blades consumed', 'Blades remaining'],
      (time, n) => {
        const used = Math.min(Math.floor(time / ms), Math.floor(n / blades)) * blades;
        return [ms / 1000, used, n - used];
      },
    );
  }
  if (
    idSetMatches(source, [
      'eviscerate_number_of_flickers_per_frenzy_charges_consumed',
      'eviscerate_attack_speed_+%_final_while_flickering',
    ])
  ) {
    const flickers = numeric(source, 0),
      speed = numeric(source, 1);
    if (
      flickers === undefined ||
      speed === undefined ||
      flickers < 0 ||
      !Number.isSafeInteger(flickers)
    )
      return;
    const rule = more(
      'Eviscerate flicker attacks while the skill is flickering',
      speed,
      'attack rate',
    );
    if (!rule) return;
    return equation(
      'eviscerate-flicker-sequence',
      'When Eviscerate consumes Frenzy Charges and enters its flickering sequence',
      'Attack count = strikes per consumed Frenzy Charge × consumed Frenzy Charges. Attack rate during the sequence is modified by the source more factor.',
      [count('Frenzy Charges consumed')],
      ['Flicker attack count', 'Attack rate multiplier'],
      (charges) => [flickers * charges, (100 + speed) / 100],
    );
  }
  if (
    idSetMatches(source, [
      'flicker_strike_additional_flickers_from_power_charges',
      'flicker_strike_repeat_attack_speed_+%_final',
    ])
  ) {
    const flickers = numeric(source, 0),
      speed = numeric(source, 1);
    if (
      flickers === undefined ||
      speed === undefined ||
      flickers < 0 ||
      !Number.isSafeInteger(flickers)
    )
      return;
    return equation(
      'flicker-strike-repeat-sequence',
      'For Flicker Strike additional attacks granted by consumed Power Charges',
      'Additional attacks = additional flickers per Power Charge × Power Charges consumed. Attack rate multiplier = 1 + more Attack Speed / 100.',
      [count('Power Charges consumed')],
      ['Additional attacks', 'Attack rate multiplier'],
      (charges) => [flickers * charges, (100 + speed) / 100],
    );
  }
  if (
    idSetMatches(source, [
      'skill_speed_+%_from_idle_hands_per_number_of_different_spells_used_in_last_x_seconds_by_clone',
      'gain_idle_hands_per_number_of_different_spells_used_in_last_x_seconds_by_clone',
    ])
  ) {
    const percent = numeric(source, 0),
      seconds = numeric(source, 1);
    if (percent === undefined || seconds === undefined || percent < 0 || seconds <= 0) return;
    return equation(
      'puppet-spell-diversity-speed',
      'For the player while affected by Idle Hands from the source-named Puppet spell activity',
      'Increased Skill Speed (%) = per-distinct-spell increase × distinct qualifying spells used in the lookback window.',
      [count('Distinct eligible spells used by Puppets in the lookback window')],
      ['Increased Skill Speed (%)', 'Lookback window (seconds)'],
      (n) => [n * percent, seconds],
    );
  }
  if (
    idSetMatches(source, [
      'ward_remnants_chance_to_spawn_remnant_on_immobilise_%',
      'ward_remnants_spawn_remnant_on_immobilise_cooldown_ms',
    ])
  ) {
    const chance = numeric(source, 0),
      ms = numeric(source, 1);
    if (chance === undefined || ms === undefined || chance < 0 || chance > 100 || ms <= 0) return;
    return equation(
      'ward-remnant-proc-limit',
      'When the player immobilises enemies while the Ward Remnants effect is active',
      'Expected remnants = eligible immobilisations × chance / 100, capped by one eligible proc per cooldown interval. The event cap assumes an observation beginning at t=0.',
      [
        count('Eligible immobilisations in observation window'),
        amount('Observation window (seconds)'),
      ],
      ['Expected remnants', 'Maximum possible proc events'],
      (events, window) => {
        const cap = Math.floor(window / (ms / 1000)) + 1;
        return [(Math.min(events, cap) * chance) / 100, Math.min(events, cap)];
      },
    );
  }
  if (
    idSetMatches(source, [
      'ancestral_advantage_ancestrally_boost_next_X_attacks_on_consuming_parried',
      'ancestral_advantage_cooldown_ms',
    ])
  ) {
    const attacks = numeric(source, 0),
      ms = numeric(source, 1);
    if (
      attacks === undefined ||
      ms === undefined ||
      attacks <= 0 ||
      !Number.isSafeInteger(attacks) ||
      ms <= 0
    )
      return;
    return equation(
      'ancestral-advantage-boost-window',
      'When a supported skill consumes Parried and the per-support cooldown has elapsed',
      'Next eligible Strikes or Slams boosted = source attack count. Ready condition: elapsed time since last activation ≥ cooldown milliseconds / 1000.',
      [
        count('Did the supported skill consume Parried? Enter 1 for yes or 0 for no', 0, 1),
        amount('Seconds since this support last activated'),
      ],
      ['Ancestrally Boosted next attacks available'],
      (consumed, elapsed) => [consumed === 1 && elapsed >= ms / 1000 ? attacks : 0],
    );
  }
  if (idSetMatches(source, ['sandstorm_waltz_attack_speed_+%_final_per_stage'])) {
    const perStage = numeric(source, 0);
    if (perStage === undefined || perStage < 0) return;
    return equation(
      'sandstorm-stage-gain-frequency',
      'For Sandstorm Waltz stage gain while its speed effect is active',
      'Stage gain rate = base rate × (1 + per-stage increase × current stages / 100). The stat also allows Attack Speed modifiers to affect stage gain frequency.',
      [amount('Base stage gain rate (stages per second)'), count('Current stages')],
      ['Modified stage gain rate (stages per second)'],
      (base, stages) => [base * (1 + (perStage * stages) / 100)],
    );
  }
  if (
    idSetMatches(source, ['trinity_skill_speed_+%_while_all_resonance_is_at_least_250_to_grant'])
  ) {
    const value = numeric(source, 0);
    if (value === undefined || value < 0 || source.section !== 'quality') return;
    if (
      source.setId !== 'TrinityPlayer' ||
      source.raw[0] !== 750 ||
      value !== Math.trunc((750 * source.quality) / 1000)
    )
      return;
    return equation(
      'trinity-speed',
      'Trinity quality while total elemental Affinity is at least 250',
      'Sum Fire, Cold and Lightning Affinity. Include the quality increase in the Skill Speed pool at the threshold.',
      [
        amount('Base rate (actions/s)'),
        amount('Other increases (%)', -100),
        count('Fire Affinity'),
        count('Cold Affinity'),
        count('Lightning Affinity'),
      ],
      ['Contribution (%)', 'Rate (actions/s)'],
      (rate, pool, fire, cold, lightning) => {
        const applied = fire + cold + lightning >= 250 ? value : 0;
        return [applied, (rate * (100 + pool + applied)) / 100];
      },
    );
  }
  return;
}
