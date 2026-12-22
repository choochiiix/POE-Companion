import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

export interface ProjectileEventContext {
  priorChains?: number;
  priorPierces?: number;
  forked?: boolean;
}

/** Resolve one explicitly selected projectile hit event. Chain and fork
 * penalties are threshold effects. Pierce III scales with the pierce count.
 * This does not calculate the number or timing of hits.
 */
export function resolveProjectileEventSupport(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  id: string,
  types: readonly string[],
  event: ProjectileEventContext,
): Poe2Modifier[] | undefined {
  if (!types.includes('Projectile') || !types.includes('ProjectilesFromUser') ||
      ['Area', 'Melee', 'Travel', 'ProjectileNoCollision', 'Duration'].some(type => types.includes(type)) ||
      typeof line.text !== 'string' || !Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      typeof line.sourceIds[0] !== 'string' || !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) return undefined;
  const text = line.text.replace(/\s+/g, ' ');
  // These change delivery, which remains separately gated for whole-skill DPS.
  if (source === 'number_of_chains' && value > 0 &&
      text === `Supported Skills Chain +${value} times` ||
      source === 'base_chance_to_pierce_%' && value === 100 &&
      text === 'Projectiles from Supported Skills have +100% Surpassing chance to Pierce a target' ||
      source === 'always_pierce' && value === 1 &&
      text === 'Projectiles from Supported Skills Pierce all Targets' ||
      source === 'projectiles_fork' && value === 1 &&
      text === 'Projectiles from Supported Skills Fork') return [];
  const count = (n: number | undefined): n is number => Number.isSafeInteger(n) && n! >= 0;
  let multiplier: number | undefined;
  if (source === 'support_chain_hit_damage_+%_final_after_chaining' && value <= 0 &&
      text === `Supported Skills deal ${-value}% less Hit damage after Chaining` && count(event.priorChains))
    multiplier = event.priorChains > 0 ? 1 : 0;
  if (source === 'support_pierce_projectile_damage_+%_final_if_pierced_enemy' && value <= 0 &&
      text === `Projectiles from Supported Skills deal ${-value}% less Damage if they've Pierced an enemy` &&
      count(event.priorPierces)) multiplier = event.priorPierces > 0 ? 1 : 0;
  if (source === 'support_pierce_damage_+%_final_per_pierced_target' && value <= 0 &&
      text === `Projectiles from Supported Skills deal ${-value}% less Damage for each Enemy they Pierce` &&
      count(event.priorPierces)) multiplier = event.priorPierces;
  if (source === 'support_fork_forked_projectile_damage_+%_final' && value <= 0 &&
      text === `Projectiles from Supported Skills deal ${-value}% less Damage after Forking` &&
      typeof event.forked === 'boolean') multiplier = event.forked ? 1 : 0;
  if (multiplier === undefined || value * multiplier < -100) return undefined;
  return multiplier === 0 ? [] : [{ id, stat: 'damage', kind: 'MORE', value: value * multiplier }];
}
