import type { Poe2SpiritSupportLine } from './spirit-reservation.ts';
import type { Poe2Modifier } from './model.ts';

// PoB2 ModParser uses CreatesCompanion for companion skill modifiers.
const types: Readonly<Record<string, NonNullable<Poe2Modifier['reservationSkillType']>>> = {
  'reservation_efficiency_+%_of_minion_skills': 'Minion',
  'reservation_efficiency_+%_of_undead_minion_skills': 'CreatesUndeadMinion',
  'reservation_efficiency_+%_of_companion_skills': 'CreatesCompanion',
  'reservation_efficiency_+%_of_herald_skills': 'Herald',
  'reservation_efficiency_+%_of_meta_skills': 'Meta',
};

export function poe2ReservationSkillType(id: string): Poe2Modifier['reservationSkillType'] {
  return Object.hasOwn(types, id) ? types[id] : undefined;
}

/** Resolve explicitly typed scoped efficiency stats. Values are signed
 * percentage points. Conditional per-life and per-idol stats need context.
 */
export function resolvePoe2ScopedSpiritEfficiency(
  lines: readonly Poe2SpiritSupportLine[],
  skillTypes: readonly string[] | undefined,
): { efficiency: number; unresolved: string[] } {
  let efficiency = 0;
  const unresolved: string[] = [];
  for (const line of lines) for (const id of line.sourceIds ?? []) {
    const type = types[id];
    if (!type) continue;
    const value = line.valuesById?.[id];
    if (!skillTypes?.length || value === undefined || !Number.isFinite(value)) {
      unresolved.push('Scoped reservation efficiency is unknown for ' + id + '.');
    } else if (skillTypes.includes(type)) {
      efficiency += value;
    }
  }
  return { efficiency, unresolved };
}
