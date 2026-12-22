type Row = Record<string, unknown>;
const record = (value: unknown): Row | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;

/** Explicit landed projectile count for two attacks that can hit one target
 * multiple times. Restrict to ordinary single-weapon, unmodified projectiles:
 * quality, supports, stealth and darkness require their own count rules.
 */
export function reviewedMultiHitProjectiles(
  definition: Row, selected: Row, level: Row,
  context: { singleWeapon?: boolean; projectileHits?: number; quality?: number;
    supportCount?: number; fromStealth?: boolean; darknessSpent?: number },
): number | undefined {
  if (context.singleWeapon !== true || context.quality !== 0 || context.supportCount !== 0 ||
      !Array.isArray(definition.statSets) || !Array.isArray(selected.levels) ||
      !Number.isInteger(level.level)) return undefined;
  const matching = selected.levels.map(record).filter(row => row?.level === level.level);
  if (matching.length !== 1 || !definition.statSets.some(set => record(set)?.id === selected.id))
    return undefined;
  const knives = definition.id === 'ethereal_knives' && selected.id === 'EtherealKnivesPlayer';
  const blades = definition.id === 'whirling_blades' && selected.id === 'WhirlingBladesPlayer';
  if (!knives && !blades) return undefined;
  if (knives && (context.fromStealth !== false ||
      definition.description !== 'Flip backwards and throw a fan of daggers, multiple of which can Hit the same target, damaging and Impaling them. Using this Skill from Stealth does not break Stealth or backflip, and throws spectral knives in a tighter spread. The spectral knives do not Hit targets or deal damage, but inflict powerful Spectral Impales.'))
    return undefined;
  if (blades && (context.darknessSpent !== 0 ||
      definition.description !== 'Spin forward and throw a volley of knives in a spiral around you, Impaling targets Hit. Multiple knives can hit the same target. When Ambushing, throws additional knives based on the amount of Darkness expended.'))
    return undefined;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(matching[0]?.statLines) ? matching[0].statLines : [])] as Row[];
  const allowed = new Set(['active_skill_impale_magnitude_+%_final',
    'active_skill_projectile_count_+%_final_while_dual_wielding', 'inflict_impale_X_times_on_hit',
    'base_number_of_projectiles', ...(blades ? ['num_additional_projectiles_per_darkness_consumed'] : [])]);
  if (!lines.every(line => Array.isArray(line.sourceIds) && line.sourceIds.length > 0 &&
      line.sourceIds.every(id => typeof id === 'string' && allowed.has(id)))) return undefined;
  const counts = lines.filter(line => Array.isArray(line.sourceIds) &&
    line.sourceIds.length === 1 && line.sourceIds[0] === 'base_number_of_projectiles');
  if (counts.length !== 1) return undefined;
  const count = counts[0]!;
  const numeric = record(count.valuesById)?.base_number_of_projectiles;
  const textCount = typeof count.text === 'string' ? /^Fires (\d+) Projectiles$/.exec(count.text) : null;
  const base = typeof numeric === 'number' ? numeric : textCount ? Number(textCount[1]) : NaN;
  const hits = context.projectileHits;
  return Number.isSafeInteger(base) && base > 0 && typeof hits === 'number' &&
    Number.isSafeInteger(hits) && hits >= 1 && hits <= base ? hits : undefined;
}
