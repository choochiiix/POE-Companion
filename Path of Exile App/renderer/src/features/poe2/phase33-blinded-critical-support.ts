import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

/** Blindside's two independent hit-critical modifiers. The caller supplies
 * selected player-hit types and the explicit target blind state. */
export function resolveBlindedSupportCritical(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  id: string,
  types: readonly string[],
  enemyBlinded: boolean | undefined,
): Poe2Modifier[] | undefined {
  if (typeof line.text !== 'string' || !Array.isArray(line.sourceIds) ||
      line.sourceIds.length !== 1 || typeof line.sourceIds[0] !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object' ||
      typeof enemyBlinded !== 'boolean' || !types.includes('Hit') ||
      types.some(type => ['Minion', 'Totem', 'Trap', 'Mine', 'Proxy', 'Triggered'].includes(type))) return undefined;
  const source = line.sourceIds[0];
  const rules: Record<string, { template: string; stat: 'critChance' | 'critMultiplier' }> = {
    'support_unseen_critical_damage_multiplier_+%_final_vs_blinded_enemies': {
      template: 'Supported Skills have {n}% more Critical Damage Bonus with Hits against Blinded Enemies',
      stat: 'critMultiplier',
    },
    'support_unseen_critical_strike_chance_+%_final_vs_blinded_enemies': {
      template: 'Supported Skills have {n}% more chance to Critically Hit Blinded Enemies',
      stat: 'critChance',
    },
  };
  if (!Object.hasOwn(rules, source)) return undefined;
  const rule = rules[source]!;
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 ||
      line.text !== rule.template.replace('{n}', String(value))) return undefined;
  return enemyBlinded ? [{ id, stat: rule.stat, kind: 'MORE', value }] : [];
}
