import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

type Line = { text?: unknown; sourceIds?: unknown; valuesById?: unknown };
export interface CorpseConsumptionContext {
  /** Corpses actually consumed by this support on the current use. */
  corpsesConsumedOnUse?: number;
}

/** Profanity and Pervasive Profanity use the number consumed on this use. */
export function resolveCorpseConditionalDamage(
  line: Line, id: string, types: readonly string[], context: CorpseConsumptionContext,
): Poe2Modifier[] | undefined {
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      typeof line.sourceIds[0] !== 'string' || typeof line.text !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  const count = context.corpsesConsumedOnUse;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 ||
      count === undefined || !Number.isSafeInteger(count) || count < 0 ||
      types.some(type => ['Minion', 'Totem', 'Proxy', 'DamageOverTime'].includes(type))) return undefined;
  const text = line.text.replace(/\s+/g, ' ');
  const single = source === 'support_chaos_damage_+%_final_if_corpse_consumed_on_use';
  const multiple = source === 'support_chaos_damage_+%_final_per_corpse_consumed_on_use';
  if (single && text === `Supported Skills deal ${value}% more Chaos Damage if consuming a Corpse` && count <= 1) {
    return count ? [{ id, stat: 'chaosDamage', kind: 'MORE', value }] : [];
  }
  if (multiple && text === `Supported Skills deal ${value}% more Chaos Damage for each Corpse consumed this way` &&
      count <= 10 && Number.isSafeInteger(value * count)) {
    return count ? [{ id, stat: 'chaosDamage', kind: 'MORE', value: value * count }] : [];
  }
  return undefined;
}

/** Validate the paired on-use corpse-consumption instruction. Its effect on
 * damage is supplied by resolveCorpseConditionalDamage for the same use. */
export function isProfanityCorpseConsumption(line: Line): boolean {
  if (typeof line.text !== 'string' || !Array.isArray(line.sourceIds) ||
      !line.valuesById || typeof line.valuesById !== 'object') return false;
  const ids = ['skill_consume_corpse_within_X_units_on_use', 'skill_consume_up_to_X_corpses_on_use'];
  if (line.sourceIds.length !== 2 || !ids.every((id, index) => line.sourceIds instanceof Array && line.sourceIds[index] === id))
    return false;
  const values = line.valuesById as Record<string, unknown>;
  const distance = values[ids[0]!] ?? values[ids.join('\n')];
  const count = values[ids[1]!];
  const text = line.text.replace(/\s+/g, ' ');
  return distance === 50 && ((count === undefined || count === 1) &&
    text === 'Supported Skills consume a Corpse within 5 metres on use, if possible' ||
    (count === undefined || count === 10) && text === 'Supported Skills consume up to 10 Corpses within 5 metres on use, if possible');
}
