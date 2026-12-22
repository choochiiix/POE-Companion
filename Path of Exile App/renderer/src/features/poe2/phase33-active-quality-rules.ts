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

/** Resolve every clause of an unconditional active-skill gain-as quality line. */
export function resolveActiveQualityGainAsClauses(line: QualityLine, quality: number): {
  sourceId: string; from: 'all' | 'physical'; to: 'chaos' | 'cold' | 'fire' | 'lightning'; value: number;
}[] | undefined {
  const rules = {
    'active_skill_base_all_damage_%_to_gain_as_chaos': { from: 'all', to: 'chaos', damage: '' },
    'active_skill_base_all_damage_%_to_gain_as_fire': { from: 'all', to: 'fire', damage: '' },
    'active_skill_base_all_damage_%_to_gain_as_cold': { from: 'all', to: 'cold', damage: '' },
    'active_skill_base_all_damage_%_to_gain_as_lightning': { from: 'all', to: 'lightning', damage: '' },
    'active_skill_base_physical_damage_%_to_gain_as_cold': { from: 'physical', to: 'cold', damage: 'Physical ' },
  } as const;
  if (!Number.isSafeInteger(quality) || quality < 0 || !Array.isArray(line.sourceIds) ||
      line.sourceIds.length === 0 || new Set(line.sourceIds).size !== line.sourceIds.length ||
      !line.valuesById || typeof line.valuesById !== 'object' || typeof line.text !== 'string') return undefined;
  const ids = line.sourceIds;
  if (ids.some(id => typeof id !== 'string' || !Object.hasOwn(rules, id))) return undefined;
  if (ids.length > 1 && (ids.length !== 2 || !ids.includes('active_skill_base_all_damage_%_to_gain_as_cold') ||
      !ids.includes('active_skill_base_all_damage_%_to_gain_as_lightning'))) return undefined;
  const clauses = line.text.toLowerCase().split('\n');
  if (clauses.length !== ids.length || new Set(clauses).size !== clauses.length) return undefined;
  const effects: { sourceId: string; from: 'all' | 'physical'; to: 'chaos' | 'cold' | 'fire' | 'lightning'; value: number }[] = [];
  for (const id of ids as (keyof typeof rules)[]) {
    const rule = rules[id];
    const expected = ('Gains {' + id + '}% of ' + rule.damage + 'damage as ' + rule.to + ' damage').toLowerCase();
    const raw = (line.valuesById as Record<string, unknown>)[id];
    if (!clauses.includes(expected) || typeof raw !== 'number' || raw < 0 ||
        !Number.isSafeInteger(raw * quality)) return undefined;
    effects.push({ sourceId: id, from: rule.from, to: rule.to, value: Math.trunc(raw * quality / 1000) });
  }
  return effects;
}

/** Compatibility for callers resolving one source stat. */
export function resolveActiveQualityGainAs(line: QualityLine, quality: number): {
  from: 'all' | 'physical'; to: 'chaos' | 'cold' | 'fire' | 'lightning'; value: number;
} | undefined {
  const effects = resolveActiveQualityGainAsClauses(line, quality);
  if (effects?.length !== 1) return undefined;
  const { sourceId: _sourceId, ...effect } = effects[0]!;
  return effect;
}

/** Recognize the pinned Ice Nova quality stat independently of target state. */
export function iceNovaChilledQualityValue(line: QualityLine, quality: number): number | undefined {
  const id = 'active_skill_damage_+%_final_vs_chilled_enemies';
  const raw = line.valuesById && typeof line.valuesById === 'object' ? (line.valuesById as Record<string, unknown>)[id] : undefined;
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 || line.sourceIds[0] !== id ||
      line.text !== '{active_skill_damage_+%_final_vs_chilled_enemies}% more Damage with Hits against Enemies that are Chilled' ||
      !Number.isSafeInteger(quality) || quality < 0 || typeof raw !== 'number' || raw < 0 ||
      !Number.isSafeInteger(raw * quality)) return undefined;
  return Math.trunc(raw * quality / 1000);
}

/** Evaluate the recognized stat against a known target state. */
export function resolveIceNovaChilledQuality(line: QualityLine, quality: number, chilled: unknown): number | undefined {
  const value = iceNovaChilledQualityValue(line, quality);
  if (value === undefined) return undefined;
  if (value === 0 || chilled === false) return 0;
  return chilled === true ? value : undefined;
}
