import type { Poe2SpiritSupportLine } from './spirit-reservation.ts';

/** PoB2 CalcDefence multiplies the rounded per-minion reservation by
 * max(activeSkillCount - MinionFreeSpiritCount, 0). The latter comes from
 * the source stat first_X_minions_have_0_base_spirit_reservation.
 * Call only for a selected MultipleReservation skill with complete stat lines.
 */
export function resolvePoe2ChargeableMinionCount(
  activeCount: number | undefined,
  lines: readonly Poe2SpiritSupportLine[],
): { count: number | null; reason?: string } {
  if (activeCount === undefined || !Number.isSafeInteger(activeCount) || activeCount < 0) {
    return { count: null, reason: 'An explicit nonnegative active minion count is required.' };
  }
  let free = 0;
  const id = 'first_X_minions_have_0_base_spirit_reservation';
  for (const line of lines) {
    for (const sourceId of line.sourceIds ?? []) {
      if (sourceId !== id) continue;
      const value = line.valuesById?.[id];
      if (value === undefined || !Number.isSafeInteger(value) || value < 0) {
        return { count: null, reason: 'The free-minion reservation count is unavailable or invalid.' };
      }
      free += value;
      if (!Number.isSafeInteger(free)) return { count: null, reason: 'The free-minion count is too large.' };
    }
  }
  return { count: Math.max(activeCount - free, 0) };
}
