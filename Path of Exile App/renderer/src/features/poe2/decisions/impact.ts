import type { comparisonGate, evaluateBuild } from '../evaluation.ts';
import { goalKeys, goalLabels, isResistance, type GoalKey } from './goals.ts';

export const impactLabels = {
  ...goalLabels, mana: 'Mana', armour: 'Armour', evasion: 'Evasion', accuracy: 'Accuracy',
  averageHit: 'Average hit', hitDps: 'Hit DPS',
} as const;
export type ImpactKey = keyof typeof impactLabels;
export type Impact = {
  key: ImpactKey; before: number; value: number;
  uncapped?: number; beforeUncapped?: number; maximum?: number; beforeMaximum?: number;
};

type Evaluation = ReturnType<typeof evaluateBuild>;

export function metricFor(key: GoalKey) {
  if (isResistance(key)) return 'resistances.' + key;
  if (key === 'spirit') return 'reservation.remaining';
  if (key === 'life' || key === 'energyShield') return 'resources.' + key;
  return 'attributes.' + key;
}

export function amount(e: Evaluation, key: GoalKey) {
  if (isResistance(key)) return e.result.resistances[key].effective;
  if (key === 'spirit') return e.result.reservation.remaining.value;
  if (key === 'life' || key === 'energyShield') return e.result.resources[key].value;
  return e.result.attributes[key].value;
}

/** Each metric has its own context and evidence gate. Keep unchanged values so
 * another destination's change can be compared against this one. */
export function verifiedImpact(before: Evaluation, after: Evaluation, gate: ReturnType<typeof comparisonGate>) {
  const rows: Impact[] = [];
  function add(key: ImpactKey, metric: string, initial: number | null | undefined, value: number | null | undefined) {
    if (initial == null || value == null || !Number.isFinite(initial) || !Number.isFinite(value) ||
        !gate.canCompareMetric(metric)) return;
    rows.push({ key, before: initial, value });
  }

  for (const key of goalKeys) {
    const metric = metricFor(key);
    if (!isResistance(key)) {
      add(key, metric, amount(before, key), amount(after, key));
      continue;
    }
    if (!gate.canCompareMetric(metric)) continue;
    const a = before.result.resistances[key], b = after.result.resistances[key];
    if (![a.effective, b.effective, a.uncapped, b.uncapped, a.maximum, b.maximum].every(Number.isFinite)) continue;
    rows.push({ key, before: a.effective, value: b.effective, beforeUncapped: a.uncapped,
      uncapped: b.uncapped, beforeMaximum: a.maximum, maximum: b.maximum });
  }
  const a = before.result, b = after.result;
  for (const key of ['mana', 'armour', 'evasion'] as const)
    add(key, 'resources.' + key, a.resources[key].value, b.resources[key].value);
  add('accuracy', 'defences.playerAccuracy', a.defences.playerAccuracy.value, b.defences.playerAccuracy.value);
  add('averageHit', 'offence.averageHit', a.offence?.averageHit, b.offence?.averageHit);
  add('hitDps', 'offence.dps', a.offence?.dps, b.offence?.dps);
  return rows;
}
