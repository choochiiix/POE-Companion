import type { Poe2ReservationGroupInput } from './model.ts';

/** ReserveInAllSets skills remain reserved when their originating weapon set
 * is inactive. Call once per saved group, using its selected definition types.
 */
export function isPoe2ReservationInWeaponSet(
  groupWeaponSet: number,
  activeWeaponSet: number,
  skillTypes: readonly unknown[] = [],
): boolean {
  return groupWeaponSet === activeWeaponSet || skillTypes.includes('ReserveInAllSets');
}

type ReservationWithConversion = Omit<Poe2ReservationGroupInput, 'supports'> & {
  /** Product of applicable reservation-efficiency more/less factors. */
  readonly reservationEfficiencyMore?: number;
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
  const conversion = (group.supports ?? []).reduce((sum, support) => sum + (support.lifePercentPerSpirit ?? 0), 0);
  // PoB converts Spirit to Life before applying the resource-specific
  // efficiency. Generic ReservationEfficiency still applies to Life.
  const efficiency = (group.reservationEfficiency ?? 0) +
    (conversion > 0 ? 0 : (group.spiritReservationEfficiency ?? 0) +
      (group.supports ?? []).reduce((sum, support) => sum + (support.spiritReservationEfficiency ?? 0), 0)) +
    (group.supports ?? []).reduce((sum, support) => sum + (support.reservationEfficiency ?? 0), 0);
  const efficiencyMore = group.reservationEfficiencyMore ?? 1;
  if (!Number.isFinite(efficiency) || efficiency <= -100 || !Number.isFinite(efficiencyMore) || efficiencyMore <= 0) {
    return { cost: null, lifePercent: null, reason: 'Reservation efficiency is invalid.' };
  }
  const multiplier = Math.floor((group.supports ?? []).reduce((product, support) => product * (support.multiplier ?? 1), 1) * 10000) / 10000;
  const effectiveMultiplier = multiplier / (1 + efficiency / 100) / efficiencyMore;
  const convertsToLife = conversion > 0;
  if (group.chargeableMinionCount !== undefined &&
      (!Number.isSafeInteger(group.chargeableMinionCount) || group.chargeableMinionCount < 0)) {
    return { cost: null, lifePercent: null, reason: 'The chargeable minion count is invalid.' };
  }
  // CalcDefence multiplies reservedFlat for MultipleReservation after rounding.
  // Its life percentage path does not apply this count.
  if (group.chargeableMinionCount !== undefined && convertsToLife) {
    return { cost: null, lifePercent: null, reason: 'Multiple minion reservation converted to Life is not verified.' };
  }
  const cost = convertsToLife ? 0 : Math.max(0, Math.floor(flat * effectiveMultiplier + 0.5)) * (group.chargeableMinionCount ?? 1);
  const lifePercent = convertsToLife ? Math.max(0, Math.floor(flat * conversion * effectiveMultiplier * 100 + 0.5) / 100) : 0;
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
  reservationEfficiency?: number;
  spiritReservationEfficiency?: number;
} {
  let lifePercentPerSpirit: number | undefined;
  let reservationEfficiency: number | undefined;
  let spiritReservationEfficiency: number | undefined;
  const unresolved: string[] = [];
  for (const line of lines) {
    for (const id of line.sourceIds ?? []) {
      const value = line.valuesById?.[id];
      if (id === 'base_reservation_efficiency_+%' || id === 'base_spirit_reservation_efficiency_+%') {
        if (value === undefined || !Number.isFinite(value)) {
          unresolved.push('Reservation efficiency value is unavailable or invalid.');
        } else {
          if (id === 'base_spirit_reservation_efficiency_+%') {
            spiritReservationEfficiency = (spiritReservationEfficiency ?? 0) + value;
          } else {
            reservationEfficiency = (reservationEfficiency ?? 0) + value;
          }
        }
      }
      if (id === 'skill_reserves_X_life_permyriad_per_spirit_instead_of_spirit') {
        if (value === undefined || !Number.isFinite(value) || value < 0) {
          unresolved.push('Spirit-to-Life reservation conversion value is unavailable or invalid.');
          continue;
        }
        lifePercentPerSpirit = (lifePercentPerSpirit ?? 0) + value / 100;
      }
    }
  }
  return { ...(lifePercentPerSpirit !== undefined ? { lifePercentPerSpirit } : {}),
    ...(spiritReservationEfficiency !== undefined ? { spiritReservationEfficiency } : {}),
    ...(reservationEfficiency !== undefined ? { reservationEfficiency } : {}),
    ...(unresolved.length ? { unresolved } : {}) };
}
