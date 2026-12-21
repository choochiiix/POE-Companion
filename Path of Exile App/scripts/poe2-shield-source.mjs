/** Resolve shield attack source stats by their index in the pinned stat set.
 * Per-level stats use the same indexes as static.stats. Null entries retain
 * static values, and incomplete or duplicate pairs remain unavailable.
 */
export function shieldSourceFields(statSet, level) {
  const stats = statSet?.static?.stats;
  if (!Array.isArray(stats)) return {};
  const values = new Map();
  const duplicate = new Set();
  for (const [index, stat] of stats.entries()) {
    if (typeof stat?.id !== 'string') continue;
    if (values.has(stat.id)) duplicate.add(stat.id);
    const value = level?.stats?.[index]?.value ?? stat.value;
    values.set(stat.id, typeof value === 'number' && Number.isFinite(value) ? value : undefined);
  }
  const pair = (minimum, maximum) => {
    if (duplicate.has(minimum) || duplicate.has(maximum)) return undefined;
    const min = values.get(minimum);
    const max = values.get(maximum);
    return min !== undefined && max !== undefined && min >= 0 && max >= min ? { min, max } : undefined;
  };
  const basePhysicalOffHand = pair('off_hand_weapon_minimum_physical_damage', 'off_hand_weapon_maximum_physical_damage');
  const rules = [];
  for (const id of values.keys()) {
    const match = /^off_hand_minimum_added_physical_damage_per_(5|15)_shield_(armour|evasion|armour_and_evasion_rating)$/.exec(id);
    if (!match) continue;
    const maximum = 'off_hand_maximum_added_physical_damage_per_' + match[1] + '_shield_' + match[2];
    const range = pair(id, maximum);
    if (range) rules.push({ ids: [id, maximum], ...range });
  }
  return {
    ...(basePhysicalOffHand ? { basePhysicalOffHand } : {}),
    ...(rules.length === 1 ? { shieldPhysicalPerInterval: rules[0] } : {}),
  };
}
