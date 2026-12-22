import { armourBreakStats } from './persistent-stats.generated.ts';

type Row = Record<string, unknown>;
export const armourBreakId = 'apply_X_armour_break_on_hit';
const increasedId = 'armour_break_amount_+%';
const moreId = 'armour_breaker_armour_break_amount_+%_final';
const supportId = 'support_increased_armour_break_armour_break_amount_+%_final';

export interface ArmourBreak {
  readonly id: string;
  readonly level: number;
  readonly column: number;
  readonly base: number;
  readonly quality: number;
  readonly qualityId: string;
  readonly coefficient: number;
  readonly increased: number;
  readonly more: number;
  readonly support?: { id: string; more: number };
  readonly unrounded: number;
}

function tuple(line: Row | undefined, id: string) {
  return Array.isArray(line?.sourceIds) && line.sourceIds.length === 1 && line.sourceIds[0] === id;
}

/** Only the three grants with indexed per-level break amounts. A quality
 * change affects the break inflicted after the hit, never its own damage. */
export function breakOnHit(definition: Row, set: Row, row: Row, quality: number): ArmourBreak | undefined {
  const table = armourBreakStats.find(item => item.id === set.id && item.definition === definition.id);
  const level = row.level;
  if (!table || !Array.isArray(definition.types) || !definition.types.includes('Attack') ||
      !definition.types.includes('Hit') || typeof level !== 'number' || !Number.isSafeInteger(level) ||
      !Number.isSafeInteger(quality) || quality < 0 || !Array.isArray(row.statLines) ||
      !Array.isArray(set.qualityLines) || set.qualityLines.length !== 1) return;
  const base = table.values[level - 1];
  const matches = row.statLines.filter(l => Array.isArray(l?.sourceIds) && l.sourceIds.includes(armourBreakId));
  if (base === undefined || matches.length !== 1 || !tuple(matches[0], armourBreakId) ||
      matches[0].text !== 'Hits Break ' + base + ' Armour' ||
      (matches[0].valuesById !== undefined && matches[0].valuesById?.[armourBreakId] !== base)) return;
  const line = set.qualityLines[0];
  const qualityId = table.quality;
  const coefficient = line?.valuesById?.[qualityId];
  if (!tuple(line, qualityId) || !Number.isSafeInteger(coefficient) || coefficient < 0 ||
      !Number.isSafeInteger(coefficient * quality)) return;
  const amount = Math.trunc(coefficient * quality / 1000);
  const increased = qualityId === increasedId ? amount : 0;
  const more = qualityId === moreId ? amount : 0;
  return { id:table.id, level, column:table.column, base, quality, qualityId, coefficient, increased, more,
    unrounded:base * (100 + increased) * (100 + more) / 10000 };
}

export function breakSupport(line: Row | undefined): number | undefined {
  if (!tuple(line, supportId)) return;
  const value = (line?.valuesById as Row | undefined)?.[supportId];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 ||
      line?.text !== 'Supported Skills Break ' + value + '% more Armour') return;
  return value;
}

/** This family is exclusive. The adapter has already validated the support
 * level, enabled state, compatibility and selected player actor. */
export function withBreakSupport(source: ArmourBreak, id: string, more: number): ArmourBreak | undefined {
  if (source.support || !id || !Number.isSafeInteger(more) || more < 0) return;
  const unrounded = source.unrounded * (100 + more) / 100;
  return Number.isFinite(unrounded) ? { ...source, support: { id, more }, unrounded } : undefined;
}
