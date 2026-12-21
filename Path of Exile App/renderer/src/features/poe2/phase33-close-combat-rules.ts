import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

/** Close Combat uses the reference DistanceRamp {{10,1},{35,0}}.
 * Distance is measured in metres. Unknown distance leaves the effect unresolved.
 */
export function resolveCloseCombat(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  id: string,
  types: readonly string[],
  distanceMeters: number | undefined,
): Poe2Modifier[] | undefined {
  const source = 'support_close_combat_attack_damage_+%_final_from_distance';
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 || line.sourceIds[0] !== source ||
      !line.valuesById || typeof line.valuesById !== 'object' || typeof line.text !== 'string') return undefined;
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 ||
      line.text.replace(/\s+/g, ' ') !==
        `Supported Skills deal ${value}% more Attack Damage to enemies within 1 metre of you, scaling down to no bonus at 3.5 metres or further` ||
      !types.includes('Attack') || !types.includes('Hit') ||
      distanceMeters === undefined || !Number.isFinite(distanceMeters) || distanceMeters < 0) return undefined;
  const factor = Math.max(0, Math.min(1, (3.5 - distanceMeters) / 2.5));
  return [{ id, stat: 'attackDamage', kind: 'MORE', value: value * factor }];
}
