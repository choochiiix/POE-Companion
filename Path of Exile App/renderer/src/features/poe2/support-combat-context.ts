export interface SupportCombatContext {
  usedManaFlaskInPast8Seconds?: boolean;
  consumedPowerCharge?: boolean;
  enemyBlinded?: boolean;
  enemyIgnited?: boolean;
  enemyBleeding?: boolean;
  playerOnLowLife?: boolean;
  enemyOnLowLife?: boolean;
  projectileAttackHitPast8s?: boolean;
  projectileAttackHitRecently?: boolean;
  meleeHitPast8s?: boolean;
  meleeHitRecently?: boolean;
  enemyIsolated?: boolean;
  enemyImmobilised?: boolean;
  enemyWithinTwoMetres?: boolean;
  empowered?: boolean;
  atMaximumRage?: boolean;
  rage?: number;
  manaPercent?: number;
  stunBuildup?: number;
  elementalAilmentCount?: number;
  priorChains?: number;
  priorPierces?: number;
  projectileForked?: boolean;
  enemyPoisonStacks?: number;
  stationaryMs?: number;
  corpsesConsumedOnUse?: number;
}

/** Explicit conditions for one evaluation scenario. */
export interface Phase33EvaluationContext {
  enemyDistanceMeters?: number;
  targetInCullingRange?: boolean;
  noOtherTargets?: boolean;
  supportCombat?: SupportCombatContext;
}

export const supportContextConditions = [
  ['usedManaFlaskInPast8Seconds', 'Mana Flask used in the past 8 seconds'],
  ['consumedPowerCharge', 'Power Charge consumed on this use'],
  ['enemyBlinded', 'Enemy blinded'],
  ['enemyIgnited', 'Enemy ignited'],
  ['enemyBleeding', 'Enemy bleeding'],
  ['playerOnLowLife', 'Player on Low Life'],
  ['enemyOnLowLife', 'Enemy on Low Life'],
  ['projectileAttackHitPast8s', 'Projectile Attack Hit in the past 8 seconds'],
  ['projectileAttackHitRecently', 'Projectile Attack Hit Recently'],
  ['meleeHitPast8s', 'Melee Hit in the past 8 seconds'],
  ['meleeHitRecently', 'Melee Hit Recently'],
  ['enemyIsolated', 'Enemy isolated'],
  ['enemyImmobilised', 'Enemy immobilised'],
  ['enemyWithinTwoMetres', 'Enemy within two metres'],
  ['projectileForked', 'Projectile has forked'],
  ['empowered', 'Skill empowered'],
  ['atMaximumRage', 'At maximum Rage'],
] as const;

/** Missing or invalid values remain unknown. No combat state is inferred. */
export function normalizeSupportCombatContext(value: unknown): SupportCombatContext {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const row = value as Record<string, unknown>;
  const context: SupportCombatContext = {};
  for (const [key] of supportContextConditions) {
    if (typeof row[key] === 'boolean') context[key] = row[key];
  }
  if (typeof row.rage === 'number' && Number.isSafeInteger(row.rage) && row.rage >= 0) {
    context.rage = row.rage;
  }
  if (typeof row.manaPercent === 'number' && Number.isFinite(row.manaPercent) && row.manaPercent >= 0 && row.manaPercent <= 100)
    context.manaPercent = row.manaPercent;
  if (typeof row.stunBuildup === 'number' && Number.isFinite(row.stunBuildup) && row.stunBuildup >= 0)
    context.stunBuildup = row.stunBuildup;
  if (typeof row.elementalAilmentCount === 'number' && Number.isSafeInteger(row.elementalAilmentCount) && row.elementalAilmentCount >= 0)
    context.elementalAilmentCount = row.elementalAilmentCount;
  for (const key of ['priorChains', 'priorPierces', 'enemyPoisonStacks', 'stationaryMs'] as const) {
    const value = row[key];
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) context[key] = value;
  }
  if (typeof row.corpsesConsumedOnUse === 'number' && Number.isSafeInteger(row.corpsesConsumedOnUse) &&
      row.corpsesConsumedOnUse >= 0 && row.corpsesConsumedOnUse <= 10)
    context.corpsesConsumedOnUse = row.corpsesConsumedOnUse;
  return context;
}

