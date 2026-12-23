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
