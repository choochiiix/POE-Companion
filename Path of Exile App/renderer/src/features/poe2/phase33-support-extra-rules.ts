import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

export interface ExtraSupportDamageContext {
  enemyBleeding?: boolean;
  playerOnLowLife?: boolean;
  enemyOnLowLife?: boolean;
}

/** Evaluate direct-hit support bonuses against explicit encounter conditions.
 * Each clause is independent, including the two Execute conditions.
 */
export function resolveExtraSupportDamage(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  id: string,
  types: readonly string[],
  context: ExtraSupportDamageContext,
): Poe2Modifier[] | undefined {
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      typeof line.sourceIds[0] !== 'string' || typeof line.text !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return undefined;
  const rules: Record<string, { text: string; condition: keyof ExtraSupportDamageContext; physical?: boolean }> = {
    'support_bloodlust_melee_physical_damage_+%_final_vs_bleeding_enemies': {
      text: 'Supported Skills deal {n}% more Melee Physical Damage against Bleeding enemies',
      condition: 'enemyBleeding', physical: true,
    },
    'support_executioner_damage_+%_final_while_on_low_life': {
      text: 'Supported Skills deal {n}% more Damage with Hits while you are on Low Life',
      condition: 'playerOnLowLife',
    },
    'support_executioner_damage_vs_enemies_on_low_life_+%_final': {
      text: 'Supported Skills deal {n}% more Damage with Hits against Enemies that are on Low Life',
      condition: 'enemyOnLowLife',
    },
  };
  if (!Object.hasOwn(rules, source)) return undefined;
  const rule = rules[source]!;
  if (line.text !== rule.text.replace('{n}', String(value)) ||
      typeof context[rule.condition] !== 'boolean') return undefined;
  if (rule.physical && (!types.includes('Melee') || types.includes('Travel'))) return [];
  if (!context[rule.condition]) return [];
  return [{ id, stat: rule.physical ? 'physicalDamage' : 'damage', kind: 'MORE', value }];
}
