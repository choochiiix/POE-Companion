import { effectivePoe2CooldownSeconds } from '../../../../calculation-engine/poe2/cooldown.ts';
type Row = Record<string, unknown>;

/** The base spearpoint strike does not create a shockwave without Parried. */
export function disengageCooldown(definition: Row, set: Row, level: Row,
  targetParried: unknown, singleWeapon: boolean | undefined, quality: unknown): number | undefined {
  if (definition.id !== 'disengage' || set.id !== 'DisengagePlayer' ||
      definition.description !== 'Jump back as you rupture the earth in front of you with spearpoints, damaging enemies. Consumes the Parried Debuff on Hitting enemies to release a shockwave and grant you a Frenzy Charge. This skill can be used while using other skills, and causes Strikes and Projectiles to miss you while jumping. This skill cannot be Ancestrally Boosted.' ||
      singleWeapon !== true || targetParried !== false || quality !== 0 ||
      typeof level.cooldownMs !== 'number' || level.cooldownMs <= 0 ||
      level.storedUses !== 1 || level.cooldownBypassType !== undefined) return undefined;
  const flags = ['Attack','Hit','Melee','Area','Movement','Travel','Strike','Jumping','Spear','CanCancelActions',
    'Cooldown','CannotSpiritStrike','GeneratesCharges','SkillConsumesParried'];
  if (!Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(type => (definition.types as string[]).includes(type)) ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== 2 ||
      !definition.statSets.some(row => row.id === 'DisengageShockwavePlayer') ||
      !Array.isArray(set.staticLines) || !Array.isArray(level.statLines)) return undefined;
  const sourceIds = [...set.staticLines, ...level.statLines].flatMap(line => line.sourceIds ?? []);
  return sourceIds.length === 2 && ['melee_range_+', 'consume_parry_debuff_on_hit_to_gain_X_frenzy_charges']
    .every(id => sourceIds.includes(id)) ? effectivePoe2CooldownSeconds(level.cooldownMs / 1000, 1, 0) : undefined;
}
