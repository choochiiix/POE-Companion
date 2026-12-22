import { selectedSupplementaryAttackSpeed } from './selected-attack-speed.ts';

/**
 * Reviewed single-impact melee slams. Travel and jumping describe the path to
 * the impact. Detonator can interact with external objects and does not add
 * a second inherent hit to the initial impact.
 */
export function directTravelSlam(
  types: readonly string[],
  lines: readonly { sourceIds: readonly string[]; valuesById?: Readonly<Record<string, unknown>> }[],
  singleWeapon: boolean | undefined,
  statSetCount: number,
): { minimumUseTimeSeconds: number } | undefined {
  const required = ['Attack', 'Hit', 'Area', 'Melee', 'Slam', 'Travel', 'Jumping'];
  const allowed = new Set([...required, 'Spear', 'Physical', 'Fire', 'Cold', 'Lightning', 'Chaos',
    'Totemable', 'Detonator', 'AttackInPlace']);
  if (singleWeapon !== true || statSetCount !== 1 ||
      !required.every(type => types.includes(type)) || !types.every(type => allowed.has(type)))
    return undefined;
  const utility = new Set(['active_skill_base_area_of_effect_radius',
    'active_skill_shock_chance_+%_final', 'active_skill_hit_damage_stun_multiplier_+%_final']);
  const timing = lines.filter(line => line.sourceIds.includes('skill_minimum_use_time_ms'));
  if (timing.length !== 1 || timing[0]!.sourceIds.length !== 1) return undefined;
  const minimum = timing[0]!.valuesById?.skill_minimum_use_time_ms;
  if (typeof minimum !== 'number' || !Number.isFinite(minimum) || minimum <= 0) return undefined;
  if (!lines.every(line => {
    const ids = line.sourceIds;
    if (ids.length === 1 && ids[0] === 'skill_minimum_use_time_ms') return true;
    if (ids.length === 1 && /^active_skill_base_physical_damage_%_to_convert_to_(fire|cold|lightning|chaos)$/.test(ids[0]!)) {
      const value = line.valuesById?.[ids[0]!];
      return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
    }
    return ids.length > 0 && ids.every(id => utility.has(id) ||
      id === 'quality_display_active_skill_base_area_of_effect_radius_is_gem') &&
      ids.some(id => utility.has(id));
  })) return undefined;
  return { minimumUseTimeSeconds: minimum / 1000 };
}

/**
 * Poisonburst's arrow is the only hit. Its separate cloud explicitly does not
 * hit and inflicts poison as though hitting. Do not apply this to the cloud
 * stat set or to other area bow attacks.
 */
export function directPoisonburstArrow(
  definitionId: unknown,
  selectedSetId: unknown,
  types: readonly string[],
  sourceIds: readonly string[],
  singleWeapon: boolean | undefined,
): boolean {
  const required = ['Attack', 'Hit', 'RangedAttack', 'Projectile', 'Bow', 'Area', 'Duration'];
  const allowed = new Set([...required, 'Barrageable', 'UsableWhileMoving',
    'CanBecomeArrowRain', 'Chaos', 'MirageArcherCanUse']);
  return definitionId === 'poison_burst_arrow' && selectedSetId === 'PoisonBurstArrowPlayer' &&
    singleWeapon === true && required.every(type => types.includes(type)) &&
    types.every(type => allowed.has(type)) && sourceIds.length === 0;
}

/** Storm Wave projects one ground fissure. Its two area stats describe
 * length and width, not separate damaging effects.
 */
export function reviewedStormWave(
  definition: Record<string, unknown>,
  selected: Record<string, unknown>,
  level: Record<string, unknown>,
  singleWeapon: boolean | undefined,
): boolean {
  const flags = ['Attack','Hit','Melee','Area','Lightning','UsableWhileMoving','CreatesFissure'];
  if (singleWeapon !== true || definition.id !== 'storm_wave' ||
      definition.description !== 'Sweep your Quarterstaff, projecting a bolt of Lightning through the ground in a long fissure ahead of you.' ||
      selected.id !== 'StormWavePlayer' || !Array.isArray(definition.statSets) ||
      definition.statSets.length !== 1 || definition.statSets[0]?.id !== selected.id ||
      !Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(flag => (definition.types as unknown[]).includes(flag))) return false;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  const allowed = new Set(['active_skill_base_area_of_effect_radius',
    'active_skill_base_secondary_area_of_effect_radius',
    'quality_display_active_skill_base_secondary_area_of_effect_radius_is_gem',
    'active_skill_base_physical_damage_%_to_convert_to_lightning', 'active_skill_shock_chance_+%_final']);
  const ids = lines.flatMap(line => Array.isArray(line?.sourceIds) ? line.sourceIds : []);
  return ['active_skill_base_area_of_effect_radius', 'active_skill_base_secondary_area_of_effect_radius',
    'active_skill_base_physical_damage_%_to_convert_to_lightning'].every(id => ids.includes(id)) &&
    lines.every(line => Array.isArray(line?.sourceIds) && line.sourceIds.length > 0 &&
      line.sourceIds.every((id: unknown) => typeof id === 'string' && allowed.has(id)));
}

/** Charged Slash's ordinary slash is a distinct stat set from the
 * readied-stance slash and its chaining beams. Charging existing Buried
 * Blades is an external interaction and adds no inherent hit here.
 */
export function reviewedChargedSlash(
  definition: Record<string, unknown>,
  selected: Record<string, unknown>,
  level: Record<string, unknown>,
  singleWeapon: boolean | undefined,
): boolean {
  const flags = ['Attack','Hit','Melee','Area','AttackInPlace','Triggerable','Lightning',
    'Strike','ReadiedSkill','Projectile','RangedAttack','ProjectilesNotFromUser'];
  if (selectedSupplementaryAttackSpeed(selected, level) === null ||
      singleWeapon !== true || definition.id !== 'charged_slash' ||
      definition.description !== 'Slash in front of you, dealing Shocking Hits. If used from Ready Stance, instead perform a spinning slash that creates Chaining Projectiles of electricity. Charges Buried Blades on Hit.' ||
      selected.id !== 'ChargedSlashPlayer' || !Array.isArray(definition.statSets) ||
      definition.statSets.length !== 3 ||
      !['ChargedSlashPlayer','ChargedSlashReadyStancePlayer','ChargedSlashReadyStanceBeamPlayer']
        .every(id => (definition.statSets as { id?: unknown }[]).filter(set => set?.id === id).length === 1) ||
      !Array.isArray(definition.types) || definition.types.length !== flags.length ||
      !flags.every(flag => (definition.types as unknown[]).includes(flag))) return false;
  const lines = [...(Array.isArray(selected.staticLines) ? selected.staticLines : []),
    ...(Array.isArray(level.statLines) ? level.statLines : [])];
  const allowed = new Set(['active_skill_base_physical_damage_%_to_convert_to_lightning',
    'active_skill_shock_chance_+%_final', 'display_skill_hits_with_both_weapons_when_dual_wielding',
    'active_skill_damage_+%_final_while_dual_wielding', 'melee_range_+',
    'supplementary_stat_container_attack_speed_+%_final']);
  const ids = lines.flatMap(line => Array.isArray(line?.sourceIds) ? line.sourceIds : []);
  return ids.includes('active_skill_base_physical_damage_%_to_convert_to_lightning') &&
    ids.includes('supplementary_stat_container_attack_speed_+%_final') &&
    lines.every(line => Array.isArray(line?.sourceIds) && line.sourceIds.length > 0 &&
      line.sourceIds.every((id: unknown) => typeof id === 'string' && allowed.has(id)));
}

