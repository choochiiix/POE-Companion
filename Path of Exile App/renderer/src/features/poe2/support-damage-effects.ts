import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

type DamageType = 'physical' | 'fire' | 'cold' | 'lightning' | 'chaos';

/** Unconditional gain-as-extra and penetration stats. Source identity and
 * rendered text must both establish the same scope and value. */
export function resolveSupportGainEffect(line: {
  text?: unknown; sourceIds?: unknown; valuesById?: unknown;
}, _id: string):
  | { kind: 'gain'; from: 'all' | DamageType; to: DamageType; value: number }
  | { kind: 'penetration'; type: 'elemental' | DamageType; value: number }
  | undefined {
  if (typeof line.text !== 'string' || !Array.isArray(line.sourceIds) ||
      line.sourceIds.length !== 1 || typeof line.sourceIds[0] !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return undefined;
  const gain = source.match(/^non_skill_base_(all|physical|fire|cold|lightning|chaos)_damage_%_to_gain_as_(physical|fire|cold|lightning|chaos)$/);
  if (gain) {
    const from = gain[1] as 'all' | DamageType;
    const to = gain[2] as DamageType;
    const expected = `Supported Skills Gain ${value}% of ${from === 'all' ? 'Damage' : from + ' Damage'} as Extra ${to} Damage`;
    if (line.text.toLowerCase() === expected.toLowerCase()) return { kind: 'gain', from, to, value };
  }
  const penetration = source.match(/^base_penetrate_(elemental|physical|fire|cold|lightning|chaos)_resistances_%$/);
  if (penetration) {
    const type = penetration[1] as 'elemental' | DamageType;
    const expected = `Supported Skills Penetrate ${value}% of Enemy ${type} Resistances`;
    if (line.text.toLowerCase() === expected.toLowerCase()) return { kind: 'penetration', type, value };
  }
  return undefined;
}

// The stat identity establishes the mechanic. Text is checked against the
// structured value as a guard against changed translations or incomplete data.
const scopedDamageStats = {
  'support_area_concentrate_area_damage_+%_final': { label: 'Area', stat: 'damage' },
  'support_melee_physical_damage_+%_final': { label: 'Melee Physical', stat: 'physicalDamage' },
} as const;

// These effects do not change the magnitude of a direct hit. Delivery and
// ailment metrics still require their own resolution. In particular, a
// sibling that converts projectile speed to damage must remain unresolved.
const nonHitSupportLines: Record<string, string> = {
  'support_acrimony_damage_over_time_+%_final': 'Supported Skills deal {n}% more non-Ailment Damage over Time',
  'support_derange_damage_over_time_+%_final': 'Supported Skills deal {n}% more non-Ailment Damage over time',
  'support_rapid_decay_damage_over_time_+%_final': 'Supported Skills deal {n}% more non-Ailment Damage over Time',
  'base_skill_area_of_effect_+%': 'Supported Skills have {n}% increased Area of Effect',
  'support_concentrated_effect_skill_area_of_effect_+%_final': 'Supported Skills have {n}% less Area of Effect',
  'support_echoing_cry_area_of_effect_+%_final': 'Supported Skills have {n}% less Area of Effect',
  'support_spell_cascade_area_of_effect_+%_final': 'Supported Skills have {n}% less Area of Effect',
  'support_upheaval_area_of_effect_+%_final': 'Supported Skills have {n}% less Area of Effect',
  'support_approaching_storms_area_of_effect_+%_final': 'Supported Skills have {n}% less Area of Effect',
  'curse_area_of_effect_+%': 'Supported Skills have {n}% increased Area of Effect',
  'support_zerphis_legacy_area_of_effect_+%': 'Supported Skills have {n}% increased Area of Effect',
  'base_projectile_speed_+%': 'Supported Skills have {n}% increased Projectile Speed',
  'support_slower_projectiles_projectile_speed_+%_final': 'Supported Skills have {n}% less Projectile Speed',
  'support_multiple_arrows_projectile_speed_+%_final': 'Supported Skills have {n}% less Projectile Speed',
  'base_chance_to_inflict_bleeding_%': 'Supported Skills have {n}% chance to inflict Bleeding',
  'base_chance_to_freeze_%': 'Supported Skills have {n}% chance to Freeze',
  'base_chance_to_poison_on_hit_%': 'Supported Skills have {n}% chance to Poison on Hit',
  'support_ignition_chance_to_ignite_+%_final': 'Supported Skills have {n}% more Flammability Magnitude',
  'support_innervate_chance_to_shock_+%_final': 'Supported Skills have {n}% less chance to Shock',
  'support_lasting_shock_chance_to_shock_+%_final': 'Supported Skills have {n}% less chance to Shock',
  'support_conduction_chance_to_shock_+%_final': 'Supported Skills have {n}% more chance to Shock',
  'support_brink_hit_damage_stun_multiplier_+%_final': 'Hits with Supported Skills cause {n}% more Stun buildup',
  'support_overpower_hit_damage_stun_multiplier_+%_final': 'Hits with Supported Skills cause {n}% more Stun buildup',
  'support_fury_hit_damage_stun_multiplier_+%_final': 'Supported Skills have {n}% less Stun buildup',
  'support_more_duration_skill_effect_duration_+%_final': 'Supported Skills have {n}% more Skill Effect Duration',
  'support_reduced_duration_skill_effect_duration_+%_final': 'Supported Skills have {n}% less Skill Effect Duration',
  'support_limit_skill_effect_duration_+%_final': 'Supported Skills have {n}% less Skill Effect Duration',
  'freeze_duration_+%': 'Supported Skills have {n}% increased Freeze Duration on Enemies',
  'ignite_duration_+%': 'Supported Skills have {n}% increased Ignite Duration on Enemies',
  'base_bleed_duration_+%': 'Supported Attacks have {n}% increased Bleeding Duration',
  'shock_effect_+%': '{n}% increased Magnitude of Shocks inflicted with Supported Skills',
  'shock_duration_+%': 'Supported Skills have {n}% increased Shock Duration',
  'support_swift_affliction_skill_effect_and_damaging_ailment_duration_+%_final': '{n}% less Duration of Supported Skills and Damaging Ailments they inflict',
  'support_stronger_ignites_ignite_effect_+%_final': '{n}% more Magnitude of Ignite inflicted with Supported Skills',
  'support_scouring_flame_ignite_effect_+%_final': '{n}% more Magnitude of Ignite inflicted with Supported Skills',
  'support_deadly_poison_poison_effect_+%_final': '{n}% more Magnitude of Poison inflicted with Supported Skills',
  'support_deep_cuts_bleeding_effect_+%_final': '{n}% more Magnitude of Bleeding inflicted with Supported Skills',
  'support_swift_affliction_damaging_ailment_effect_+%_final': '{n}% more Magnitude of Damaging Ailments inflicted with Supported Skills',
  'support_hypothermia_hit_damage_freeze_multiplier_+%_final': 'Supported Skills cause {n}% more Freeze Buildup',
  'support_pin_pin_buildup_+%_final': 'Hits with Supported Skills cause {n}% less Pin buildup',
  'active_skill_electrocute_duration_+%_final': 'Supported Skills have {n}% more Electrocution Duration',
  'blind_effect_+%': 'Blind inflicted with Supported Skills has {n}% increased Effect',
  'support_chaotic_assassination_skill_effect_duration_+%_final': 'Supported Skills have {n}% less Skill Effect Duration',
  'support_impending_doom_curse_duration_+%_final': 'Supported Skills have {n}% less Curse Duration',
  'support_multi_poison_poison_duration_+%_final': 'Supported Skills have {n}% less Poison Duration',
  'support_pin_duration_+%_final': 'Pin caused by Supported Skills has {n}% more duration',
  'refresh_ignite_duration_on_critical_strike_chance_%': 'Supported Skills have {n}% chance to refresh Ignite duration on Critical Hit',
  'sacrifice_%_life_on_skill_use': 'Supported Skills Sacrifice {n}% of Life on use',
  'support_deliberation_movement_speed_penalty_+%_final_while_performing_action': '{n}% more Movement Speed penalty while using Supported Skills',
  'support_fast_forward_detonation_time_+%_final': 'Supported Skills have {n}% less Detonation Time',
};

/** Recognize only fully identified non-hit effects. Every sibling must still
 * be resolved independently before a support is considered complete. */
export function isNonHitSupportEffect(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
): boolean {
  if (typeof line.text !== 'string' || !Array.isArray(line.sourceIds) ||
      line.sourceIds.length !== 1 || typeof line.sourceIds[0] !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return false;
  const source = line.sourceIds[0];
  if (source === 'daze_self_on_critical_hit_for_X_ms') {
    const value = (line.valuesById as Record<string, unknown>)[source];
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 &&
      line.text === `You are Dazed for ${value / 1000} seconds on Critically Striking with Supported Skill`;
  }
  const booleanEffects: Record<string, string> = {
    support_pin_physical_damage_can_pin: 'Physical Damage from Supported Skill is Pinning',
    spell_daze_on_critical_hit_dealing_physical_damage: 'Supported Skills Daze on Critically Hitting enemies with Physical damage',
    chaos_damage_can_shock: 'Chaos Damage from Hits with Supported Skills also Contributes to Shock Chance',
    mana_leech_from_elemental_instead: 'Mana Leech from Supported Skills recovers based on Elemental Damage Types instead of Physical Damage',
    never_freeze: 'Supported Skills cannot cause Freeze buildup',
    cannot_cause_bleeding: 'Supported Skills cannot inflict Bleeding',
    cannot_pin: 'Supported Skills cannot cause Pin buildup',
    never_ignite: 'Supported Skills cannot Ignite',
    cannot_break_armour: 'Supported Skills cannot Break Armour',
    cannot_inflict_elemental_ailments: 'Supported Skills cannot inflict Elemental Ailments',
    cannot_inflict_blind: 'Supported Skills cannot inflict Blind',
    never_shock: 'Supported Skills Cannot inflict Shock',
    active_skill_never_freeze_shock_ignite: 'Supported Skills Cannot inflict Freeze, Shock or Ignite',
    base_lightning_damage_can_electrocute: 'Lightning Damage from Supported Skills Contributes to Electrocution Buildup',
    physical_damage_can_freeze: 'Physical Damage from Hits also Contributes to Freeze Buildup',
    chaos_damage_can_freeze: 'Chaos Damage from Hits with Supported Skills also Contributes to Freeze Buildup',
    base_chaos_damage_can_ignite: 'Chaos Damage from Hits with Supported Skills also Contributes to Flammability and Ignite Magnitudes',
    support_pin_buildup_pin_instead_of_stun: 'Modifiers to Stun Buildup for Supported Skills instead apply to Pin Buildup Supported Skills cannot cause Stun Buildup',
  };
  if (Object.hasOwn(booleanEffects, source)) {
    return (line.valuesById as Record<string, unknown>)[source] === 1 &&
      line.text.replace(/\s+/g, ' ') === booleanEffects[source] && line.text.length > 0;
  }
  if (!Object.hasOwn(nonHitSupportLines, source)) return false;
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  const template = nonHitSupportLines[source]!;
  if ((/\b(?:less|reduced)\b/i.test(template) && value > 0) ||
      (!/\b(?:less|reduced)\b/i.test(template) && value < 0)) return false;
  return line.text.replace(/\s+/g, ' ').toLowerCase() === template.replace('{n}', String(Math.abs(value))).toLowerCase();
}

/** Resolve source-tagged damage bonuses whose delivery flags can be evaluated
 * from the selected grant. Undefined means the effect needs another resolver. */
export function resolveSupportDamageEffect(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  id: string,
  types: readonly string[],
): Poe2Modifier[] | undefined {
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      typeof line.sourceIds[0] !== 'string' || typeof line.text !== 'string') return undefined;
  const sourceId = line.sourceIds[0];
  const values = line.valuesById;
  if (!values || typeof values !== 'object') return undefined;
  const value = (values as Record<string, unknown>)[sourceId];
  if (sourceId === 'support_deceleration_projectile_damage_+%_final') {
    const match = line.text.match(/^Projectiles from Supported Skills deal (\d+(?:\.\d+)?)% (more|less) Damage$/);
    if (!match || typeof value !== 'number' || !Number.isFinite(value) ||
        Number(match[1]) * (match[2] === 'less' ? -1 : 1) !== value ||
        !types.some(type => type === 'Attack' || type === 'Spell') ||
        types.includes('Area') || types.includes('Melee') || types.includes('Travel')) return undefined;
    return types.includes('Projectile') ? [{ id, stat: 'damage', kind: 'MORE', value }] : [];
  }
  if (sourceId === 'support_heft_maximum_physical_damage_+%_final') {
    const match = line.text.match(/^Supported Skills deal (\d+(?:\.\d+)?)% more Maximum Physical Hit Damage$/);
    if (!match || typeof value !== 'number' || !Number.isFinite(value) ||
        value < 0 || Number(match[1]) !== value) return undefined;
    return [{ id, stat: 'physicalDamage', kind: 'MORE', value, damageEndpoint: 'maximum' }];
  }
  // Boolean source stats suppress the corresponding hit component completely.
  // MORE -100 is multiplicative with all ordinary increased/more modifiers.
  const suppressions = {
    global_cannot_crit: { text: 'Supported Skills cannot deal Critical Hits', stat: 'critChance' },
    base_deal_no_chaos_damage: { text: 'Supported Skills deal no Chaos Damage', stat: 'chaosDamage' },
    deal_no_elemental_damage: { text: 'Supported Skills deal no Elemental Damage', stat: 'elementalDamage' },
  } as const;
  if (Object.hasOwn(suppressions, sourceId)) {
    const rule = suppressions[sourceId as keyof typeof suppressions];
    if (value !== 1 || line.text !== rule.text) return undefined;
    return [{ id, stat: rule.stat, kind: 'MORE', value: -100 }];
  }
  const deliverySuppressions: Record<string, { text: string; delivery: string }> = {
    'support_advancing_assault_projectile_damage_+%_final': {
      text: 'Supported Skills deal no Projectile damage', delivery: 'Projectile',
    },
    'support_retreating_assault_melee_damage_+%_final': {
      text: 'Supported Skills deal no Melee damage', delivery: 'Melee',
    },
  };
  if (Object.hasOwn(deliverySuppressions, sourceId)) {
    const rule = deliverySuppressions[sourceId]!;
    if (value !== -100 || line.text !== rule.text ||
        !types.some(type => type === 'Attack' || type === 'Spell') ||
        types.includes('Travel') || (types.includes('Melee') && types.includes('Projectile'))) return undefined;
    return types.includes(rule.delivery) ? [{ id, stat: 'damage', kind: 'MORE', value: -100 }] : [];
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  if (!Object.hasOwn(scopedDamageStats, sourceId)) return undefined;
  const rule = scopedDamageStats[sourceId as keyof typeof scopedDamageStats];
  const match = line.text.match(/^Supported Skills deal (\d+(?:\.\d+)?)% (more|less) (Area|Melee Physical) Damage$/);
  if (!match || match[3] !== rule.label ||
      Number(match[1]) * (match[2] === 'less' ? -1 : 1) !== value) return undefined;
  const area = rule.label === 'Area';
  // Travel strikes do not receive the melee damage modifier in the pinned
  // reference. Area and melee flags are evaluated independently of link legality.
  if (area ? !types.includes('Area') : !types.includes('Melee') || types.includes('Travel')) return [];
  return [{ id, stat: rule.stat, kind: 'MORE', value }];
}
