import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

export type ConstellationEffect =
  | { kind: 'hit'; modifiers: Poe2Modifier[] }
  | { kind: 'cooldownUses'; additionalUses: number }
  | { kind: 'cooldownRecovery'; factor: number };

/**
 * Uhtred's Constellation. The count is distinct cooldown skills used in
 * the preceding 8 seconds, including the current use where applicable.
 * Cooldown effects must be handled by a cooldown model before claiming DPS.
 */
export function resolveConstellationSupport(
  line: { text?: unknown; sourceIds?: unknown; valuesById?: unknown },
  id: string,
  context: { distinctCooldownSkillsInPast8Seconds?: number; nonInstantCooldownSkill?: boolean; playerHit?: boolean },
): ConstellationEffect | undefined {
  if (typeof line.text !== 'string' || !Array.isArray(line.sourceIds) ||
      line.sourceIds.length !== 1 || typeof line.sourceIds[0] !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (source === 'added_cooldown_count_if_not_instant' && value === 2 &&
      line.text === 'Supported Non-Instant Skills have +2 Cooldown Uses' &&
      context.nonInstantCooldownSkill === true) return { kind: 'cooldownUses', additionalUses: 2 };
  if (source === 'base_cooldown_speed_+%_final' && value === -50 &&
      line.text === 'Supported Skills have 50% less Cooldown Recovery Rate')
    return { kind: 'cooldownRecovery', factor: 0.5 };
  if (source !== 'support_uhtred_damage_+%_final_per_different_cooldown_skill_in_last_8_seconds' ||
      value !== 8 || line.text !==
      'Supported Skills deal 8% more Damage for each different Skill with a Cooldown you have used in the past 8 seconds' ||
      context.playerHit !== true || !Number.isSafeInteger(context.distinctCooldownSkillsInPast8Seconds) ||
      context.distinctCooldownSkillsInPast8Seconds! < 0) return undefined;
  const amount = 8 * context.distinctCooldownSkillsInPast8Seconds!;
  if (!Number.isSafeInteger(amount)) return undefined;
  return { kind: 'hit', modifiers: amount ? [{ id, stat: 'damage', kind: 'MORE', value: amount }] : [] };
}
