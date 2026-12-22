type Row = Record<string, unknown>;

import { effectivePoe2CooldownSeconds } from '../../../../calculation-engine/poe2/cooldown.ts';

const grenadeDefinitions = {
  flash_grenade: 'FlashGrenadePlayer',
  explosive_grenade: 'ExplosiveGrenadePlayer',
  shock_grenade: 'ShockGrenadePlayer',
  cluster_grenade: 'ClusterGrenadePlayer',
  sulphite_grenade: 'SulphiteGrenadePlayer',
} as const;

/** A single thrown grenade detonates once on the modeled target. Fuse time
 * shifts when the hit lands and does not limit sustained use of independent
 * grenades. Each projectile spends its own cooldown use. */
export function singleGrenadeCooldown(
  definition: Row, statSet: Row, level: Row, context: {
    oneGrenadeHit?: unknown; heat?: unknown; quality?: unknown; singleWeapon?: boolean; playerOutsideBlast?: unknown;
  },
): number | undefined {
  const id = definition.id;
  if (typeof id !== 'string' || !Object.hasOwn(grenadeDefinitions, id) ||
      statSet.id !== grenadeDefinitions[id as keyof typeof grenadeDefinitions] ||
      context.oneGrenadeHit !== true || context.singleWeapon !== true ||
      typeof context.quality !== 'number' || !Number.isSafeInteger(context.quality) || context.quality < 0 ||
      !Array.isArray(definition.statSets) || definition.statSets.length !== (id === 'cluster_grenade' ? 2 : 1) ||
      typeof level.cooldownMs !== 'number' || level.cooldownMs <= 0 ||
      !Number.isInteger(level.cooldownMs / 1000) || !Number.isSafeInteger(level.storedUses) ||
      Number(level.storedUses) < 1 || level.cooldownBypassType !== undefined) return undefined;
  if (id === 'cluster_grenade' && !(definition.statSets as Row[]).some(set => set.id === 'ClusterGrenadeMiniPlayer')) return undefined;
  if (id === 'sulphite_grenade' && context.playerOutsideBlast !== true) return undefined;
  const requiredTypes = ['Attack','Hit','RangedAttack','Area','ProjectileNumber','ProjectileSpeed',
    'Cooldown','Grenade','UsableWhileMoving','DetonatesAfterTime','Projectile','MirageArcherCanUse'];
  const extraTypes = ['Fire','Detonator','Triggerable','Lightning','Duration','ProjectileNoCollision'];
  if (!Array.isArray(definition.types) || !requiredTypes.every(type => (definition.types as string[]).includes(type)) ||
      !definition.types.every(type => requiredTypes.includes(type) || extraTypes.includes(type))) return undefined;
  const lines = [...(Array.isArray(statSet.staticLines) ? statSet.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  const ids = lines.flatMap(line => Array.isArray(line?.sourceIds) ? line.sourceIds : []);
  const permitted = ['active_skill_hit_damage_stun_multiplier_+%_final','attacks_chance_to_blind_on_hit_%',
    'base_skill_detonation_time','crossbow_barrage_uses_manual_cooldown_each_time','projectiles_cannot_fork',
    'active_skill_base_area_of_effect_radius','active_skill_base_physical_damage_%_to_convert_to_fire',
    'consume_X_heat_on_skill_use','active_skill_all_damage_%_as_fire_if_heat_is_consumed',
    'active_skill_base_physical_damage_%_to_convert_to_lightning','base_lightning_damage_can_electrocute',
    'base_secondary_skill_effect_duration','active_skill_electrocutes_as_though_dealt_damage_+%_final'];
  if (!ids.every(id => permitted.includes(id)) || !['base_skill_detonation_time',
    'crossbow_barrage_uses_manual_cooldown_each_time','projectiles_cannot_fork','active_skill_base_area_of_effect_radius']
    .every(id => ids.includes(id))) return undefined;
  const spending = lines.find(line => line.sourceIds?.length === 1 &&
    line.sourceIds[0] === 'crossbow_barrage_uses_manual_cooldown_each_time');
  const fuse = lines.find(line => line.sourceIds?.length === 1 && line.sourceIds[0] === 'base_skill_detonation_time');
  if (spending?.valuesById?.crossbow_barrage_uses_manual_cooldown_each_time !== 1 ||
      typeof fuse?.valuesById?.base_skill_detonation_time !== 'number' || fuse.valuesById.base_skill_detonation_time <= 0) return undefined;
  if (id === 'explosive_grenade' || id === 'cluster_grenade') {
    const heat = lines.find(line => line.sourceIds?.includes('consume_X_heat_on_skill_use'));
    const cost = heat?.valuesById?.consume_X_heat_on_skill_use;
    if (typeof context.heat !== 'number' || !Number.isSafeInteger(context.heat) || context.heat < 0 ||
        typeof cost !== 'number' || context.heat >= cost) return undefined;
  }
  const recovery = Array.isArray(statSet.qualityLines) && statSet.qualityLines.length === 1
    ? grenadeCooldownQuality(statSet.qualityLines[0], context.quality) : undefined;
  if (recovery === undefined) return undefined;
  return effectivePoe2CooldownSeconds(level.cooldownMs / 1000, Number(level.storedUses), recovery);
}

export function grenadeCooldownQuality(line: Row | undefined, quality: number): number | undefined {
  const source = 'base_cooldown_speed_+%';
  const value = (line?.valuesById as Row | undefined)?.[source];
  if (!Array.isArray(line?.sourceIds) || line.sourceIds.length !== 1 || line.sourceIds[0] !== source ||
      line.text !== '{base_cooldown_speed_+%}% increased Cooldown Recovery Rate' ||
      typeof value !== 'number' || !Number.isSafeInteger(value * quality) || value < 0) return undefined;
  return Math.trunc(value * quality / 1000);
}
