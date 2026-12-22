import { amount, count, equation, type ComponentSource, type Equation } from './rule.ts';

type RuleSpec = { kind: 'convert' | 'gain'; unit: string; condition: string; destination: string };

/* These IDs describe one source-pool term. Inputs to the returned equation are supplied
 * explicitly so the UI never invents the skill's damage subtotal. */
const rules: Readonly<Record<string, RuleSpec>> = {
  'active_skill_base_physical_damage_%_to_gain_as_fire': {
    kind: 'gain',
    unit: 'Physical damage',
    destination: 'Fire',
    condition: 'for this skill',
  },
  'windstorm_gain_all_damage_%_as_corresponding_element_if_empowered': {
    kind: 'gain',
    unit: 'Eligible damage',
    destination: 'corresponding elemental',
    condition: 'for an empowered Elemental Whirlwind',
  },
  'active_skill_base_physical_damage_%_to_convert_to_cold': {
    kind: 'convert',
    unit: 'Physical',
    destination: 'Cold',
    condition: 'for this skill',
  },
  'active_skill_base_physical_damage_%_to_convert_to_fire': {
    kind: 'convert',
    unit: 'Physical',
    destination: 'Fire',
    condition: 'for this skill',
  },
  'active_skill_base_physical_damage_%_to_convert_to_chaos': {
    kind: 'convert',
    unit: 'Physical',
    destination: 'Chaos',
    condition: 'for this skill',
  },
  'active_skill_base_physical_damage_%_to_convert_to_lightning': {
    kind: 'convert',
    unit: 'Physical',
    destination: 'Lightning',
    condition: 'for this skill',
  },
  'minion_skill_physical_damage_%_to_convert_to_fire': {
    kind: 'convert',
    unit: 'minion Physical',
    destination: 'Fire',
    condition: 'for minions from this skill',
  },
  'non_skill_base_physical_damage_%_to_convert_to_random_element': {
    kind: 'convert',
    unit: 'Physical',
    destination: 'A random element',
    condition: 'for the affected swarm. The destination element is random',
  },
  'support_crazed_minions_minion_non_skill_base_physical_damage_%_to_convert_to_cold_if_revived_recently':
    {
      kind: 'convert',
      unit: 'minion Physical',
      destination: 'Cold',
      condition: 'if the supported minion revived recently',
    },
  'plunging_blade_physical_damage_%_to_convert_to_lightning_when_blade_is_charged': {
    kind: 'convert',
    unit: 'Physical',
    destination: 'Lightning',
    condition: 'for charged blade explosions',
  },
  'trinity_%_physical_damage_to_convert_to_random_element_granted': {
    kind: 'convert',
    unit: 'Physical',
    destination: 'A random element',
    condition: 'destination is a random Element',
  },
  'active_skill_base_all_damage_%_to_gain_as_chaos': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Chaos',
    condition: 'for this skill',
  },
  'active_skill_base_all_damage_%_to_gain_as_chaos_vs_engulfed_enemies': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Chaos',
    condition: 'against targets Engulfed in Darkness',
  },
  'active_skill_base_all_damage_%_to_gain_as_cold': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Cold',
    condition: 'for this skill',
  },
  'active_skill_base_all_damage_%_to_gain_as_fire': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Fire',
    condition: 'for this skill',
  },
  'active_skill_base_all_damage_%_to_gain_as_physical': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Physical',
    condition: 'for this skill',
  },
  'non_skill_base_all_damage_%_to_gain_as_physical': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Physical',
    condition: 'for the affected skill',
  },
  'non_skill_base_all_damage_%_to_gain_as_physical_if_used_from_readied': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Physical',
    condition: 'while the skill is used from Readied',
  },
  'blade_vortex_electified_blades_gain_damage_%_as_lightning': {
    kind: 'gain',
    unit: 'eligible blade damage',
    destination: 'Lightning',
    condition: 'for Electrified blades',
  },
  'blade_vortex_spectral_blades_gain_damage_%_as_chaos': {
    kind: 'gain',
    unit: 'eligible blade damage',
    destination: 'Chaos',
    condition: 'for Spectral blades',
  },
  'eye_of_winter_damage_%_to_gain_as_element_per_ground_effect_type': {
    kind: 'gain',
    unit: 'eligible damage',
    destination: 'The corresponding element',
    condition: 'for one qualifying elemental ground or orb type',
  },
  'support_buried_blade_%_damage_to_gain_as_cold_when_consuming_frenzy_charges_for_chilled_ground':
    {
      kind: 'gain',
      unit: 'all eligible damage',
      destination: 'Cold',
      condition: 'if a Frenzy Charge was consumed',
    },
  'support_charged_shots_%_damage_to_gain_as_lightning': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Lightning',
    condition: 'for Charged Shots',
  },
  'sand_disk_non_skill_physical_damage_%_to_gain_as_lightning': {
    kind: 'gain',
    unit: 'Physical damage',
    destination: 'Lightning',
    condition: 'for Sand Disks created by supported skills',
  },
  'anvil_physical_damage_%_as_fire_if_ignited': {
    kind: 'gain',
    unit: 'Physical damage',
    destination: 'Fire',
    condition: 'while the Anvil is Ignited',
  },
  'blessing_of_lunaris_spell_damage_%_to_gain_as_cold_damage': {
    kind: 'gain',
    unit: 'Spell damage',
    destination: 'Cold',
    condition: 'while the Lunaris blessing buff is active',
  },
  'cultural_banner_kalguur_buff_damage_%_to_gain_as_lightning': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Lightning',
    condition: 'while the Kalguur banner buff is active',
  },
  'cultural_banner_karui_buff_damage_%_to_gain_as_fire': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Fire',
    condition: 'while the Karui banner buff is active',
  },
  'cultural_banner_maraketh_buff_damage_%_to_gain_as_cold': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Cold',
    condition: 'while the Maraketh banner buff is active',
  },
  'cultural_banner_vaal_ground_damage_%_to_gain_as_physical': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Physical',
    condition: 'while on Vaal ground',
  },
  'dark_whispers_cry_gain_all_damage_%_as_chaos': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Chaos',
    condition: 'for Empowered Attacks',
  },
  'freezing_mark_damage_buff_damage_%_to_gain_as_cold': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Cold',
    condition: 'while the mark damage buff is active',
  },
  'infernal_cry_exerted_attack_all_damage_%_to_gain_as_fire_%': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Fire',
    condition: 'for Empowered Attacks',
  },
  'mantra_of_destruction_grant_all_damage_%_to_gain_as_chaos_with_attacks': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Chaos',
    condition: 'for Empowered Attacks',
  },
  'multishot_empowered_damage_%_to_gain_as_cold': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Cold',
    condition: 'for Empowered Skills',
  },
  'non_skill_base_all_damage_%_to_gain_as_cold_with_spells_from_buff': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Cold',
    condition: 'for Empowered Spells',
  },
  'non_skill_base_all_damage_%_to_gain_as_lightning_with_spells_from_buff': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Lightning',
    condition: 'for Empowered Spells',
  },
  'skill_leylines_all_damage_%_to_gain_as_fire': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Fire',
    condition: 'while on an Oaksworn Path',
  },
  'thaumaturgist_mark_damage_buff_damage_%_to_gain_as_lightning': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Lightning',
    condition: 'while the mark damage buff is active',
  },
  'walking_calamity_non_skill_base_all_damage_%_to_gain_as_fire': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Fire',
    condition: 'while the buff is active',
  },
  'wolf_lunar_blessing_all_damage_%_to_gain_as_cold_damage': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Cold',
    condition: 'while the Lunar Blessing buff is active',
  },
  'wyvern_devour_base_all_damage_%_to_gain_as_lightning': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Lightning',
    condition: 'while the Devour buff is active',
  },
  'wyvern_devour_empowered_flame_breath_base_all_damage_%_to_gain_as_lightning': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Lightning',
    condition: 'for Empowered Flame Breath',
  },
  'electrocuting_arrow_%_damage_gained_as_extra_lightning_on_debuffed_target': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Lightning',
    condition: 'against targets with attached Rods',
  },
  'support_crazed_minions_non_skill_base_all_damage_%_to_gain_as_cold_if_revived_recently': {
    kind: 'gain',
    unit: 'all eligible minion damage',
    destination: 'Cold',
    condition: 'if supported minion revived recently',
  },
  'sharpened_blades_gain_%_of_damage_as_physical_on_slicing': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Physical',
    condition: 'while Honed Edge is active',
  },
  'non_skill_base_all_damage_%_to_gain_as_fire_with_attacks_vs_burning_enemies': {
    kind: 'gain',
    unit: 'all eligible damage',
    destination: 'Fire',
    condition: 'for supported Attacks against Ignited enemies',
  },
};

const archmage =
  'archmage_all_damage_%_to_gain_as_lightning_to_grant_to_non_channelling_spells_per_100_max_mana';
const pyromantic =
  'pyromantic_pact_all_damage_%_to_gain_as_fire_to_grant_to_non_channelling_spells_per_100_current_mana';
const archCost = 'archmage_max_mana_permyriad_to_add_to_non_channelled_spell_mana_cost';
const stone = 'stone_ward_gains_%_of_mitigated_physical_damage_as_guard';
const storage = 'stone_ward_maximum_stored_mitigated_physical_damage';
const tempest = 'non_skill_base_all_damage_%_to_gain_as_lightning_with_spells_from_buff';

function share(scope: string, rate: number, input: string, output: string) {
  return equation(
    'proportional-amount',
    scope,
    input + ' × ' + rate + ' / 100, before rounding',
    [amount(input)],
    [output],
    (n) => [(n * rate) / 100],
  );
}

function exchangePair(
  source: ComponentSource,
  id: string,
  second: string,
  rate: number,
  n: number,
) {
  if (
    id === 'detonating_arrow_all_damage_%_to_gain_as_fire_per_stage' &&
    second === 'detonating_arrow_max_number_of_stages' &&
    n > 0
  )
    return equation(
      'staged-gain',
      'Detonating Arrow release at the stated number of stages',
      'Eligible damage × ' + rate + '% × stages. Maximum ' + n + ' stages.',
      [amount('Eligible damage'), count('Completed stages', 0, n)],
      ['Extra Fire damage'],
      (pool, stages) => [(pool * rate * stages) / 100],
    );

  if (
    id === 'consume_X_heat_on_skill_use' &&
    second === 'active_skill_all_damage_%_as_fire_if_heat_is_consumed' &&
    rate > 0
  )
    return equation(
      'heat-gain',
      'On use with the indicated amount of Heat available',
      'Spend ' + rate + ' Heat if possible. Only that spend grants ' + n + '% as extra Fire.',
      [amount('Eligible damage'), count('Heat available')],
      ['Heat consumed', 'Extra Fire damage'],
      (pool, heat) => (heat >= rate ? [rate, (pool * n) / 100] : [0, 0]),
    );

  if (
    id === 'support_crystalshatter_buff_damage_%_gained_as_extra_cold_per_2000_crystal_life' &&
    second === 'support_crystalshatter_buff_duration' &&
    n > 0
  )
    return equation(
      'crystal-gain',
      'Supported skill after one Ice Crystal was destroyed',
      'Each full 2,000 maximum Life adds ' +
        rate +
        '% as Cold until ' +
        n +
        ' ms after destruction.',
      [amount('Eligible damage'), count('Crystal maximum Life', 1), count('Elapsed time (ms)')],
      ['Active bonus (%)', 'Extra Cold damage'],
      (pool, life, elapsed) => {
        const percent = elapsed < n ? rate * Math.floor(life / 2000) : 0;
        return [percent, (pool * percent) / 100];
      },
    );

  if (id === archmage && second === archCost && source.section === 'alternate-quality')
    return equation(
      'mana-gain-cost',
      'Advanced Thaumaturgy contribution to a non-channelling spell under Archmage',
      'Each full 100 maximum Mana adds ' +
        rate +
        '% as Lightning. The extra cost is ' +
        n +
        ' ten-thousandths of maximum Mana before rounding and cost modifiers.',
      [amount('Eligible spell damage'), count('Maximum Mana')],
      ['Extra Lightning damage', 'Additional Mana cost'],
      (pool, mana) => [(pool * rate * Math.floor(mana / 100)) / 100, (mana * n) / 10000],
    );

  if (id === stone && second === storage && rate <= 100 && n > 0) return stoneWard(rate, n);

  if (id === tempest && second === 'quality_display_mana_tempest_is_gem' && n === 1)
    return share(
      'Empowered spells under Mana Tempest',
      rate,
      'Eligible spell damage',
      'Extra Lightning damage',
    );

  if (
    id === 'gain_%_damage_as_lighting_per_mana_flask_charge_consumed' &&
    second === 'consume_%_of_maximum_mana_flask_charges_on_skill_use' &&
    n > 0 &&
    n <= 100
  )
    return equation(
      'flask-charge-gain',
      'One supported hit skill used by the player with enough Mana Flask charges',
      'Use ' +
        n +
        '% of maximum charges. Each consumed charge grants ' +
        rate +
        '% as Lightning. Fractional spends need a verified rounding rule and are unavailable.',
      [amount('Eligible damage'), count('Maximum charges', 1), count('Available charges')],
      ['Charges consumed', 'Charges left', 'Extra Lightning damage'],
      (pool, max, available) => {
        const cost = (max * n) / 100;
        return Number.isSafeInteger(cost) && available <= max && available >= cost
          ? [cost, available - cost, (pool * rate * cost) / 100]
          : undefined;
      },
    );

  const font = fonts[id];
  if (font && second === font[0] && n > 0)
    return equation(
      'font-radius',
      'An ally near a Font created by a supported totem',
      'Within ' +
        n / 10 +
        ' metres, apply ' +
        rate +
        '% of the eligible damage. Leech is before recovery limits.',
      [amount(font[1]), amount('Distance from the Font (m)')],
      [font[2]],
      (pool, distance) => [distance <= n / 10 ? (pool * rate) / 100 : 0],
    );
}

const fonts: Readonly<Record<string, readonly [string, string, string]>> = {
  'allies_in_font_of_anger_radius_non_skill_base_all_damage_%_to_gain_as_fire_with_attacks': [
    'font_of_anger_radius',
    'Eligible ally attack damage',
    'Extra Fire damage',
  ],
  'allies_in_font_of_blood_radius_leech_%_of_my_physical_damage_as_life': [
    'font_of_blood_radius',
    'Physical damage dealt by the supported totem',
    'Life leech amount',
  ],
  'allies_in_font_of_mana_radius_leech_%_of_my_physical_damage_as_mana': [
    'font_of_mana_radius',
    'Physical damage dealt by the supported totem',
    'Mana leech amount',
  ],
};

function stoneWard(rate: number, cap: number) {
  return equation(
    'stone-ward',
    'Stone Ward before release, with no withdrawal during the hit',
    'Store ' +
      rate +
      '% of mitigated Physical damage up to ' +
      cap +
      '. Guard on release equals storage.',
    [amount('Mitigated Physical damage'), amount('Previous storage', 0, cap)],
    ['Newly stored', 'Guard on release'],
    (mitigated, previous) => {
      const added = Math.min(cap - previous, (mitigated * rate) / 100);
      return [added, added + previous];
    },
  );
}

export function resolveComponent(source: ComponentSource): Equation | undefined {
  if (
    source.ids.length !== source.raw.length ||
    source.ids.length !== source.values.length ||
    !source.values.every((n) => Number.isSafeInteger(n) && n >= 0)
  )
    return;
  const [id, second] = source.ids;
  const [percent, n] = source.values;
  if (!id || percent === undefined) return;
  if (source.ids.length === 2 && second && n !== undefined)
    return exchangePair(source, id, second, percent, n);
  if (source.ids.length !== 1) return;
  if (id === 'barkskin_armour_to_gain_as_%_of_energy_shield_lost_to_enemy_hits')
    return share(
      'Barkskin after an enemy hit',
      percent,
      'Energy Shield lost to that hit',
      'Armour gained',
    );
  if (id === 'herald_of_ash_%_overkill_damage_as_fire_attack_damage')
    return share(
      'Herald of Ash Ignite basis on a killing blow',
      percent,
      'Overkill damage',
      'Unscalable Fire damage for Ignite',
    );
  if (id === 'minion_maximum_life_%_to_gain_as_maximum_energy_shield')
    return share(
      'The affected minion',
      percent,
      'Minion maximum Life',
      'Extra maximum Energy Shield',
    );
  if (id === 'inflict_%_of_damage_as_corrupted_blood_on_hit')
    return share(
      'One application on hit, before stacking or expiry',
      percent,
      'Damage dealt',
      'Corrupted Blood applied',
    );
  if (
    id === 'exploit_debuff_attack_damage_to_convert_to_magnitude_%' &&
    source.setId === 'VaultingImpactDazedPlayer' &&
    source.base.broken_stance_hit_limit !== undefined
  ) {
    const limit = source.base.broken_stance_hit_limit;
    if (limit <= 0 || percent > 100) return;
    return equation(
      'broken-stance',
      'Vaulting Impact on a Dazed enemy, then hits by the inflicter before expiry',
      'Store ' +
        percent +
        '% of the initial pre-mitigation Physical hit. The next ' +
        limit +
        ' hits can each use this unscalable amount. Excludes quality and other attackers.',
      [amount('Initial Physical hit before mitigation'), count('Subsequent hits before expiry')],
      ['Stored magnitude', 'Total added Physical damage', 'Remaining hit uses'],
      (pool, hits) => {
        const stored = (pool * percent) / 100;
        return [stored, stored * Math.min(limit, hits), Math.max(0, limit - hits)];
      },
    );
  }
  if (id === stone && source.section === 'quality') {
    const cap = source.base[storage],
      base = source.base[stone];
    if (cap !== undefined && base !== undefined && cap > 0 && base + percent <= 100)
      return stoneWard(base + percent, cap);
    return;
  }
  if (id === 'physical_damage_taken_%_as_lightning' && percent <= 100)
    return equation(
      'damage-taken-as',
      'Player or ally taking a Physical hit inside the Storm, before mitigation',
      'Move ' +
        percent +
        '% of the Physical hit to Lightning. Apply defences separately afterwards.',
      [amount('Incoming Physical damage')],
      ['Physical remaining', 'Taken as Lightning'],
      (hit) => [(hit * (100 - percent)) / 100, (hit * percent) / 100],
    );
  if (id === archmage || id === pyromantic) {
    const mana = id === archmage ? 'maximum' : 'current';
    return equation(
      'per-hundred-mana',
      'Non-channelling spell before any High Mana doubling',
      'Each full 100 ' + mana + ' Mana grants ' + percent + '% as extra damage.',
      [
        amount('Eligible spell damage'),
        count(mana === 'maximum' ? 'Maximum Mana' : 'Current Mana'),
      ],
      ['Extra ' + (id === archmage ? 'Lightning' : 'Fire') + ' damage'],
      (pool, value) => [(pool * percent * Math.floor(value / 100)) / 100],
    );
  }
  if (id === 'active_skill_gain_%_of_damage_as_extra_chaos_per_curse_on_target')
    return equation(
      'gain-per-curse',
      'Curses simultaneously affecting this target',
      'Gain ' + percent + '% of eligible damage as extra Chaos per affecting curse.',
      [amount('Eligible damage'), count('Active curses')],
      ['Extra Chaos damage'],
      (pool, curses) => [(pool * percent * curses) / 100],
    );
  if (id === 'gain_%_of_damage_as_physical_per_20_life_cost_up_to_40_%')
    return equation(
      'gain-per-life-cost',
      'Life cost of the linked skill',
      'Gain ' + percent + '% as Physical per full 20 Life cost, capped at 40%.',
      [amount('Eligible damage'), count('Life cost')],
      ['Bonus (%)', 'Extra Physical damage'],
      (pool, cost) => {
        const rate = Math.min(40, percent * Math.floor(cost / 20));
        return [rate, (pool * rate) / 100];
      },
    );
  const spec = Object.hasOwn(rules, id) ? rules[id] : undefined;
  if (!spec) return;
  if (spec.kind === 'convert') {
    if (percent > 100) return;
    return equation(
      'damage-conversion',
      'One conversion ' + spec.condition + ', with no competing conversions',
      'Move ' +
        percent +
        '% of the original pool to ' +
        spec.destination +
        ' before damage modifiers.',
      [amount(spec.unit + ' damage before conversion')],
      ['Converted to ' + spec.destination, spec.unit + ' damage remaining'],
      (pool) => [(pool * percent) / 100, (pool * (100 - percent)) / 100],
    );
  }
  return share(
    'Extra ' +
      spec.destination +
      ' ' +
      spec.condition +
      ' from the post-conversion pool before other gains',
    percent,
    spec.unit,
    'Extra ' + spec.destination + ' damage',
  );
}
