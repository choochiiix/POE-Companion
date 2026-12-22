import { directChainingSpell } from './spell-delivery-profile.ts';
type Row = Record<string, unknown>;
const record = (v: unknown): Row | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) ? v as Row : undefined;

/** The initial tendril hits one isolated target. The source beam count is a
 * target limit, and chains require another target. Quality adds targets only.
 * Corrupted Blood remains a separate damage-over-time effect.
 */
export function reviewedIsolatedExsanguinate(
  definition: Row, selected: Row, level: Row, noOtherTargets: unknown,
): boolean {
  if (noOtherTargets !== true || selected.id !== 'ExsanguinatePlayer' ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 1 ||
      record(definition.statSets[0])?.id !== selected.id || !Array.isArray(selected.levels)) return false;
  const rows = selected.levels.map(record).filter(row => row?.level === level.level);
  if (!Number.isInteger(level.level) || rows.length !== 1) return false;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(rows[0]?.statLines) ? rows[0].statLines : [])];
  if (lines.some(line => !Array.isArray(record(line)?.sourceIds))) return false;
  const ids = lines.flatMap(line => record(line)!.sourceIds as unknown[]);
  if (!ids.every((id): id is string => typeof id === 'string') ||
      !Array.isArray(definition.types) || !definition.types.every(t => typeof t === 'string') ||
      !directChainingSpell(definition, definition.types as string[], ids)) return false;
  const expected = ['active_skill_damage_+%_final_per_time_chained','blood_tendrils_beam_count',
    'quality_display_exsanguinate_beam_targets_is_gem','inflict_%_of_damage_as_corrupted_blood_on_hit',
    'number_of_chains','spell_minimum_base_physical_damage','spell_maximum_base_physical_damage'];
  if (ids.length !== expected.length || !expected.every(id => ids.includes(id))) return false;
  const quality = Array.isArray(selected.qualityLines) ? selected.qualityLines : [];
  return quality.length === 1 && Array.isArray(record(quality[0])?.sourceIds) &&
    (record(quality[0])!.sourceIds as unknown[]).length === 1 &&
    (record(quality[0])!.sourceIds as unknown[])[0] === 'blood_tendrils_beam_count';
}
