import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

export interface ResourceDamageContext {
  currentMana?: number;
  maximumMana?: number;
  stunBuildup?: number;
}

type Line = { text?: unknown; sourceIds?: unknown; valuesById?: unknown };

/** Resource state is the state at the time of the selected hit. */
export function resolveResourceConditionalDamage(
  line: Line, id: string, types: readonly string[], context: ResourceDamageContext,
): Poe2Modifier[] | undefined {
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      typeof line.sourceIds[0] !== 'string' || typeof line.text !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return undefined;
  if (source === 'support_spell_damage_+%_final_while_above_90%_maximum_mana') {
    if (line.text !== `Supported Spells deal ${value}% more Damage while you are above 90% of your Maximum Mana`) return undefined;
    const { currentMana, maximumMana } = context;
    if (currentMana === undefined || maximumMana === undefined ||
        !Number.isFinite(currentMana) || !Number.isFinite(maximumMana) ||
        currentMana < 0 || maximumMana <= 0 || currentMana > maximumMana) return undefined;
    return types.includes('Spell') && currentMana / maximumMana > 0.9
      ? [{ id, stat: 'spellDamage', kind: 'MORE', value }] : [];
  }
  if (source === 'support_max_attack_damage_+%_final_if_current_poise_is_nonzero') {
    if (line.text !== `Supported Skills deal ${value}% more Attack Damage while you have Stun Buildup` ||
        context.stunBuildup === undefined || !Number.isFinite(context.stunBuildup) || context.stunBuildup < 0) return undefined;
    return types.includes('Attack') && context.stunBuildup > 0
      ? [{ id, stat: 'attackDamage', kind: 'MORE', value }] : [];
  }
  return undefined;
}

/** Retaliate's companion stat affects stun buildup inflicted on enemies,
 * independent of the direct hit's damage amount. */
export function isRetaliateStunOnly(line: Line): boolean {
  const source = 'support_hit_damage_stun_multiplier_+%_final_from_current_poise';
  return Array.isArray(line.sourceIds) && line.sourceIds.length === 1 && line.sourceIds[0] === source &&
    typeof line.text === 'string' && line.text.replace(/\s+/g, ' ') ===
      'Hits from Supported Skills Stun Enemies as though dealing more Damage equivalent to the current percentage of your Stun Bar' &&
    !!line.valuesById && typeof line.valuesById === 'object' &&
    (line.valuesById as Record<string, unknown>)[source] === 100;
}
