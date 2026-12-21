/** Resource changes after a hit do not change that hit's damage. This does not
 * establish sustained damage or the resource state for a subsequent hit. */
export function isPostHitRageLoss(line: {
  text?: unknown; sourceIds?: unknown; valuesById?: unknown;
}): boolean {
  const source = 'lose_%_of_maximum_rage_on_dealing_critical_strike';
  return Array.isArray(line.sourceIds) && line.sourceIds.length === 1 &&
    line.sourceIds[0] === source && line.text === 'Lose all Rage when you deal a Critical Hit with Supported Skills' &&
    !!line.valuesById && typeof line.valuesById === 'object' &&
    (line.valuesById as Record<string, unknown>)[source] === 100;
}
