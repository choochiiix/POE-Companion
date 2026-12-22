import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';

type Line = { text?: unknown; sourceIds?: unknown; valuesById?: unknown };
export interface CriticalSupportContext {
  /** Whether the supported skill consumed a Power Charge on this use. */
  consumedPowerCharge?: boolean;
  enemyBlinded?: boolean;
  rage?: number;
}

/** Resolve only verified source lines with explicitly supplied combat state. */
export function resolveCriticalSupportContext(
  line: Line, id: string, context: CriticalSupportContext,
): Poe2Modifier[] | undefined {
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      typeof line.sourceIds[0] !== 'string' || typeof line.text !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return undefined;
  let amount: number;
  let kind: 'INC' | 'MORE';
  switch (source) {
    case 'skill_consume_power_charge_to_gain_critical_strike_chance_+%_final':
      if (line.text !== 'Supported Skills will consume a Power Charge on use if possible\nSupported Skills have ' + value + '% more chance to Critically Hit when consuming Power Charges' ||
          typeof context.consumedPowerCharge !== 'boolean') return undefined;
      amount = context.consumedPowerCharge ? value : 0;
      kind = 'MORE';
      break;
    case 'support_unseen_critical_strike_chance_+%_final_vs_blinded_enemies':
      if (line.text !== 'Supported Skills have ' + value + '% more chance to Critically Hit Blinded Enemies' ||
          typeof context.enemyBlinded !== 'boolean') return undefined;
      amount = context.enemyBlinded ? value : 0;
      kind = 'MORE';
      break;
    case 'critical_strike_chance_+%_per_5_rage':
      if (line.text !== 'Supported Skills get ' + value + '% increased Critical Hit chance per 5 Rage' ||
          context.rage === undefined || !Number.isSafeInteger(context.rage) || context.rage < 0) return undefined;
      amount = value * Math.floor(context.rage / 5);
      kind = 'INC';
      break;
    default: return undefined;
  }
  return amount === 0 ? [] : [{ id: id + ':critChance', stat: 'critChance', kind, value: amount }];
}
