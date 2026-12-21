import type { Poe2DamageRange, Poe2DamageType } from '../../../../calculation-engine/poe2/index.ts';

type Row = Record<string, unknown>;
const elements = ['physical', 'fire', 'cold', 'lightning', 'chaos'] as const;
const row = (value: unknown): Row | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Row : undefined;
const number = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** Read paired source stats from the exact selected level. Display text is not a data contract. */
export function activeSpellDamage(level: Row | undefined, statSet?: Row): {
  damage: Partial<Record<Poe2DamageType, Poe2DamageRange>>;
  issues: string[];
} {
  const damage: Partial<Record<Poe2DamageType, Poe2DamageRange>> = {};
  const issues: string[] = [];
  const lines = [...(Array.isArray(statSet?.staticLines) ? statSet.staticLines : []),
    ...(Array.isArray(level?.statLines) ? level.statLines : [])].map(row).filter(Boolean);
  const levelValues = row(level?.valuesById);
  for (const element of elements) {
    const minId = 'spell_minimum_base_' + element + '_damage';
    const maxId = 'spell_maximum_base_' + element + '_damage';
    const values = new Map<string, number>();
    let invalid = false;
    for (const line of lines) {
      const ids = Array.isArray(line?.sourceIds) ? line.sourceIds : [];
      const keyed = row(line?.valuesById);
      const positional = Array.isArray(line?.values) ? line.values : [];
      for (const id of [minId, maxId]) {
        const index = ids.indexOf(id);
        if (index < 0) continue;
        const sourceValue = number(levelValues?.[id]);
        const value = sourceValue ?? number(keyed?.[id]) ?? number(positional[index]);
        if (values.has(id) || value === undefined || value < 0) invalid = true;
        else values.set(id, value);
      }
    }
    const min = values.get(minId);
    const max = values.get(maxId);
    if (invalid || (min !== undefined) !== (max !== undefined) ||
        (min !== undefined && max !== undefined && max < min)) {
      issues.push('Invalid or ambiguous source damage range for ' + element + '.');
    } else if (min !== undefined && max !== undefined) damage[element] = { min, max };
  }
  return { damage, issues };
}
