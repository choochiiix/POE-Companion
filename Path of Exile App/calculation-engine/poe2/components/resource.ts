import {
  amount,
  count,
  equation,
  increased,
  more,
  type ComponentSource,
  type Equation,
} from './rule.ts';

const increasedPools: Readonly<Record<string, readonly [string, string]>> = {
  'water_djinn_mana_wave_mana_regeneration_rate_+%': [
    'Nearby allies during Navira’s Calming after commanding the Djinn',
    'Mana regeneration rate',
  ],
  'base_ward_cost_efficiency_+%': [
    "While calculating this skill or support's Runic Ward cost, divide the applicable cost subtotal by 1 plus Cost Efficiency.",
    'Runic Ward cost',
  ],
  'time_of_need_global_life_regeneration_rate_granted_+%': [
    'While Time of Need is active on the player, apply its Life Regeneration Rate bonus.',
    'Life Regeneration Rate',
  ],
  'skill_base_rage_effect_+%_to_apply': [
    'While the skill-granted Rage effect buff is active on the player, apply its Rage effect bonus.',
    'Rage effect',
  ],
  'base_skill_cost_efficiency_+%': [
    'While this Spirit gem support is active, divide the supported skill cost subtotal by 1 plus Cost Efficiency.',
    'supported-skill cost',
  ],
  'support_clarity_mana_regeneration_rate_+%': [
    "While the supported skill is active, apply Clarity support's Mana Regeneration Rate bonus.",
    'Mana Regeneration Rate',
  ],
  'support_attack_damage_spirit_cost_attack_damage_+%_on_low_life': [
    'While the supported skill is active and the player is Low Life, apply the Attack Damage bonus.',
    'Attack Damage',
  ],
  'support_thorns_spirit_cost_thorns_damage_+%': [
    "While the supported skill is active, apply Thornskin support's Thorns Damage bonus.",
    'Thorns Damage',
  ],
  'support_herbalism_life_recovery_+%_from_life_flasks': [
    'While the supported skill is active and a Life Flask recovers the player, apply the recovery bonus.',
    'Life Flask recovery',
  ],
  'herald_of_blood_global_physical_damage_granted_+%': [
    'While the Herald of Blood buff is active on the player, apply its Physical damage increase.',
    'Physical damage',
  ],
  'ice_crystal_maximum_life_+%': [
    'For Ice Crystals created by this skill, apply the increased Life modifier.',
    'Ice Crystal Life',
  ],
  'shade_maximum_life_+%': [
    'For Shades created by this skill, apply the increased maximum Life modifier.',
    'Shade maximum Life',
  ],
  'power_offering_buff_spell_damage_+%': [
    'While the Power Offering buff affects the player, apply its Spell damage increase.',
    'Spell damage',
  ],
  'damage_+%_if_consumed_frenzy_charge_recently': [
    'If the player has consumed a Frenzy Charge Recently, apply the granted Damage increase.',
    'Damage',
  ],
  'skill_igneous_shield_grants_block_chance_+%': [
    'While the Igneous Shield buff is active, apply its Block Chance increase.',
    'Block chance',
  ],
};

const morePools: Readonly<Record<string, readonly [string, string]>> = {
  'skill_count_as_consuming_darkness_amount_+%_final': [
    'Effect of Darkness consumed by a supported skill',
    'counted Darkness consumed',
  ],
  'meditate_energy_shield_recharge_rate_+%_final': [
    'While the player is under Meditate, apply this gem stat to Energy Shield recharge rate.',
    'Energy Shield recharge rate',
  ],
  'support_glacier_ice_crystal_maximum_life_+%_final': [
    'For Ice Crystals created by supported skills, apply the more-Life multiplier.',
    'Ice Crystal Life',
  ],
  'support_icicle_ice_crystal_maximum_life_+%_final': [
    'For Ice Crystals created by supported skills, apply the less-Life multiplier.',
    'Ice Crystal Life',
  ],
  'support_greatwood_maximum_life_+%_final': [
    'For Totems created by supported skills, apply the more-Life multiplier.',
    'Totem Life',
  ],
  'support_charm_charges_gained_+%_final_from_killing_blow': [
    'On a killing blow from a supported skill, apply the more-Charm-charge multiplier to charges granted.',
    'Charm charges gained',
  ],
  'support_life_flask_charges_gained_+%_final_from_killing_blow': [
    'On a killing blow from a supported skill, apply the more-Life-Flask-charge multiplier to charges granted.',
    'Life Flask charges gained',
  ],
  'support_mana_flask_charges_gained_+%_final_from_killing_blow': [
    'On a killing blow from a supported skill, apply the more-Mana-Flask-charge multiplier to charges granted.',
    'Mana Flask charges gained',
  ],
  'support_shade_maximum_life_+%_final': [
    'For Shades created by supported skills, apply the more maximum-Life multiplier.',
    'Shade maximum Life',
  ],
};

const perCountMore: Readonly<Record<string, readonly [string, string, string, number]>> = {
  'arctic_tomb_armour_+%_final_per_stage': [
    'For the player under Arctic Tomb, while the stated Stages are active, calculate the Armour more factor.',
    'Armour',
    'Arctic Tomb Stages',
    20,
  ],
  'scavenged_plating_armour_+%_final_per_stack': [
    'For the player with Scavenged Plating, calculate the Armour more factor from active stacks.',
    'Armour',
    'Scavenged Plating stacks',
    100,
  ],
  'circle_of_power_spell_damage_+%_final_per_stage': [
    'While Circle of Power is active, calculate the Spell damage more factor from Stages.',
    'Spell damage',
    'Circle of Power Stages',
    100,
  ],
  'sacred_ground_armour_evasion_energy_shield_+%_final_per_stage': [
    'While the player is on Sacred Ground, calculate the per-Stage more factor for each listed defense.',
    'Armour, Evasion and Energy Shield',
    'Sacred Ground Stages',
    100,
  ],
  'lightning_strike_damage_+%_final_per_power_charge': [
    'For Lightning Strike, while the stated Power Charges are consumed, calculate the more Damage factors.',
    'Damage',
    'Power Charges consumed',
    100,
  ],
  'wind_dancer_evasion_rating_+%_final_per_stage': [
    'While Wind Dancer has the stated active Stages, calculate its Evasion Rating more factor.',
    'Evasion Rating',
    'Active Wind Dancer Stages',
    100,
  ],
};

const capacityNouns: Readonly<Record<string, string>> = {
  sharpened_blades_max_stacks: 'Honed Edge stacks',
  base_number_of_earthquakes_allowed: 'Jagged Ground patches',
  base_number_of_overcharged_spears_allowed: 'lodged Spears',
  base_number_of_power_offerings_allowed: 'Power Offerings',
  base_number_of_shield_walls_allowed: 'active Earthen Shield Walls',
  base_number_of_sigil_of_power_allowed: 'active Sigils of Power',
  base_number_of_verisium_runes_allowed: 'active Verisium Manifestations',
  maximum_curse_zones_allowed: 'Cursed Ground areas',
  ritual_of_power_maximum_number_of_rituals: 'active rituals',
  rune_hazard_base_number_of_runes_allowed: 'active Runes',
  support_static_charge_maximum_charge: 'Voltaic Charge',
  maximum_number_of_arctic_armour_stationary_stacks: 'Arctic Armour Stages',
  maximum_beetle_swarm_beetles_allowed: 'Beetles',
  'skill_buff_grants_maximum_jagged_edges_+': 'Jagged Edge shards',
  base_number_of_remote_spear_mines_allowed: 'lodged Spears',
};

const shieldDamageTuples: Readonly<Record<string, readonly [string, number]>> = {
  'off_hand_minimum_added_fire_damage_per_15_shield_armour|off_hand_maximum_added_fire_damage_per_15_shield_armour':
    ['Armour on Shield', 15],
  'off_hand_minimum_added_fire_damage_per_15_shield_evasion|off_hand_maximum_added_fire_damage_per_15_shield_evasion':
    ['Evasion Rating on Shield', 15],
  'off_hand_minimum_added_physical_damage_per_15_shield_armour_and_evasion_rating|off_hand_maximum_added_physical_damage_per_15_shield_armour_and_evasion_rating':
    ['Armour or Evasion Rating on Shield', 15],
  'off_hand_minimum_added_physical_damage_per_15_shield_armour|off_hand_maximum_added_physical_damage_per_15_shield_armour':
    ['Armour on Shield', 15],
  'off_hand_minimum_added_physical_damage_per_5_shield_armour_and_evasion_rating|off_hand_maximum_added_physical_damage_per_5_shield_armour_and_evasion_rating':
    ['Armour or Evasion Rating on Shield', 5],
  'off_hand_minimum_added_physical_damage_per_5_shield_armour|off_hand_maximum_added_physical_damage_per_5_shield_armour':
    ['Armour on Shield', 5],
};

/** Exact, independently evaluable resource terms from the pinned gem data. */
function comboRequirement(required: number): Equation | undefined {
  if (!Number.isSafeInteger(required) || required <= 0) return;
  return equation(
    'combo-affordability',
    'Combo requirement for one use with the same weapon set',
    'Check the current Combo against the effective requirement. Other restrictions and future Combo gains are separate.',
    [count('Available Combo')],
    ['Combo required', 'Missing Combo', 'Requirement met (1 = yes)'],
    (n) => [required, Math.max(0, required - n), Number(n >= required)],
  );
}

export function resolveComponent(source: ComponentSource): Equation | undefined {
  if (
    source.setId === 'EchoingStrikesPlayer' &&
    source.section === 'static' &&
    source.ids.length === 2 &&
    source.ids[0] === 'skill_echoing_strikes_spawn_x_duplicants_per_frenzy_charge_consumed' &&
    source.ids[1] === 'skill_echoing_strikes_spawn_x_duplicants' &&
    source.values.length === 2
  ) {
    const perCharge = source.values[0],
      base = source.values[1];
    if (perCharge === undefined || base === undefined) return;
    return equation(
      'echoing-strikes-afterimage-count',
      'For Echoing Strikes, calculate afterimages from base count and Frenzy Charges consumed.',
      'Afterimages = base count + (Frenzy Charges consumed × afterimages per Charge)',
      [count('Frenzy Charges consumed', 0, 100)],
      ['Afterimages created'],
      (charges) => [base + charges * perCharge],
    );
  }
  if (
    source.setId === 'DestructiveLinkSkeletonBombadierMinion' &&
    source.section === 'static' &&
    source.ids.length === 2 &&
    source.ids[0] === 'arsonist_destructive_link_%_of_life_as_fire_damage' &&
    source.ids[1] === 'quality_display_arsonist_is_gem' &&
    source.values.length === 2
  ) {
    const percent = source.values[0];
    if (percent === undefined) return;
    return equation(
      'fire-damage-from-minion-life',
      "For the linked Arsonist minion, calculate added Fire damage from that minion's maximum Life.",
      'Linked minion maximum Life × percentage / 100',
      [amount('Linked minion maximum Life')],
      ['Additional Fire damage'],
      (life) => [(life * percent) / 100],
    );
  }
  const shieldDamage = shieldDamageTuples[source.ids.join('|')];
  if (shieldDamage && source.values.length === 2) {
    const min = source.values[0],
      max = source.values[1];
    if (min === undefined || max === undefined || max < min) return;
    return equation(
      'added-damage-from-shield-rating',
      "For the selected shield skill, calculate the added damage from the relevant defensive rating on the player's Shield.",
      'Floor(Shield rating / rating step) × source minimum and maximum damage per step',
      [amount(shieldDamage[0])],
      ['Minimum added damage', 'Maximum added damage'],
      (rating) => {
        const steps = Math.floor(rating / shieldDamage[1]);
        return [min * steps, max * steps];
      },
    );
  }
  if (
    source.setId === 'PinnacleOfPowerPlayer' &&
    source.section === 'static' &&
    source.ids.length === 2 &&
    source.ids[0] === 'elemental_power_elemental_damage_+%_final_per_power_charge' &&
    source.ids[1] ===
      'quality_stat_elemental_power_elemental_damage_+%_final_per_power_charge_is_gem' &&
    source.values.length === 2
  ) {
    const perCharge = source.values[0];
    if (perCharge === undefined) return;
    return equation(
      'elemental-damage-per-power-charge',
      'While Pinnacle of Power applies to consumed Power Charges, calculate the Elemental Damage more factor per charge.',
      'Eligible Elemental damage subtotal × (1 + per-Charge more percentage × consumed Charges / 100)',
      [amount('Eligible Elemental damage subtotal'), count('Power Charges consumed', 0, 100)],
      ['Modified Elemental damage subtotal'],
      (damage, charges) => [damage * (1 + (perCharge * charges) / 100)],
    );
  }
  if (
    source.setId === 'QueensProcessionReservationPlayer' &&
    source.section === 'level' &&
    source.ids.length === 3 &&
    source.ids[0] === 'active_skill_minimum_physical_self_damage_to_take' &&
    source.ids[1] === 'active_skill_maximum_physical_self_damage_to_take' &&
    source.ids[2] === 'maximum_locust_stacks' &&
    source.values.length === 3
  ) {
    const minHit = source.values[0],
      maxHit = source.values[1],
      maxStacks = source.values[2];
    if (minHit === undefined || maxHit === undefined || maxStacks === undefined || minHit > maxHit)
      return;
    return equation(
      'swarm-hit-self-damage-and-stacks',
      "When Swarm Hits at least one target, report its Physical self-damage range and the resulting Swarm's Advance stack count.",
      'Self-damage range is the source minimum to maximum; stack count is min(current stacks + 1, maximum)',
      [
        count('Targets hit', 0, 1000000),
        count("Current Swarm's Advance stacks", 0, Math.floor(maxStacks)),
      ],
      [
        'Minimum Physical self-damage',
        'Maximum Physical self-damage',
        "Updated Swarm's Advance stacks",
      ],
      (targets, stacks) =>
        targets > 0 ? [minHit, maxHit, Math.min(stacks + 1, maxStacks)] : [0, 0, stacks],
    );
  }
  if (
    source.setId === 'EarthquakePlayer' &&
    source.section === 'level' &&
    source.ids.length === 2 &&
    source.ids[0] === 'base_number_of_earthquakes_allowed' &&
    source.ids[1] === 'quality_display_earthquake_is_gem' &&
    source.values.length === 2
  ) {
    const cap = source.values[0];
    if (cap === undefined) return;
    return equation(
      'remaining-jagged-ground-capacity',
      'For Earthquake, calculate remaining Jagged Ground patch capacity under the level-specific cap.',
      'Maximum patches - active patches',
      [count('Active Jagged Ground patches', 0, Math.floor(cap))],
      ['Remaining Jagged Ground patch capacity'],
      (active) => [cap - active],
    );
  }
  if (
    source.setId === 'ShieldWallPlayer' &&
    source.section === 'level' &&
    source.ids.length === 2 &&
    source.ids[0] === 'shield_wall_maximum_life' &&
    source.ids[1] === 'shield_wall_segment_display_stat' &&
    source.values.length === 2
  ) {
    const segmentLife = source.values[0];
    if (segmentLife === undefined) return;
    return equation(
      'shield-wall-total-life',
      'For the active Shield Wall segments, calculate combined maximum Life using the level-specific Life per segment.',
      'Active segments × maximum Life per segment',
      [count('Active Shield Wall segments', 0, 100)],
      ['Combined Shield Wall maximum Life'],
      (segments) => [segments * segmentLife],
    );
  }
  if (
    source.setId === 'ChargedStaffPlayer' &&
    source.section === 'level' &&
    source.ids.length === 2 &&
    source.ids[0] === 'charged_staff_attack_minimum_added_lightning_damage_per_stack' &&
    source.ids[1] === 'charged_staff_attack_maximum_added_lightning_damage_per_stack' &&
    source.values.length === 2
  ) {
    const min = source.values[0],
      max = source.values[1];
    if (min === undefined || max === undefined || min > max) return;
    return equation(
      'added-lightning-damage-per-power-charge',
      'For the Charged Staff Quarterstaff Attack buff, calculate added Lightning damage from the number of Power Charges consumed.',
      'Power Charges consumed × source minimum and maximum added damage per Charge',
      [count('Power Charges consumed', 0, 100)],
      ['Minimum added Lightning damage', 'Maximum added Lightning damage'],
      (charges) => [min * charges, max * charges],
    );
  }
  if (
    ['NightfallEmbraceTheFallPlayer', 'NightfallSoaringMidnightPlayer'].includes(source.setId) &&
    source.section === 'level' &&
    source.ids.length === 2 &&
    source.ids[0] === 'off_hand_minimum_added_physical_damage_per_15_shield_armour' &&
    source.ids[1] === 'off_hand_maximum_added_physical_damage_per_15_shield_armour' &&
    source.values.length === 2
  ) {
    const min = source.values[0],
      max = source.values[1];
    if (min === undefined || max === undefined || min > max) return;
    return equation(
      'physical-damage-per-shield-armour',
      "For Nightfall, calculate added Physical damage from Armour on the player's Shield.",
      'Floor(Shield Armour / 15) × source minimum and maximum damage per 15 Armour',
      [amount('Armour on Shield')],
      ['Minimum added Physical damage', 'Maximum added Physical damage'],
      (armour) => {
        const steps = Math.floor(armour / 15);
        return [min * steps, max * steps];
      },
    );
  }
  if (
    source.setId === 'SlicingWindsPlayer' &&
    source.section === 'level' &&
    source.ids.length === 2 &&
    source.ids[0] === 'skill_charged_sword_buff_minimum_physical_damage' &&
    source.ids[1] === 'skill_charged_sword_buff_maximum_physical_damage' &&
    source.values.length === 2
  ) {
    const min = source.values[0],
      max = source.values[1];
    if (min === undefined || max === undefined || min > max) return;
    return equation(
      'added-physical-damage-per-frenzy-charge',
      'While the Slicing Winds buff applies, calculate added Sword Attack Physical damage from Frenzy Charges consumed.',
      'Frenzy Charges consumed × source minimum and maximum added damage per Charge',
      [count('Frenzy Charges consumed', 0, 100)],
      ['Minimum added Physical damage', 'Maximum added Physical damage'],
      (charges) => [min * charges, max * charges],
    );
  }
  if (
    source.setId === 'PerforateFinalStrikeBloodSlashPlayer' &&
    source.section === 'static' &&
    source.ids.length === 2 &&
    source.ids[0] === 'blood_slash_nova' &&
    source.ids[1] === 'blood_slash_number_of_waves' &&
    source.values.length === 2
  ) {
    const waves = source.values[1];
    if (waves === undefined) return;
    return equation(
      'blood-slash-wave-count',
      'For each Blood Slash nova, calculate waves released from the source count.',
      'Novas × waves per nova',
      [count('Blood Slash novas', 0, 1000000)],
      ['Waves released'],
      (novas) => [novas * waves],
    );
  }
  if (
    source.setId === 'SuperchargedSlamPlayer' &&
    source.section === 'static' &&
    source.ids.length === 2 &&
    source.ids[0] === 'channelled_slam_max_stages' &&
    source.ids[1] === 'quality_display_supercharged_slam_is_gem' &&
    source.values.length === 2
  ) {
    const cap = source.values[0];
    if (cap === undefined) return;
    return equation(
      'remaining-channelled-slam-stage-capacity',
      'For Supercharged Slam, calculate remaining stage capacity under its maximum.',
      'Maximum Stages - current Stages',
      [count('Current Supercharged Slam Stages', 0, Math.floor(cap))],
      ['Remaining Supercharged Slam Stage capacity'],
      (stages) => [cap - stages],
    );
  }
  if (
    source.setId === 'MoltenCrashPlayer' &&
    source.section === 'static' &&
    source.ids.length === 2 &&
    source.ids[0] === 'molten_crash_number_of_additional_fissures_from_rage_consumption' &&
    source.ids[1] === 'molten_crash_optionally_consume_X_rage_for_fissures' &&
    source.values.length === 2
  ) {
    const fissures = source.values[0],
      rageCost = source.values[1];
    if (fissures === undefined || rageCost === undefined || rageCost <= 0) return;
    return equation(
      'molten-crash-fissures-from-rage',
      'When Molten Crash lands with enough Rage, calculate the additional Fissure and Rage cost.',
      'Fissures = floor(Rage available / Rage cost) × Fissures per paid step; Rage spent = steps × Rage cost',
      [amount('Rage available')],
      ['Additional Fissures created', 'Rage spent'],
      (rage) => {
        const steps = Math.floor(rage / rageCost);
        return [steps * fissures, steps * rageCost];
      },
    );
  }
  if (
    source.setId === 'MantraOfDestructionPlayer' &&
    source.section === 'static' &&
    source.ids.length === 2 &&
    source.ids[0] === 'active_skill_required_number_of_combo_stacks' &&
    source.ids[1] === 'quality_display_active_skill_required_number_of_combo_stacks_is_gem' &&
    source.values.length === 2
  ) {
    if (source.values[1] !== 1) return;
    return comboRequirement(source.values[0]!);
  }
  if (
    source.setId === 'ShieldWallPlayer' &&
    source.section === 'static' &&
    source.ids.length === 2 &&
    source.ids[0] === 'base_number_of_shield_walls_allowed' &&
    source.ids[1] === 'quality_display_shield_wall_is_gem' &&
    source.values.length === 2
  ) {
    const cap = source.values[0];
    if (cap === undefined) return;
    return equation(
      'remaining-shield-wall-capacity',
      'Calculate available active Earthen Shield Wall capacity under the supported skill limit.',
      'Maximum active Shield Walls - current active Shield Walls',
      [count('Current active Shield Walls', 0, Math.floor(cap))],
      ['Remaining active Shield Wall capacity'],
      (active) => [cap - active],
    );
  }
  if (
    source.setId === 'ExsanguinatePlayer' &&
    source.section === 'static' &&
    source.ids.length === 2 &&
    source.ids[0] === 'blood_tendrils_beam_count' &&
    source.ids[1] === 'quality_display_exsanguinate_beam_targets_is_gem' &&
    source.values.length === 2
  ) {
    const cap = source.values[0];
    if (cap === undefined) return;
    return equation(
      'blood-tendril-target-cap',
      'For Exsanguinate, calculate the maximum number of targets hit by tendrils under its target cap.',
      'Minimum of valid targets and target cap',
      [count('Available valid targets', 0, 1000000)],
      ['Targets hit'],
      (targets) => [Math.min(targets, cap)],
    );
  }
  if (
    source.setId === 'SupportClashPlayer' &&
    source.section === 'static' &&
    source.ids.length === 2 &&
    source.ids[0] === 'support_melee_damage_+%_final_vs_higher_percent_life_target' &&
    source.ids[1] === 'support_melee_damage_+%_final_vs_lower_percent_life_target' &&
    source.values.length === 2
  ) {
    const higher = source.values[0],
      lower = source.values[1];
    if (higher === undefined || lower === undefined) return;
    return equation(
      'melee-damage-by-relative-life',
      'For a supported Melee hit, compare the enemy and player percentages of Life remaining, then apply the matching damage modifier.',
      'If target percent > player percent: damage × (1 + higher-target more / 100); if lower: damage × (1 + lower-target more / 100); equal: unchanged',
      [
        amount('Supported Melee damage'),
        amount('Player percentage of Life remaining', 0, 100),
        amount('Target percentage of Life remaining', 0, 100),
      ],
      ['Modified Melee damage'],
      (damage, playerLife, targetLife) => [
        damage *
          (targetLife > playerLife
            ? 1 + higher / 100
            : targetLife < playerLife
              ? 1 + lower / 100
              : 1),
      ],
    );
  }
  if (
    source.setId === 'BloodHuntExplosionPlayer' &&
    source.section === 'level' &&
    source.ids.length === 2 &&
    source.ids[0] ===
      'blood_hunt_skill_area_of_effect_+%_final_per_X_blood_loss_consumed_up_to_500%' &&
    source.ids[1] === 'blood_hunt_X_blood_loss_consumed_for_skill_area_of_effect_+%_final' &&
    source.values.length === 2
  ) {
    const morePerStep = source.values[0],
      lossPerStep = source.values[1];
    if (morePerStep === undefined || lossPerStep === undefined || lossPerStep <= 0) return;
    return equation(
      'blood-hunt-area-per-consumed-loss',
      'For Blood Hunt, while the explosion effect applies, calculate Area of Effect from consumed target Blood Loss, capped at the source maximum of 500% more.',
      'Base area × (1 + min(floor(Blood Loss consumed / loss per step) × more per step, 500) / 100)',
      [amount('Base Blood Hunt explosion area'), amount('Blood Loss consumed')],
      ['Modified Blood Hunt explosion area'],
      (area, bloodLoss) => [
        area * (1 + Math.min(Math.floor(bloodLoss / lossPerStep) * morePerStep, 500) / 100),
      ],
    );
  }
  if (
    source.setId === 'BriarpatchPlayer' &&
    source.section === 'level' &&
    source.ids.length === 2 &&
    source.ids[0] === 'briarpatch_stores_permyriad_of_physical_damage_dealt' &&
    source.ids[1] === 'briarpatch_maximum_stored_physical_damage' &&
    source.values.length === 2
  ) {
    const cap = source.values[1];
    if (cap === undefined) return;
    return equation(
      'briarpatch-stored-damage',
      'When Briarpatch stores Physical Attack damage, calculate its stored amount under the maximum.',
      'Minimum of Physical Attack damage × storage permyriad / 10000 and maximum stored damage',
      [amount('Physical Attack damage'), amount('Already stored damage', 0, cap)],
      ['Updated stored damage'],
      (damage, stored) => [Math.min(stored + (damage * source.values[0]!) / 10000, cap)],
    );
  }
  if (
    source.setId === 'EternalMarchPlayer' &&
    source.section === 'level' &&
    source.ids.length === 2 &&
    source.ids[0] === 'skill_eternal_march_maximum_ward_cost' &&
    source.ids[1] === 'skill_eternal_march_life_per_ward_spent_%' &&
    source.values.length === 2
  ) {
    const lifePerWard = source.values[1];
    if (lifePerWard === undefined) return;
    return equation(
      'eternal-march-minion-life',
      'When Eternal March spends Runic Ward to revive minions, calculate total maximum Life from actual Ward spent up to the skill cap.',
      'Ward spent = min(available Ward, maximum skill Ward cost); total minion Life = Ward spent × life per Ward',
      [amount('Available Runic Ward')],
      ['Runic Ward spent', 'Total revived minion maximum Life'],
      (available) => {
        const spent = Math.min(available, source.values[0]!);
        return [spent, (spent * lifePerWard) / 100];
      },
    );
  }
  if (
    source.setId === 'EvisceratePlayer' &&
    source.section === 'quality' &&
    source.ids.length === 2 &&
    source.ids[0] === 'eviscerate_number_of_flickers_per_frenzy_charges_consumed' &&
    source.ids[1] === 'eviscerate_attack_speed_+%_final_while_flickering' &&
    source.values.length === 2
  ) {
    const flickersPerCharge = source.values[0],
      speedPercent = source.values[1];
    if (flickersPerCharge === undefined || speedPercent === undefined) return;
    return equation(
      'eviscerate-frenzy-charge-effect',
      'When Eviscerate consumes Frenzy Charges, calculate strikes and the Attack Speed subtotal while flickering.',
      'Strikes = consumed Charges × flickers per Charge; Attack Speed = base subtotal × (1 + more percentage / 100)',
      [count('Frenzy Charges consumed', 0, 100), amount('Base Attack Speed while flickering')],
      ['Eviscerate strikes', 'Modified Attack Speed'],
      (charges, speed) => [charges * flickersPerCharge, speed * (1 + speedPercent / 100)],
    );
  }
  if (
    source.setId === 'IronWardPlayer' &&
    source.section === 'level' &&
    source.ids.length === 3 &&
    source.ids[0] === 'warding_steel_gains_%_of_damage_from_mitigated_physical_damage' &&
    source.ids[1] === 'warding_steel_maximum_stored_mitigated_physical_damage' &&
    source.ids[2] === 'quality_display_warding_steel_is_gem' &&
    source.values.length === 3
  ) {
    const storedPercent = source.values[0],
      cap = source.values[1];
    if (storedPercent === undefined || cap === undefined) return;
    return equation(
      'warding-steel-stored-damage',
      'For Iron Ward, calculate stored mitigated Physical damage from eligible damage, bounded by the skill maximum.',
      'Updated stored damage = min(current stored + mitigated Physical damage × stored percentage / 100, maximum stored)',
      [amount('Mitigated Physical damage'), amount('Currently stored damage', 0, cap)],
      ['Updated stored damage'],
      (damage, stored) => [Math.min(stored + (damage * storedPercent) / 100, cap)],
    );
  }
  if (
    source.setId === 'SirensScalesPlayer' &&
    source.section === 'quality' &&
    source.ids.length === 2 &&
    source.ids[0] === 'skill_cold_damage_taken_+' &&
    source.ids[1] === 'skill_physical_damage_taken_+' &&
    source.values.length === 2
  ) {
    const phys = source.values[1],
      cold = source.values[0];
    if (phys === undefined || cold === undefined) return;
    return equation(
      'sirens-scales-flat-hit-damage',
      "For Hits under Siren's Scales, apply its separate flat Physical and Cold Damage taken modifiers.",
      'For each type, max(0, eligible damage + flat modifier)',
      [amount('Physical Hit damage'), amount('Cold Hit damage')],
      ['Modified Physical damage taken', 'Modified Cold damage taken'],
      (physical, coldDamage) => [Math.max(0, physical + phys), Math.max(0, coldDamage + cold)],
    );
  }
  if (
    source.setId === 'VirtuousBarrierPlayer' &&
    source.section === 'quality' &&
    source.ids.length === 2 &&
    source.ids[0] === 'gem_barrier_blue_grants_life_regeneration_rate_+%' &&
    source.ids[1] === 'gem_barrier_blue_grants_mana_regeneration_rate_+%' &&
    source.values.length === 2
  ) {
    const [lifePerMote, manaPerMote] = source.values;
    if (lifePerMote === undefined || manaPerMote === undefined) return;
    return equation(
      'increased-resource-regeneration-per-intelligence-mote',
      'While Virtuous Barrier is active, and for the stated Intelligence Mote count, calculate its Life and Mana Regeneration Rate increases.',
      'For each resource: base rate × (100 + other net increased rate + per-Mote increase × Motes) / 100',
      [
        count('Intelligence Motes', 0, 100),
        amount('Base Life Regeneration Rate'),
        amount('Other net increased Life Regeneration Rate (%)', -100),
        amount('Base Mana Regeneration Rate'),
        amount('Other net increased Mana Regeneration Rate (%)', -100),
      ],
      [
        'Net increased Life Regeneration Rate (%)',
        'Modified Life Regeneration Rate',
        'Net increased Mana Regeneration Rate (%)',
        'Modified Mana Regeneration Rate',
      ],
      (motes, life, otherLife, mana, otherMana) => {
        const lifeTotal = otherLife + lifePerMote * motes;
        const manaTotal = otherMana + manaPerMote * motes;
        return lifeTotal >= -100 && manaTotal >= -100
          ? [
              lifeTotal,
              (life * (100 + lifeTotal)) / 100,
              manaTotal,
              (mana * (100 + manaTotal)) / 100,
            ]
          : undefined;
      },
    );
  }
  if (
    ['static', 'level'].includes(source.section) &&
    ['RendingDashPlayer', 'UniqueRendingDashPlayer'].includes(source.setId) &&
    source.ids.length === 3 &&
    source.ids[0] === 'sword_dash_consume_%_of_blood_loss' &&
    source.ids[1] === 'sword_dash_%_consumed_blood_loss_to_deal_as_life_loss' &&
    source.ids[2] ===
      'sword_dash_blood_loss_percent_of_max_life_consumed_to_apply_1_sec_life_loss' &&
    source.values.length === 3
  ) {
    const [consumePercent, lifeLossPercent, ratePercent] = source.values;
    if (
      consumePercent === undefined ||
      lifeLossPercent === undefined ||
      ratePercent === undefined ||
      ratePercent <= 0
    )
      return;
    return equation(
      'rending-dash-blood-loss',
      'When Rending Dash consumes target Blood Loss, calculate the consumed amount, resulting enemy Life loss, and duration at a rate based on player maximum Life.',
      'Consumed = target Blood Loss × consume% / 100; Life loss = consumed × loss%; rate = player max Life × rate% / 100 per second; duration = Life loss / rate',
      [amount('Target Blood Loss'), amount('Player maximum Life')],
      ['Blood Loss consumed', 'Enemy Life lost', 'Life loss duration (seconds)'],
      (blood, life) => {
        const consumed = (blood * consumePercent) / 100;
        const loss = (consumed * lifeLossPercent) / 100;
        const rate = (life * ratePercent) / 100;
        return rate > 0 ? [consumed, loss, loss / rate] : undefined;
      },
    );
  }
  const id = source.ids.length === 1 ? source.ids[0] : undefined;
  const value = source.values.length === 1 ? source.values[0] : undefined;
  if (!id || value === undefined || !Number.isFinite(value)) return;

  if (
    source.setId === 'VirtuousBarrierPlayer' &&
    source.section === 'quality' &&
    source.ids.length === 2 &&
    source.ids[0] === 'gem_barrier_blue_grants_life_regeneration_rate_+%' &&
    source.ids[1] === 'gem_barrier_blue_grants_mana_regeneration_rate_+%' &&
    source.values.length === 2
  ) {
    const [lifePerMote, manaPerMote] = source.values;
    if (lifePerMote === undefined || manaPerMote === undefined) return;
    return equation(
      'increased-resource-regeneration-per-intelligence-mote',
      'While Virtuous Barrier is active, and for the stated Intelligence Mote count, calculate its Life and Mana Regeneration Rate increases.',
      'For each resource: base rate × (100 + other net increased rate + per-Mote increase × Motes) / 100',
      [
        count('Intelligence Motes', 0, 100),
        amount('Base Life Regeneration Rate'),
        amount('Other net increased Life Regeneration Rate (%)', -100),
        amount('Base Mana Regeneration Rate'),
        amount('Other net increased Mana Regeneration Rate (%)', -100),
      ],
      [
        'Net increased Life Regeneration Rate (%)',
        'Modified Life Regeneration Rate',
        'Net increased Mana Regeneration Rate (%)',
        'Modified Mana Regeneration Rate',
      ],
      (motes, life, otherLife, mana, otherMana) => {
        const lifeTotal = otherLife + lifePerMote * motes;
        const manaTotal = otherMana + manaPerMote * motes;
        return lifeTotal >= -100 && manaTotal >= -100
          ? [
              lifeTotal,
              (life * (100 + lifeTotal)) / 100,
              manaTotal,
              (mana * (100 + manaTotal)) / 100,
            ]
          : undefined;
      },
    );
  }

  if (
    source.setId === 'VirtuousBarrierPlayer' &&
    id === 'gem_barrier_blue_grants_life_regeneration_rate_+%' &&
    source.section === 'static'
  ) {
    return equation(
      'increased-life-regeneration-per-intelligence-mote',
      'While Virtuous Barrier is active, calculate Life Regeneration Rate from the stated Intelligence Mote count.',
      'Base Life Regeneration Rate × (100 + other net increases + per-Mote increase × Motes) / 100',
      [
        count('Intelligence Motes', 0, 100),
        amount('Base Life Regeneration Rate'),
        amount('Other net increased Life Regeneration Rate (%)', -100),
      ],
      ['Net increased Life Regeneration Rate (%)', 'Modified Life Regeneration Rate'],
      (motes, base, other) => {
        const total = other + value * motes;
        return total >= -100 ? [total, (base * (100 + total)) / 100] : undefined;
      },
    );
  }

  if (
    source.setId === 'VirtuousBarrierPlayer' &&
    id === 'gem_barrier_blue_grants_mana_regeneration_rate_+%' &&
    source.section === 'static'
  ) {
    return equation(
      'increased-mana-regeneration-per-intelligence-mote',
      'While Virtuous Barrier is active, calculate Mana Regeneration Rate from the stated Intelligence Mote count.',
      'Base Mana Regeneration Rate × (100 + other net increases + per-Mote increase × Motes) / 100',
      [
        count('Intelligence Motes', 0, 100),
        amount('Base Mana Regeneration Rate'),
        amount('Other net increased Mana Regeneration Rate (%)', -100),
      ],
      ['Net increased Mana Regeneration Rate (%)', 'Modified Mana Regeneration Rate'],
      (motes, base, other) => {
        const total = other + value * motes;
        return total >= -100 ? [total, (base * (100 + total)) / 100] : undefined;
      },
    );
  }

  if (
    source.setId === 'VirtuousBarrierPlayer' &&
    id === 'gem_barrier_red_grants_maximum_life_+%' &&
    source.section === 'static'
  ) {
    return equation(
      'increased-maximum-life-per-strength-mote',
      'While Virtuous Barrier is active, calculate maximum Life from the stated Strength Mote count.',
      'Base maximum Life × (100 + other net increased maximum Life + per-Mote increase × Motes) / 100',
      [
        count('Strength Motes', 0, 100),
        amount('Base maximum Life'),
        amount('Other net increased maximum Life (%)', -100),
      ],
      ['Net increased maximum Life (%)', 'Modified maximum Life'],
      (motes, base, other) => {
        const total = other + value * motes;
        return total >= -100 ? [total, (base * (100 + total)) / 100] : undefined;
      },
    );
  }

  if (
    source.setId === 'VirtuousBarrierPlayer' &&
    id === 'gem_barrier_green_grants_evasion_rating_+%' &&
    source.section === 'static'
  ) {
    return equation(
      'increased-defences-per-dexterity-mote',
      "While Virtuous Barrier is active, calculate the player's Armour, Evasion and Energy Shield increases from the stated Dexterity Mote count.",
      'For each defence: base value × (100 + other net increases + per-Mote increase × Motes) / 100',
      [
        count('Dexterity Motes', 0, 100),
        amount('Base Armour'),
        amount('Other net increased Armour (%)', -100),
        amount('Base Evasion Rating'),
        amount('Other net increased Evasion Rating (%)', -100),
        amount('Base Energy Shield'),
        amount('Other net increased Energy Shield (%)', -100),
      ],
      [
        'Net increased Armour (%)',
        'Modified Armour',
        'Net increased Evasion Rating (%)',
        'Modified Evasion Rating',
        'Net increased Energy Shield (%)',
        'Modified Energy Shield',
      ],
      (motes, armour, otherArmour, evasion, otherEvasion, shield, otherShield) => {
        const a = otherArmour + value * motes,
          e = otherEvasion + value * motes,
          es = otherShield + value * motes;
        return a >= -100 && e >= -100 && es >= -100
          ? [
              a,
              (armour * (100 + a)) / 100,
              e,
              (evasion * (100 + e)) / 100,
              es,
              (shield * (100 + es)) / 100,
            ]
          : undefined;
      },
    );
  }

  if (
    id === 'active_skill_required_number_of_combo_stacks' &&
    (source.setId === 'MantraOfDestructionPlayer' || source.setId === 'TempestBellPlayer')
  ) {
    const base = source.section.endsWith('quality') ? source.base[id] : 0;
    return base === undefined ? undefined : comboRequirement(base + value);
  }
  const increasedPool = increasedPools[id];
  if (increasedPool) {
    if (id === 'base_ward_cost_efficiency_+%' || id === 'base_skill_cost_efficiency_+%') {
      return equation(
        'cost-efficiency',
        increasedPool[0],
        'Cost subtotal / (1 + (other net increased Cost Efficiency + this source) / 100)',
        [amount('Eligible cost subtotal'), amount('Other net increased Cost Efficiency (%)', -100)],
        ['Modified cost subtotal'],
        (cost, otherEfficiency) => {
          const totalEfficiency = otherEfficiency + value;
          return totalEfficiency > -100 ? [cost / (1 + totalEfficiency / 100)] : undefined;
        },
      );
    }
    return increased(increasedPool[0], value, increasedPool[1]);
  }
  const morePool = morePools[id];
  if (morePool) {
    if (id === 'support_icicle_ice_crystal_maximum_life_+%_final') {
      if (value > 0 || value < -100) return;
      return equation(
        'less',
        morePool[0],
        'Eligible Ice Crystal Life × (1 + signed less modifier / 100), before rounding',
        [amount('Eligible Ice Crystal Life')],
        ['Modified Ice Crystal Life'],
        (life) => [(life * (100 + value)) / 100],
      );
    }
    return more(morePool[0], value, morePool[1]);
  }

  const perCount = perCountMore[id];
  if (perCount)
    return equation(
      'per-count-more-factor',
      perCount[0],
      'Eligible subtotal × (1 + per-count more percentage × active count / 100)',
      [amount('Eligible subtotal (' + perCount[1] + ')'), count(perCount[2], 0, perCount[3])],
      ['Modified subtotal (' + perCount[1] + ')'],
      (base, active) => [base * (1 + (value * active) / 100)],
    );

  const capacityNoun = capacityNouns[id];
  if (capacityNoun)
    return equation(
      'remaining-capacity',
      'While the skill or support that owns this stat is active, calculate unused capacity below its ' +
        capacityNoun +
        ' limit.',
      'Maximum count from this stat - current count',
      [count('Current ' + capacityNoun, 0, Math.floor(value))],
      ['Remaining ' + capacityNoun + ' capacity'],
      (current) => [value - current],
    );

  const percentageRecoveries: Readonly<Record<string, readonly [string, string]>> = {
    'recover_%_of_life_over_2_seconds_when_consuming_a_divine_fragment': [
      "When a Divine Fragment is consumed, recover this fraction of the player's maximum Life over 2 seconds.",
      'maximum Life',
    ],
    'recover_%_of_mana_over_2_seconds_when_consuming_a_divine_fragment': [
      "When a Divine Fragment is consumed, recover this fraction of the player's maximum Mana over 2 seconds.",
      'maximum Mana',
    ],
    'skill_buff_grants_recover_%_maximum_life_on_kill': [
      "On kill while the Covenant Buff is active, recover this fraction of the player's maximum Life.",
      'maximum Life',
    ],
    'skill_buff_grants_recover_%_maximum_mana_on_kill': [
      "On kill while the Covenant Buff is active, recover this fraction of the player's maximum Mana.",
      'maximum Mana',
    ],
    'skill_buff_grants_recover_energy_shield_%_on_kill': [
      "On kill while the Covenant Buff is active, recover this fraction of the player's maximum Energy Shield.",
      'maximum Energy Shield',
    ],
    'bloodstalker_%_maximum_life_recovered_on_marked_kill': [
      "When your marked Prey is slain, recover this fraction of the player's maximum Life.",
      'maximum Life',
    ],
    'support_cannibalism_recover_%_maximum_life_on_kill': [
      'On a kill while this support is active, recover the stated share of player maximum Life.',
      'maximum Life',
    ],
  };
  const recovery = percentageRecoveries[id];
  if (recovery)
    return equation(
      'recover-percent-of-maximum',
      recovery[0],
      'Maximum ' + recovery[1] + ' × percentage / 100',
      [amount(recovery[1])],
      [recovery[1] + ' recovered'],
      (maximum) => [(maximum * value) / 100],
    );

  if (
    id === 'base_skill_buff_damage_taken_goes_to_life_%_to_apply' ||
    id === 'base_skill_buff_damage_taken_goes_to_mana_%_to_apply'
  ) {
    const resource = id.includes('_life_') ? 'Life' : 'Mana';
    return equation(
      'recoup-damage-as-resource',
      'While the corresponding aura is affecting the player, recoup the stated share of the specified eligible damage as ' +
        resource +
        '.',
      'Eligible damage taken × percentage / 100',
      [amount('Eligible damage taken')],
      [resource + ' recouped'],
      (damage) => [(damage * value) / 100],
    );
  }

  if (
    id === 'archmage_max_mana_permyriad_to_add_to_non_channelled_spell_mana_cost' ||
    id === 'pyromantic_pact_max_mana_permyriad_to_add_to_non_channelled_spell_mana_cost'
  ) {
    const base = source.section.endsWith('quality') ? source.base[id] : 0;
    if (base === undefined || base + value < 0) return;
    const rate = base + value;
    return equation(
      'additional-mana-cost-from-maximum',
      'Eligible non-channelling spell, before High Mana doubling, rounding and cost modifiers',
      'Maximum Mana × ' + rate + ' / 10,000. Each 100 raw units contributes one percentage point.',
      [amount('Maximum Mana')],
      ['Effective rate (%)', 'Additional Mana cost'],
      (max) => [rate / 100, (max * rate) / 10000],
    );
  }

  if (id === 'mana_drain_base_mana_leech_amount')
    return equation(
      'fixed-mana-leech',
      'When Mana Drain successfully hits an eligible enemy, calculate its stated fixed Mana leech amount.',
      'Eligible successful hits × Mana leeched per hit',
      [count('Eligible successful hits', 0, 1000000)],
      ['Mana leeched'],
      (hits) => [hits * value],
    );

  if (
    id === 'maximum_beetle_swarm_beetles_allowed' ||
    id === 'skill_buff_grants_maximum_jagged_edges_+'
  ) {
    const noun = id === 'maximum_beetle_swarm_beetles_allowed' ? 'Beetles' : 'Jagged Edge shards';
    return equation(
      'remaining-capacity',
      'While the skill that owns this stat is active, calculate unused capacity below the ' +
        noun +
        ' cap.',
      'Maximum count - current count',
      [count('Current ' + noun, 0, Math.floor(value))],
      ['Remaining ' + noun + ' capacity'],
      (current) => [value - current],
    );
  }

  if (
    (id === 'chance_to_gain_1_more_charge_%' && source.setId !== 'PowerSiphonPlayer') ||
    id === 'chance_to_gain_1_more_frenzy_charge_%' ||
    id === 'chance_to_gain_1_more_random_charge_%' ||
    id === 'chance_to_gain_1_more_power_charge_%' ||
    id === 'chance_to_gain_1_more_charge_%_on_cull' ||
    id === 'chance_to_gain_1_more_random_charge_%_on_kill'
  ) {
    if (value > 100) return;
    return equation(
      'expected-extra-charges',
      'Across the stated number of eligible charge-gain events, calculate the expected additional Charges from this chance. This is an expectation, not a guaranteed outcome.',
      'Eligible events × chance percentage / 100',
      [count('Eligible charge-gain events', 0, 1000000)],
      ['Expected additional Charges'],
      (events) => [(events * value) / 100],
    );
  }

  if (
    id === 'charge_skip_consume_chance_%' ||
    id === 'base_frenzy_charge_skip_consume_chance_%' ||
    id === 'base_power_charge_skip_consume_chance_%'
  ) {
    if (value > 100) return;
    return equation(
      'expected-retained-charges',
      'Across the stated number of eligible skill uses, calculate the expected Charges retained while still counting as consumed. This is an expectation, not a guaranteed outcome.',
      'Eligible uses × charges consumed per use × chance percentage / 100',
      [count('Eligible skill uses', 0, 1000000), count('Charges consumed per use', 0, 1000000)],
      ['Expected retained Charges'],
      (uses, charges) => [(uses * charges * value) / 100],
    );
  }

  if (id === 'base_mana_cost_-%') {
    if (value > 100) return;
    return equation(
      'reduced-mana-cost',
      'When this skill is used, apply its reduced Mana Cost to its eligible base Mana cost and the supplied net other reductions.',
      'Base Mana cost × (100 - this reduction - other net reductions) / 100; no rounding is applied',
      [amount('Base Mana cost'), amount('Other net reduced Mana Cost (%)', -100, 100)],
      ['Net reduced Mana Cost (%)', 'Modified Mana cost'],
      (base, other) =>
        other + value <= 100 ? [other + value, (base * (100 - other - value)) / 100] : undefined,
    );
  }

  if (id === 'support_glory_required_+%_final') {
    if (value > 0 || value < -100) return;
    return equation(
      'less',
      'When using a supported skill, apply its Glory requirement reduction.',
      'Eligible Glory requirement × (100 + signed less modifier) / 100',
      [amount('Eligible Glory requirement')],
      ['Modified Glory requirement'],
      (glory) => [(glory * (100 + value)) / 100],
    );
  }

  if (
    id === 'base_skill_ward_cost_as_%_of_life_and_mana_cost' ||
    id === 'support_slam_spend_%_supported_skill_cost_as_ward_for_runic_boost'
  ) {
    return equation(
      'ward-cost-from-life-and-mana-cost',
      'When this support applies to an eligible supported skill, calculate the additional Runic Ward amount from its Life and Mana costs.',
      'Combined Life and Mana cost × percentage / 100',
      [amount('Life cost'), amount('Mana cost')],
      ['Additional Runic Ward cost'],
      (life, mana) => [((life + mana) * value) / 100],
    );
  }

  if (id === 'base_ward_cost_+_%_of_maximum_ward') {
    return equation(
      'ward-cost-from-maximum-ward',
      'When this support applies to an eligible supported skill, calculate the additional Runic Ward cost from maximum Runic Ward.',
      'Maximum Runic Ward × percentage / 100',
      [amount('Maximum Runic Ward')],
      ['Additional Runic Ward cost'],
      (maximum) => [(maximum * value) / 100],
    );
  }

  if (id === 'base_ward_cost_+')
    return equation(
      'fixed-additional-ward-cost',
      'When this support applies to an eligible supported skill, add its fixed Runic Ward cost.',
      'The component cost is fixed at the sourced amount; available Runic Ward is only checked for coverage',
      [amount('Available Runic Ward')],
      ['Additional Runic Ward cost', 'Available Ward covers this component (0 or 1)'],
      (ward) => [value, ward >= value ? 1 : 0],
    );

  if (id === 'added_cold_damage_%_ward_cost' || id === 'added_physical_damage_%_ward_cost') {
    const type = id.includes('_cold_') ? 'Cold' : 'Physical';
    return equation(
      'added-damage-from-ward-cost',
      'For a supported skill hit while the support applies, calculate added ' +
        type +
        ' damage from Runic Ward cost.',
      'Runic Ward cost × percentage / 100',
      [amount('Runic Ward cost')],
      ['Added ' + type + ' damage'],
      (ward) => [(ward * value) / 100],
    );
  }

  if (
    id === 'base_life_leech_from_physical_attack_damage_permyriad' ||
    id === 'base_mana_leech_from_physical_attack_damage_permyriad'
  ) {
    const resource = id.includes('_life_') ? 'Life' : 'Mana';
    return equation(
      'leech-from-physical-attack-damage',
      'When the supported skill deals Physical Attack damage, calculate the stated ' +
        resource +
        ' leech amount.',
      'Eligible Physical Attack damage × permyriad / 10000',
      [amount('Eligible Physical Attack damage')],
      [resource + ' leeched'],
      (damage) => [(damage * value) / 10000],
    );
  }

  if (id === 'support_charged_shots_recover_%_mana_cost_on_use') {
    return equation(
      'recover-mana-cost-share',
      'When an eligible Charged Shot supported skill is used, recover the stated share of its Mana cost.',
      'Mana cost paid × recovery percentage / 100',
      [amount('Mana cost paid')],
      ['Mana recovered'],
      (cost) => [(cost * value) / 100],
    );
  }

  if (id === 'support_randomise_higher_recover_%_cost_on_use') {
    return equation(
      'random-recovery-range',
      'When a skill triggered by this support is used, represent the documented random recovery as its possible minimum and maximum. A specific roll is unavailable.',
      'Cost × minimum percentage / 100 and Cost × maximum percentage / 100',
      [amount('Eligible cost')],
      ['Minimum resource recovered', 'Maximum resource recovered'],
      (cost) => [0, (cost * value) / 100],
    );
  }

  if (id === 'lose_%_of_life_es_and_mana_when_skill_is_used') {
    return equation(
      'resource-loss-on-skill-use',
      'When using a supported skill, calculate the stated share of the player maximum Life, Energy Shield and Mana lost.',
      'Each resource maximum × percentage / 100',
      [amount('Maximum Life'), amount('Maximum Energy Shield'), amount('Maximum Mana')],
      ['Life lost', 'Energy Shield lost', 'Mana lost'],
      (life, es, mana) => [(life * value) / 100, (es * value) / 100, (mana * value) / 100],
    );
  }

  if (id === 'consume_endurance_charges_on_use_to_recover_%_maximum_life_per_charge') {
    return equation(
      'life-recovery-per-endurance-charge',
      'When this supported skill is used and consumes Endurance Charges, calculate Life recovered from the stated charge count.',
      'Player maximum Life × recovery percentage / 100 × Endurance Charges consumed',
      [amount('Player maximum Life'), count('Endurance Charges consumed', 0, 100)],
      ['Life recovered'],
      (life, charges) => [((life * value) / 100) * charges],
    );
  }

  if (
    id === 'support_gain_X_frenzy_charges_on_dismembering_killing_blow' &&
    source.setId === 'SupportFrenzyOnDismemberPlayer'
  ) {
    return equation(
      'frenzy-charges-from-dismembering',
      'When a supported skill makes a Dismembering killing blow, calculate Frenzy Charges granted.',
      'Eligible Dismembering killing blows × Charges granted per blow',
      [count('Eligible Dismembering killing blows', 0, 1000000)],
      ['Frenzy Charges granted'],
      (blows) => [blows * value],
    );
  }

  if (
    id === 'explode_on_low_life_%_maximum_life_to_deal' &&
    source.setId === 'SupportMinionInstabilityPlayer'
  ) {
    return equation(
      'minion-explosion-damage-from-life',
      "When a minion created by a supported skill is reduced to Low Life and explodes, calculate its Fire damage from that minion's maximum Life.",
      'Minion maximum Life × percentage / 100',
      [amount('Minion maximum Life')],
      ['Fire damage dealt'],
      (life) => [(life * value) / 100],
    );
  }

  if (
    id === 'head_hunt_%_life_to_remove_on_self_stab' &&
    source.setId === 'RitualSacrificePlayer'
  ) {
    return equation(
      'life-removed-by-self-stab',
      'When the player uses Head Hunt on themself, calculate Life removed from their maximum Life.',
      'Player maximum Life × percentage / 100',
      [amount('Player maximum Life')],
      ['Life removed'],
      (life) => [(life * value) / 100],
    );
  }

  if (id === 'herald_of_ash_overkill_threshold_%' && source.setId === 'UniqueHeraldOfAshPlayer') {
    return equation(
      'overkill-ignite-threshold',
      'For Herald of Ash, calculate the Overkill damage threshold for igniting surrounding enemies from the target enemy maximum Life.',
      'Target enemy maximum Life × threshold percentage / 100',
      [amount('Target enemy maximum Life')],
      ['Required Overkill damage'],
      (life) => [(life * value) / 100],
    );
  }

  if (
    id === 'chance_%_to_gain_a_power_charge_per_combo_spent' &&
    source.setId === 'SupportAilithLineagePlayer'
  ) {
    if (value > 100) return;
    return equation(
      'expected-power-charges-per-combo',
      'When supported skills expend Combo, calculate the expected Power Charges gained from the stated chance per Combo. This is an expectation.',
      'Combo expended × chance percentage / 100',
      [count('Combo expended', 0, 1000)],
      ['Expected Power Charges gained'],
      (combo) => [(combo * value) / 100],
    );
  }

  if (
    id === 'support_number_of_additional_uses_before_expiry' &&
    source.setId === 'SupportDurabilityTwoPlayer'
  ) {
    return equation(
      'remaining-additional-use-capacity',
      'For an object created by a supported skill, calculate remaining extra Hits it can take before expiry.',
      'Maximum additional Hits from this support - additional Hits already taken',
      [count('Additional Hits already taken', 0, Math.floor(value))],
      ['Remaining additional Hit capacity'],
      (hits) => [value - hits],
    );
  }

  if (id === 'blood_boil_explosion_area_+%_final_per_boil' && source.setId === 'BloodBoilPlayer') {
    return equation(
      'corrupted-blood-area-per-boil',
      'For Blood Boil Corrupted Blood infliction, calculate Area of Effect from the stated number of Blood Boils on the slain enemy.',
      'Base area × (1 + more area percentage × Blood Boils / 100)',
      [amount('Base Corrupted Blood infliction area'), count('Blood Boils on slain enemy', 0, 100)],
      ['Modified infliction area'],
      (area, boils) => [area * (1 + (value * boils) / 100)],
    );
  }

  if (id === 'mana_required_to_activate_skill' && source.setId === 'TheStarsAnswerPlayer') {
    return equation(
      'minimum-mana-affordability',
      'When attempting to activate the skill, determine whether the player has at least its required Mana.',
      '1 if available Mana ≥ required Mana; otherwise 0',
      [amount('Available Mana')],
      ['Can activate (1=yes, 0=no)'],
      (mana) => [mana >= value ? 1 : 0],
    );
  }

  if (
    id === 'rune_ward_requires_%_maximum_ward_to_perform' &&
    source.setId === 'RunicReprievePlayer'
  ) {
    return equation(
      'minimum-ward-requirement',
      'When attempting to use Runic Reprieve, calculate required Runic Ward from maximum Runic Ward.',
      'Maximum Runic Ward × required percentage / 100',
      [amount('Maximum Runic Ward')],
      ['Minimum Runic Ward required'],
      (ward) => [(ward * value) / 100],
    );
  }

  if (
    id === 'flask_throw_base_charges_used' &&
    ['ShatteringConcoctionPlayer', 'ExplosiveConcoctionPlayer', 'AcidicConcoctionPlayer'].includes(
      source.setId,
    )
  ) {
    return equation(
      'mana-flask-charge-affordability',
      'When using Shattering Concoction, calculate how many uses current Mana Flask charges can pay for.',
      'Floor(available Mana Flask charges / charges consumed per use)',
      [count('Available Mana Flask charges', 0, 1000000)],
      ['Affordable uses'],
      (charges) => [Math.floor(charges / value)],
    );
  }

  if (
    id === 'honourbound_blade_consumes_X_valour_per_attack' &&
    source.setId === 'HonourboundBladeEmpowermentPlayer'
  ) {
    return equation(
      'valour-consumed-per-strike',
      'When Honourbound Blade is active, calculate Valour consumed by eligible Strikes.',
      'Eligible Strikes × Valour per Strike',
      [count('Eligible Strikes', 0, 1000000)],
      ['Valour consumed'],
      (strikes) => [strikes * value],
    );
  }

  if (id === 'gain_X_glory_when_a_shade_is_created' && source.setId === 'NightmarePlayer') {
    return equation(
      'glory-per-created-shade',
      'When Nightmare creates Shades, calculate Glory generated.',
      'Shades created × Glory per Shade',
      [count('Shades created', 0, 1000000)],
      ['Glory generated'],
      (shades) => [shades * value],
    );
  }

  if (
    id === 'support_sharpened_blades_max_stacks' &&
    source.setId === 'SupportSharpenedBladesPlayer'
  ) {
    return equation(
      'remaining-honed-edge-capacity',
      'While Sharpened Blades applies, calculate unused capacity under its Honed Edge stack limit.',
      'Maximum Honed Edge stacks - current stacks',
      [count('Current Honed Edge stacks', 0, Math.floor(value))],
      ['Remaining Honed Edge stack capacity'],
      (stacks) => [value - stacks],
    );
  }

  if (id === 'support_dark_torture_darkness_cost' && source.setId === 'SupportDarkTorturePlayer') {
    return equation(
      'darkness-cost',
      'When a supported skill attempts the effect, calculate Darkness spent, bounded by available Darkness.',
      'Minimum of available Darkness and fixed Darkness cost',
      [amount('Available Darkness')],
      ['Darkness spent'],
      (darkness) => [Math.min(darkness, value)],
    );
  }

  if (
    id === 'gain_X_flask_and_charm_charges_after_4_seconds_after_on_kill' &&
    source.setId === 'SupportBountyPlayer'
  ) {
    return equation(
      'delayed-flask-and-charm-charges',
      'Four seconds after a supported skill kills an enemy, calculate charges awarded to each named Flask and Charm pool.',
      'Eligible kills × charge grant per kill',
      [count('Eligible enemy kills', 0, 1000000)],
      ['Life Flask charges', 'Mana Flask charges', 'Charm charges'],
      (kills) => [kills * value, kills * value, kills * value],
    );
  }

  if (
    id === 'support_consume_X_endurance_charges_on_use' &&
    source.setId === 'SupportJaggedGroundPlayer'
  ) {
    return equation(
      'endurance-charges-consumed',
      "When using a supported skill, calculate Endurance Charges consumed, bounded by the player's available charges.",
      'Minimum of available Endurance Charges and charges consumed per use',
      [count('Available Endurance Charges', 0, 100)],
      ['Endurance Charges consumed'],
      (available) => [Math.min(available, value)],
    );
  }

  if (
    id === 'support_deaths_fury_gain_x%_of_darkness_consumed_as_rage' &&
    source.setId === 'SupportDeathsFuryPlayer'
  ) {
    return equation(
      'rage-from-darkness-consumed',
      'When supported skills consume Darkness, calculate Rage gained from the stated share.',
      'Darkness consumed × percentage / 100',
      [amount('Darkness consumed')],
      ['Rage gained'],
      (darkness) => [(darkness * value) / 100],
    );
  }

  if (
    id === 'support_enter_shadow_gain_darkness_on_entering_stealth' &&
    source.setId === 'SupportConcealPlayer'
  ) {
    return equation(
      'darkness-on-entering-stealth',
      'When entering Stealth with a supported skill, calculate Darkness gained.',
      'Stealth entries × Darkness per entry',
      [count('Stealth entries', 0, 1000000)],
      ['Darkness gained'],
      (entries) => [entries * value],
    );
  }

  if (id === 'support_static_charge_maximum_charge' && source.setId === 'SupportVoltPlayer') {
    return equation(
      'remaining-voltaic-charge-capacity',
      'While this support applies, calculate remaining Voltaic Charge capacity under its maximum.',
      'Maximum Voltaic Charge - current Voltaic Charge',
      [count('Current Voltaic Charge', 0, Math.floor(value))],
      ['Remaining Voltaic Charge capacity'],
      (current) => [value - current],
    );
  }

  if (
    id === 'support_static_charge_charge_gain_per_metre' &&
    source.setId === 'SupportVoltPlayer'
  ) {
    return equation(
      'voltaic-charge-from-distance',
      'When supported skills travel, calculate Voltaic Charge gained from distance travelled.',
      'Distance travelled in metres × Voltaic Charge gained per metre',
      [amount('Distance travelled (metres)')],
      ['Voltaic Charge gained'],
      (distance) => [distance * value],
    );
  }

  if (
    id === 'skill_grants_%_of_physical_hit_damage_you_deal_causes_additional_blood_loss' &&
    source.setId === 'WeaponmasterBloodLossReservationPlayer'
  ) {
    return equation(
      'blood-loss-from-physical-hit',
      'When the player deals eligible Physical Hit damage under this effect, calculate additional Blood Loss caused.',
      'Eligible Physical Hit damage × percentage / 100',
      [amount('Eligible Physical Hit damage')],
      ['Additional Blood Loss'],
      (damage) => [(damage * value) / 100],
    );
  }

  if (
    id === 'gain_corrupted_blood_%_maximum_life_on_hit' &&
    source.setId === 'SupportSevirasHungerPlayer'
  ) {
    return equation(
      'corrupted-blood-from-maximum-life-on-hit',
      "When a supported skill hits, calculate Corrupted Blood gained from the player's maximum Life.",
      'Player maximum Life × percentage / 100',
      [amount('Player maximum Life')],
      ['Corrupted Blood gained'],
      (life) => [(life * value) / 100],
    );
  }

  if (
    id === 'return_%_of_maximum_mana_as_lightning_damage_to_attacker_while_channelling' &&
    source.setId === 'SupportCracklingBarrierPlayer'
  ) {
    return equation(
      'lightning-thorns-from-maximum-mana',
      "While channelling a supported skill, calculate Lightning Thorns damage from the player's maximum Mana.",
      'Player maximum Mana × percentage / 100',
      [amount('Player maximum Mana')],
      ['Lightning Thorns damage'],
      (mana) => [(mana * value) / 100],
    );
  }

  if (
    id === 'gain_X_flask_and_charm_charges_on_kill' ||
    id === 'gain_X_flask_and_charm_charges_after_4_seconds_after_on_kill'
  ) {
    return equation(
      'flask-and-charm-charges-on-kill',
      'When a supported skill kills an enemy, calculate the fixed Life Flask, Mana Flask and Charm charge grants. For the delayed variant, this occurs after 4 seconds.',
      'Enemy kills × charge grant per kill',
      [count('Eligible enemy kills', 0, 1000000)],
      ['Life Flask charges gained', 'Mana Flask charges gained', 'Charm charges gained'],
      (kills) => [kills * value, kills * value, kills * value],
    );
  }

  if (id === 'gain_x_rage_on_melee_hit' && source.setId === 'SupportRagePlayerThree') {
    return equation(
      'rage-per-melee-hit',
      'When a supported Melee skill hits, calculate Rage gained.',
      'Eligible Melee hits × Rage per hit',
      [count('Eligible Melee hits', 0, 1000000)],
      ['Rage gained'],
      (hits) => [hits * value],
    );
  }

  if (id === 'support_dark_torture_darkness_cost' && source.setId === 'SupportDarkTorturePlayer') {
    return equation(
      'darkness-cost',
      'When a supported skill attempts the effect, calculate Darkness spent, bounded by available Darkness.',
      'Minimum of available Darkness and the fixed Darkness cost',
      [amount('Available Darkness')],
      ['Darkness spent'],
      (available) => [Math.min(available, value)],
    );
  }

  if (id === 'base_skill_gain_es_cost_%_of_mana_cost' && source.setId === 'SupportDerangePlayer') {
    return equation(
      'extra-energy-shield-cost-from-mana-cost',
      'When a supported skill is used, calculate its additional Energy Shield cost from the Mana cost.',
      'Mana cost × percentage / 100',
      [amount('Supported skill Mana cost')],
      ['Additional Energy Shield cost'],
      (mana) => [(mana * value) / 100],
    );
  }

  if (
    id === 'support_medveds_felling_lose_x%_of_life_per_5_rage_on_skill_use' &&
    source.setId === 'SupportMedvedsFelling'
  ) {
    return equation(
      'life-cost-per-five-rage',
      "When using a supported skill and paying Medved's Felling cost, calculate Life cost from maximum Life and Rage spent.",
      'Maximum Life × (1% per 5 Rage) × Floor(Rage spent / 5)',
      [amount('Player maximum Life'), count('Rage spent', 0, 1000000)],
      ['Life cost'],
      (life, rage) => [((life * value) / 100) * Math.floor(rage / 5)],
    );
  }

  if (
    id === 'active_skill_generates_%_of_life_spent_as_glory' &&
    source.setId === 'SupportZerphisLegacyPlayer'
  ) {
    return equation(
      'glory-from-life-spent',
      'When supported skills spend Life on other skills, calculate Glory generated from that Life expenditure.',
      'Life spent × percentage / 100',
      [amount('Life spent on other skills')],
      ['Glory generated'],
      (life) => [(life * value) / 100],
    );
  }

  if (
    id === 'active_skill_generates_mp_%_glory_per_attack_hit' &&
    source.setId === 'SupportMeginordsPridePlayer'
  ) {
    return equation(
      'glory-from-monster-power-attack-hit',
      'When a supported skill hits with an Attack, calculate Glory generated from Monster Power.',
      'Monster Power × percentage / 100 × eligible Attack hits',
      [amount('Monster Power'), count('Eligible Attack hits', 0, 1000000)],
      ['Glory generated'],
      (power, hits) => [((power * value) / 100) * hits],
    );
  }

  if (id === 'active_skill_requires_X_glory' && source.setId === 'SupportMeginordsPridePlayer') {
    return equation(
      'supported-skill-glory-affordability',
      'When using a supported skill, calculate how many uses available Glory can pay for.',
      'Floor(available Glory / required Glory)',
      [amount('Available Glory')],
      ['Affordable supported-skill uses'],
      (glory) => [Math.floor(glory / value)],
    );
  }

  if (id === 'area_of_effect_+%_per_combo_stack' && source.setId === 'SupportVruunsInevitability') {
    return equation(
      'area-per-combo-expended',
      'For supported skills, calculate increased Area of Effect from the stated Combo expended.',
      'Base area × (100 + other net increased area + per-Combo increase × Combo expended) / 100',
      [
        amount('Base Area of Effect'),
        amount('Other net increased Area of Effect (%)', -100),
        count('Combo expended', 0, 1000),
      ],
      ['Net increased Area of Effect (%)', 'Modified Area of Effect'],
      (area, other, combo) => {
        const total = other + value * combo;
        return total >= -100 ? [total, (area * (100 + total)) / 100] : undefined;
      },
    );
  }

  if (
    id === 'active_skill_generates_mp_%_glory_per_attack_hit' &&
    ['SandblastPlayer', 'MountedChargePlayer'].includes(source.setId)
  ) {
    return equation(
      'glory-from-monster-power-attack-hit',
      'When Sandblast hits with an Attack, calculate Glory generated from Monster Power.',
      'Monster Power × percentage / 100',
      [amount('Monster Power')],
      ['Glory generated'],
      (power) => [(power * value) / 100],
    );
  }

  if (id === 'additional_combo_gain_chance_%' && source.setId === 'SupportPracticedComboPlayer') {
    if (value > 100) return;
    return equation(
      'expected-additional-combo',
      'Across supported Strike Skill hits, calculate the expected additional Combo from the chance. This is an expectation, not a guaranteed outcome.',
      'Eligible hits × chance percentage / 100',
      [count('Eligible supported Strike hits', 0, 1000000)],
      ['Expected additional Combo'],
      (hits) => [(hits * value) / 100],
    );
  }

  if (
    id === 'support_charged_shots_applies_every_X_shots' &&
    source.setId === 'SupportChargedShotsPlayerTwo'
  ) {
    return equation(
      'charged-shots-per-cycle',
      'For a supported sequence of shots, calculate the number that are Charged Shots at the documented cadence.',
      'Floor(total supported shots / shots per Charged Shot)',
      [count('Total supported shots', 0, 1000000)],
      ['Charged Shots'],
      (shots) => [Math.floor(shots / value)],
    );
  }

  if (
    id === 'support_combo_finisher_required_number_of_combo_stacks' &&
    source.setId === 'SupportGarukhansResolvePlayer'
  ) {
    return equation(
      'combo-finisher-affordability',
      'When using the supported combo finisher, calculate how many uses available Combo stacks can pay for.',
      'Floor(available Combo / required Combo)',
      [count('Available Combo', 0, 1000)],
      ['Affordable combo-finisher uses'],
      (combo) => [Math.floor(combo / value)],
    );
  }

  if (
    id === 'base_skill_cost_life_instead_of_mana_%' &&
    ['SupportBloodMagicPlayer', 'SupportAtaluiBloodlettingPlayer'].includes(source.setId)
  ) {
    return equation(
      'mana-cost-converted-to-life',
      'When a supported skill has a Mana cost, calculate the Life cost converted by Blood Magic.',
      'Mana cost × conversion percentage / 100',
      [amount('Supported skill Mana cost')],
      ['Life cost'],
      (mana) => [(mana * value) / 100],
    );
  }

  if (
    id === 'no_cost' &&
    [
      'SupportMetaCastLightningSpellOnHitPlayer',
      'SupportMetaCastOnBlockPlayer',
      'SupportMetaCastFireSpellOnHitPlayer',
    ].includes(source.setId)
  ) {
    return equation(
      'supported-skill-cost-zero',
      'For a skill triggered by the support, set its applicable resource cost to zero.',
      'Eligible cost × 0',
      [amount('Eligible cost')],
      ['Modified cost'],
      () => [0],
    );
  }

  if (
    ['static', 'level'].includes(source.section) &&
    ['RendingDashPlayer', 'UniqueRendingDashPlayer'].includes(source.setId) &&
    source.ids.length === 3 &&
    source.ids[0] === 'sword_dash_consume_%_of_blood_loss' &&
    source.ids[1] === 'sword_dash_%_consumed_blood_loss_to_deal_as_life_loss' &&
    source.ids[2] ===
      'sword_dash_blood_loss_percent_of_max_life_consumed_to_apply_1_sec_life_loss' &&
    source.values.length === 3
  ) {
    const [consumePercent, lifeLossPercent, ratePercent] = source.values;
    if (
      consumePercent === undefined ||
      lifeLossPercent === undefined ||
      ratePercent === undefined ||
      ratePercent <= 0
    )
      return;
    return equation(
      'rending-dash-blood-loss',
      'When Rending Dash consumes target Blood Loss, calculate the consumed amount, resulting enemy Life loss, and duration at a rate based on player maximum Life.',
      'Consumed = target Blood Loss × consume% / 100; Life loss = consumed × loss%; rate = player max Life × rate% / 100 per second; duration = Life loss / rate',
      [amount('Target Blood Loss'), amount('Player maximum Life')],
      ['Blood Loss consumed', 'Enemy Life lost', 'Life loss duration (seconds)'],
      (blood, life) => {
        const consumed = (blood * consumePercent) / 100;
        const loss = (consumed * lifeLossPercent) / 100;
        const rate = (life * ratePercent) / 100;
        return rate > 0 ? [consumed, loss, loss / rate] : undefined;
      },
    );
  }

  if (
    id === 'support_gain_X_frenzy_charges_on_dismembering_killing_blow' &&
    source.setId === 'SupportFrenzyOnDismemberPlayer'
  ) {
    return equation(
      'frenzy-charges-from-dismembering',
      'When a supported skill makes a Dismembering killing blow, calculate Frenzy Charges granted.',
      'Eligible Dismembering killing blows × Charges granted per blow',
      [count('Eligible Dismembering killing blows', 0, 1000000)],
      ['Frenzy Charges granted'],
      (blows) => [blows * value],
    );
  }

  if (
    id === 'maximum_life_%_damage_absorbed_per_jade_consumed' &&
    source.definitionId === 'encase_in_jade' &&
    source.setId === 'EncaseInJadePlayer' &&
    source.section === 'quality'
  ) {
    return equation(
      'guard-from-life-per-jade',
      'For the player using Encase in Jade, while consuming the stated number of Jade, calculate Guard granted from maximum Life.',
      'Maximum Life × (quality-scaled percentage / 100) × Jade consumed; no rounding is applied',
      [amount('Player maximum Life'), count('Jade consumed', 0, 100)],
      ['Guard granted'],
      (life, jade) => [((life * value) / 100) * jade],
    );
  }

  if (
    id === 'animus_exchange_gain_%_maximum_life_spent_as_ward' &&
    source.setId === 'AnimusExchangePlayer' &&
    source.section === 'alternate-quality'
  ) {
    return equation(
      'runic-ward-from-sacrificed-life',
      'When Animus Exchange sacrifices the stated Life, calculate the resulting Runic Ward from that amount.',
      'Sacrificed Life × source percentage / 100',
      [amount('Life sacrificed')],
      ['Runic Ward gained'],
      (life) => [(life * value) / 100],
    );
  }

  if (
    id === 'arctic_armour_armour_granted_+%_per_stage' &&
    source.setId === 'ArcticArmourPlayer' &&
    source.section === 'alternate-quality'
  ) {
    return equation(
      'increased-armour-per-stage',
      'While Arctic Armour is buffing the player, calculate its Armour increase for the stated active Stages.',
      'Base Armour × (100 + other net increased Armour + per-Stage percentage × Stages) / 100',
      [
        amount('Base Armour'),
        amount('Other net increased Armour (%)', -100),
        count('Active Arctic Armour Stages', 0, 100),
      ],
      ['Net increased Armour (%)', 'Modified Armour'],
      (armour, other, stages) => {
        const total = other + value * stages;
        return total >= -100 ? [total, (armour * (100 + total)) / 100] : undefined;
      },
    );
  }

  if (
    id === 'base_number_of_verisium_runes_allowed' &&
    source.setId === 'TriggeredManifestRunePlayer' &&
    source.section === 'alternate-quality'
  ) {
    return equation(
      'remaining-verisium-manifestation-capacity',
      'While this manifestation limit applies, calculate remaining Verisium Rune capacity.',
      'Maximum capacity from this stat - current manifestations',
      [count('Current Verisium Manifestations', 0, Math.floor(value))],
      ['Remaining Verisium Manifestation capacity'],
      (current) => [value - current],
    );
  }

  if (
    id === 'berserk_maximum_rage_granted_+' &&
    source.setId === 'BerserkPlayer' &&
    source.section === 'alternate-quality'
  ) {
    return equation(
      'maximum-rage-increase',
      "While the Berserk buff is active, add the gem stat to the player's existing maximum Rage.",
      'Existing maximum Rage + flat Rage granted',
      [amount('Existing maximum Rage')],
      ['Modified maximum Rage'],
      (maximum) => [maximum + value],
    );
  }

  if (
    id === 'blood_hunt_explosion_%_blood_loss_to_deal_as_life_loss' &&
    ['BloodHuntPlayer', 'BloodHuntExplosionPlayer'].includes(source.setId) &&
    source.section === 'alternate-quality'
  ) {
    return equation(
      'life-loss-from-consumed-blood-loss',
      'For the Blood Hunt explosion, calculate target Life loss from the stated amount of consumed Blood Loss.',
      'Consumed Blood Loss × source percentage / 100',
      [amount('Consumed Blood Loss')],
      ['Target Life loss'],
      (loss) => [(loss * value) / 100],
    );
  }

  if (
    id === 'chance_to_not_consume_glory_%' &&
    ['HammerOfTheGodsPlayer', 'WalkingCalamityPlayer'].includes(source.setId) &&
    source.section === 'alternate-quality'
  ) {
    if (value > 100) return;
    return equation(
      'expected-glory-retained',
      'Across eligible uses of Walking Calamity, calculate the expected Glory retained. This is an expectation, not a guaranteed outcome.',
      'Eligible uses × Glory cost per use × chance percentage / 100',
      [count('Eligible uses', 0, 1000000), amount('Glory cost per use')],
      ['Expected Glory retained'],
      (uses, cost) => [(uses * cost * value) / 100],
    );
  }

  if (
    id === 'chance_to_not_consume_infusion_%' &&
    [
      'IceNovaPlayerOnFrostbolt',
      'IceNovaColdInfusedPlayer',
      'IceNovaPlayer',
      'FirestormPlayer',
      'FirestormColdInfusionPlayer',
      'FirestormLightningInfusionPlayer',
    ].includes(source.setId) &&
    source.section === 'alternate-quality'
  ) {
    if (value > 100) return;
    return equation(
      'expected-infusion-retention',
      'Across eligible Ice Nova uses, calculate expected Infusions retained while still counted as consumed. This is an expectation.',
      'Eligible uses × Infusions consumed per use × chance percentage / 100',
      [count('Eligible uses', 0, 1000000), count('Infusions consumed per use', 0, 100)],
      ['Expected Infusions retained'],
      (uses, infusions) => [(uses * infusions * value) / 100],
    );
  }

  if (
    id === 'chance_to_not_consume_parried_%' &&
    ['FangsOfFrostBurstPlayer', 'FangsOfFrostPlayer'].includes(source.setId) &&
    source.section === 'quality'
  ) {
    if (value > 100) return;
    return equation(
      'expected-parried-debuff-retention',
      'Across eligible uses, calculate expected Parried Debuffs retained despite being counted as consumed.',
      'Eligible uses × Parried Debuffs consumed per use × chance percentage / 100',
      [count('Eligible uses', 0, 1000000), count('Parried Debuffs consumed per use', 0, 100)],
      ['Expected Parried Debuffs retained'],
      (uses, debuffs) => [(uses * debuffs * value) / 100],
    );
  }

  if (
    id === 'chance_to_retain_40%_of_glory_on_use_%' &&
    source.setId === 'SpearOfSolarisGroundPlayer' &&
    source.section === 'quality'
  ) {
    if (value > 100) return;
    return equation(
      'expected-glory-retention',
      'Across eligible uses, calculate expected Glory retained by the quality effect. This is an expectation, not a guaranteed result.',
      'Eligible uses × Glory spent per use × 40% retained × chance percentage / 100',
      [count('Eligible uses', 0, 1000000), amount('Glory spent per use')],
      ['Expected Glory retained'],
      (uses, glory) => [(uses * glory * 0.4 * value) / 100],
    );
  }

  if (
    id === 'wyvern_devour_flask_charm_charge_gain_chance_%' &&
    source.setId === 'WyvernDevourPlayer' &&
    source.section === 'quality'
  ) {
    if (value > 100) return;
    return equation(
      'expected-flask-charm-charge-gain',
      'When Wyvern Devour consumes corpses, calculate expected Flask and Charm charges from the equivalent-kill award. This is an expectation.',
      'Corpse consumptions × eligible-kill charge award × chance percentage / 100',
      [
        count('Corpses consumed', 0, 1000000),
        amount('Flask and Charm charges awarded by an equivalent kill'),
      ],
      ['Expected Flask and Charm charges gained'],
      (corpses, award) => [(corpses * award * value) / 100],
    );
  }

  if (
    id === 'gain_x_rage_on_attack_hit' &&
    source.setId === 'BearMaulPlayer' &&
    source.section === 'quality'
  ) {
    return equation(
      'rage-per-attack-hit',
      'When Bear Maul hits with an Attack, calculate the Rage gained from the stated hit count.',
      'Attack hits × Rage per hit',
      [count('Attack hits', 0, 1000000)],
      ['Rage gained'],
      (hits) => [hits * value],
    );
  }

  if (
    id === 'chance_%_to_double_effect_of_removing_charges' &&
    [
      'LightningSpearSecondaryProjectilePlayer',
      'LightningSpearPlayer',
      'SpiralVolleyPlayer',
    ].includes(source.setId) &&
    source.section === 'alternate-quality'
  ) {
    if (value > 100) return;
    return equation(
      'expected-doubled-charge-benefit',
      'For a charge-consumption benefit with the stated chance to double, calculate its expected value over eligible events.',
      'Base benefit × (1 + chance percentage / 100)',
      [amount('Base benefit per eligible event'), count('Eligible events', 0, 1000000)],
      ['Expected total benefit'],
      (benefit, events) => [benefit * events * (1 + value / 100)],
    );
  }

  if (
    id === 'chance_%_to_double_effect_of_removing_charges' &&
    source.setId === 'SupportHeightenedChargesPlayer' &&
    source.section === 'static'
  ) {
    if (value > 100) return;
    return equation(
      'expected-doubled-charge-benefit',
      'For a supported skill charge-consumption benefit, calculate expected value from its chance to double. This is an expectation, not guaranteed.',
      'Base benefit × (1 + chance percentage / 100)',
      [amount('Base benefit per eligible event'), count('Eligible events', 0, 1000000)],
      ['Expected total benefit'],
      (benefit, events) => [benefit * events * (1 + value / 100)],
    );
  }

  if (
    id === 'charge_regulation_damage_per_charge_granted_+%' &&
    source.setId === 'ChargeRegulationPlayer' &&
    source.section === 'alternate-quality'
  ) {
    return equation(
      'increased-damage-per-charge',
      'While the Charge Regulation buff applies, calculate its Damage increase for the stated charge count.',
      'Base damage × (100 + other net increased Damage + per-Charge percentage × Charges) / 100',
      [
        amount('Base damage'),
        amount('Other net increased Damage (%)', -100),
        count('Charges', 0, 100),
      ],
      ['Net increased Damage (%)', 'Modified damage'],
      (damage, other, charges) => {
        const total = other + value * charges;
        return total >= -100 ? [total, (damage * (100 + total)) / 100] : undefined;
      },
    );
  }

  if (
    id === 'shield_charge_extra_distance' &&
    ['ShieldChargeFinalConePlayer', 'ShieldChargePlayer'].includes(source.setId)
  ) {
    return equation(
      'increased-travel-distance',
      'For Shield Charge, calculate maximum travel distance with its increased-distance stat.',
      'Base maximum travel distance × (1 + increased percentage / 100)',
      [amount('Base maximum travel distance')],
      ['Modified maximum travel distance'],
      (distance) => [distance * (1 + value / 100)],
    );
  }

  if (
    id === 'skill_echoing_strikes_duplicant_damage_+%_final' &&
    source.setId === 'EchoingStrikesPlayer'
  ) {
    return more(
      'When an Echoing Strikes Afterimage deals its damage, apply its more Damage multiplier.',
      value,
      'Afterimage damage',
    );
  }

  if (
    id === 'active_skill_requires_X_glory' &&
    ['SkyfallInfusedPlayer', 'SkyfallPlayer'].includes(source.setId)
  ) {
    return equation(
      'glory-affordability',
      'When deciding how many Skyfall uses can be paid for, compare available Glory with its per-use requirement.',
      'Floor(available Glory / Glory cost per use)',
      [amount('Available Glory')],
      ['Affordable Skyfall uses'],
      (glory) => [Math.floor(glory / value)],
    );
  }

  if (
    id === 'magma_barrier_maximum_block_chance_granted_%' &&
    source.setId === 'MagmaBarrierPlayer' &&
    source.section === 'alternate-quality'
  ) {
    return equation(
      'maximum-block-chance-increase',
      "While Magma Barrier is active, add its stated percentage points to the player's existing maximum Block Chance.",
      'Existing maximum Block Chance + percentage-point grant',
      [amount('Existing maximum Block Chance', 0, 100)],
      ['Modified maximum Block Chance'],
      (current) => [current + value],
    );
  }

  if (id === 'rune_ward_block_%_damage_taken' && source.setId === 'RunicReprievePlayer') {
    const base = source.section.endsWith('quality') ? source.base[id] : 0;
    if (base === undefined) return;
    const fraction = base + value;
    if (fraction < 0 || fraction > 100) return;
    return equation(
      'blocked-hit-damage-taken-share',
      'When the player blocks a Hit under Runic Reprieve, calculate the portion of that Hit still taken.',
      'Blocked Hit damage × ' + fraction + ' / 100, including any selected quality adjustment',
      [amount('Blocked Hit damage')],
      ['Damage taken from blocked Hit'],
      (damage) => [(damage * fraction) / 100],
    );
  }

  if (id === 'blood_tendrils_beam_count' && source.setId === 'ExsanguinatePlayer') {
    return equation(
      'blood-tendril-target-cap',
      'For Exsanguinate, calculate the maximum number of targets hit by the tendrils under the source cap.',
      'Minimum of available valid targets and maximum targets',
      [count('Available valid targets', 0, 1000000)],
      ['Targets hit'],
      (targets) => [Math.min(targets, value)],
    );
  }

  if (
    id === 'skill_eternal_march_maximum_ward_cost' &&
    source.setId === 'EternalMarchPlayer' &&
    source.section === 'quality'
  ) {
    return equation(
      'additional-ward-spent',
      'When Eternal March uses its quality effect, calculate extra Runic Ward spent bounded by available Ward and the stated extra-cost limit.',
      'Minimum of available Runic Ward and extra-cost limit',
      [amount('Available additional Runic Ward')],
      ['Additional Runic Ward spent'],
      (ward) => [Math.min(ward, value)],
    );
  }

  if (id === 'gain_x_rage_on_attack_hit' && source.setId === 'BearMaulPlayer') {
    return equation(
      'rage-per-attack-hit',
      'When Bear Maul hits with an Attack, calculate Rage gained.',
      'Attack hits × Rage per hit',
      [count('Attack hits', 0, 1000000)],
      ['Rage gained'],
      (hits) => [hits * value],
    );
  }

  if (
    id === 'arc_damage_+%_final_from_infusion_consumption' &&
    ['ArcPlayer', 'SiegeOfTimePlayer'].includes(source.setId)
  ) {
    return more(
      'While Arc has consumed Lightning Infusion, apply its Damage more multiplier.',
      value,
      'Arc damage',
    );
  }

  if (
    id === 'firestorm_damage_+%_final_if_consumed_fire_infusion' &&
    source.setId === 'FirestormPlayer'
  ) {
    return more(
      'While Firestorm has consumed Fire Infusion, apply its Damage more multiplier.',
      value,
      'Firestorm damage',
    );
  }

  if (
    id === 'incinerate_base_area_of_effect_radius_+%_if_consumed_fire_infusion' &&
    source.setId === 'CandlemakersIncineratePlayer'
  ) {
    return more(
      'While Incinerate has consumed Fire Infusion, apply the Cone Length more multiplier.',
      value,
      'Incinerate Cone Length',
    );
  }

  if (
    id === 'plunging_blade_damage_+%_final_at_max_charge' &&
    source.setId === 'BladePlungeFinalExplosionPlayer'
  ) {
    return more(
      'At maximum charge, apply the Plunging Blade explosion Damage more multiplier.',
      value,
      'Plunging Blade explosion damage',
    );
  }

  if (id === 'runic_tempering_damage_taken_+%_final' && source.setId === 'RunicTempering') {
    return more(
      'While the player has Runic Plates, apply the Damage taken multiplier for Hits.',
      value,
      'Hit damage taken',
    );
  }

  if (id === 'toxic_domain_mana_cost_+%' && source.setId === 'ToxicDomainPlayer') {
    return increased('Cost of skills affected by Toxic Domain', value, 'skill cost');
  }

  if (
    id === 'maximum_life_%_damage_absorbed_per_jade_consumed' &&
    source.setId === 'EncaseInJadePlayer' &&
    source.section === 'static'
  ) {
    return equation(
      'guard-from-life-per-jade',
      'For the player using Encase in Jade, calculate Guard from maximum Life and consumed Jade.',
      'Maximum Life × percentage / 100 × Jade consumed',
      [amount('Player maximum Life'), count('Jade consumed', 0, 100)],
      ['Guard granted'],
      (life, jade) => [((life * value) / 100) * jade],
    );
  }

  if (
    id === 'active_skill_consume_wind_blade_with_magnitude_+%_final_on_hit' &&
    source.setId === 'RendingDashPlayer'
  ) {
    return more(
      'When Rending Dash Hits a target with stored Wind Blade damage, apply the immediate activation more multiplier.',
      value,
      'Wind Blade damage',
    );
  }

  if (
    id === 'chance_to_gain_1_more_charge_%' &&
    source.setId === 'PowerSiphonPlayer' &&
    source.section === 'level' &&
    value >= 100
  ) {
    return equation(
      'additional-power-charge-on-cull',
      'When Power Siphon Culls an eligible enemy, calculate the guaranteed additional Power Charge granted by this level stat.',
      'Eligible Cull events × 1 additional Power Charge',
      [count('Eligible Cull events', 0, 1000000)],
      ['Additional Power Charges gained'],
      (culls) => [culls],
    );
  }
  if (
    id === 'chance_to_gain_1_more_charge_%' &&
    source.setId === 'PowerSiphonPlayer' &&
    (source.section === 'quality' || source.section === 'level')
  ) {
    if (value < 0) return;
    return equation(
      'expected-additional-power-charge-on-cull',
      'Expected additional Power Charges across eligible Power Siphon Culls.',
      'This chance grants at most one extra Charge per Cull. Multiply the number of Culls by the chance capped at 100%.',
      [count('Eligible Power Siphon Culls', 0, 1000000)],
      ['Expected additional Power Charges'],
      (culls) => [(culls * Math.min(100, value)) / 100],
    );
  }

  if (
    id === 'evasion_+%_final_granted_while_within_batwing_brume_bat_swarm' &&
    source.setId === 'BatwingBrumePlayer'
  ) {
    return more(
      'While the player or ally is in the Storm, apply the Evasion Rating more multiplier.',
      value,
      'Evasion Rating',
    );
  }

  if (
    id === 'shield_charge_extra_distance' &&
    ['ShieldChargeFinalConePlayer', 'ShieldChargePlayer'].includes(source.setId)
  ) {
    return equation(
      'increased-travel-distance',
      'For Shield Charge, calculate maximum travel distance with its increased-distance stat.',
      'Base maximum travel distance × (1 + increased percentage / 100)',
      [amount('Base maximum travel distance')],
      ['Modified maximum travel distance'],
      (distance) => [distance * (1 + value / 100)],
    );
  }

  if (
    id === 'base_skill_buff_all_elements_resistance_%_to_apply' ||
    id === 'base_skill_buff_chaos_damage_resistance_%_to_apply' ||
    id === 'base_skill_buff_cold_damage_resistance_%_to_apply' ||
    id === 'base_skill_buff_fire_damage_resistance_%_to_apply' ||
    id === 'base_skill_buff_lightning_damage_resistance_%_to_apply'
  ) {
    const resource = id.includes('chaos')
      ? 'Chaos Resistance'
      : id.includes('cold')
        ? 'Cold Resistance'
        : id.includes('fire')
          ? 'Fire Resistance'
          : id.includes('lightning')
            ? 'Lightning Resistance'
            : 'Elemental Resistances';
    return equation(
      'resistance-change',
      'While the source aura or curse affects its target, add this resistance modifier.',
      'Current ' + resource + ' + source resistance percentage points',
      [amount('Current ' + resource, -1000, 1000)],
      ['Modified ' + resource],
      (current) => [current + value],
    );
  }

  if (
    id === 'base_skill_buff_total_armour_-_to_grant' &&
    ['VulnerabilityPlayer', 'TemporalChainsPlayer'].includes(source.setId)
  ) {
    return equation(
      'flat-armour-change',
      'While Vulnerability affects its target, apply its flat Armour reduction, with Armour floored at zero.',
      'Maximum of zero and current Armour + source flat modifier',
      [amount('Current Armour')],
      ['Modified Armour'],
      (armour) => [Math.max(0, armour + value)],
    );
  }

  if (
    id === 'base_skill_buff_additional_maximum_all_elemental_resistances_%_to_apply' &&
    source.setId === 'DreadBannerPlayer'
  ) {
    return equation(
      'maximum-elemental-resistance-increase',
      'While Dread Banner affects the player, add its percentage-point increase to maximum Elemental Resistances.',
      'Current maximum Elemental Resistance + source percentage points',
      [amount('Current maximum Elemental Resistance', 0, 100)],
      ['Modified maximum Elemental Resistance'],
      (current) => [current + value],
    );
  }

  if (
    id === 'base_skill_buff_armour_evasion_+%_final_to_apply' &&
    source.setId === 'DefianceBannerPlayer'
  ) {
    return more(
      'While Defiance Banner affects the player, apply the more multiplier to Armour and Evasion Rating.',
      value,
      'Armour and Evasion Rating',
    );
  }

  if (
    id === 'eviscerate_number_of_flickers_per_frenzy_charges_consumed' &&
    source.setId === 'EvisceratePlayer' &&
    source.section === 'quality'
  ) {
    return equation(
      'eviscerate-flickers-per-frenzy-charge',
      'When Eviscerate consumes Frenzy Charges, calculate strikes from the quality-granted Flicker count.',
      'Frenzy Charges consumed × flickers per Charge',
      [count('Frenzy Charges consumed', 0, 100)],
      ['Eviscerate strikes'],
      (charges) => [charges * value],
    );
  }

  if (
    id === 'bone_spear_power_charged_aoe_+%_final_per_additional_power_charge' &&
    source.setId === 'BonestormExplosionPlayer'
  ) {
    return equation(
      'bone-spear-area-per-power-charge',
      'When a Power Charge is consumed for the Bone Spear explosion, calculate its more Area of Effect factor.',
      'Base explosion area × (1 + more area percentage × additional Power Charges / 100)',
      [amount('Base explosion area'), count('Additional Power Charges consumed', 0, 100)],
      ['Modified explosion area'],
      (area, charges) => [area * (1 + (value * charges) / 100)],
    );
  }

  if (
    id === 'gain_x_rage_on_attack_hit' &&
    source.setId === 'BearMaulPlayer' &&
    source.section === 'static'
  ) {
    return equation(
      'rage-per-attack-hit',
      'When Bear Maul hits with an Attack, calculate Rage gained.',
      'Attack hits × Rage per hit',
      [count('Attack hits', 0, 1000000)],
      ['Rage gained'],
      (hits) => [hits * value],
    );
  }

  if (
    id === 'gain_x_rage_on_melee_hit' &&
    ['SupportRagePlayerTwo', 'SupportRagePlayer'].includes(source.setId)
  ) {
    return equation(
      'rage-per-supported-melee-hit',
      'When a supported Melee skill hits, calculate Rage gained.',
      'Eligible Melee hits × Rage per hit',
      [count('Eligible Melee hits', 0, 1000000)],
      ['Rage gained'],
      (hits) => [hits * value],
    );
  }

  if (id === 'active_skill_requires_X_glory' && source.setId === 'SupportZerphisLegacyPlayer') {
    return equation(
      'supported-skill-glory-affordability',
      'When using a supported skill, calculate how many uses available Glory can pay for.',
      'Floor(available Glory / required Glory)',
      [amount('Available Glory')],
      ['Affordable supported-skill uses'],
      (glory) => [Math.floor(glory / value)],
    );
  }

  if (
    id === 'loyalty_%_of_redirected_damage_recouped_as_life_for_owner' &&
    source.setId === 'SupportRomirasRequitalPlayer'
  ) {
    return equation(
      'life-recoup-from-minion-damage',
      "When damage is redirected from a supported minion's Life to the player, calculate Life recouped for the owner.",
      'Damage redirected from supported minion Life × recoup percentage / 100',
      [amount('Damage redirected from supported minion Life')],
      ['Life recouped'],
      (damage) => [(damage * value) / 100],
    );
  }

  if (
    id === 'skill_deal_X_chaos_damage_per_decay_consumed' &&
    source.setId === 'HeraldOfChayulaExplosionPlayer'
  ) {
    return equation(
      'chaos-damage-per-decay-consumed',
      'When Herald of Chayula consumes Decay, calculate the stated Chaos damage.',
      'Decay consumed × Chaos damage per Decay',
      [count('Decay consumed', 0, 1000000)],
      ['Chaos damage dealt'],
      (decay) => [decay * value],
    );
  }

  if (
    id === 'blood_rage_surpassing_chance_%_to_gain_frenzy_charge_per_rage_consumed' &&
    source.setId === 'BloodRagePlayer'
  ) {
    if (value > 100) return;
    return equation(
      'expected-frenzy-charge-per-rage',
      'When Blood Rage consumes the stated Rage, calculate expected Frenzy Charges from its chance per Rage. This is an expectation.',
      'Rage consumed × chance percentage / 100',
      [count('Rage consumed', 0, 100)],
      ['Expected Frenzy Charges gained'],
      (rage) => [(rage * value) / 100],
    );
  }

  if (id === 'rune_hazard_number_of_runes_to_create' && source.setId === 'ConductiveRunesPlayer') {
    return equation(
      'runes-created-per-use',
      'When the skill creates Runes, calculate total Runes created across the stated uses.',
      'Uses × Runes created per use',
      [count('Eligible uses', 0, 1000000)],
      ['Runes created'],
      (uses) => [uses * value],
    );
  }

  if (
    id === 'blood_slash_number_of_waves' &&
    source.setId === 'PerforateFinalStrikeBloodSlashPlayer'
  ) {
    return equation(
      'blood-slash-wave-count',
      'For each Blood Slash nova, calculate waves released from the source count.',
      'Novas × waves per nova',
      [count('Blood Slash novas', 0, 1000000)],
      ['Waves released'],
      (novas) => [novas * value],
    );
  }

  if (id === 'no_cost' && source.setId === 'SupportMetaCastFireSpellOnHitPlayer') {
    return equation(
      'supported-skill-cost-zero',
      'For a skill triggered by this support, set its applicable resource cost to zero.',
      'Eligible cost × 0',
      [amount('Eligible cost')],
      ['Modified cost'],
      () => [0],
    );
  }

  if (
    id === 'support_shade_all_elemental_resistance_%' &&
    source.setId === 'SupportResilientShadesPlayerTwo'
  ) {
    return equation(
      'shade-elemental-resistance',
      'For Shades created by supported skills, add this flat Elemental Resistance modifier to each applicable resistance.',
      'Current resistance + source percentage points',
      [
        amount('Current Fire Resistance', -1000, 1000),
        amount('Current Cold Resistance', -1000, 1000),
        amount('Current Lightning Resistance', -1000, 1000),
      ],
      ['Modified Fire Resistance', 'Modified Cold Resistance', 'Modified Lightning Resistance'],
      (fire, cold, lightning) => [fire + value, cold + value, lightning + value],
    );
  }

  if (
    id === 'support_static_charge_%_damage_gained_as_lightning_per_10_charge' &&
    source.setId === 'SupportVoltPlayer'
  ) {
    return equation(
      'extra-lightning-damage-per-charge',
      'For a supported skill hit, calculate extra Lightning damage from consumed Voltaic Charge.',
      'Base damage × Voltaic Charge consumed × source / 1,000, before rounding',
      [amount('Base damage'), count('Voltaic Charge consumed', 0, 1000000)],
      ['Extra Lightning damage'],
      (damage, charges) => [(damage * charges * value) / 1000],
    );
  }

  if (
    id === 'support_tempered_valour_%_armour_to_apply_to_elemental_damage' &&
    ['SupportRefractionPlayerTwo', 'SupportRefractionPlayer'].includes(source.setId)
  ) {
    return equation(
      'armour-applied-to-elemental-hit-damage',
      'While Refractive Plating applies, calculate Armour applied against an Elemental Hit.',
      'Player Armour × percentage / 100',
      [amount('Player Armour')],
      ['Armour applied to Elemental Hit'],
      (armour) => [(armour * value) / 100],
    );
  }

  if (
    id === 'support_tempered_valour_deflection_rating_%_of_evasion_rating' &&
    ['SupportRefractionPlayerTwo', 'SupportRefractionPlayer'].includes(source.setId)
  ) {
    return equation(
      'deflection-from-evasion',
      'While Refractive Plating applies, calculate Deflection Rating from Evasion Rating.',
      'Player Evasion Rating × percentage / 100',
      [amount('Player Evasion Rating')],
      ['Deflection Rating granted'],
      (evasion) => [(evasion * value) / 100],
    );
  }

  if (
    id === 'support_number_of_additional_uses_before_expiry' &&
    source.setId === 'SupportDurabilityPlayer'
  ) {
    return equation(
      'remaining-additional-use-capacity',
      'For an object created by a supported skill, calculate remaining extra Hits it can take before expiry.',
      'Maximum additional Hits from this support - additional Hits already taken',
      [count('Additional Hits already taken', 0, Math.floor(value))],
      ['Remaining additional Hit capacity'],
      (hits) => [value - hits],
    );
  }

  if (id === 'additional_all_attributes' && source.setId === 'SquireCompanionPlayer') {
    return equation(
      'squire-attribute-grant',
      'While Squire grants its Attributes, add the source amount to Strength, Dexterity and Intelligence.',
      'Each current Attribute + source Attribute grant',
      [amount('Current Strength'), amount('Current Dexterity'), amount('Current Intelligence')],
      ['Modified Strength', 'Modified Dexterity', 'Modified Intelligence'],
      (str, dex, intel) => [str + value, dex + value, intel + value],
    );
  }

  if (id === 'attacks_do_not_cost_mana' && source.setId === 'ChayulaClonePlayer') {
    return equation(
      'attack-mana-cost-zero',
      'For an eligible Socketed Attack, set its Mana cost to zero.',
      'Eligible Attack Mana cost × 0',
      [amount('Eligible Attack Mana cost')],
      ['Modified Attack Mana cost'],
      () => [0],
    );
  }

  if (
    id === 'skills_are_usable_without_mana_cost_while_surrounded' &&
    (source.setId === 'SupportDesperationPlayer' || source.setId === 'SupportDefyPlayerTwo') &&
    value === 1
  ) {
    return equation(
      'surrounded-mana-shortfall',
      'While Surrounded, insufficient Mana does not prevent this supported skill from being used.',
      'Compare the Mana cost to available Mana. This checks only the Mana shortfall waived for eligibility. The amount actually paid and other requirements remain separate.',
      [amount('Supported skill Mana cost'), amount('Available Mana')],
      ['Mana shortfall', 'Use permitted despite a shortfall (0 or 1)'],
      (cost, available) => [Math.max(0, cost - available), cost > available ? 1 : 0],
    );
  }

  if (
    id === 'support_spell_cascade_number_of_cascades_per_side' &&
    source.setId === 'SupportSpellCascadePlayer'
  ) {
    return equation(
      'spell-cascade-count',
      'For a supported Spell Cascade use, calculate cascades across the two sides of the target area.',
      'Sides × cascades per side',
      [count('Cascaded sides', 0, 2)],
      ['Cascades created'],
      (sides) => [sides * value],
    );
  }

  if (id === 'skill_echoes_per_seal_broken' && source.setId === 'SupportTulsAvalanche') {
    return equation(
      'spell-echoes-per-seal-broken',
      'When a supported Spell breaks Seals, calculate Echoes created.',
      'Seals broken × Echoes per Seal',
      [count('Seals broken', 0, 1000000)],
      ['Echoes created'],
      (seals) => [seals * value],
    );
  }

  if (id === 'skill_gain_seal_every_x_hits_blocked' && source.setId === 'SupportTulsAvalanche') {
    return equation(
      'seals-gained-from-blocks',
      'For a supported skill, calculate Seals gained from the stated count of Blocks.',
      'Floor(Hits blocked / Blocks required per Seal)',
      [count('Hits blocked', 0, 1000000)],
      ['Seals gained'],
      (blocks) => [Math.floor(blocks / value)],
    );
  }

  if (id === 'active_skill_requires_X_glory' && source.setId === 'SupportMeginordsPridePlayer') {
    return equation(
      'supported-skill-glory-affordability',
      'When using a supported skill, calculate how many uses available Glory can pay for.',
      'Floor(available Glory / required Glory)',
      [amount('Available Glory')],
      ['Affordable supported-skill uses'],
      (glory) => [Math.floor(glory / value)],
    );
  }

  if (id === 'flask_throw_base_charges_used' && source.setId === 'BleedingConcoctionPlayer') {
    return equation(
      'mana-flask-charge-affordability',
      'When using Bleeding Concoction, calculate how many uses current Mana Flask charges can pay for.',
      'Floor(available Mana Flask charges / charges consumed per use)',
      [count('Available Mana Flask charges', 0, 1000000)],
      ['Affordable uses'],
      (charges) => [Math.floor(charges / value)],
    );
  }

  if (
    id === 'support_uhtreds_chalice_damage_+%_final_if_used_life_flask_in_past_8_seconds' &&
    source.setId === 'SupportUhtredsRitePlayer'
  ) {
    return more(
      'For supported Skills, if the player used a Life Flask within the past 8 seconds, apply the more Damage multiplier.',
      value,
      'Supported skill damage',
    );
  }

  if (
    id === 'support_charged_shots_applies_every_X_shots' &&
    source.setId === 'SupportChargedShotsPlayer'
  ) {
    return equation(
      'charged-shots-per-cycle',
      'For supported shots, calculate Charged Shots at the documented one-in-N cadence.',
      'Floor(total supported shots / shots per Charged Shot)',
      [count('Total supported shots', 0, 1000000)],
      ['Charged Shots'],
      (shots) => [Math.floor(shots / value)],
    );
  }

  if (
    id === 'support_charged_shots_applies_every_X_shots' &&
    source.setId === 'SupportChargedShotsPlayer'
  ) {
    return equation(
      'charged-shots-per-cycle',
      'For a supported sequence of shots, calculate the number that are Charged Shots at the documented cadence.',
      'Floor(total supported shots / shots per Charged Shot)',
      [count('Total supported shots', 0, 1000000)],
      ['Charged Shots'],
      (shots) => [Math.floor(shots / value)],
    );
  }

  if (id === 'skill_shade_base_maximum_life' && source.setId === 'ShroudPlayer') {
    return equation(
      'shade-maximum-life',
      'For a Shade created by Shroud, add its skill-provided base maximum Life to any other known flat Life.',
      'Other flat Shade Life + source-provided base Life',
      [amount('Other flat Shade Life')],
      ['Shade maximum Life before percentage modifiers'],
      (other) => [other + value],
    );
  }

  if (
    id === 'skill_shade_base_maximum_life' &&
    [
      'ShadowExtractionPlayer',
      'ShadowAssaultFinalStrikePlayer',
      'ShadowAssaultPlayer',
      'CreateShadeScapegoatPlayer',
    ].includes(source.setId)
  ) {
    return equation(
      'shade-maximum-life',
      'For a Shade created by Shadow Extraction, add its skill-provided base maximum Life to any other known flat Life.',
      'Other flat Shade Life + source-provided base Life',
      [amount('Other flat Shade Life')],
      ['Shade maximum Life before percentage modifiers'],
      (other) => [other + value],
    );
  }

  if (
    id === 'skill_buff_grants_skills_count_as_consuming_darkness_amount_+%' &&
    source.setId === 'GrimBargainPlayer'
  ) {
    return increased(
      'While the Grim Bargain buff applies, calculate the increased Darkness amount counted as consumed by eligible skills.',
      value,
      'counted Darkness consumed',
    );
  }

  if (
    id === 'skill_leylines_damage_+%_final' &&
    ['LeylinesPlayer', 'AscendancyLeylinesPlayer'].includes(source.setId)
  ) {
    return more(
      "While the player is on a Leyline, apply the skill's Damage more factor.",
      value,
      'Damage',
    );
  }

  if (
    id === 'skill_curses_cannot_apply_to_targets_above_level' &&
    ['VulnerabilityPlayer', 'TemporalChainsPlayer'].includes(source.setId)
  ) {
    return equation(
      'curse-target-level-limit',
      'For this Curse, determine whether its target level is within the source level limit.',
      '1 if target level ≤ maximum target level; otherwise 0',
      [count('Target level', 1, 100)],
      ['Curse can apply (1=yes, 0=no)'],
      (level) => [level <= value ? 1 : 0],
    );
  }

  if (
    id === 'active_skill_consume_wind_blade_with_magnitude_+%_final_on_hit' &&
    source.setId === 'CloneSiegeOfTimeDashPlayer'
  ) {
    return more(
      'When Clone Siege of Time Dash Hits a target with stored Wind Blade damage, apply the immediate activation more multiplier.',
      value,
      'Wind Blade damage',
    );
  }

  if (id === 'gain_x_rage_on_attack_hit' && source.setId === 'BearFuryOfTheMountainPlayer') {
    return equation(
      'rage-per-attack-hit',
      'When Bear Fury of the Mountain hits with an Attack, calculate Rage gained.',
      'Attack hits × Rage per hit',
      [count('Attack hits', 0, 1000000)],
      ['Rage gained'],
      (hits) => [hits * value],
    );
  }

  if (
    id === 'chance_to_retain_40%_of_glory_on_use_%' &&
    ['SpearOfSolarisPulsePlayer', 'SpearOfSolarisImpactPlayer', 'EclipsePlayer'].includes(
      source.setId,
    ) &&
    source.section === 'quality'
  ) {
    if (value > 100) return;
    return equation(
      'expected-glory-retention',
      'Across eligible uses, calculate expected Glory retained by this quality effect. This is an expectation, not a guaranteed result.',
      'Eligible uses × Glory spent per use × 40% retained × chance percentage / 100',
      [count('Eligible uses', 0, 1000000), amount('Glory spent per use')],
      ['Expected Glory retained'],
      (uses, glory) => [(uses * glory * 0.4 * value) / 100],
    );
  }

  if (
    id === 'channelled_slam_max_stages_from_quality' &&
    ['SuperchargedSlamAftershockPlayer', 'SuperchargedSlamPlayer'].includes(source.setId) &&
    source.section === 'quality'
  ) {
    return equation(
      'maximum-stage-increase',
      'For Supercharged Slam, calculate the modified maximum Stage count including its quality bonus.',
      'Base maximum Stages + quality-granted Stages',
      [count('Base maximum Stages', 0, 100)],
      ['Modified maximum Stages'],
      (base) => [base + value],
    );
  }

  if (
    id === 'channelled_slam_max_stages' &&
    source.setId === 'SuperchargedSlamPlayer' &&
    source.section === 'static'
  ) {
    return equation(
      'remaining-channelled-slam-stage-capacity',
      'For Supercharged Slam, calculate remaining stage capacity under its maximum.',
      'Maximum Stages - current Stages',
      [count('Current Supercharged Slam Stages', 0, Math.floor(value))],
      ['Remaining Supercharged Slam Stage capacity'],
      (stages) => [value - stages],
    );
  }

  if (
    id === 'circle_of_power_max_stages' &&
    ['SigilOfPowerPlayer', 'SacredGroundPlayer'].includes(source.setId)
  ) {
    return equation(
      'remaining-circle-of-power-stage-capacity',
      'For Circle of Power, calculate remaining stages under its maximum.',
      'Maximum Stages - current Stages',
      [count('Current Circle of Power Stages', 0, Math.floor(value))],
      ['Remaining Circle of Power Stage capacity'],
      (stages) => [value - stages],
    );
  }

  if (
    id === 'entangle_vines_additional_number_of_vines_allowed_when_wet' &&
    source.setId === 'EntangleVinePlayer'
  ) {
    return equation(
      'additional-vine-capacity-when-wet',
      'When the Entangle target is wet, calculate the new per-enemy Vine capacity after its added limit.',
      'Base maximum Vines per enemy + added Vines while wet',
      [count('Base maximum Vines per enemy', 0, 1000)],
      ['Maximum Vines per enemy while wet'],
      (base) => [base + value],
    );
  }

  if (
    id === 'entangle_vines_maximum_number_of_vines_allowed' &&
    source.setId === 'EntangleVinePlayer'
  ) {
    return equation(
      'remaining-vine-capacity-per-enemy',
      'For the Entangle target, calculate remaining Vine capacity under the per-enemy limit.',
      'Maximum Vines per enemy - current Vines attached',
      [count('Current Vines attached to enemy', 0, Math.floor(value))],
      ['Remaining Vine capacity'],
      (vines) => [value - vines],
    );
  }

  if (
    id === 'lightning_spear_additional_number_to_split_when_charged' &&
    source.setId === 'LightningSpearPlayer'
  ) {
    return equation(
      'lightning-spear-split-target-cap',
      'When Lightning Spear consumes a Frenzy Charge, calculate targets reached by its splits, bounded by valid targets.',
      'Minimum of available valid targets and maximum split targets',
      [count('Available valid targets', 0, 1000000)],
      ['Split targets reached'],
      (targets) => [Math.min(targets, value)],
    );
  }

  if (
    id === 'lightning_strike_damage_+%_final_when_charged' &&
    source.setId === 'FallingThunderProjectilePlayer'
  ) {
    return more(
      'When Lightning Strike consumes a Power Charge, apply its Damage more multiplier.',
      value,
      'Lightning Strike damage',
    );
  }

  if (id === 'flask_throw_base_charges_used' && source.setId === 'FulminatingConcoctionPlayer') {
    return equation(
      'mana-flask-charge-affordability',
      'When using Fulminating Concoction, calculate how many uses current Mana Flask charges can pay for.',
      'Floor(available Mana Flask charges / charges consumed per use)',
      [count('Available Mana Flask charges', 0, 1000000)],
      ['Affordable uses'],
      (charges) => [Math.floor(charges / value)],
    );
  }

  if (
    id === 'herald_of_chayula_active_maximum_proliferation_depth' &&
    source.setId === 'HeraldOfChayulaActivePlayer'
  ) {
    return equation(
      'remaining-proliferation-depth',
      'For Herald of Chayula explosions, calculate remaining proliferation depth under the maximum.',
      'Maximum proliferation depth - current depth',
      [count('Current proliferation depth', 0, Math.floor(value))],
      ['Remaining proliferation depth'],
      (depth) => [value - depth],
    );
  }

  if (
    id === 'overcharged_spear_detonate_number_of_beams' &&
    source.setId === 'StormLanceDetonatedBeamPlayer'
  ) {
    return equation(
      'overcharged-spear-bolt-count',
      'For the Storm Lance detonation, calculate bolts fired, bounded by available valid targets.',
      'Minimum of available valid targets and source bolt cap',
      [count('Available valid targets', 0, 1000000)],
      ['Bolts fired'],
      (targets) => [Math.min(targets, value)],
    );
  }

  if (
    id === 'plunging_blade_explosion_base_radius_+_at_max_charge' &&
    source.setId === 'BladePlungeFinalExplosionPlayer'
  ) {
    return equation(
      'plunging-blade-radius-increase',
      'At maximum charge, calculate the added explosion radius in metres from the source value.',
      'Base explosion radius + (source value / 10 metres)',
      [amount('Base explosion radius (metres)')],
      ['Modified explosion radius (metres)'],
      (base) => [base + value / 10],
    );
  }

  if (
    id === 'firestorm_secondary_radius_+_if_consumed_fire_infusion' &&
    source.setId === 'FirestormPlayer'
  ) {
    return equation(
      'firestorm-radius-increase',
      'When Firestorm has consumed Fire Infusion, calculate its added storm radius.',
      'Base storm radius + (source value / 10 metres)',
      [amount('Base storm radius (metres)')],
      ['Modified storm radius (metres)'],
      (base) => [base + value / 10],
    );
  }

  if (id === 'active_skill_requires_X_frenzy_charges' && source.setId === 'EvisceratePlayer') {
    return equation(
      'eviscerate-charge-affordability',
      'When using Eviscerate, calculate how many uses available Frenzy Charges can pay for.',
      'Floor(available Frenzy Charges / required per use)',
      [count('Available Frenzy Charges', 0, 100)],
      ['Affordable Eviscerate uses'],
      (charges) => [Math.floor(charges / value)],
    );
  }

  if (
    id === 'support_charged_shots_applies_every_X_shots' &&
    source.setId === 'SupportChargedShotsPlayer'
  ) {
    return equation(
      'charged-shots-per-cycle',
      'For a supported sequence of shots, calculate the number that are Charged Shots at the documented cadence.',
      'Floor(total supported shots / shots per Charged Shot)',
      [count('Total supported shots', 0, 1000000)],
      ['Charged Shots'],
      (shots) => [Math.floor(shots / value)],
    );
  }

  if (
    id === 'briarpatch_stores_permyriad_of_physical_damage_dealt' &&
    source.setId === 'BriarpatchPlayer' &&
    source.ids.length === 2 &&
    source.ids[1] === 'briarpatch_maximum_stored_physical_damage' &&
    source.values.length === 2
  ) {
    const maxStored = source.values[1];
    if (maxStored === undefined) return;
    return equation(
      'briarpatch-stored-damage',
      'When Briarpatch stores Physical Attack damage, calculate its stored amount under the maximum.',
      'Minimum of Physical Attack damage × storage permyriad / 10000 and maximum stored damage',
      [amount('Physical Attack damage'), amount('Already stored damage', 0, maxStored)],
      ['Updated stored damage'],
      (damage, stored) => [Math.min(stored + (damage * value) / 10000, maxStored)],
    );
  }

  if (
    id === 'skill_eternal_march_maximum_ward_cost' &&
    source.setId === 'EternalMarchPlayer' &&
    source.ids.length === 2 &&
    source.ids[1] === 'skill_eternal_march_life_per_ward_spent_%' &&
    source.values.length === 2
  ) {
    const lifePerWard = source.values[1];
    if (lifePerWard === undefined) return;
    return equation(
      'eternal-march-minion-life',
      'When Eternal March spends Runic Ward to revive minions, calculate total maximum Life from the actual Ward spent up to the skill cap.',
      'Ward spent = min(available Ward, maximum skill Ward cost); total minion Life = Ward spent × Life per Ward',
      [amount('Available Runic Ward')],
      ['Runic Ward spent', 'Total revived minion maximum Life'],
      (available) => {
        const spent = Math.min(available, value);
        return [spent, spent * lifePerWard];
      },
    );
  }

  if (id === 'skill_cold_damage_taken_+' || id === 'skill_physical_damage_taken_+') {
    const type = id.includes('cold') ? 'Cold' : 'Physical';
    return equation(
      'flat-hit-damage-change',
      'For an eligible ' +
        type +
        " Hit, apply the source's flat damage taken modifier and floor the result at zero.",
      'Maximum of zero and eligible damage + flat modifier',
      [amount('Eligible ' + type + ' Hit damage')],
      ['Modified damage taken'],
      (damage) => [Math.max(0, damage + value)],
    );
  }

  if (
    id === 'skill_grants_lose_all_blood_tithe_when_at_x_to_gain_blood_harvest' &&
    source.setId === 'BloodHarvestReservationPlayer'
  ) {
    return equation(
      'blood-tithe-loss-for-harvest',
      'When the player is able to gain Blood Harvest, calculate Blood Tithe removed and the resulting remaining Tithe.',
      'Blood Tithe lost = min(current Tithe, source amount); remaining = current Tithe - lost',
      [amount('Current Blood Tithe')],
      ['Blood Tithe lost', 'Blood Tithe remaining'],
      (current) => {
        const lost = Math.min(current, value);
        return [lost, current - lost];
      },
    );
  }

  if (
    id ===
      'skill_grants_gain_blood_tithe_instead_of_recovering_life_from_leech_if_no_blood_harvest' &&
    source.setId === 'BloodHarvestReservationPlayer'
  ) {
    return equation(
      'blood-tithe-from-life-leech',
      'When the player has no Blood Harvest and Life Leech would recover Life, calculate the amount converted to Blood Tithe.',
      'Life Leech recovery amount × source conversion (1:1)',
      [amount('Life Leech recovery amount')],
      ['Blood Tithe gained'],
      (recovery) => [recovery * value],
    );
  }

  if (
    id === 'accuracy_range_penalty_+%' &&
    ['SunderShockwavePlayer', 'SunderPlayer'].includes(source.setId) &&
    source.section === 'quality'
  ) {
    const reduction = Math.abs(value);
    if (reduction > 100) return;
    return equation(
      'accuracy-distance-penalty-reduction',
      'For Sunder Shockwave, calculate the remaining distance-based Accuracy penalty after the quality reduction.',
      'Base distance penalty × (100 - reduction percentage) / 100',
      [amount('Base distance-based Accuracy penalty')],
      ['Remaining Accuracy penalty'],
      (penalty) => [(penalty * (100 - reduction)) / 100],
    );
  }

  if (id === 'bone_offering_damage_taken_+%_final' && source.setId === 'BoneOfferingPlayer') {
    return equation(
      'minion-hit-damage-reduction',
      'While the minion is shielded by Bone Offering, apply its reduced damage taken from Hits.',
      'Eligible Hit damage × (100 + reduced damage taken percentage) / 100',
      [amount('Eligible Hit damage')],
      ['Modified Hit damage taken'],
      (damage) => [(damage * (100 + value)) / 100],
    );
  }

  if (
    id === 'leech_bearer_maximum_stored_physical_damage' &&
    source.setId === 'LeechBearerPlayer'
  ) {
    return equation(
      'leech-bearer-stored-damage',
      'For Blood Expulsion, calculate the unscalable Physical damage per second from stored Blood, bounded by the storage maximum.',
      'Minimum of stored Blood and maximum stored Blood',
      [amount('Blood currently stored', 0, value)],
      ['Unscalable Physical damage per second'],
      (stored) => [Math.min(stored, value)],
    );
  }

  if (
    id === 'active_skill_generates_%_of_ward_spent_as_glory' &&
    ['SkyfallInfusedPlayer', 'SkyfallPlayer'].includes(source.setId)
  ) {
    return equation(
      'glory-from-ward-spent',
      'When Skyfall spends Runic Ward, calculate Glory generated from the stated share.',
      'Runic Ward spent × percentage / 100',
      [amount('Runic Ward spent')],
      ['Glory generated'],
      (ward) => [(ward * value) / 100],
    );
  }

  if (
    id === 'active_skill_generates_mp_%_glory_per_attack_hit' &&
    source.setId === 'WarBannerPlayer'
  ) {
    return equation(
      'glory-from-monster-power-attack-hit',
      'When War Banner hits with an Attack, calculate Glory generated from Monster Power.',
      'Monster Power × percentage / 100 × eligible Attack hits',
      [amount('Monster Power'), count('Eligible Attack hits', 0, 1000000)],
      ['Glory generated'],
      (power, hits) => [((power * value) / 100) * hits],
    );
  }

  if (
    id === 'active_skill_generates_mp_%_glory_per_chaos_hit' &&
    source.setId === 'ArchonOfChayulaPlayer'
  ) {
    return equation(
      'glory-from-monster-power-chaos-hit',
      'When the skill deals a Chaos Hit or inflicts its qualifying Chaos damage-over-time Debuff, calculate Glory generated from Monster Power.',
      'Monster Power × percentage / 100 × eligible Chaos events',
      [amount('Monster Power'), count('Eligible Chaos events', 0, 1000000)],
      ['Glory generated'],
      (power, events) => [((power * value) / 100) * events],
    );
  }

  if (
    id === 'active_skill_requires_X_frenzy_charges' &&
    ['WindSerpentsFurySnakePlayer', 'WindSerpentsFuryPlayer'].includes(source.setId)
  ) {
    return equation(
      'frenzy-charge-affordability',
      'When determining whether the skill can be used, compare available Frenzy Charges with its required count.',
      'Floor(available Frenzy Charges / required Frenzy Charges)',
      [count('Available Frenzy Charges', 0, 100)],
      ['Affordable uses'],
      (charges) => [Math.floor(charges / value)],
    );
  }

  if (id === 'animus_exchange_spend_up_to_X_life' && source.setId === 'AnimusExchangePlayer') {
    return equation(
      'animus-exchange-life-cost',
      "For one Animus Exchange use, calculate actual Life sacrificed, bounded by available Life and the skill's maximum.",
      'Minimum of chosen sacrifice, available Life, and skill maximum',
      [amount('Chosen Life sacrifice'), amount('Available Life')],
      ['Actual Life sacrificed'],
      (chosen, available) => [Math.min(chosen, available, value)],
    );
  }

  if (
    id === 'base_skill_buff_total_maximum_energy_shield_+_to_apply' &&
    source.setId === 'DisciplinePlayer'
  ) {
    return equation(
      'flat-maximum-energy-shield',
      'While Discipline affects the player, add its flat amount to existing maximum Energy Shield.',
      'Existing maximum Energy Shield + flat Energy Shield granted',
      [amount('Existing maximum Energy Shield')],
      ['Modified maximum Energy Shield'],
      (base) => [base + value],
    );
  }

  if (
    id === 'charge_mastery_armour_evasion_energy_shield_+%_final_with_endurance_charges' &&
    source.setId === 'ChargeRegulationPlayer'
  ) {
    return more(
      'While the player has at least one Endurance Charge, apply the shared defensive-rating multiplier.',
      value,
      'Armour, Evasion and Energy Shield',
    );
  }

  if (
    id === 'charge_mastery_crit_chance_+%_with_power_charges' &&
    source.setId === 'ChargeRegulationPlayer'
  ) {
    return increased(
      'While the player has at least one Power Charge, apply the Critical Hit Chance increase.',
      value,
      'Critical Hit Chance',
    );
  }

  if (id === 'incinerate_fuel_gain_per_mana_spent' && source.setId === 'IncineratePlayer') {
    return equation(
      'fuel-gained-per-mana',
      'When Incinerate spends Mana, calculate fuel gained at the stated millisecond rate.',
      'Mana spent × fuel milliseconds per Mana spent',
      [amount('Mana spent')],
      ['Fuel gained (milliseconds)'],
      (mana) => [mana * value],
    );
  }

  if (id === 'sanguine_revelry_rage_gain_per_pickup' && source.setId === 'SanguineRevelryPlayer') {
    return equation(
      'rage-per-remnant',
      'When the player picks up Sanguine Revelry remnants, calculate Rage gained.',
      'Remnants picked up × Rage per remnant',
      [count('Remnants picked up', 0, 1000000)],
      ['Rage gained'],
      (remnants) => [remnants * value],
    );
  }

  if (
    id === 'skill_grants_leech_%_blood_loss_of_target_on_kill' &&
    source.setId === 'WeaponmasterBloodLossReservationPlayer'
  ) {
    return equation(
      'life-leech-from-blood-loss',
      'On a killing blow, calculate the Blood Loss amount leeched as Life from the target.',
      'Target Blood Loss × leech percentage / 100',
      [amount('Target Blood Loss')],
      ['Life leech amount'],
      (bloodLoss) => [(bloodLoss * value) / 100],
    );
  }

  if (
    id === 'skill_grants_leech_life_equal_to_%_blood_loss_consumed' &&
    source.setId === 'WeaponmasterBloodLossReservationPlayer'
  ) {
    return equation(
      'life-leech-from-consumed-blood-loss',
      'When the skill consumes Blood Loss, calculate its Life leech amount.',
      'Blood Loss consumed × leech percentage / 100',
      [amount('Blood Loss consumed')],
      ['Life leech amount'],
      (bloodLoss) => [(bloodLoss * value) / 100],
    );
  }

  if (
    id === 'skill_grants_mana_leech_from_physical_main_hand_attack_damage_permyriad' &&
    source.setId === 'ArcaneParryExplosionPlayer'
  ) {
    return equation(
      'mana-leech-from-physical-attack-damage',
      'When a main-hand Physical Attack hit deals damage under Arcane Enhancement, calculate Mana leech amount.',
      'Physical Attack damage × permyriad / 10000',
      [amount('Main-hand Physical Attack damage')],
      ['Mana leech amount'],
      (damage) => [(damage * value) / 10000],
    );
  }

  if (id === 'skill_leylines_damage_+%_final' && source.setId === 'LeylinesPlayer') {
    return more(
      "While the player is on a Leyline, apply the skill's Damage more factor.",
      value,
      'Damage',
    );
  }

  if (id === 'wyvern_devour_life_restoration' && source.setId === 'WyvernDevourPlayer') {
    return equation(
      'life-regeneration-per-consumed-enemy-or-corpse',
      'When Wyvern Devour consumes enemies or corpses, calculate the stated Life regeneration over one second.',
      'Enemies and corpses consumed × Life restored per target over 1 second',
      [count('Enemies and corpses consumed', 0, 1000000)],
      ['Life regenerated over 1 second'],
      (targets) => [targets * value],
    );
  }

  if (id === 'blood_boil_%_health_as_corrupted_blood' && source.setId === 'BloodBoilPlayer') {
    return equation(
      'corrupted-blood-from-enemy-life',
      "When a Blood Boil on a slain enemy pops, calculate Corrupted Blood inflicted from that enemy's maximum Life.",
      'Slain enemy maximum Life × percentage / 100',
      [amount('Slain enemy maximum Life')],
      ['Corrupted Blood inflicted'],
      (life) => [(life * value) / 100],
    );
  }

  if (id === 'blood_boil_explosion_area_+%_final_per_boil' && source.setId === 'BloodBoilPlayer') {
    return equation(
      'corrupted-blood-area-per-boil',
      'For the Blood Boil Corrupted Blood infliction, calculate Area of Effect with the stated number of Blood Boils on the slain enemy.',
      'Base area × (1 + more area percentage × Blood Boils / 100)',
      [amount('Base Corrupted Blood infliction area'), count('Blood Boils on slain enemy', 0, 100)],
      ['Modified infliction area'],
      (area, boils) => [area * (1 + (value * boils) / 100)],
    );
  }

  if (
    id === 'base_skill_buff_flask_charge_per_min_to_apply' &&
    source.setId === 'DreadBannerPlayer'
  ) {
    return equation(
      'flask-charges-per-minute',
      'While Dread Banner affects the player, calculate Flask charges granted over the stated duration.',
      'Source Flask charges per minute / 60 × seconds',
      [amount('Duration (seconds)')],
      ['Flask charges granted'],
      (seconds) => [(value * seconds) / 60],
    );
  }

  if (
    id === 'blood_hunt_explosion_%_blood_loss_to_deal_as_life_loss' &&
    source.setId === 'BloodHuntExplosionPlayer' &&
    source.section === 'static'
  ) {
    return equation(
      'life-loss-from-consumed-blood-loss',
      'For the Blood Hunt explosion, calculate target Life loss from consumed Blood Loss.',
      'Consumed Blood Loss × percentage / 100',
      [amount('Consumed Blood Loss')],
      ['Target Life loss'],
      (loss) => [(loss * value) / 100],
    );
  }

  if (
    id === 'aegis_unique_shield_max_value_from_%_armour_evasion' &&
    source.setId === 'SorceryWardPlayer'
  ) {
    return equation(
      'barrier-capacity-from-defences',
      "While Sorcery Ward is active, calculate its Elemental Hit Barrier capacity from the player's Armour and Evasion, capped at the documented maximum.",
      'Minimum of (Armour + Evasion) × percentage / 100 and 5000',
      [amount('Player Armour'), amount('Player Evasion')],
      ['Barrier Elemental Hit capacity'],
      (armour, evasion) => [Math.min(((armour + evasion) * value) / 100, 5000)],
    );
  }

  if (id === 'gain_X_glory_when_a_shade_is_created' && source.setId === 'NightmarePlayer') {
    return equation(
      'glory-per-created-shade',
      'When Nightmare creates Shades, calculate Glory generated.',
      'Shades created × Glory per Shade',
      [count('Shades created', 0, 1000000)],
      ['Glory generated'],
      (shades) => [shades * value],
    );
  }

  if (
    id === 'blood_hunt_explosion_%_blood_loss_to_deal_as_life_loss' &&
    source.setId === 'BloodHuntExplosionPlayer' &&
    source.section === 'level'
  ) {
    return equation(
      'life-loss-from-consumed-blood-loss',
      'For the Blood Hunt explosion, calculate target Life loss from consumed Blood Loss.',
      'Consumed Blood Loss × percentage / 100',
      [amount('Consumed Blood Loss')],
      ['Target Life loss'],
      (loss) => [(loss * value) / 100],
    );
  }

  if (
    id === 'bone_offering_hit_threshold_%_of_maximum_life' &&
    source.setId === 'BoneOfferingPlayer'
  ) {
    return equation(
      'minion-hit-absorption-threshold',
      'While a minion is shielded by Bone Offering, calculate the damage threshold for absorbing its first Hit from its maximum Life.',
      'Minion maximum Life × percentage / 100',
      [amount('Shielded minion maximum Life')],
      ['Hit damage threshold'],
      (life) => [(life * value) / 100],
    );
  }

  if (
    id === 'base_skill_buff_flask_charge_per_min_to_apply' &&
    source.setId === 'DreadBannerPlayer'
  ) {
    return equation(
      'flask-charges-per-minute',
      'While Dread Banner affects the player, calculate Flask charges granted over the stated duration.',
      'Source Flask charges per minute / 60 × seconds',
      [amount('Duration (seconds)')],
      ['Flask charges granted'],
      (seconds) => [(value * seconds) / 60],
    );
  }

  if (id === 'base_mana_leech_rate_+%' && source.setId === 'ManaDrainPlayer') {
    return equation(
      'mana-leech-slower',
      'For Mana Drain, convert the sourced slower Mana Leech rate into the longer recovery duration and its equivalent average rate.',
      'The signed leech-rate modifier scales the base rate; duration is the reciprocal adjustment: rate = base rate × (1 + modifier / 100), duration = base duration / (1 + modifier / 100)',
      [amount('Base Mana Leech recovery rate'), amount('Base Mana Leech duration (seconds)', 0)],
      ['Modified Mana Leech recovery rate', 'Modified Mana Leech duration (seconds)'],
      (rate, duration) => [rate * (1 + value / 100), duration / (1 + value / 100)],
    );
  }

  if (
    id === 'support_life_flask_charges_gained_+%_final_from_killing_blow' ||
    id === 'support_mana_flask_charges_gained_+%_final_from_killing_blow' ||
    id === 'support_charm_charges_gained_+%_final_from_killing_blow'
  ) {
    const chargeType = id.includes('life_flask')
      ? 'Life Flask'
      : id.includes('mana_flask')
        ? 'Mana Flask'
        : 'Charm';
    return more(
      'On a killing blow from a supported skill, multiply the eligible ' +
        chargeType +
        ' charges granted.',
      value,
      chargeType + ' charges gained',
    );
  }

  if (
    id === 'arsonist_destructive_link_%_of_life_as_fire_damage' &&
    source.definitionId === 'bombadier_destructive_link' &&
    source.setId === 'DestructiveLinkSkeletonBombadierMinion' &&
    source.section === 'quality'
  ) {
    return equation(
      'fire-damage-from-minion-life',
      "For the linked Arsonist minion, when its Destructive Link hit deals the supported effect, calculate added Fire damage from that minion's maximum Life.",
      'Linked minion maximum Life × (quality-scaled percentage / 100); no rounding is applied',
      [amount('Linked minion maximum Life')],
      ['Additional Fire damage'],
      (life) => [(life * value) / 100],
    );
  }

  if (
    id === 'base_skill_buff_energy_shield_recharge_rate_+%_to_apply' &&
    source.definitionId === 'discipline' &&
    source.setId === 'DisciplinePlayer' &&
    source.section === 'quality'
  ) {
    return increased(
      "While the Discipline aura is affecting the player, apply its quality bonus to that player's Energy Shield recharge rate.",
      value,
      'Energy Shield recharge rate',
    );
  }

  if (
    id === 'meditate_energy_shield_recharge_rate_+%_final' &&
    source.definitionId === 'meditate' &&
    source.setId === 'MeditatePlayer'
  ) {
    if (source.section !== 'quality' && source.section !== 'level') return;
    return more(
      'While the player is under Meditate, apply this gem stat to Energy Shield recharge rate.',
      value,
      'Energy Shield recharge rate',
    );
  }

  if (
    id === 'active_skill_generates_mp_%_glory_per_attack_hit' &&
    source.setId === 'DefianceBannerPlayer'
  ) {
    return equation(
      'glory-from-monster-power-attack-hit',
      'When Defiance Banner hits with an Attack, calculate Glory generated from Monster Power.',
      'Monster Power × percentage / 100',
      [amount('Monster Power')],
      ['Glory generated'],
      (power) => [(power * value) / 100],
    );
  }

  if (
    id === 'active_skill_consume_wind_blade_with_magnitude_+%_final_on_hit' &&
    source.setId === 'SiegeOfTimePlayer'
  ) {
    return more(
      'When Siege of Time Dash Hits a target with stored Wind Blade damage, apply the immediate activation more multiplier.',
      value,
      'Wind Blade damage',
    );
  }

  if (
    id === 'skill_curses_cannot_apply_to_targets_above_level' &&
    ['CurseOfRepulsionPlayer', 'EnfeeblePlayer'].includes(source.setId)
  ) {
    return equation(
      'curse-target-level-limit',
      'For Curse of Repulsion, determine whether its target level is within this source level limit.',
      '1 if target level ≤ maximum target level; otherwise 0',
      [count('Target level', 1, 100)],
      ['Curse can apply (1=yes, 0=no)'],
      (level) => [level <= value ? 1 : 0],
    );
  }

  if (id === 'skill_shade_base_maximum_life' && source.setId === 'DuplicityPlayer') {
    return equation(
      'shade-maximum-life',
      'For a Shade created by Duplicity, add source-provided maximum Life to any other known flat Life.',
      'Other flat Shade Life + source-provided base Life',
      [amount('Other flat Shade Life')],
      ['Shade maximum Life before percentage modifiers'],
      (other) => [other + value],
    );
  }

  if (
    id === 'skill_curses_cannot_apply_to_targets_above_level' &&
    source.setId === 'DominatePlayer'
  ) {
    return equation(
      'curse-target-level-limit',
      'For Dominate, determine whether the target level is within this source level limit.',
      '1 if target level ≤ maximum target level; otherwise 0',
      [count('Target level', 1, 100)],
      ['Curse can apply (1=yes, 0=no)'],
      (level) => [level <= value ? 1 : 0],
    );
  }

  if (
    id === 'active_skill_consume_wind_blade_with_magnitude_+%_final_on_hit' &&
    source.setId === 'UniqueRendingDashPlayer'
  ) {
    return more(
      'When Rending Dash Hits a target with stored Wind Blade damage, apply the immediate activation more multiplier.',
      value,
      'Wind Blade damage',
    );
  }

  if (id === 'skill_cannot_gain_rage_during_use' && source.setId === 'WyvernFlameBreathPlayer') {
    return equation(
      'rage-gain-while-using-skill',
      'While Wyvern Flame Breath is being used, calculate Rage gain under its restriction.',
      'No Rage can be gained during use',
      [amount('Rage gain that would otherwise occur')],
      ['Rage gained during use'],
      () => [0],
    );
  }

  if (
    id ===
      'knights_legacy_non_active_blocking_melee_skill_damage_+%_final_to_grant_if_active_blocked_with_supported_skills_recently' &&
    source.setId === 'SupportStyrnsMountain'
  ) {
    return more(
      'If the player has Blocked a Hit with a supported skill Recently, apply the more Damage multiplier to eligible non-Blocking Melee Skills.',
      value,
      'Non-Blocking Melee damage',
    );
  }

  if (
    id === 'life_leech_also_recovers_based_on_elemental_damage_types' &&
    source.setId === 'ShatteringSpitePlayer'
  ) {
    return equation(
      'life-leech-from-physical-and-elemental-damage',
      'For this skill, calculate Life Leech using eligible Physical and Elemental damage together.',
      '(Physical damage + Elemental damage) × Life Leech rate / 100',
      [
        amount('Eligible Physical damage'),
        amount('Eligible Elemental damage'),
        amount('Life Leech rate (%)'),
      ],
      ['Life leech amount'],
      (physical, elemental, rate) => [((physical + elemental) * rate) / 100],
    );
  }

  if (
    id === 'apply_unaffected_by_pacifying_curses_for_x_ms_on_curse_expiry' &&
    source.setId === 'SupportKalisasCrescendoPlayer'
  ) {
    return equation(
      'pacify-reapplication-time',
      'After a supported Pacify effect expires, calculate when the target can next be Pacified.',
      'Curse expiry time + cooldown milliseconds',
      [amount('Curse expiry time (milliseconds)')],
      ['Earliest next Pacify time (milliseconds)'],
      (expiry) => [expiry + value],
    );
  }

  if (
    id === 'skill_curses_cannot_apply_to_targets_above_level' &&
    source.setId === 'DespairPlayer'
  ) {
    return equation(
      'curse-target-level-limit',
      'For Despair, determine whether the target level is within this source level limit.',
      '1 if target level ≤ maximum target level; otherwise 0',
      [count('Target level', 1, 100)],
      ['Curse can apply (1=yes, 0=no)'],
      (level) => [level <= value ? 1 : 0],
    );
  }

  if (id === 'curse_ignores_curse_limit' && source.setId === 'SupportAtzirisAllure') {
    return equation(
      'curses-applied-ignoring-limit',
      'For Curses from a supported skill that ignores the usual Curse limit, calculate applications attempted against the enemy.',
      'Eligible Curse applications are not clipped by the normal limit',
      [count('Eligible Curse applications attempted', 0, 1000)],
      ['Curses applied'],
      (attempts) => [attempts],
    );
  }

  if (
    id === 'skill_cannot_generate_endurance_charges' ||
    id === 'skill_cannot_generate_frenzy_charges' ||
    id === 'skill_cannot_generate_power_charges'
  ) {
    const charge = id.includes('endurance')
      ? 'Endurance'
      : id.includes('frenzy')
        ? 'Frenzy'
        : 'Power';
    return equation(
      'charge-generation-prohibited',
      'While this support applies to the supported skill, calculate ' +
        charge +
        ' Charge generation.',
      'Charges gained = 0; existing Charges remain',
      [
        count('Current ' + charge + ' Charges', 0, 100),
        count('Attempted Charges generated', 0, 100),
      ],
      [charge + ' Charges gained', charge + ' Charges remaining'],
      (current) => [0, current],
    );
  }

  if (
    id ===
      'support_atmospheric_mana_spells_usable_without_mana_cost_for_X_ms_on_reaching_low_mana' &&
    source.setId === 'SupportAtmosphericManaPlayer'
  ) {
    return equation(
      'recent-low-mana-cast-window',
      'For a supported Spell, determine whether insufficient Mana is bypassed because Low Mana was reached within the supported time window.',
      '1 if elapsed milliseconds since reaching Low Mana ≤ source window; otherwise 0',
      [amount('Time Low Mana was reached (milliseconds)'), amount('Current time (milliseconds)')],
      ['Can cast despite insufficient Mana (1=yes, 0=no)'],
      (reached, now) => (now >= reached && now - reached <= value ? [1] : [0]),
    );
  }

  if (id === 'skill_shade_base_maximum_life' && source.setId === 'BloodstalkerPlayer') {
    return equation(
      'shade-maximum-life',
      'For a Shade created by Bloodstalker, add source-provided maximum Life to any other known flat Life.',
      'Other flat Shade Life + source-provided base Life',
      [amount('Other flat Shade Life')],
      ['Shade maximum Life before percentage modifiers'],
      (other) => [other + value],
    );
  }

  if (
    id === 'active_skill_consume_wind_blade_with_magnitude_+%_final_on_hit' &&
    source.setId === 'SiegeOfSandsPlayer'
  ) {
    return more(
      'When Siege of Sands Dash Hits a target with stored Wind Blade damage, apply the immediate activation more multiplier.',
      value,
      'Wind Blade damage',
    );
  }

  if (
    id === 'skill_curses_cannot_apply_to_targets_above_level' &&
    source.setId === 'ElementalWeaknessPlayer'
  ) {
    return equation(
      'curse-target-level-limit',
      'For Elemental Weakness, determine whether the target level is within this source level limit.',
      '1 if target level ≤ maximum target level; otherwise 0',
      [count('Target level', 1, 100)],
      ['Curse can apply (1=yes, 0=no)'],
      (level) => [level <= value ? 1 : 0],
    );
  }

  if (id === 'skill_cannot_gain_rage_during_use' && source.setId === 'BearRampagePlayer') {
    return equation(
      'rage-gain-while-using-skill',
      'While Bear Rampage is being used, calculate Rage gain under its restriction.',
      'No Rage can be gained during use, so gained amount is zero',
      [amount('Rage gain that would otherwise occur')],
      ['Rage gained during use'],
      () => [0],
    );
  }

  if (id === 'cannot_consume_power_frenzy_endurance_charges') {
    return equation(
      'charge-consumption-prohibited',
      'While the source effect applies, calculate Charge consumption for an attempted skill use.',
      'Charges consumed = 0; all current Charges remain',
      [count('Current Charges', 0, 100)],
      ['Charges consumed', 'Charges remaining'],
      (current) => [0, current],
    );
  }

  if (
    id === 'cannot_gain_frenzy_charges_during_skill' ||
    id === 'cannot_gain_power_charges_during_skill'
  ) {
    const charge = id.includes('frenzy') ? 'Frenzy' : 'Power';
    return equation(
      'charge-gain-prohibited-during-skill',
      'While the skill is being used, apply its restriction to the stated attempted ' +
        charge +
        ' Charge gain.',
      'Charges gained during use = 0; existing Charges remain',
      [count('Current ' + charge + ' Charges', 0, 100), count('Attempted Charges gained', 0, 100)],
      [charge + ' Charges gained during use', charge + ' Charges remaining'],
      (current) => [0, current],
    );
  }

  if (
    id === 'cannot_consume_cold_infusions' ||
    id === 'cannot_consume_fire_infusions' ||
    id === 'cannot_consume_lightning_infusions' ||
    id === 'cannot_consume_infusions'
  ) {
    return equation(
      'infusion-consumption-prohibited',
      'While this support applies to the relevant Infusion type, calculate Infusions consumed by the supported skill.',
      'Infusions consumed = 0; all current Infusions remain',
      [count('Current Infusions', 0, 100)],
      ['Infusions consumed', 'Infusions remaining'],
      (current) => [0, current],
    );
  }

  if (id === 'skill_shade_base_maximum_life' && source.setId === 'CurtainCallPlayer') {
    return equation(
      'shade-maximum-life',
      'For a Shade created by Curtain Call, add source-provided maximum Life to any other known flat Life.',
      'Other flat Shade Life + source-provided base Life',
      [amount('Other flat Shade Life')],
      ['Shade maximum Life before percentage modifiers'],
      (other) => [other + value],
    );
  }

  if (
    id === 'active_skill_consume_wind_blade_with_magnitude_+%_final_on_hit' &&
    source.setId === 'CloneSiegeOfSandsDashPlayer'
  ) {
    return more(
      'When Siege of Sands Dash Hits a target with stored Wind Blade damage, apply the immediate activation more multiplier.',
      value,
      'Wind Blade damage',
    );
  }

  if (id === 'herald_of_ash_overkill_threshold_%' && source.setId === 'HeraldOfAshPlayer') {
    return equation(
      'overkill-ignite-threshold',
      'For Herald of Ash, calculate Overkill damage required to Ignite surrounding enemies from target enemy maximum Life.',
      'Target enemy maximum Life × threshold percentage / 100',
      [amount('Target enemy maximum Life')],
      ['Required Overkill damage'],
      (life) => [(life * value) / 100],
    );
  }

  if (
    id === 'base_circle_of_power_mana_%_spend_per_upgrade' &&
    ['SigilOfPowerPlayer', 'SacredGroundPlayer'].includes(source.setId)
  ) {
    return equation(
      'mana-spent-per-circle-stage',
      'When gaining a Sigil of Power stage, calculate required Mana spent from the player maximum Mana.',
      'Player maximum Mana × required percentage / 100',
      [amount('Player maximum Mana')],
      ['Mana spend required per stage'],
      (mana) => [(mana * value) / 100],
    );
  }

  if (
    id === 'active_skill_generates_mp_%_glory_per_attack_hit' &&
    source.setId === 'DreadBannerPlayer'
  ) {
    return equation(
      'glory-from-monster-power-attack-hit',
      'When Dread Banner hits with an Attack, calculate Glory generated from Monster Power.',
      'Monster Power × percentage / 100',
      [amount('Monster Power')],
      ['Glory generated'],
      (power) => [(power * value) / 100],
    );
  }

  if (
    id === 'animus_exchange_gain_%_maximum_life_spent_as_ward' &&
    source.setId === 'AnimusExchangePlayer' &&
    source.section === 'static'
  ) {
    return equation(
      'runic-ward-from-sacrificed-life',
      'When Animus Exchange sacrifices Life, calculate resulting Runic Ward from that amount.',
      'Life sacrificed × percentage / 100',
      [amount('Life sacrificed')],
      ['Runic Ward gained'],
      (life) => [(life * value) / 100],
    );
  }

  if (
    id === 'non_ward_damage_taken_from_blocked_hits_is_taken_to_ward_as_well' &&
    source.setId === 'RunicReprievePlayer'
  ) {
    return equation(
      'runic-ward-loss-on-block',
      'When the player blocks a Hit under Runic Reprieve, calculate Runic Ward lost equal to damage taken from that Hit, bounded by current Ward.',
      'Ward lost = min(current Runic Ward, damage taken from blocked Hit)',
      [amount('Current Runic Ward'), amount('Damage taken from blocked Hit')],
      ['Runic Ward lost', 'Runic Ward remaining'],
      (ward, damage) => {
        const lost = Math.min(ward, damage);
        return [lost, ward - lost];
      },
    );
  }

  if (id === 'chaos_damage_taken_+%' && source.setId === 'WitherPlayer') {
    return increased(
      'One application of the Chaos damage taken modifier on Wither',
      value,
      'Chaos damage taken',
    );
  }

  if (
    id === 'warding_steel_area_of_effect_+%_final_per_charge_%' &&
    source.setId === 'IronWardNovaPlayer'
  ) {
    return equation(
      'stored-damage-area-factor',
      'For Iron Ward Nova, calculate Area of Effect from stored damage, capped at 200% more.',
      'Base area × (1 + percent of storage filled × bonus per percentage point / 100)',
      [amount('Base area'), amount('Storage filled (%)', 0, 100)],
      ['Modified area'],
      (area, stored) => [(area * (100 + stored * value)) / 100],
    );
  }

  if (
    id === 'skill_curses_cannot_apply_to_targets_above_level' &&
    source.setId === 'TemporalChainsPlayer'
  ) {
    return equation(
      'curse-target-level-limit',
      'For Temporal Chains, determine whether its target level is within this source level limit.',
      '1 if target level ≤ maximum target level; otherwise 0',
      [count('Target level', 1, 100)],
      ['Curse can apply (1=yes, 0=no)'],
      (level) => [level <= value ? 1 : 0],
    );
  }

  if (id === 'skill_shade_base_maximum_life' && source.setId === 'IntoTheShadowsPlayer') {
    return equation(
      'shade-maximum-life',
      'For a Shade created by Into the Shadows, add source-provided maximum Life to any other known flat Life.',
      'Other flat Shade Life + source-provided base Life',
      [amount('Other flat Shade Life')],
      ['Shade maximum Life before percentage modifiers'],
      (other) => [other + value],
    );
  }

  if (id === 'skill_shade_base_maximum_life' && source.setId === 'ShadowAssaultPlayer') {
    return equation(
      'shade-maximum-life',
      'For a Shade created by Shadow Assault, add source-provided maximum Life to any other known flat Life.',
      'Other flat Shade Life + source-provided base Life',
      [amount('Other flat Shade Life')],
      ['Shade maximum Life before percentage modifiers'],
      (other) => [other + value],
    );
  }

  if (
    id === 'elemental_power_elemental_damage_+%_final_per_power_charge' &&
    source.setId === 'PinnacleOfPowerPlayer' &&
    source.section === 'quality'
  ) {
    return equation(
      'elemental-damage-per-power-charge',
      'While Pinnacle of Power applies to consumed Power Charges, calculate the Elemental Damage more factor per charge.',
      'Eligible Elemental damage subtotal × (1 + per-Charge more percentage × consumed Charges / 100)',
      [amount('Eligible Elemental damage subtotal'), count('Power Charges consumed', 0, 100)],
      ['Modified Elemental damage subtotal'],
      (damage, charges) => [damage * (1 + (value * charges) / 100)],
    );
  }

  if (
    id === 'skill_grants_mana_leech_from_physical_main_hand_attack_damage_permyriad' &&
    source.setId === 'ArcaneParryPlayer' &&
    source.section === 'quality'
  ) {
    return equation(
      'mana-leech-from-physical-attack-damage',
      'When a main-hand Physical Attack hit deals damage under Arcane Parry, calculate its Mana leech amount.',
      'Physical Attack damage × permyriad / 10000',
      [amount('Main-hand Physical Attack damage')],
      ['Mana leech amount'],
      (damage) => [(damage * value) / 10000],
    );
  }

  if (
    id === 'chance_to_not_consume_parried_%' &&
    source.setId === 'FangsOfFrostPlayer' &&
    source.section === 'quality'
  ) {
    if (value > 100) return;
    return equation(
      'expected-parried-debuff-retention',
      'Across eligible uses, calculate expected Parried Debuffs retained despite being counted as consumed.',
      'Eligible uses × Parried Debuffs consumed per use × chance percentage / 100',
      [count('Eligible uses', 0, 1000000), count('Parried Debuffs consumed per use', 0, 100)],
      ['Expected Parried Debuffs retained'],
      (uses, debuffs) => [(uses * debuffs * value) / 100],
    );
  }

  if (id === 'bone_spear_power_charged_aoe_+' && source.setId === 'BonestormExplosionPlayer') {
    return equation(
      'bone-spear-radius-increase',
      'If a Power Charge was consumed, calculate added Bone Spear explosion radius in metres.',
      'Base radius + source radius value / 10 metres',
      [amount('Base explosion radius (metres)')],
      ['Modified explosion radius (metres)'],
      (base) => [base + value / 10],
    );
  }

  if (id === 'curse_repulsion_applies_X_fragility' && source.setId === 'CurseOfRepulsionPlayer') {
    return equation(
      'fragility-applied-per-curse',
      'When Curse of Repulsion applies its effect, calculate Fragility across the stated eligible enemies.',
      'Eligible enemies cursed × Fragility per enemy',
      [count('Eligible enemies cursed', 0, 1000000)],
      ['Fragility applied'],
      (enemies) => [enemies * value],
    );
  }

  if (id === 'damage_per_bloodstone_lance_+%_final' && source.setId === 'ShatteringSpitePlayer') {
    return equation(
      'explosion-damage-per-bloodstone-lance',
      'For an explosion under Shattering Spite, calculate the more Damage factor from Bloodstone Lances.',
      'Eligible explosion damage × (1 + more percentage × Bloodstone Lances / 100)',
      [amount('Eligible explosion damage'), count('Bloodstone Lances', 0, 100)],
      ['Modified explosion damage'],
      (damage, lances) => [damage * (1 + (value * lances) / 100)],
    );
  }

  if (
    id === 'rune_hazard_number_of_runes_to_create' &&
    ['ConductiveRunesPlayer', 'AscendancyConductiveRunesPlayer'].includes(source.setId)
  ) {
    return equation(
      'runes-created-per-use',
      'When the skill creates Runes, calculate total Runes created across the stated uses.',
      'Uses × Runes created per use',
      [count('Eligible uses', 0, 1000000)],
      ['Runes created'],
      (uses) => [uses * value],
    );
  }

  if (
    id === 'tempest_of_the_mutewind_durability_consumed_by_slams' &&
    ['MutewindTempestImpactExplosionPlayer', 'MutewindTempestPlayer'].includes(source.setId)
  ) {
    return equation(
      'hits-counted-per-slam',
      'For each supported Slam, calculate Hits counted against the Tempest durability.',
      'Slams × Hits counted per Slam',
      [count('Slams', 0, 1000000)],
      ['Durability Hits counted'],
      (slams) => [slams * value],
    );
  }

  if (
    id === 'skill_grants_maximum_active_block_distance_+' &&
    source.setId === 'ArcaneParryPlayer'
  ) {
    return equation(
      'parry-range-increase',
      'While Arcane Parry is fully Imbued, calculate the added Parry range in metres.',
      'Base Parry range + source distance value / 10 metres',
      [amount('Base Parry range (metres)')],
      ['Modified Parry range (metres)'],
      (base) => [base + value / 10],
    );
  }

  return;
}
