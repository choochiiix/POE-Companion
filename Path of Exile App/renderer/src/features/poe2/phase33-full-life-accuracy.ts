type Line = { text?: unknown; sourceIds?: unknown; valuesById?: unknown };

/** Resolve the accuracy-check bypass on Heightened Accuracy II for one player
 * attack hit. Its independent Accuracy multiplier remains in the ordinary
 * support resolver. Unknown target life state stays unresolved.
 */
export function resolveFullLifeSupportAlwaysHit(
  line: Line, types: readonly string[], targetOnFullLife: boolean | undefined,
): boolean | undefined {
  const source = 'cannot_miss_against_full_life_enemies';
  if (!types.includes('Attack') || !types.includes('Hit') ||
      types.some(type => ['Minion', 'Totem', 'Proxy', 'DamageOverTime'].includes(type)) ||
      typeof targetOnFullLife !== 'boolean' ||
      !Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 || line.sourceIds[0] !== source ||
      line.text !== 'Supported Skills Always Hit Enemies on full Life' ||
      !line.valuesById || typeof line.valuesById !== 'object' ||
      (line.valuesById as Record<string, unknown>)[source] !== 1) return undefined;
  return targetOnFullLife;
}
