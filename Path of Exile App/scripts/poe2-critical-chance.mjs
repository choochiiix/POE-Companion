export function statSetCriticalChance(set, primarySet, level, fallback) {
  const value = set.per_level?.[level]?.crit_chance ?? set.static?.crit_chance;
  if (typeof value !== 'number') return fallback;
  // Secondary values are adjustments to the primary base.
  const primary = primarySet?.per_level?.[level]?.crit_chance ?? primarySet?.static?.crit_chance;
  return (value + (set !== primarySet ? (primary ?? (fallback ?? 0) * 100) : 0)) / 100;
}
