import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation.ts';
import type { Poe2CalculationData } from '../calculations-adapter.ts';
import type { Encounter } from '../advisor/types.ts';
import type { Build } from '../platform.ts';

const metrics = ['offence.averageHit', 'offence.dps', 'resources.life', 'resources.mana'];
const value = (evaluation: ReturnType<typeof evaluateBuild>, id: string) =>
  id === 'offence.averageHit'
    ? evaluation.result.offence?.averageHit
    : id === 'offence.dps'
      ? evaluation.result.offence?.dps
      : id === 'resources.life'
        ? evaluation.result.resources.life.value
        : evaluation.result.resources.mana.value;

/** A proof can establish eligibility for a mechanic. Only the independent
 * engine and both per-metric gates may expose numbers for a staged build. */
export function compareTrial(
  baseline: Build,
  candidate: Build,
  data: Poe2CalculationData,
  encounter: Encounter,
  target: 'clear' | 'boss' = 'clear',
) {
  const evaluate = (build: Build) =>
    evaluateBuild(build, data, encounter.penalty, encounter.enemy, undefined, encounter);
  const before = evaluate(baseline),
    after = evaluate(candidate);
  const gate = comparisonGate(baseline, candidate, before, after, true);
  return {
    gate,
    rows: metrics.map((id) => {
      const a = evaluateBuildMetricEligibility(before, id),
        b = evaluateBuildMetricEligibility(after, id);
      const first = value(before, id),
        last = value(after, id);
      // Lab models explicit target defences, not boss identity or ailment thresholds.
      // Resource totals remain subject to their own independent gates.
      const blocked =
        target === 'boss' && id.startsWith('offence.')
          ? 'The Lab target does not establish boss defences or ailment thresholds.'
          : undefined;
      const allowed =
        !blocked &&
        gate.canCompareMetric(id) &&
        a.status === 'eligible' &&
        b.status === 'eligible' &&
        typeof first === 'number' &&
        Number.isFinite(first) &&
        typeof last === 'number' &&
        Number.isFinite(last);
      return {
        id,
        blocked,
        eligible: allowed,
        before: a,
        after: b,
        beforeValue: allowed ? first : null,
        afterValue: allowed ? last : null,
      };
    }),
  };
}
