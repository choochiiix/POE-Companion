type Line = { text?: unknown; sourceIds?: unknown; valuesById?: unknown };

/** Non-hit clauses whose effects do not change the selected target's single
 * player hit. Call only for hit metrics and retain all other support clauses.
 * Ancestral Boost grants additional strike targets for non-Slam strikes.
 */
export function isReviewedSupportNonHitClause(
  line: Line, skillTypes: readonly string[],
): boolean {
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      typeof line.sourceIds[0] !== 'string' || !line.valuesById ||
      typeof line.valuesById !== 'object') return false;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (source === 'support_decay_decay_inflicted_+%_final') {
    return line.text === 'Supported Skills inflict 100% more Decay' && value === 100;
  }
  if (source === 'strikes_are_ancestrally_boosted') {
    return line.text === 'Supported Strikes are Ancestrally Boosted' && value === 1 &&
      skillTypes.includes('Strike') && !skillTypes.includes('Slam');
  }
  return false;
}
