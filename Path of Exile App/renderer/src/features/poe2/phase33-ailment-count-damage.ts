import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

/** The number of distinct elemental ailments on the target at the hit. */
export interface AilmentCountContext { enemyElementalAilmentCount?: number }

export function resolveAilmentCountDamage(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  id: string,
  types: readonly string[],
  context: AilmentCountContext,
): Poe2Modifier[] | undefined {
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      typeof line.sourceIds[0] !== 'string' || typeof line.text !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  const count = context.enemyElementalAilmentCount;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 ||
      count === undefined || !Number.isSafeInteger(count) || count < 0 ||
      !Number.isSafeInteger(value * count)) return undefined;
  const attack = source === 'support_elemental_armament_attack_damage_+%_final_per_elemental_ailment_on_target';
  const melee = source === 'support_elemental_assault_melee_damage_+%_final_per_elemental_ailment_on_target';
  if ((!attack && !melee) || line.text !==
      `Supported Skills deal ${value}% more ${attack ? 'Attack' : 'Melee'} Damage for each Elemental Ailment on Enemies they Hit`)
    return undefined;
  if (types.some(type => ['Minion', 'Totem', 'Proxy', 'DamageOverTime'].includes(type)) ||
      (melee && types.includes('Travel'))) return undefined;
  if (count === 0 || !types.includes(attack ? 'Attack' : 'Melee')) return [];
  return [{ id, stat: attack ? 'attackDamage' : 'damage', kind: 'MORE', value: value * count }];
}
