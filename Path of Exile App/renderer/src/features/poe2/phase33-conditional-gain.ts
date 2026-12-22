import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

export interface ConditionalGainContext { enemyIgnited?: boolean }

/** Resolve a source-defined gain-as effect for the selected attack hit.
 * Gain-as is a separate damage component and follows the engine's gain-as
 * rules. The target's Ignite state must be supplied explicitly.
 */
export function resolveConditionalSupportGain(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  id: string,
  types: readonly string[],
  context: ConditionalGainContext,
): Poe2Modifier[] | undefined {
  const source = 'non_skill_base_all_damage_%_to_gain_as_fire_with_attacks_vs_burning_enemies';
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 || line.sourceIds[0] !== source ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 ||
      line.text !== `Supported Attacks Gain ${value}% of Damage as extra Fire Damage against Ignited enemies` ||
      typeof context.enemyIgnited !== 'boolean' ||
      types.some(type => ['Minion', 'Totem', 'Proxy', 'DamageOverTime'].includes(type))) return undefined;
  if (!context.enemyIgnited || !types.includes('Attack')) return [];
  return [{ id, stat: 'damageGainAs', kind: 'BASE', value,
    gainAs: { from: 'all', to: 'fire' } }];
}
