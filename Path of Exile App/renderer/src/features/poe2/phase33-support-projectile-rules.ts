import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

type Line = { text?: unknown; sourceIds?: unknown; valuesById?: unknown };

/** Ballistics changes projectile speed and copies its additive modifiers to
 * projectile damage. Resolve the copy after collecting applicable modifiers.
 */
export function resolveBallisticsLine(line: Line, id: string): Poe2Modifier | 'conversion' | undefined {
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      typeof line.sourceIds[0] !== 'string' || !line.valuesById ||
      typeof line.valuesById !== 'object' || typeof line.text !== 'string') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (source === 'projectile_speed_additive_modifiers_also_apply_to_projectile_damage' &&
      value === 1 && line.text === 'Increases and reductions to Projectile speed also apply to Projectile Damage with Supported Skills')
    return 'conversion';
  if (source !== 'base_projectile_speed_+%' || typeof value !== 'number' ||
      !Number.isSafeInteger(value)) return undefined;
  const match = line.text.match(/^Supported Skills have (\d+)% (increased|reduced) Projectile Speed$/);
  if (!match || Number(match[1]) * (match[2] === 'reduced' ? -1 : 1) !== value) return undefined;
  return { id, stat: 'projectileSpeed', kind: 'INC', value };
}

/**
 * Caller supplies the already applicability-filtered speed modifiers for the
 * selected projectile hit. More/less speed does not transfer. A simultaneous
 * bow conversion requires separate deduplication and remains unresolved here.
 */
export function ballisticsDamage(
  applicableSpeed: readonly Poe2Modifier[] | undefined,
  types: readonly string[],
  bowConversionActive: boolean | undefined,
  skillId: string,
): Poe2Modifier[] | undefined {
  if (!applicableSpeed || bowConversionActive === undefined || bowConversionActive ||
      !types.includes('Projectile') || !types.includes('ProjectilesFromUser') ||
      types.includes('Chains') || types.includes('ProjectileNoCollision') || types.includes('Duration') ||
      types.includes('FixedSpeedProjectile') || types.includes('Travel') || types.includes('Area') ||
      types.includes('Melee') ||
      !types.some(type => type === 'Spell' || type === 'Attack') ||
      applicableSpeed.some(mod => mod.stat !== 'projectileSpeed' || !Number.isFinite(mod.value)))
    return undefined;
  return applicableSpeed.filter(mod => mod.kind === 'INC').map(mod => ({
    id: `ballistics:${mod.id}`, stat: 'damage', kind: 'INC', value: mod.value,
    skillId, scope: 'global',
  }));
}


