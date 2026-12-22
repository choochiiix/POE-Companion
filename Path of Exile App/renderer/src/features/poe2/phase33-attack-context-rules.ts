/** Spear Throw's uncharged projectile has no explosion. A Frenzy Charge
 * selects a separate explosion stat set; its overlap is not modeled here.
 * The default weapon skill has no added attack time.
 */
export function reviewedUnchargedSpearThrow(
  gemId: unknown,
  definition: Record<string, unknown>,
  selected: Record<string, unknown>,
  level: Record<string, unknown>,
  singleWeapon: boolean | undefined,
  frenzyCharges: number | undefined,
): { additionalAttackTime: 0 } | undefined {
  const flags = ['Attack','Hit','Projectile','ProjectilesFromUser','ProjectileSpeed','RangedAttack',
    'UsableWhileMoving','Barrageable','Spear','UsableWhileMounted','ConsumesCharges',
    'SkillConsumesFrenzyChargesOnUse','Area'];
  if (gemId !== 'Metadata/Items/Gem/SkillGemPlayerDefaultSpearThrow' ||
      definition.id !== 'player_ranged_spear' || selected.id !== 'SpearThrowPlayer' ||
      singleWeapon !== true || frenzyCharges !== 0 || definition.castTimeMs !== 1000 ||
      definition.description !== 'Hurl your Spear with force. Consumes a Frenzy Charge if you have one to cause the Spear to explode at the end of its flight.' ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 2 ||
      !['SpearThrowPlayer','SpearThrowFrenzyChargePlayer'].every(id =>
        (definition.statSets as { id?: unknown }[]).filter(set => set?.id === id).length === 1) ||
      !Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(flag => (definition.types as unknown[]).includes(flag)) ||
      !Array.isArray(selected.staticLines) || selected.staticLines.length !== 0 ||
      !Array.isArray(level.statLines) || level.statLines.length !== 0 ||
      level.attackSpeedModifier !== -30 || level.additionalAttackTime !== undefined) return undefined;
  return { additionalAttackTime: 0 };
}

/** Without Power Charges Flicker Strike performs its initial strike only.
 * The repeat speed modifier applies to charge-funded additional strikes.
 */
export function reviewedUnchargedFlickerStrike(
  definition: Record<string, unknown>,
  selected: Record<string, unknown>,
  level: Record<string, unknown>,
  singleWeapon: boolean | undefined,
  powerCharges: number | undefined,
): boolean {
  const flags = ['Attack','Hit','Melee','Strike','Area','ConsumesCharges','SkillConsumesPowerChargesOnUse'];
  const expected = ['flicker_strike_additional_flickers_from_power_charges',
    'flicker_strike_repeat_attack_speed_+%_final'];
  if (singleWeapon !== true || powerCharges !== 0 || definition.id !== 'flicker_strike' ||
      definition.description !== 'Teleport to an enemy and Strike them. Consumes Power Charges to perform additional teleporting Strikes on nearby enemies.' ||
      selected.id !== 'FlickerStrikePlayer' || !Array.isArray(definition.statSets) ||
      definition.statSets.length !== 1 || definition.statSets[0]?.id !== selected.id ||
      !Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(flag => (definition.types as unknown[]).includes(flag)) ||
      !Array.isArray(selected.staticLines) || !Array.isArray(level.statLines) ||
      level.statLines.length !== 0 || level.additionalAttackTime !== 0 ||
      level.attackSpeedModifier !== -50) return false;
  const lines = selected.staticLines as { sourceIds?: unknown }[];
  return lines.length === 2 &&
    lines.some(line => Array.isArray(line?.sourceIds) && line.sourceIds.length === 1 &&
      line.sourceIds[0] === 'cannot_gain_power_charges_during_skill') &&
    lines.some(line => Array.isArray(line?.sourceIds) && line.sourceIds.length === 2 &&
      expected.every(id => (line.sourceIds as unknown[]).includes(id)));
}

/** The uncharged spear bursts into bolts aimed at other enemies. The
 * secondary projectile set is not an additional hit on the initial target.
 */
export function reviewedUnchargedLightningSpear(
  definition: Record<string, unknown>,
  selected: Record<string, unknown>,
  level: Record<string, unknown>,
  singleWeapon: boolean | undefined,
  frenzyCharges: number | undefined,
): boolean {
  const flags = ['Attack','Hit','RangedAttack','Projectile','ProjectileSpeed','ProjectilesFromUser',
    'Lightning','Area','UsableWhileMoving','Barrageable','Spear','UsableWhileMounted',
    'ConsumesCharges','SkillConsumesFrenzyChargesOnUse','MirageArcherCanUse'];
  const expected = ['active_skill_base_physical_damage_%_to_convert_to_lightning',
    'active_skill_shock_chance_+%_final','lightning_burst_display',
    'lightning_spear_additional_number_to_split_when_charged','projectiles_can_split_from_terrain',
    'projectiles_cannot_fork'];
  if (singleWeapon !== true || frenzyCharges !== 0 || definition.id !== 'lightning_spear' ||
      definition.description !== 'Throw a single copy of your spear. When it hits an enemy it bursts, firing secondary lightning bolt Projectiles at multiple other enemies within a large area around it. Consumes a Frenzy Charge if possible to cause the main spear to split into multiple copies on impact, each of which then bursts.' ||
      selected.id !== 'LightningSpearPlayer' || !Array.isArray(definition.statSets) ||
      definition.statSets.length !== 2 ||
      !['LightningSpearPlayer','LightningSpearSecondaryProjectilePlayer'].every(id =>
        (definition.statSets as { id?: unknown }[]).filter(set => set?.id === id).length === 1) ||
      !Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(flag => (definition.types as unknown[]).includes(flag)) ||
      !Array.isArray(selected.staticLines) || !Array.isArray(level.statLines) ||
      level.statLines.length !== 0 || level.additionalAttackTime !== 0 ||
      level.attackSpeedModifier !== -40) return false;
  const lines = selected.staticLines as { sourceIds?: unknown }[];
  return lines.length === expected.length && expected.every(id =>
    lines.some(line => Array.isArray(line?.sourceIds) && line.sourceIds.length === 1 &&
      line.sourceIds[0] === id));
}

/** Without a Frenzy Charge Glacial Lance leaves chilling fragments that
 * do not explode. The charged shrapnel is a separate stat set.
 */
export function reviewedUnchargedGlacialLance(
  definition: Record<string, unknown>,
  selected: Record<string, unknown>,
  level: Record<string, unknown>,
  singleWeapon: boolean | undefined,
  frenzyCharges: number | undefined,
): boolean {
  const flags = ['Attack','Hit','RangedAttack','Area','Cold','Projectile','Spear','ProjectileSpeed',
    'ProjectilesFromUser','UsableWhileMoving','Barrageable','UsableWhileMounted','Duration',
    'ConsumesCharges','SkillConsumesFrenzyChargesOnUse','ProjectilesNumberModifiersNotApplied','MirageArcherCanUse'];
  const expected = ['active_skill_base_area_of_effect_radius',
    'quality_display_active_skill_base_area_of_effect_radius_is_gem',
    'active_skill_base_physical_damage_%_to_convert_to_cold','always_pierce',
    'base_secondary_skill_effect_duration','base_skill_effect_duration','number_of_projectiles_cannot_be_modified',
    'projectiles_cannot_fork','projectiles_cannot_split','active_skill_chill_effect_+%_final',
    'active_skill_hit_damage_freeze_multiplier_+%_final'];
  if (singleWeapon !== true || frenzyCharges !== 0 || definition.id !== 'glacial_lance' ||
      definition.description !== 'Throw a single Piercing lance that leaves icy fragments in its wake. The fragments Chill nearby enemies. Consumes a Frenzy Charge if possible to cause the glacial fragments created by the first Projectile to explode outwards after a short duration, peppering enemies with shrapnel.' ||
      selected.id !== 'GlacialLancePlayer' || !Array.isArray(definition.statSets) ||
      definition.statSets.length !== 2 ||
      !['GlacialLancePlayer','GlacialLanceWallsPlayer'].every(id =>
        (definition.statSets as { id?: unknown }[]).filter(set => set?.id === id).length === 1) ||
      !Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(flag => (definition.types as unknown[]).includes(flag)) ||
      !Array.isArray(selected.staticLines) || !Array.isArray(level.statLines) ||
      level.additionalAttackTime !== 0 || level.attackSpeedModifier !== -40) return false;
  const lines = [...selected.staticLines, ...level.statLines] as { sourceIds?: unknown }[];
  const ids = lines.flatMap(line => Array.isArray(line?.sourceIds) ? line.sourceIds : []);
  return ids.length === expected.length && expected.every(id => ids.includes(id));
}

/** No power charges means no secondary projectiles from this cone slam. */
export function reviewedUnchargedFallingThunder(
  definition: Record<string, unknown>, selected: Record<string, unknown>, level: Record<string, unknown>,
  singleWeapon: boolean | undefined, powerCharges: number | undefined,
): boolean {
  const flags = ['Attack','Hit','Melee','Area','Slam','Projectile','RangedAttack','ProjectilesNotFromUser',
    'Lightning','ConsumesCharges','SkillConsumesPowerChargesOnUse','AttackInPlace'];
  if (singleWeapon !== true || powerCharges !== 0 || definition.id !== 'falling_thunder' ||
      selected.id !== 'FallingThunderPlayer' ||
      definition.description !== 'Suffuse your Quarterstaff with electrical energy, then Slam the ground to deal damage in a large cone in front of you. Consumes your Power Charges to fire Lightning Projectiles forwards from the impact.' ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 2 ||
      !['FallingThunderPlayer','FallingThunderProjectilePlayer'].every(id =>
        definition.statSets && (definition.statSets as {id?: unknown}[]).some(set => set.id === id)) ||
      !Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(flag => (definition.types as unknown[]).includes(flag)) ||
      !Array.isArray(selected.staticLines) || selected.staticLines.length !== 2 ||
      !Array.isArray(level.statLines) || level.statLines.length !== 0) return false;
  const ids = selected.staticLines.flatMap(line => Array.isArray(line?.sourceIds) ? line.sourceIds : []);
  return ids.length === 2 && ids.includes('active_skill_base_area_of_effect_radius') &&
    ids.includes('active_skill_base_physical_damage_%_to_convert_to_lightning');
}
