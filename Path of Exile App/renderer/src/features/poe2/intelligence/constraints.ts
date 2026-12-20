import type { Poe2CalculationResult } from '../../../../../calculation-engine/poe2/index.ts';
import { evaluateBuildMetricEligibility, type evaluateBuild } from '../evaluation.ts';

export type ConstraintEligibilityContext = ReturnType<typeof evaluateBuild>;

/** Reasons a proposed change fails the fixed Lab recommendation constraints. */
export function assessment(
  before: Poe2CalculationResult,
  after: Poe2CalculationResult,
  cost: number,
  beforeContext?: ConstraintEligibilityContext,
  afterContext?: ConstraintEligibilityContext,
): string[] {
  const reasons: string[] = [];
  const eligibility = (result: Poe2CalculationResult, metricId: string, context?: ConstraintEligibilityContext) =>
    context?.result === result ? evaluateBuildMetricEligibility(context, metricId) :
      { status: 'unknown' as const, reasons: ['A matching canonical build evaluation is required.',
        ...(result.validity[metricId]?.reasons ?? [])] };
  const authoritative = (result: Poe2CalculationResult, metricId: string, context?: ConstraintEligibilityContext) =>
    eligibility(result, metricId, context).status === 'eligible';
  if (!Number.isInteger(cost) || cost < 0 || cost > 5) reasons.push('Passive cost must be between 0 and 5 points.');
  for (const type of ['fire', 'cold', 'lightning'] as const) {
    const value = after.resistances[type]?.effective;
    if (!Number.isFinite(value) || value < 75) reasons.push(`${type[0].toUpperCase()}${type.slice(1)} resistance must remain at least 75%.`);
    if (!authoritative(after, `resistances.${type}`, afterContext)) {
      const gate = eligibility(after, `resistances.${type}`, afterContext);
      reasons.push(`${type[0].toUpperCase()}${type.slice(1)} resistance is not eligible: ${gate.reasons.join(' ') || 'inputs are unresolved'}`);
    }
  }
  const life = after.resources.life.value;
  if (typeof life !== 'number' || !Number.isFinite(life) || life < 3000) reasons.push('Life must remain at least 3,000.');
  if (!authoritative(after, 'resources.life', afterContext)) {
    const gate = eligibility(after, 'resources.life', afterContext);
    reasons.push(`Life is not eligible: ${gate.reasons.join(' ') || 'inputs are unresolved'}`);
  }
  const oldDps = before.offence?.dps;
  const newDps = after.offence?.dps;
  if (typeof oldDps !== 'number' || !Number.isFinite(oldDps) || typeof newDps !== 'number' || !Number.isFinite(newDps) || newDps <= oldDps) {
    reasons.push('Hit DPS must be higher than the baseline.');
  }
  if (!authoritative(before, 'offence.dps', beforeContext)) {
    const gate = eligibility(before, 'offence.dps', beforeContext);
    reasons.push(`Baseline hit DPS is not eligible: ${gate.reasons.join(' ') || 'inputs are unresolved'}`);
  }
  if (!authoritative(after, 'offence.dps', afterContext)) {
    const gate = eligibility(after, 'offence.dps', afterContext);
    reasons.push(`Candidate hit DPS is not eligible: ${gate.reasons.join(' ') || 'inputs are unresolved'}`);
  }
  for (const result of [before, after]) {
    const illegal = result.requirements.filter(row => row.status === 'unmet' || row.status === 'invalid');
    const unknown = result.requirements.filter(row => row.status === 'unknown');
    if (illegal.length) reasons.push(`Build has illegal equipment or gem requirements: ${illegal.map(row => row.sourceId).join(', ')}.`);
    if (unknown.length) reasons.push(`Build legality is unresolved for: ${unknown.map(row => row.sourceId).join(', ')}.`);
  }
  return reasons;
}
