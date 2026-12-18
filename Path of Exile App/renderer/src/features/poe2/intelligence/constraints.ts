import type { Poe2CalculationResult } from '../../../../../calculation-engine/poe2/index.ts';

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
  }
  const life = after.resources.life.value;
  if (typeof life !== 'number' || !Number.isFinite(life) || life < 3000) reasons.push('Life must remain at least 3,000.');
  const oldDps = before.offence?.dps;
  const newDps = after.offence?.dps;
  if (typeof oldDps !== 'number' || !Number.isFinite(oldDps) || typeof newDps !== 'number' || !Number.isFinite(newDps) || newDps <= oldDps) {
    reasons.push('Hit DPS must be higher than the baseline.');
  }
  if (before.status === 'partial' || before.diagnostics.length) {
    reasons.push(`Baseline has unresolved calculation effects: ${before.diagnostics.map(row => row.effect).join('; ')}`);
  }
  if (after.status === 'partial' || after.diagnostics.length) {
    reasons.push(`Candidate has unresolved calculation effects: ${after.diagnostics.map(row => row.effect).join('; ')}`);
  }
  return reasons;
}
