/**
 * Rules snapshot aligned to PoE2 1.0.0 Hotfix 9.
 *
 * The game does not publish a machine-readable mechanics specification. These
 * values are independently implemented against public 1.0 references and the
 * pinned PoB Community PoE2 0.26.0 comparison target. Keep this ruleset label
 * separate from the source-data version.
 */
export const poe2Rules = Object.freeze({
  id: 'poe2-1.0.0-hotfix9-subset-v1',
  snapshotId: 'poe2-1.0.0-hotfix9',
  reference: 'Path of Building Community PoE2 v0.26.0',
  baseMaximumResistance: 75,
  hardMaximumResistance: 90,
  minimumResistance: -200,
  physicalArmourFactor: 10,
  physicalReductionCap: 90,
  minimumHitChance: 5,
  maximumHitChance: 100,
  minimumCriticalChance: 0,
  maximumCriticalChance: 100,
});

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** PoE2 armour mitigates physical hit damage based on the size of each hit. */
export function armourReduction(armour: number, physicalHit: number): number {
  if (armour < 0 || physicalHit < 0 || !Number.isFinite(armour) || !Number.isFinite(physicalHit)) {
    throw new RangeError('Armour and hit damage must be finite and non-negative');
  }
  if (armour === 0 || physicalHit === 0) return 0;
  return clamp(
    100 * armour / (armour + poe2Rules.physicalArmourFactor * physicalHit),
    0,
    poe2Rules.physicalReductionCap,
  );
}

/**
 * Base attack hit chance from accuracy and evasion ratings. Distance, enemy
 * level, bonuses to hit chance, and effects such as Cannot Evade are supplied
 * only when an adapter has resolved them explicitly.
 */
export function hitChance(evasion: number, accuracy: number): number {
  if (evasion < 0 || accuracy < 0 || !Number.isFinite(evasion) || !Number.isFinite(accuracy)) {
    throw new RangeError('Accuracy and evasion must be finite and non-negative');
  }
  if (accuracy === 0) return poe2Rules.minimumHitChance;
  const rawChance = 125 * accuracy / (accuracy + 0.3 * evasion);
  return clamp(
    Math.round(rawChance),
    poe2Rules.minimumHitChance,
    poe2Rules.maximumHitChance,
  );
}
