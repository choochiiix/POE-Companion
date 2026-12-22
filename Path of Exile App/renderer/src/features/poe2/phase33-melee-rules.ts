type Row = Record<string, unknown>;
const row = (value: unknown): Row | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;

/** Thunderous Leap has one landing shockwave. Its detonator flag describes
 * interaction with other effects. Minimum use time remains a timing constraint.
 */
export function reviewedMeleeImpact(definition: Row, selected: Row, level: Row, singleWeapon?: boolean): boolean {
  if (singleWeapon !== true || definition.id !== 'thunderous_leap' ||
      definition.description !== 'Leap into the air and plunge your Spear into the ground at the target location, emitting a Lightning-charged shockwave.' ||
      selected.id !== 'ThunderousLeapPlayer' || !Array.isArray(definition.statSets) ||
      definition.statSets.length !== 1 || row(definition.statSets[0])?.id !== selected.id) return false;
  const flags = ['Attack','Hit','Area','Travel','Spear','Jumping','Slam','Lightning','Melee','Detonator'];
  if (!Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(flag => (definition.types as unknown[]).includes(flag))) return false;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  const allowed = new Set(['active_skill_base_area_of_effect_radius',
    'quality_display_active_skill_base_area_of_effect_radius_is_gem',
    'active_skill_base_physical_damage_%_to_convert_to_lightning',
    'active_skill_shock_chance_+%_final', 'skill_minimum_use_time_ms']);
  const ids = lines.flatMap(line => {
    const source = row(line)?.sourceIds;
    return Array.isArray(source) ? source : [];
  });
  return ids.includes('active_skill_base_area_of_effect_radius') &&
    ids.includes('active_skill_base_physical_damage_%_to_convert_to_lightning') &&
    lines.every(line => {
      const source = row(line)?.sourceIds;
      return Array.isArray(source) && source.length > 0 &&
        source.every(id => typeof id === 'string' && allowed.has(id));
    });
}
/** Primary impacts whose secondary source sets have their own conditions.
 * These rules establish a landed hit only. Whole-activation delivery remains
 * gated by the caller for each family.
 */
export function reviewedSeparateMeleeImpact(
  definition: Row, selected: Row, level: Row, singleWeapon?: boolean,
): boolean {
  if (singleWeapon !== true || !Array.isArray(definition.statSets)) return false;
  const cases: Record<string, { set: string; other: string; flags: string[]; ids: string[] }> = {
    earthquake: {
      set: 'EarthquakePlayer', other: 'EarthquakeAftershockPlayer',
      flags: ['Attack','Hit','Area','Melee','Slam','Triggerable','Totemable','CreatesGroundEffect','AttackInPlace','Limit','DetonatesAfterTime'],
      ids: ['active_skill_base_area_of_effect_radius','active_skill_base_tertiary_area_of_effect_radius',
        'base_skill_detonation_time','display_skill_hits_with_both_weapons_when_dual_wielding',
        'active_skill_damage_+%_final_while_dual_wielding','base_number_of_earthquakes_allowed',
        'quality_display_earthquake_is_gem'],
    },
    vaulting_impact: {
      set: 'VaultingImpactPlayer', other: 'VaultingImpactDazedPlayer',
      flags: ['Attack','Hit','Melee','Slam','Area','Jumping','Travel','Physical','Duration'],
      ids: ['active_skill_base_area_of_effect_radius','cannot_daze','skill_minimum_use_time_ms'],
    },
    rolling_slam: {
      set: 'RollingSlamFirstSlamPlayer', other: 'RollingSlamSecondSlamPlayer',
      flags: ['Attack','Hit','Melee','Slam','Area','Totemable'],
      ids: ['active_skill_base_area_of_effect_radius','active_skill_hit_damage_stun_multiplier_+%_final',
        'display_skill_hits_with_both_weapons_when_dual_wielding','active_skill_damage_+%_final_while_dual_wielding'],
    },
  };
  const entry = typeof definition.id === 'string' ? cases[definition.id] : undefined;
  if (!entry || selected.id !== entry.set || !Array.isArray(definition.types) ||
      definition.types.length !== entry.flags.length ||
      !entry.flags.every(flag => (definition.types as unknown[]).includes(flag))) return false;
  const sets = definition.statSets.map(row);
  if (sets.filter(set => set?.id === entry.set).length !== 1 ||
      sets.filter(set => set?.id === entry.other).length !== 1) return false;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  return lines.length > 0 && lines.every(line => {
    const ids = row(line)?.sourceIds;
    return Array.isArray(ids) && ids.length > 0 &&
      ids.every(id => typeof id === 'string' && entry.ids.includes(id));
  });
}

/** Leap Slam lands once. Distance and minimum use time affect timing, and
 * consuming broken armour changes stun buildup. Dual wield is excluded.
 */
export function reviewedLeapSlam(definition: Row, selected: Row, level: Row, singleWeapon?: boolean): boolean {
  const flags = ['Attack','Hit','Area','Melee','Slam','Totemable','Travel','Jumping','ConsumesFullyBrokenArmour'];
  if (singleWeapon !== true || definition.id !== 'leap_slam' || selected.id !== 'LeapSlamPlayer' ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 1 ||
      row(definition.statSets[0])?.id !== selected.id ||
      !Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(flag => (definition.types as unknown[]).includes(flag))) return false;
  const allowed = new Set(['active_skill_base_area_of_effect_radius',
    'active_skill_consume_enemy_fully_broken_armour_to_gain_hit_damage_stun_multiplier_+%',
    'display_skill_hits_with_both_weapons_when_dual_wielding',
    'active_skill_damage_+%_final_while_dual_wielding',
    'skill_added_attack_time_by_distance_ms','skill_minimum_use_time_ms',
    'active_skill_hit_damage_stun_multiplier_+%_final']);
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  return lines.length > 0 && lines.every(line => {
    const ids = row(line)?.sourceIds;
    return Array.isArray(ids) && ids.length > 0 &&
      ids.every(id => typeof id === 'string' && allowed.has(id));
  });
}

/** Culling strikes can dash to further targets after a kill. The initial
 * strike is independent of those conditional dashes and charge rewards.
 */
export function reviewedCullingStrike(
  definition: Row, selected: Row, level: Row, singleWeapon?: boolean,
): boolean {
  const cases: Record<string, { set: string; charge: string; palm: boolean }> = {
    killing_palm: { set: 'KillingPalmPlayer', charge: 'power', palm: true },
    cull_the_weak: { set: 'CullTheWeakPlayer', charge: 'frenzy', palm: false },
  };
  const entry = typeof definition.id === 'string' ? cases[definition.id] : undefined;
  if (!entry || singleWeapon !== true || selected.id !== entry.set ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 1 ||
      row(definition.statSets[0])?.id !== selected.id) return false;
  const flags = ['Attack','Hit','Strike','Melee','Area','GeneratesCharges', ...(entry.palm ? ['Physical','Palm'] : [])];
  if (!Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(flag => (definition.types as unknown[]).includes(flag))) return false;
  const allowed = new Set(['global_always_hit','kill_enemy_on_hit_if_under_10%_life',
    'skill_maximum_culling_dashes', ...['normal_and_magic_monsters','rare_monsters','unique_monsters']
      .map(rarity => 'skill_grant_X_' + entry.charge + '_charges_against_' + rarity)]);
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  const ids = lines.flatMap(line => {
    const source = row(line)?.sourceIds;
    return Array.isArray(source) ? source : [];
  });
  return ids.includes('global_always_hit') && ids.includes('skill_maximum_culling_dashes') &&
    lines.every(line => {
      const source = row(line)?.sourceIds;
      return Array.isArray(source) && source.length > 0 &&
        source.every(id => typeof id === 'string' && allowed.has(id));
    });
}

/** Initial strikes in a combo have their own source sets. Later strikes and
 * conditional effects require separate activation handling.
 */
export function reviewedComboOpening(
  definition: Row, selected: Row, level: Row, singleWeapon?: boolean,
): boolean {
  const cases: Record<string, { set: string; count: number; flags: string[]; element: string }> = {
    ice_strike: { set: 'IceStrikePlayer', count: 2, element: 'cold',
      flags: ['Attack','Hit','Melee','Strike','Area','Cold','PerformsFinalStrike','AttackInPlace'] },
    primal_strikes: { set: 'PrimalStrikesPlayer', count: 4, element: 'lightning',
      flags: ['Attack','Hit','Strike','Melee','Lightning','Area','PerformsFinalStrike','SkillConsumesShock','AttackInPlace'] },
    tempest_flurry: { set: 'TempestFlurryPlayer', count: 3, element: 'lightning',
      flags: ['Attack','Hit','Strike','Melee','Lightning','Area','PerformsFinalStrike'] },
  };
  const entry = typeof definition.id === 'string' ? cases[definition.id] : undefined;
  if (!entry || singleWeapon !== true || selected.id !== entry.set ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== entry.count ||
      definition.statSets.filter(set => row(set)?.id === selected.id).length !== 1 ||
      !Array.isArray(definition.types) || definition.types.length !== entry.flags.length ||
      !entry.flags.every(flag => (definition.types as unknown[]).includes(flag))) return false;
  const conversion = 'active_skill_base_physical_damage_%_to_convert_to_' + entry.element;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  const ids = lines.flatMap(line => {
    const source = row(line)?.sourceIds;
    return Array.isArray(source) ? source : [];
  });
  return ids.includes(conversion) && lines.every(line => {
    const source = row(line)?.sourceIds;
    return Array.isArray(source) && source.length > 0 &&
      source.every(id => id === conversion || id === 'melee_range_+');
  });
}

/** Hand of Chayula's strike triggers socketed marks and applies curses.
 * The strike itself has one hit; socketed effects require independent handling.
 */
export function reviewedChayulaStrike(
  definition: Row, selected: Row, level: Row, singleWeapon?: boolean,
): boolean {
  const flags = ['Meta','Attack','Hit','Melee','Area','Chaos','Strike','Palm'];
  if (singleWeapon !== true || definition.id !== 'hand_of_chayula' ||
      selected.id !== 'HandOfChayulaPlayer' || !Array.isArray(definition.statSets) ||
      definition.statSets.length !== 1 || row(definition.statSets[0])?.id !== selected.id ||
      !Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(flag => (definition.types as unknown[]).includes(flag))) return false;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  const ids = lines.flatMap(line => {
    const source = row(line)?.sourceIds;
    return Array.isArray(source) ? source : [];
  });
  return ids.includes('global_always_hit') &&
    ids.includes('active_skill_base_physical_damage_%_to_convert_to_chaos') &&
    lines.every(line => {
      const source = row(line)?.sourceIds;
      return Array.isArray(source) && source.length > 0 &&
        source.every(id => ['global_always_hit','active_skill_base_physical_damage_%_to_convert_to_chaos'].includes(String(id)));
    });
}

/** Opening strikes with separately triggered effects. A triggered shockwave,
 * serpent or poison nova cannot be included in the opening hit's damage.
 */
export function reviewedTriggeredStrike(
  definition: Row, selected: Row, level: Row, singleWeapon?: boolean,
): boolean {
  const cases: Record<string, { set: string; other: string; flags: string[]; ids: string[] }> = {
    boneshatter: {
      set: 'BoneshatterPlayer', other: 'BoneshatterShockwavePlayer',
      flags: ['Attack','Hit','Strike','Melee','Area','Totemable','GeneratesCharges'],
      ids: ['cannot_heavy_stun','display_skill_hits_with_both_weapons_when_dual_wielding',
        'active_skill_damage_+%_final_while_dual_wielding',
        ...['normal_and_magic_monsters','rare_monsters','unique_monsters']
          .map(rarity => 'skill_grant_X_endurance_charges_against_' + rarity)],
    },
    crushing_fear: {
      set: 'CrushingFearPlayer', other: 'CrushingFearNovaPlayer',
      flags: ['Attack','Hit','Melee','Area','Physical','Chaos','Strike','GeneratesCharges','Palm'],
      ids: ['active_skill_base_physical_damage_%_to_convert_to_chaos','global_always_hit',
        'kill_enemy_on_hit_if_under_10%_life'],
    },
    vipers_bite: {
      set: 'VipersBitePlayer', other: 'VipersBiteSerpentPlayer',
      flags: ['Attack','Hit','Area','Melee','Strike','Chaos','AttackInPlace'],
      ids: ['display_skill_hits_with_both_weapons_when_dual_wielding',
        'active_skill_damage_+%_final_while_dual_wielding',
        'viper_bite_expected_ailment_threshold_%_poison_damage_to_create_serpent'],
    },
    viper_strike: {
      set: 'ViperStrikePlayer', other: 'ViperStrikeStealthPlayer',
      flags: ['Attack','Hit','Area','Melee','Strike','Chaos','AttackInPlace','EmpowersOtherSkill'],
      ids: ['active_skill_poison_effect_+%_final','display_skill_hits_with_both_weapons_when_dual_wielding',
        'active_skill_damage_+%_final_while_dual_wielding','global_poison_on_hit','melee_range_+',
        'number_of_additional_poison_stacks_while_dual_wielding',
        'viper_strike_on_first_hit_from_stealth_empower_the_next_X_melee_attacks_to_trigger_poison_nova'],
    },
  };
  const entry = typeof definition.id === 'string' ? cases[definition.id] : undefined;
  if (!entry || singleWeapon !== true || selected.id !== entry.set ||
      !Array.isArray(definition.statSets) ||
      definition.statSets.filter(set => row(set)?.id === entry.set).length !== 1 ||
      definition.statSets.filter(set => row(set)?.id === entry.other).length !== 1 ||
      !Array.isArray(definition.types) || definition.types.length !== entry.flags.length ||
      !entry.flags.every(flag => (definition.types as unknown[]).includes(flag))) return false;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  return lines.length > 0 && lines.every(line => {
    const ids = row(line)?.sourceIds;
    return Array.isArray(ids) && ids.length > 0 &&
      ids.every(id => typeof id === 'string' && entry.ids.includes(id));
  });
}

/** Whirling Assault uses one source damage set for a series of strikes.
 * Its per-strike damage is available independently of the unresolved count.
 */
export function reviewedRepeatedStrike(
  definition: Row, selected: Row, level: Row, singleWeapon?: boolean,
): boolean {
  const flags = ['Attack','Hit','Strike','Melee','Area'];
  if (singleWeapon !== true || definition.id !== 'whirling_assault' ||
      definition.description !== 'Advance while hitting enemies around you with a series of spinning Strikes.' ||
      selected.id !== 'WhirlingAssaultPlayer' || !Array.isArray(definition.statSets) ||
      definition.statSets.length !== 1 || row(definition.statSets[0])?.id !== selected.id ||
      !Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(flag => (definition.types as unknown[]).includes(flag))) return false;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  return lines.length > 0 && lines.every(line => {
    const ids = row(line)?.sourceIds;
    return Array.isArray(ids) && ids.length === 1 && ids[0] === 'melee_range_+';
  });
}
