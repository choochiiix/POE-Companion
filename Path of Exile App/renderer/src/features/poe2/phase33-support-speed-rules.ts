import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

type Line = { text?: unknown; sourceIds?: unknown; valuesById?: unknown };
export type SupportSpeedContext = {
  enemyImmobilised?: boolean;
  enemyBlinded?: boolean;
  empowered?: boolean;
  atMaximumRage?: boolean;
  enemyWithinTwoMetres?: boolean;
};

/** Resolve conditional support stats only when the matching condition is known.
 * The caller must supply the selected skill's actual combat context.
 */
export function resolveConditionalSupportSpeedRule(
  line: Line, id: string, context: SupportSpeedContext,
): Poe2Modifier[] | undefined {
  const rules = {
    'critical_strike_chance_+%_vs_immobilised_enemies': {
      text: 'Supported Skills have {n}% increased Critical Hit Chance against Immobilised Enemies',
      stat: 'critChance', kind: 'INC', condition: 'enemyImmobilised', sign: 1,
    },
    'support_unseen_critical_damage_multiplier_+%_final_vs_blinded_enemies': {
      text: 'Supported Skills have {n}% more Critical Damage Bonus with Hits against Blinded Enemies',
      stat: 'critMultiplier', kind: 'MORE', condition: 'enemyBlinded', sign: 1,
    },
    'support_discount_accuracy_rating_+%_final_if_empowered': {
      text: 'Supported Skills have {n}% more Accuracy Rating if used while Empowered',
      stat: 'accuracy', kind: 'MORE', condition: 'empowered', sign: 1,
    },
    'support_reach_accuracy_within_2m_+%_final': {
      text: 'Supported Skills have {n}% less Accuracy Rating against Enemies within two metres',
      stat: 'accuracy', kind: 'MORE', condition: 'enemyWithinTwoMetres', sign: -1,
    },
    'support_rage_attack_speed_+%_while_not_at_maximum_rage': {
      text: 'Supported Skills have {n}% increased Attack speed while you are not at maximum Rage',
      stat: 'attackSpeed', kind: 'INC', condition: 'atMaximumRage', sign: 1,
    },
  } as const;
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      typeof line.sourceIds[0] !== 'string' || !Object.hasOwn(rules, line.sourceIds[0]) ||
      typeof line.text !== 'string' || !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0] as keyof typeof rules;
  const rule = rules[source];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isFinite(value) || value * rule.sign < 0 ||
      line.text.toLowerCase() !== rule.text.replace('{n}', String(Math.abs(value))).toLowerCase()) return undefined;
  const state = context[rule.condition];
  if (typeof state !== 'boolean') return undefined;
  const applies = rule.condition === 'atMaximumRage' ? !state : state;
  return applies ? [{ id: id + ':' + rule.stat, stat: rule.stat, kind: rule.kind, value }] : [];
}

/** Controlled Destruction prohibits critical hits for the supported skill.
 * Apply to the selected skill only. The engine handles this prohibition before critical chance scaling.
 */
export function resolveSupportCriticalProhibition(line: Line, id: string): Poe2Modifier[] | undefined {
  const source = 'global_cannot_crit';
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      line.sourceIds[0] !== source || line.text !== 'Supported Skills cannot deal Critical Hits' ||
      !line.valuesById || typeof line.valuesById !== 'object' ||
      (line.valuesById as Record<string, unknown>)[source] !== 1) return undefined;
  return [{ id: id + ':cannotCrit', stat: 'cannotCrit', kind: 'BASE', value: 1 }];
}
