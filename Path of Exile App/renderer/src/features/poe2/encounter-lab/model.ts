import type { Poe2DamageType } from '../../../../../calculation-engine/poe2/model.ts';
import { evaluatePoe2 } from '../../../../../calculation-engine/poe2/provider.ts';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation.ts';
import type { Poe2CalculationData } from '../calculations-adapter.ts';
import type { Build } from '../platform.ts';

export const encounterDamageTypes = ['physical', 'fire', 'cold', 'lightning', 'chaos'] as const;
export type Movement = 'build' | 'moving' | 'stationary';
export type Profile = { penalty: number; movement: Movement };
export type HitPoint = { raw: number; taken: number | null; preview: number | null; reason: string };

type Evaluation = ReturnType<typeof evaluateBuild>;
type EncounterContext = Parameters<typeof evaluateBuild>[5];

export function parsePositive(value: string, limit = 1e9): number | null {
  const number = Number(value);
  return value.trim() && Number.isFinite(number) && number > 0 && number <= limit
    ? number : null;
}

export function parsePenalty(value: string): number | null {
  const number = Number(value);
  return value.trim() && Number.isFinite(number) && number >= -200 && number <= 0
    ? number : null;
}

function evaluateProfile(
  build: Build,
  data: Poe2CalculationData,
  profile: Profile,
  enemy: number,
  encounter: EncounterContext,
): Evaluation {
  const movementBuild = profile.movement === 'build' ? build : {
    ...build,
    calculation: {
      ...(build.calculation && typeof build.calculation === 'object' ? build.calculation : {}),
      movementState: profile.movement,
    },
  };
  return evaluateBuild(movementBuild, data, profile.penalty, enemy, undefined, encounter);
}

function measure(evaluation: Evaluation, raw: number, type: Poe2DamageType): HitPoint {
  try {
    const result = evaluatePoe2({
      ...evaluation.input,
      incomingHit: { damage: { [type]: raw } },
    }).result;
    const eligibility = evaluateBuildMetricEligibility({ ...evaluation, result }, 'incomingHit.afterDefences');
    const taken = result.incomingHit?.afterDefences;
    const finite = typeof taken === 'number' && Number.isFinite(taken);
    const trusted = eligibility.status === 'eligible' && finite;
    return {
      raw,
      taken: trusted ? taken! : null,
      preview: !trusted && finite && eligibility.status !== 'rejected' ? taken! : null,
      reason: eligibility.reasons.join(' ') || result.validity['incomingHit.afterDefences']?.reasons.join(' ') || 'Damage unavailable.',
    };
  } catch (error) {
    return { raw, taken: null, preview: null, reason: error instanceof Error ? error.message : String(error) };
  }
}

export function runStressTest(
  build: Build,
  data: Poe2CalculationData,
  profiles: readonly Profile[],
  sizes: readonly number[],
  types: readonly Poe2DamageType[],
  enemy: number,
  encounter: EncounterContext,
) {
  return profiles.map(profile => {
    const evaluation = evaluateProfile(build, data, profile, enemy, encounter);
    const life = evaluateBuildMetricEligibility(evaluation, 'resources.life').status === 'eligible'
      ? evaluation.result.resources.life.value : null;
    return {
      profile,
      life,
      types: types.map(type => ({ type, points: sizes.map(raw => measure(evaluation, raw, type)) })),
    };
  });
}

/** Summarize only observed samples, including the exact budget boundary. */
export function sampledThreshold(points: readonly HitPoint[], budget: number) {
  if (!points.length || points.some(point => point.taken === null)) return null;
  const sorted = [...points].sort((a, b) => a.raw - b.raw);
  const first = sorted.findIndex(point => point.taken! >= budget);
  if (first === -1) return { below: sorted.at(-1)?.raw, reached: undefined };
  return { below: sorted[first - 1]?.raw, reached: sorted[first].raw };
}

/** Refine a sampled crossing using only measured points. A missing or
 * nonmonotonic result invalidates the refinement instead of interpolating it. */
export function refineBreakpoint(points: readonly HitPoint[], budget: number, sample: (raw: number) => HitPoint) {
  const sorted = [...points].sort((a, b) => a.raw - b.raw);
  const threshold = sampledThreshold(sorted, budget);
  if (!threshold || sorted.some((point, index) => index > 0 && point.taken! < sorted[index - 1].taken!)) return null;
  if (threshold.below === undefined || threshold.reached === undefined) return threshold;
  let below = sorted.find(point => point.raw === threshold.below)!;
  let reached = sorted.find(point => point.raw === threshold.reached)!;
  for (let i = 0; i < 22 && reached.raw - below.raw > 1; i++) {
    const middle = sample((below.raw + reached.raw) / 2);
    if (middle.taken === null || middle.taken < below.taken! || middle.taken > reached.taken!) return null;
    if (middle.taken >= budget) reached = middle;
    else below = middle;
  }
  return { below: below.raw, reached: reached.raw };
}

export function runBreakpointSweep(
  build: Build,
  data: Poe2CalculationData,
  profiles: readonly Profile[],
  type: Poe2DamageType,
  maxRaw: number,
  exposures: readonly number[],
  budget: number,
  enemy: number,
  encounter: EncounterContext,
) {
  if (!Number.isFinite(maxRaw) || maxRaw < 1 || maxRaw > 1e9 || !Number.isFinite(budget) || budget <= 0) throw Error('Invalid breakpoint range or budget.');
  // Twenty-one bounded measured samples plus requested exposure(s). No curve
  // values are generated from interpolation or fitted formulas.
  const raws = [...new Set([
    ...Array.from({ length: 21 }, (_, index) => 1 + (maxRaw - 1) * index / 20),
    ...exposures.filter(raw => Number.isFinite(raw) && raw >= 1 && raw <= maxRaw),
  ])].sort((a, b) => a - b);
  return profiles.map(profile => {
    const evaluation = evaluateProfile(build, data, profile, enemy, encounter);
    const points = raws.map(raw => measure(evaluation, raw, type));
    const breakpoint = refineBreakpoint(points, budget, raw => measure(evaluation, raw, type));
    return {
      profile, points, breakpoint,
      armour: evaluation.result.resources.armour.value,
      armourVerified: evaluateBuildMetricEligibility(evaluation, 'resources.armour').status === 'eligible',
      resistance: type === 'physical' ? null : evaluation.result.resistances[type].effective,
      resistanceVerified: type !== 'physical' && evaluateBuildMetricEligibility(evaluation, 'resistances.' + type).status === 'eligible',
    };
  });
}
