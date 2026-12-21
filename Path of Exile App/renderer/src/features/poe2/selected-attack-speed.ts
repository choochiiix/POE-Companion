type Row = Record<string, unknown>;
const record = (value: unknown): Row | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;

const speedId = 'supplementary_stat_container_attack_speed_+%_final';

/** Read the selected stat set's explicit more/less attack speed.
 * Undefined means absent, null means present but ambiguous or malformed.
 * This is an activation-rate factor and does not establish hit multiplicity.
 */
export function selectedSupplementaryAttackSpeed(
  selected: Row, level: Row,
): number | null | undefined {
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  const matches = lines.map(record).filter(line =>
    Array.isArray(line?.sourceIds) && line.sourceIds.includes(speedId));
  if (!matches.length) return undefined;
  if (matches.length !== 1) return null;
  const line = matches[0]!;
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1) return null;
  const value = record(line.valuesById)?.[speedId];
  return typeof value === 'number' && Number.isFinite(value) && value >= -100 ? value : null;
}

/** Combine independent multiplicative speed factors in percentage points. */
export function combineAttackSpeedFactors(base: number, supplementary: number): number | undefined {
  if (![base, supplementary].every(value => Number.isFinite(value) && value >= -100)) return undefined;
  const result = ((1 + base / 100) * (1 + supplementary / 100) - 1) * 100;
  return Number.isFinite(result) ? result : undefined;
}
