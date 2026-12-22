import { effectivePoe2CooldownSeconds } from '../../../../calculation-engine/poe2/cooldown.ts';
import { grenadeCooldownQuality } from './phase33-grenade-profile.ts';

type Row = Record<string, unknown>;

/** A direct single impact followed by non-damaging debuff ground. Only the
 * explicit target state without that debuff is covered. Cooldown and attack
 * or cast time independently limit repeated uses. */
export function groundImpactCooldown(
  definition: Row, set: Row, level: Row, context: {
    singleWeapon?: boolean; noOtherTargets?: boolean; targetShocked?: boolean;
    targetWithered?: boolean; quality?: unknown;
  },
): number | undefined {
  const blade = definition.id === 'blade_conduit' && set.id === 'BladeConduitPlayer' &&
    definition.description === 'Use your Sword as a conduit for Lightning, calling down a surging Nova around you, leaving behind Shocked Ground.' &&
    context.singleWeapon === true && context.targetShocked === false;
  const foul = definition.id === 'his_foul_emergence' && set.id === 'HisFoulEmergencePlayer' &&
    definition.description === 'Conjure a horrific skull rising from the lightless depths to bite your enemies dealing high damage at target location and leaving Withering Ground in its wake. Targeting close to you will cause you to jump back as you cast.' &&
    context.targetWithered === false;
  if ((!blade && !foul) || context.noOtherTargets !== true || !Array.isArray(definition.statSets) ||
      definition.statSets.length !== 1 || !Array.isArray(definition.types) || !Array.isArray(set.staticLines) ||
      !Array.isArray(level.statLines) || !Array.isArray(set.qualityLines) || set.qualityLines.length !== 1 ||
      typeof level.cooldownMs !== 'number' || level.cooldownMs <= 0 || level.storedUses !== 1 ||
      level.cooldownBypassType !== undefined || typeof context.quality !== 'number' ||
      !Number.isSafeInteger(context.quality) || context.quality < 0) return undefined;
  const expectedFlags = blade ? ['Attack','Hit','Area','Lightning','UsableWhileMoving','Duration','CreatesGroundEffect','Nova','Cooldown']
    : ['Spell','Hit','Area','Totemable','Multicastable','Triggerable','Physical','Chaos','Cascadable','Unleashable',
        'AreaSpell','Invokable','Cooldown','Duration','CreatesGroundEffect'];
  if (definition.types.length !== expectedFlags.length || !expectedFlags.every(flag =>
    (definition.types as string[]).includes(flag))) return undefined;
  const lines = [...set.staticLines, ...level.statLines];
  const expectedIds = blade ? ['active_skill_base_area_of_effect_radius',
    'active_skill_base_physical_damage_%_to_convert_to_lightning','base_skill_effect_duration',
    'display_skill_hits_with_both_weapons_when_dual_wielding'] : ['active_skill_base_area_of_effect_radius',
    'active_skill_withered_base_duration_ms','base_skill_effect_duration','spell_minimum_base_chaos_damage',
    'spell_maximum_base_chaos_damage','spell_minimum_base_physical_damage','spell_maximum_base_physical_damage'];
  const ids = lines.flatMap(line => Array.isArray(line.sourceIds) ? line.sourceIds : []);
  if (ids.length !== expectedIds.length || !expectedIds.every(id => ids.includes(id))) return undefined;
  const recovery = blade ? grenadeCooldownQuality(set.qualityLines[0], context.quality)
    : context.quality === 0 ? 0 : undefined;
  return recovery === undefined ? undefined : effectivePoe2CooldownSeconds(level.cooldownMs / 1000, 1, recovery);
}
