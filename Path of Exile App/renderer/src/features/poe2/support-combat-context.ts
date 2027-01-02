export interface SupportCombatContext {
  usedManaFlaskInPast8Seconds?: boolean;
  consumedPowerCharge?: boolean;
  enemyBlinded?: boolean;
  enemyIgnited?: boolean;
  enemyBleeding?: boolean;
  playerOnLowLife?: boolean;
  enemyOnLowLife?: boolean;
  targetOnFullLife?: boolean;
  targetHasBloodLoss?: boolean;
  targetParried?: boolean;
  targetShocked?: boolean;
  targetWithered?: boolean;
  targetChilled?: boolean;
  targetFrozen?: boolean;
  hasAnyCharge?: boolean;
  secondsSinceLastSupportedCritical?: number;
  comboBeforeUse?: number;
  windDancerStacks?: number;
  bellHitsTaken?: number;
  bellUnboosted?: boolean;
  bellFireAilment?: boolean;
  bellColdAilment?: boolean;
  bellLightningAilment?: boolean;
  hasEnergyShield?: boolean;
  wasHitRecently?: boolean;
  hitEnemyRecently?: boolean;
  startedRechargePast2s?: boolean;
  critRecently?: boolean;
  nearbyEnemies?: number;
  nearbyRareOrUniqueEnemies?: number;
  usePowerCharges?: boolean;
  oneGrenadeHit?: boolean;
  completeStrikeCombo?: boolean;
  bothRollingSlamImpacts?: boolean;
  rollingSlamSecondHeavyStunned?: boolean;
  playerOutsideGrenadeBlast?: boolean;
  boneBlastOneRuneHit?: boolean;
  bothDelayedArrowHits?: boolean;
  sparkSingleHit?: boolean;
  heat?: number;
  targetArmourFullyBroken?: boolean;
  distinctSpellsCastInPast8Seconds?: number;
  secondsSinceDodgeOrTravel?: number;
  distinctCooldownSkillsInPast8Seconds?: number;
  projectileAttackHitPast8s?: boolean;
  projectileAttackHitRecently?: boolean;
  meleeHitPast8s?: boolean;
  meleeHitRecently?: boolean;
  enemyIsolated?: boolean;
  enemyImmobilised?: boolean;
  enemyBurning?: boolean;
  enemyHeavyStunned?: boolean;
  enemyUnique?: boolean;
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
  ['hasEnergyShield', 'Player currently has Energy Shield'],
  ['wasHitRecently', 'Player was Hit Recently'],
  ['hitEnemyRecently', 'Player Hit an enemy Recently'],
  ['startedRechargePast2s', 'Energy Shield Recharge started in the past 2 seconds'],
  ['bellUnboosted', 'Preview one unboosted Bell hit (exclude Ancestral Boost)'],
  ['bellFireAilment', 'Fire ailment on the Bell'],
  ['bellColdAilment', 'Cold ailment on the Bell'],
  ['bellLightningAilment', 'Lightning ailment on the Bell'],
  ['critRecently', 'Player dealt a Critical Hit Recently'],
  ['usePowerCharges', 'Use Power Charges (scenario preference only)'],
  ['enemyBlinded', 'Enemy blinded'],
  ['enemyIgnited', 'Enemy ignited'],
  ['enemyBleeding', 'Enemy bleeding'],
  ['playerOnLowLife', 'Player on Low Life'],
  ['enemyOnLowLife', 'Enemy on Low Life'],
  ['targetOnFullLife', 'Target on Full Life'],
  ['targetHasBloodLoss', 'Target has Blood Loss before each strike'],
  ['targetParried', 'Target is Parried before each strike'],
  ['targetShocked', 'Target is Shocked before each strike'],
  ['targetWithered', 'Target is Withered before each hit'],
  ['targetChilled', 'Target is Chilled before each hit'],
  ['targetFrozen', 'Target is Frozen before each hit'],
  ['hasAnyCharge', 'Player has any Charge'],
  ['bothRollingSlamImpacts', 'Both Rolling Slam impacts hit the target'],
  ['rollingSlamSecondHeavyStunned', 'Target is Heavy Stunned before second Rolling Slam impact'],
  ['completeStrikeCombo', 'Repeat the complete strike combo on the same target'],
  ['oneGrenadeHit', 'Only the initial grenade explosion hits the target per use'],
  ['playerOutsideGrenadeBlast', 'Player is outside the grenade blast area'],
  ['boneBlastOneRuneHit', 'One Bone Blast rune hits the target on each cast'],
  ['bothDelayedArrowHits', 'Both the arrow and its delayed impact hit the same target on each use'],
  ['sparkSingleHit', 'Exactly one Spark projectile from each cast hits the target'],
  ['targetArmourFullyBroken', 'Target Armour fully broken before each hit'],
  ['projectileAttackHitPast8s', 'Projectile Attack Hit in the past 8 seconds'],
  ['projectileAttackHitRecently', 'Projectile Attack Hit Recently'],
  ['meleeHitPast8s', 'Melee Hit in the past 8 seconds'],
  ['meleeHitRecently', 'Melee Hit Recently'],
  ['enemyIsolated', 'Enemy isolated'],
  ['enemyImmobilised', 'Enemy immobilised'],
  ['enemyBurning', 'Enemy burning'],
  ['enemyHeavyStunned', 'Enemy heavy stunned'],
  ['enemyUnique', 'Unique enemy'],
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
  for (const key of ['priorChains', 'priorPierces', 'enemyPoisonStacks', 'stationaryMs', 'distinctCooldownSkillsInPast8Seconds', 'distinctSpellsCastInPast8Seconds', 'secondsSinceDodgeOrTravel', 'secondsSinceLastSupportedCritical', 'comboBeforeUse', 'heat'] as const) {
    const value = row[key];
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) context[key] = value;
  }
  if (typeof row.corpsesConsumedOnUse === 'number' && Number.isSafeInteger(row.corpsesConsumedOnUse) &&
      row.corpsesConsumedOnUse >= 0 && row.corpsesConsumedOnUse <= 10)
    context.corpsesConsumedOnUse = row.corpsesConsumedOnUse;
  if (typeof row.bellHitsTaken === 'number' && Number.isSafeInteger(row.bellHitsTaken) &&
      row.bellHitsTaken >= 0 && row.bellHitsTaken <= 10) context.bellHitsTaken = row.bellHitsTaken;
  const stages = row.windDancerStacks;
  if (typeof stages === 'number' && Number.isInteger(stages) && stages >= 0 && stages <= 3)
    context.windDancerStacks = stages;
  const total = row.nearbyEnemies, rare = row.nearbyRareOrUniqueEnemies;
  if (typeof total === 'number' && Number.isSafeInteger(total) && total >= 0 &&
      (rare === undefined || (typeof rare === 'number' && Number.isSafeInteger(rare) && rare >= 0 && rare <= total))) {
    context.nearbyEnemies = total;
    if (typeof rare === 'number') context.nearbyRareOrUniqueEnemies = rare;
  }
  return context;
}

