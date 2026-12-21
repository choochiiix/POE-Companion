/** A shield attack's skill-local added damage per complete defence interval. */
export type ShieldDamageRule = {
  defence: 'armour' | 'evasion' | 'armourAndEvasion';
  divisor: number;
  perInterval: { min: number; max: number };
};

/** The source has separate minimum and maximum values even when its display
 * translation combines both IDs into a single line.
 */
export function shieldDamageRule(
  ids: readonly string[],
  values: { min: number; max: number },
): ShieldDamageRule | undefined {
  if (ids.length !== 2 || !Number.isFinite(values.min) || !Number.isFinite(values.max) ||
      values.min < 0 || values.max < values.min) return undefined;
  const match = /^off_hand_minimum_added_physical_damage_per_(\d+)_shield_(armour|evasion|armour_and_evasion_rating)$/.exec(ids[0]!);
  if (!match || ids[1] !== ids[0]!.replace('minimum_added', 'maximum_added')) return undefined;
  const divisor = Number(match[1]);
  if (!Number.isSafeInteger(divisor) || divisor <= 0) return undefined;
  return {
    defence: match[2] === 'armour_and_evasion_rating' ? 'armourAndEvasion' : match[2] as 'armour' | 'evasion',
    divisor,
    perInterval: values,
  };
}

/** Resolve against the equipped shield's local displayed defences. The
 * resulting source range is scaled by skill effectiveness with other added
 * damage by the offence calculation.
 */
export function resolveShieldPhysicalDamage(
  base: { min: number; max: number },
  rule: ShieldDamageRule,
  shield: { armour?: number; evasion?: number },
): { min: number; max: number } | undefined {
  const armour = rule.defence === 'evasion' ? 0 : shield.armour;
  const evasion = rule.defence === 'armour' ? 0 : shield.evasion;
  if (armour === undefined || evasion === undefined ||
      ![armour, evasion, base.min, base.max, rule.perInterval.min, rule.perInterval.max].every(
        value => Number.isFinite(value) && value >= 0,
      ) || base.max < base.min || rule.perInterval.max < rule.perInterval.min ||
      !Number.isSafeInteger(rule.divisor) || rule.divisor <= 0) return undefined;
  const intervals = Math.floor((armour + evasion) / rule.divisor + 0.0001);
  return { min: base.min + intervals * rule.perInterval.min, max: base.max + intervals * rule.perInterval.max };
}
