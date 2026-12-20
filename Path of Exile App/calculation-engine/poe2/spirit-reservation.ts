import type { Poe2ReservationGroupInput } from './model.ts';

type ReservationWithConversion = Omit<Poe2ReservationGroupInput, 'supports'> & {
  readonly supports?: readonly (NonNullable<Poe2ReservationGroupInput['supports']>[number] & {
    /** Percentage points of maximum life per base Spirit, after source-unit conversion. */
    readonly lifePercentPerSpirit?: number;
  })[];
};

/** CalcDefence converts base flat Spirit (including ExtraSpirit) before applying
 * the reservation multiplier to the resulting life percentage.
 * Life percentages from all groups are summed before rounding the life pool.
 */
export function resolvePoe2ReservationCosts(group: ReservationWithConversion): {
  cost: number | null; lifePercent: number | null; reason?: string;
} {
  if (!group.persistent || !group.enabled) return { cost: 0, lifePercent: 0 };
  const unresolved = [...(group.unresolved ?? []), ...(group.supports ?? []).flatMap(support => support.unresolved ?? [])];
  if (group.baseSpirit === undefined) unresolved.push('The exact selected skill level has no Spirit reservation value.');
  if (unresolved.length) return { cost: null, lifePercent: null, reason: [...new Set(unresolved)].join(' ') };
  const flat = (group.baseSpirit ?? 0) + (group.supports ?? []).reduce((sum, support) => sum + (support.addedSpirit ?? 0), 0);
  const multiplier = Math.floor((group.supports ?? []).reduce((product, support) => product * (support.multiplier ?? 1), 1) * 10000) / 10000;
  const conversion = (group.supports ?? []).reduce((sum, support) => sum + (support.lifePercentPerSpirit ?? 0), 0);
  const cost = conversion > 0 ? 0 : Math.max(0, Math.floor(flat * multiplier + 0.5));
  const lifePercent = conversion > 0 ? Math.max(0, Math.floor(flat * conversion * multiplier * 100 + 0.5) / 100) : 0;
  if (!Number.isFinite(cost) || !Number.isFinite(lifePercent)) throw new RangeError(`Spirit reservation overflow in ${group.sourceId}`);
  return { cost, lifePercent };
}

/** Flat Spirit reservation follows CalcDefence.lua doActorLifeManaSpiritReservation.
 * ReservationMultiplier is a separate modifier from the ordinary skill cost multiplier.
 */
export function resolvePoe2SpiritCost(group: Poe2ReservationGroupInput): { cost: number | null; reason?: string } {
  const result = resolvePoe2ReservationCosts(group);
  if (result.lifePercent) return { cost: null, reason: 'Life reservation must also be evaluated.' };
  return result.reason ? { cost: result.cost, reason: result.reason } : { cost: result.cost };
}

export interface Poe2SpiritSupportLine {
  readonly sourceIds?: readonly string[];
  readonly valuesById?: Readonly<Record<string, number>>;
}

/** Resolve only explicitly typed Spirit modifiers. Ordinary skill cost multipliers
 * affect costs, while reservation uses the separate ReservationMultiplier.
 */
export function resolvePoe2SpiritSupportLines(lines: readonly Poe2SpiritSupportLine[]): {
  addedSpirit?: number; multiplier?: number; unresolved?: string[]; lifePercentPerSpirit?: number;
} {
  let lifePercentPerSpirit: number | undefined;
  const unresolved: string[] = [];
  for (const line of lines) {
    for (const id of line.sourceIds ?? []) {
      const value = line.valuesById?.[id];
      if (value === undefined || !Number.isFinite(value)) continue;
      if (id === 'skill_reserves_X_life_permyriad_per_spirit_instead_of_spirit') {
        lifePercentPerSpirit = (lifePercentPerSpirit ?? 0) + value / 100;
      }
    }
  }
  return { ...(lifePercentPerSpirit !== undefined ? { lifePercentPerSpirit } : {}),
    ...(unresolved.length ? { unresolved } : {}) };
}
