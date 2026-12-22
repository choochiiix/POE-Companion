type QualityLine = { text?: unknown; sourceIds?: unknown; valuesById?: unknown };

/**
 * These quality stats affect geometry, ailments, stun or the target's subsequent
 * state. They leave the modeled damage of one landed hit unchanged.
 */
export function isActiveQualityHitNeutral(line: QualityLine): boolean {
  const templates: Record<string, readonly string[]> = {
    'active_skill_area_of_effect_+%_final': ['{id}% more Area of Effect'],
    'base_skill_area_of_effect_+%': ['{id}% increased Area of Effect'],
    'active_skill_poison_effect_+%_final': ['{id}% more Magnitude of Poison inflicted'],
    'active_skill_ignite_effect_+%_final': ['{id}% more Ignite Magnitude'],
    'active_skill_bleeding_effect_+%_final': ['{id}% more Magnitude of Bleeding inflicted'],
    'active_skill_hit_damage_stun_multiplier_+%_final': ['{id}% more Stun buildup'],
    'active_skill_stun_threshold_+%_while_performing_action': ['{id}% increased Stun Threshold while using Skill'],
    'active_skill_shock_chance_+%_final': ['{id}% more chance to Shock'],
    'active_skill_ignite_chance_+%_final': ['Inflicts {id}% more Flammability Magnitude'],
  };
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      typeof line.sourceIds[0] !== 'string' || !Object.hasOwn(templates, line.sourceIds[0]) ||
      typeof line.text !== 'string' || !line.valuesById || typeof line.valuesById !== 'object') return false;
  const id = line.sourceIds[0];
  const raw = (line.valuesById as Record<string, unknown>)[id];
  const text = line.text.toLowerCase();
  return typeof raw === 'number' && Number.isFinite(raw) &&
    templates[id]!.some(template => template.replace('{id}', `{${id}}`).toLowerCase() === text);
}

/** Resolve an unconditional active-skill gain-as quality stat in source units. */
export function resolveActiveQualityGainAs(line: QualityLine, quality: number): {
  from: 'all' | 'physical'; to: 'chaos' | 'cold' | 'fire'; value: number;
} | undefined {
  const rules = {
    'active_skill_base_all_damage_%_to_gain_as_chaos': {
      from: 'all', to: 'chaos',
      text: 'Gains {active_skill_base_all_damage_%_to_gain_as_chaos}% of damage as Chaos damage',
    },
    'active_skill_base_all_damage_%_to_gain_as_fire': {
      from: 'all', to: 'fire',
      text: 'Gains {active_skill_base_all_damage_%_to_gain_as_fire}% of damage as Fire damage',
    },
    'active_skill_base_physical_damage_%_to_gain_as_cold': {
      from: 'physical', to: 'cold',
      text: 'Gains {active_skill_base_physical_damage_%_to_gain_as_cold}% of Physical damage as Cold damage',
    },
  } as const;
  if (!Number.isSafeInteger(quality) || quality < 0 ||
      !Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      typeof line.sourceIds[0] !== 'string' || !Object.hasOwn(rules, line.sourceIds[0]) ||
      !line.valuesById || typeof line.valuesById !== 'object' || typeof line.text !== 'string') return undefined;
  const id = line.sourceIds[0] as keyof typeof rules;
  const rule = rules[id];
  const raw = (line.valuesById as Record<string, unknown>)[id];
  if (line.text.toLowerCase() !== rule.text.toLowerCase() || typeof raw !== 'number' ||
      raw < 0 || !Number.isSafeInteger(raw * quality)) return undefined;
  return { from: rule.from, to: rule.to, value: Math.trunc(raw * quality / 1000) };
}

