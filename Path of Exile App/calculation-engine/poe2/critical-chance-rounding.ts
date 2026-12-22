/** PoB2 rounds the pre-confirmation critical roll to permyriad precision.
 * Accuracy confirmation is applied after this rounding.
 */
export function roundCriticalChancePercent(chance: number): number {
  return Math.round(chance * 100) / 100;
}
