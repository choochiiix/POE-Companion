type Row = Record<string, unknown>;
const record = (value: unknown): Row | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;

/** Freezing Salvo repeats for seals and added projectiles. At zero seals
 * and with no projectile modifiers, only the initial impact occurs. This
 * scenario describes one use at zero seals, not automatic seal accumulation.
 */
export function reviewedUnsealedSalvo(
  definition: Row, selected: Row, level: Row,
  context: { seals?: number; quality?: number; supportCount?: number; singleWeapon?: boolean },
): boolean {
  const flags = ['Hit','Area','Cold','Projectile','ProjectilesFromUser','Attack','RangedAttack',
    'CannotChain','ProjectileNoCollision','Bow','HasSeals','GroundTargetedProjectile',
    'UsableWhileMoving','MirageArcherCanUse','Barrageable'];
  const expected = ['active_skill_base_area_of_effect_radius',
    'active_skill_base_physical_damage_%_to_convert_to_cold','base_maximum_seals_for_skill',
    'base_modifiers_to_number_of_projectiles_instead_apply_to_repeats','base_skill_seal_gain_interval_ms',
    'active_skill_chill_effect_+%_final','active_skill_hit_damage_freeze_multiplier_+%_final'];
  if (context.singleWeapon !== true || context.seals !== 0 || context.quality !== 0 ||
      context.supportCount !== 0 || definition.id !== 'freezing_salvo' ||
      definition.description !== 'Passively gains Seals over time. Using the skill fires a projectile, and breaks the Seals, Repeating for each of them, and for each additional projectile the skill is given. For each time it Repeats normally, it will also Repeat an additional time targeting a different Ice Fragment in its area of effect if able, Detonating those Ice Fragments immediately. ' ||
      selected.id !== 'FreezingSalvoPlayer' || !Array.isArray(definition.statSets) ||
      definition.statSets.length !== 1 || record(definition.statSets[0])?.id !== selected.id ||
      !Array.isArray(definition.types) || !flags.every(flag => (definition.types as unknown[]).includes(flag)) ||
      (definition.types as unknown[]).some(flag => typeof flag !== 'string' || !flags.includes(flag)) ||
      !Array.isArray(selected.levels) || !Number.isInteger(level.level) ||
      selected.levels.filter(row => record(row)?.level === level.level).length !== 1 ||
      level.additionalAttackTime !== 0 || !Array.isArray(selected.staticLines) || !Array.isArray(level.statLines))
    return false;
  const lines = [...selected.staticLines, ...level.statLines].map(record);
  if (lines.some(line => !Array.isArray(line?.sourceIds))) return false;
  const ids = lines.flatMap(line => line!.sourceIds as unknown[]);
  return ids.length === expected.length && expected.every(id => ids.includes(id));
}
