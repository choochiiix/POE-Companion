/** Resolve an additive projectile count for a compatible linked support.
 * This count describes delivery and does not establish repeated hits.
 */
export function resolveAdditionalProjectiles(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  types: readonly string[],
): number | undefined {
  const source = 'number_of_additional_projectiles';
  if ((!types.includes('Projectile') && !types.includes('ProjectileNumber')) ||
      types.includes('ProjectilesNumberModifiersNotApplied') ||
      !Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 || line.sourceIds[0] !== source ||
      !line.valuesById || typeof line.valuesById !== 'object' || typeof line.text !== 'string') return undefined;
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 ||
      line.text !== `Supported Skills fire ${value} additional Projectiles`) return undefined;
  return value;
}
