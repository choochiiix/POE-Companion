import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

export interface ConditionalDamageInputs {
  enemyIsolated?: boolean;
  currentMana?: number;
  maximumMana?: number;
}

/** Source-defined hit conditions. Missing encounter inputs remain unresolved. */
export function resolveConditionalHitSupport(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  id: string,
  types: readonly string[],
  context: ConditionalDamageInputs,
): Poe2Modifier[] | undefined {
  if (typeof line.text !== 'string' || !Array.isArray(line.sourceIds) ||
      line.sourceIds.length !== 1 || typeof line.sourceIds[0] !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return undefined;
  const text = line.text.replace(/\s+/g, ' ');
  const more = (amount: number, stat: 'damage' | 'attackDamage' | 'spellDamage') =>
    [{ id, stat, kind: 'MORE' as const, value: amount }];
  if (source === 'support_voranas_siege_hit_damage_+%_final_vs_isolated_enemies' &&
      text === `Supported Skills deal ${value}% more Damage with Hits against Isolated targets`) {
    if (typeof context.enemyIsolated !== 'boolean') return undefined;
    return context.enemyIsolated ? more(value, 'damage') : [];
  }
  if (source === 'support_spell_damage_+%_final_while_above_90%_maximum_mana' &&
      text === `Supported Spells deal ${value}% more Damage while you are above 90% of your Maximum Mana`) {
    if (!types.includes('Spell') || !Number.isFinite(context.currentMana) ||
        !Number.isFinite(context.maximumMana) || context.currentMana! < 0 || context.maximumMana! <= 0 ||
        context.currentMana! > context.maximumMana!) return undefined;
    return context.currentMana! > context.maximumMana! * 0.9 ? more(value, 'spellDamage') : [];
  }
  return undefined;
}
