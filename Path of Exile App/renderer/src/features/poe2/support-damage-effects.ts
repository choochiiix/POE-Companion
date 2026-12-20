import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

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
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return undefined;
  const match = line.text.match(/^Supported Skills deal (\d+(?:\.\d+)?)% (more|less) (Area|Melee Physical) Damage$/);
  if (!match || Number(match[1]) !== value) return undefined;
  const area = match[3] === 'Area';
  if (area ? sourceId !== 'support_area_concentrate_area_damage_+%_final'
    : sourceId !== 'support_melee_physical_damage_+%_final') return undefined;
  // Travel strikes do not receive the melee damage modifier in the pinned
  // reference. Area and melee flags are evaluated independently of link legality.
  if (area ? !types.includes('Area') : !types.includes('Melee') || types.includes('Travel')) return [];
  return [{ id, stat: area ? 'damage' : 'physicalDamage', kind: 'MORE',
    value: match[2] === 'less' ? -value : value }];
}
