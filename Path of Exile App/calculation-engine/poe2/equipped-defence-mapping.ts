import type { Poe2Pool } from './model.ts';

export interface EquippedDefenceIncrease {
  readonly itemClass: 'Shield' | 'Focus';
  readonly pools: readonly ('armour' | 'evasion' | 'energyShield')[];
  /** Percentage points, including signed values from a rolled source. */
  readonly value: number;
}

/** These increases apply to the matching item's locally resolved defences only. */
export function equippedDefenceIncrease(id: string, value: number): EquippedDefenceIncrease | undefined {
  if (!Number.isFinite(value)) return undefined;
  if (id === 'shield_armour_evasion_energy_shield_+%') {
    return { itemClass: 'Shield', pools: ['armour', 'evasion', 'energyShield'], value };
  }
  if (id === 'energy_shield_from_focus_+%') {
    return { itemClass: 'Focus', pools: ['energyShield'], value };
  }
  return undefined;
}

/** Return the slot-specific INC contribution, before global modifiers and rounding. */
export function equippedDefenceIncreases(
  increases: readonly EquippedDefenceIncrease[],
  itemClass: string,
): Partial<Record<Poe2Pool, number>> {
  const result: Partial<Record<Poe2Pool, number>> = {};
  for (const increase of increases) {
    if (increase.itemClass !== itemClass) continue;
    for (const pool of increase.pools) result[pool] = (result[pool] ?? 0) + increase.value;
  }
  return result;
}
