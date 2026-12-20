/** Source timing is in seconds. Skill speed is a separate percentage modifier. */
export function resolveAttackTiming(
  weaponTime: number | undefined,
  additionalAttackTime: number | undefined,
  attackSpeedModifier: number | undefined,
): { baseTime: number; baseSpeedModifier: number } | undefined {
  if (weaponTime === undefined || !Number.isFinite(weaponTime) || weaponTime <= 0 ||
      additionalAttackTime === undefined || !Number.isFinite(additionalAttackTime) ||
      (attackSpeedModifier !== undefined && !Number.isFinite(attackSpeedModifier)) ||
      (attackSpeedModifier ?? 0) <= -100) return undefined;
  const baseTime = weaponTime + additionalAttackTime;
  if (baseTime <= 0) return undefined;
  return { baseTime, baseSpeedModifier: attackSpeedModifier ?? 0 };
}

/** A direct strike with only target-state or utility effects has one modeled hit. */
export function isSingleMeleeStrike(
  types: readonly string[],
  sourceIds: readonly string[],
  singleWeapon: boolean | undefined,
): boolean {
  const strikeFlags = new Set(['Attack', 'Hit', 'Strike', 'Melee', 'Area', 'Physical',
    'Fire', 'Cold', 'Lightning', 'Chaos', 'AttackInPlace', 'Totemable']);
  const utility = new Set(['apply_X_armour_break_on_hit', 'global_knockback',
    'active_skill_attack_speed_+%_final_while_dual_wielding',
    'active_skill_base_area_of_effect_radius']);
  return singleWeapon === true && types.includes('Attack') && types.includes('Hit') &&
    types.includes('Strike') && types.includes('Melee') &&
    (!types.includes('Area') || sourceIds.includes('apply_X_armour_break_on_hit')) &&
    types.every(type => strikeFlags.has(type)) && sourceIds.every(id => utility.has(id));
}


/** Default weapon strikes have no secondary stat effects or added attack time. */
export function isDefaultMeleeStrike(
  gemSourceId: string | undefined,
  types: readonly string[],
  sourceIds: readonly string[],
  singleWeapon: boolean | undefined,
): boolean {
  // The pinned item metadata namespace identifies the game's default attacks.
  return !!gemSourceId?.startsWith('Metadata/Items/Gem/SkillGemPlayerDefault') &&
    singleWeapon === true && sourceIds.every(id => id === 'melee_range_+') &&
    types.includes('Attack') && types.includes('Hit') && types.includes('Strike') &&
    types.includes('Melee') &&
    types.every(type => ['Attack', 'Hit', 'Strike', 'Melee', 'Area', 'AttackInPlace', 'Spear'].includes(type));
}


/** Default bow and crossbow shots have a direct projectile hit. Reload timing
 * remains a separate concern for crossbows. */
export function defaultProjectileAttack(
  gemSourceId: string | undefined,
  types: readonly string[],
  sourceIds: readonly string[],
): 'bow' | 'crossbow' | undefined {
  if (!gemSourceId?.startsWith('Metadata/Items/Gem/SkillGemPlayerDefault') ||
      sourceIds.length !== 0 || !types.includes('Attack') || !types.includes('Hit') ||
      !types.includes('Projectile') || !types.includes('ProjectilesFromUser')) return undefined;
  const allowed = new Set(['Attack', 'Hit', 'RangedAttack', 'Projectile', 'ProjectilesFromUser',
    'MirageArcherCanUse', 'Barrageable', 'UsableWhileMoving', 'Bow', 'CrossbowSkill', 'Totemable']);
  if (!types.every(type => allowed.has(type))) return undefined;
  if (types.includes('Bow') && !types.includes('CrossbowSkill')) return 'bow';
  if (types.includes('CrossbowSkill') && !types.includes('Bow')) return 'crossbow';
  return undefined;
}
