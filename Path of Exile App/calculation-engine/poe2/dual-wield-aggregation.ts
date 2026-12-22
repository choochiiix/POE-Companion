/** Resolved per-hand values after accuracy and critical expectation.
 * Time is the final attack time in seconds for each hand.
 */
export interface DualWieldHandResult {
  readonly time: number;
  readonly averageDamage: number;
}

export type DualWieldMode = 'alternating' | 'separate-hits';

export function combineDualWieldHands(
  main: DualWieldHandResult,
  off: DualWieldHandResult,
  mode: DualWieldMode,
): { speed: number; averageDamage: number; dps: number } | undefined {
  if ((mode !== 'alternating' && mode !== 'separate-hits') ||
      ![main, off].every(hand => Number.isFinite(hand.time) && hand.time > 0 &&
        Number.isFinite(hand.averageDamage) && hand.averageDamage >= 0)) return undefined;
  const cycleTime = main.time + off.time;
  const speed = 2 / cycleTime;
  const averageDamage = (main.averageDamage + off.averageDamage) / 2;
  const dps = averageDamage * speed * (mode === 'separate-hits' ? 2 : 1);
  if (![speed, averageDamage, dps].every(Number.isFinite)) return undefined;
  return { speed, averageDamage, dps };
}

/** Resolve only the dual-wield mode encoded by the selected skill's source
 * stats. Caller establishes that both equipped weapons are eligible for this
 * attack and that all other delivery mechanics have been resolved.
 */
export function dualWieldModeFromSource(
  sourceIds: readonly string[], bothWeaponsEligible: boolean,
): DualWieldMode | undefined {
  if (!bothWeaponsEligible || sourceIds.some(id =>
    id === 'skill_combines_hits_when_dual_wielding' ||
    id === 'display_hits_X_additional_times_while_dual_wielding' ||
    id === 'display_attack_X_hits_with_both_weapons_while_dual_wielding')) return undefined;
  return sourceIds.some(id => id === 'skill_double_hits_when_dual_wielding' ||
    id === 'active_skill_damage_+%_final_while_dual_wielding')
    ? 'separate-hits' : 'alternating';
}
