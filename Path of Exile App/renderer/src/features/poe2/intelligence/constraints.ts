import type { Poe2CalculationResult } from '../../../../../calculation-engine/poe2/index.ts';
import { isPoe2MetricAuthoritative } from '../../../../../calculation-engine/poe2/engine.ts';

/** Reasons a proposed change fails the fixed Lab recommendation constraints. */
export function assessment(
  before: Poe2CalculationResult,
  after: Poe2CalculationResult,
  cost: number,
): string[] {
  const reasons: string[] = [];
  if (!Number.isInteger(cost) || cost < 0 || cost > 5) reasons.push('Passive cost must be between 0 and 5 points.');
  for (const type of ['fire', 'cold', 'lightning'] as const) {
    const value = after.resistances[type]?.effective;
    if (!Number.isFinite(value) || value < 75) reasons.push(`${type[0].toUpperCase()}${type.slice(1)} resistance must remain at least 75%.`);
    if (!isPoe2MetricAuthoritative(after, `resistances.${type}`)) {
      reasons.push(`${type[0].toUpperCase()}${type.slice(1)} resistance is not authoritative: ${after.validity[`resistances.${type}`]?.reasons.join(' ') || 'inputs are unresolved'}`);
    }
  }
  const life = after.resources.life.value;
  if (typeof life !== 'number' || !Number.isFinite(life) || life < 3000) reasons.push('Life must remain at least 3,000.');
  if (!isPoe2MetricAuthoritative(after, 'resources.life')) {
    reasons.push(`Life is not authoritative: ${after.validity['resources.life']?.reasons.join(' ') || 'inputs are unresolved'}`);
  }
  const oldDps = before.offence?.dps;
  const newDps = after.offence?.dps;
  if (typeof oldDps !== 'number' || !Number.isFinite(oldDps) || typeof newDps !== 'number' || !Number.isFinite(newDps) || newDps <= oldDps) {
    reasons.push('Hit DPS must be higher than the baseline.');
  }
  if (!isPoe2MetricAuthoritative(before, 'offence.dps')) {
    reasons.push(`Baseline hit DPS is not authoritative: ${before.validity['offence.dps']?.reasons.join(' ') || 'inputs are unresolved'}`);
  }
  if (!isPoe2MetricAuthoritative(after, 'offence.dps')) {
    reasons.push(`Candidate hit DPS is not authoritative: ${after.validity['offence.dps']?.reasons.join(' ') || 'inputs are unresolved'}`);
  }
  for (const result of [before, after]) {
    const illegal = result.requirements.filter(row => row.status === 'unmet' || row.status === 'invalid');
    const unknown = result.requirements.filter(row => row.status === 'unknown');
    if (illegal.length) reasons.push(`Build has illegal equipment or gem requirements: ${illegal.map(row => row.sourceId).join(', ')}.`);
    if (unknown.length) reasons.push(`Build legality is unresolved for: ${unknown.map(row => row.sourceId).join(', ')}.`);
  }
  return reasons;
}
