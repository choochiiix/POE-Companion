import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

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
  const booleanEffects: Record<string, string> = {
    support_pin_physical_damage_can_pin: 'Physical Damage from Supported Skill is Pinning',
    spell_daze_on_critical_hit_dealing_physical_damage: 'Supported Skills Daze on Critically Hitting enemies with Physical damage',
    chaos_damage_can_shock: 'Chaos Damage from Hits with Supported Skills also Contributes to Shock Chance',
    mana_leech_from_elemental_instead: 'Mana Leech from Supported Skills recovers based on Elemental Damage Types instead of Physical Damage',
    never_freeze: 'Supported Skills cannot cause Freeze buildup',
    cannot_cause_bleeding: 'Supported Skills cannot inflict Bleeding',
    cannot_pin: 'Supported Skills cannot cause Pin buildup',
    never_ignite: 'Supported Skills cannot Ignite',
  };
  if (Object.hasOwn(booleanEffects, source)) {
    return (line.valuesById as Record<string, unknown>)[source] === 1 &&
      line.text === booleanEffects[source] && line.text.length > 0;
  }
  if (!Object.hasOwn(nonHitSupportLines, source)) return false;
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  const template = nonHitSupportLines[source]!;
  if ((/\b(?:less|reduced)\b/i.test(template) && value > 0) ||
      (!/\b(?:less|reduced)\b/i.test(template) && value < 0)) return false;
  return line.text.toLowerCase() === template.replace('{n}', String(Math.abs(value))).toLowerCase();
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
