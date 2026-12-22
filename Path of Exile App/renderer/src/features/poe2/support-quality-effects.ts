/** Resolve a source-backed additive bonus to the supported active gem's quality.
 * Call only for a compatible, enabled support at its selected level and stat set.
 * The resulting quality must still be interpreted using the active gem's own
 * quality lines. Other support quality mechanics remain unresolved.
 */
export function resolveSupportedGemQualityBonus(line: {
  text?: unknown;
  sourceIds?: unknown;
  valuesById?: unknown;
}): number | undefined {
  const source = 'supported_active_skill_gem_quality_%';
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      line.sourceIds[0] !== source || !line.valuesById || typeof line.valuesById !== 'object' ||
      typeof line.text !== 'string') return undefined;
  const value = (line.valuesById as Record<string, unknown>)[source];
  const match = line.text.match(/^\+(\d+)% to Quality of Supported Skills$/i);
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 &&
    match && Number(match[1]) === value ? value : undefined;
}

/** Resolve a supported active skill level bonus. otherSupportCount is the
 * number of other enabled, compatible supports actually modifying this skill.
 * Undefined means the line or required context could not be verified.
 */
export function resolveConditionalSupportedGemLevelBonus(line: {
  text?: unknown;
  sourceIds?: unknown;
  valuesById?: unknown;
}, otherSupportCount: number | undefined): number | undefined {
  const rules: Record<string, readonly [string, number | undefined]> = {
    'supported_active_skill_gem_level_+': ['+1 to Level of Supported Skill Gems', undefined],
    'supported_active_skill_gem_level_+_if_two_other_supports':
      ['+2 to level of Supported Skills if exactly two other Supports are modifying them', 2],
    'supported_active_skill_gem_level_+_if_no_other_supports':
      ['+3 to level of Supported Skills if no other Supports are modifying them', 0],
    'supported_active_skill_gem_level_+_if_one_other_support':
      ['+2 to level of Supported Skills if exactly one other Support is modifying them', 1],
  };
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      typeof line.sourceIds[0] !== 'string' || !Object.hasOwn(rules, line.sourceIds[0]) ||
      !line.valuesById || typeof line.valuesById !== 'object' || typeof line.text !== 'string') return undefined;
  const source = line.sourceIds[0];
  const [text, requiredCount] = rules[source]!;
  const value = (line.valuesById as Record<string, unknown>)[source];
  const expected = Number(text.match(/^\+(\d+)/)?.[1]);
  if (line.text !== text || value !== expected) return undefined;
  if (requiredCount === undefined) return expected;
  if (otherSupportCount === undefined || !Number.isSafeInteger(otherSupportCount) || otherSupportCount < 0) return undefined;
  return otherSupportCount === requiredCount ? expected : 0;
}

/** Resolve normal gem quality into percentage points of reservation efficiency.
 * RePoE quality values are thousandths per quality point. The reference
 * applies generic ReservationEfficiency alongside the resource-specific stat.
 */
export function resolveQualityReservationEfficiency(line: {
  text?: unknown;
  sourceIds?: unknown;
  valuesById?: unknown;
}, quality: number): number | undefined {
  const source = 'base_reservation_efficiency_+%';
  if (!Number.isSafeInteger(quality) || quality < 0 ||
      !Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      line.sourceIds[0] !== source || !line.valuesById || typeof line.valuesById !== 'object' ||
      typeof line.text !== 'string' ||
      line.text.toLowerCase() !== `{${source}}% increased Reservation Efficiency`.toLowerCase()) return undefined;
  const raw = (line.valuesById as Record<string, unknown>)[source];
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0 ||
      !Number.isSafeInteger(raw * quality)) return undefined;
  return Math.trunc(raw * quality / 1000);
}

/** Ordinary active-gem quality lines with unconditional hit/rate semantics.
 * The caller assigns the returned modifier to the selected skill only.
 */
export function resolveQualityHitEffect(line: {
  text?: unknown;
  sourceIds?: unknown;
  valuesById?: unknown;
}, quality: number): {
  stat: 'damage' | 'physicalDamage' | 'fireDamage' | 'coldDamage' | 'lightningDamage' |
    'chaosDamage' | 'attackSpeed' | 'castSpeed' | 'critChance';
  kind: 'INC' | 'MORE';
  value: number;
} | undefined {
  const rules = {
    'active_skill_damage_+%_final': ['damage', 'MORE', 'Deals {id}% more damage'],
    'active_skill_physical_damage_+%_final': ['physicalDamage', 'MORE', 'Deals {id}% more Physical damage'],
    'active_skill_cold_damage_+%_final': ['coldDamage', 'MORE', '{id}% more Cold Damage'],
    'active_skill_fire_damage_+%_final': ['fireDamage', 'MORE', ['{id}% more Fire Damage', 'Deals {id}% more Fire Damage']],
    'active_skill_lightning_damage_+%_final': ['lightningDamage', 'MORE', '{id}% more Lightning Damage'],
    'active_skill_chaos_damage_+%_final': ['chaosDamage', 'MORE', '{id}% more Chaos Damage'],
    'active_skill_cast_speed_+%_final': ['castSpeed', 'MORE', '{id}% more Cast Speed'],
    'active_skill_attack_speed_+%_final': ['attackSpeed', 'MORE', '{id}% more Attack Speed'],
    'base_cast_speed_+%': ['castSpeed', 'INC', '{id}% increased Cast Speed'],
    'attack_speed_+%': ['attackSpeed', 'INC', '{id}% increased Attack Speed'],
    'active_skill_critical_strike_chance_+%_final': ['critChance', 'MORE', '{id}% more Critical Hit Chance'],
  } as const;
  if (!Number.isSafeInteger(quality) || quality < 0 || !Array.isArray(line.sourceIds) ||
      line.sourceIds.length !== 1 || typeof line.sourceIds[0] !== 'string' ||
      !Object.hasOwn(rules, line.sourceIds[0]) || !line.valuesById ||
      typeof line.valuesById !== 'object' || typeof line.text !== 'string') return undefined;
  const id = line.sourceIds[0] as keyof typeof rules;
  const [stat, kind, template] = rules[id];
  const raw = (line.valuesById as Record<string, unknown>)[id];
  const templates: readonly string[] = typeof template === 'string' ? [template] : template;
  const text = line.text.toLowerCase();
  if (!templates.some(candidate => text === candidate.replace('{id}', `{${id}}`).toLowerCase()) ||
      typeof raw !== 'number' || raw < 0 || !Number.isSafeInteger(raw * quality)) return undefined;
  return { stat, kind, value: Math.trunc(raw * quality / 1000) };
}

/** Resolve the exact supported active-gem level increment in source units. */
export function resolveSupportedGemLevelBonus(line: {
  text?: unknown;
  sourceIds?: unknown;
  valuesById?: unknown;
}): number | undefined {
  const source = 'supported_active_skill_gem_level_+';
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      line.sourceIds[0] !== source || !line.valuesById || typeof line.valuesById !== 'object' ||
      typeof line.text !== 'string') return undefined;
  const value = (line.valuesById as Record<string, unknown>)[source];
  const match = line.text.match(/^\+(\d+) to Level of Supported Skill Gems$/i);
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 &&
    match && Number(match[1]) === value ? value : undefined;
}
