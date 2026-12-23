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

export type DefensiveScenario = { id: string; name: string; damage: Partial<Record<Poe2DamageType, number>> };
export type DefensiveBuild = { id: string; name: string; build: Build };

export function parseScenarioDamage(raw: Record<Poe2DamageType, string>) {
  const damage: Partial<Record<Poe2DamageType, number>> = {};
  let total = 0;
  for (const type of encounterDamageTypes) {
    if (!raw[type].trim()) continue;
    const value = Number(raw[type]);
    if (!Number.isFinite(value) || value < 0 || value > 1e9) return null;
    if (value > 0) { damage[type] = value; total += value; }
  }
  return total > 0 && total <= 1e9 ? damage : null;
}

/** Evaluate each named mixed or pure hit independently. No per-build context
 * is silently overridden except the chosen shared campaign penalty/movement. */
export function runDefensiveComparison(
  builds: readonly DefensiveBuild[], data: Poe2CalculationData, profile: Profile,
  scenarios: readonly DefensiveScenario[], enemy: number, encounter: EncounterContext,
) {
  if (builds.length < 2 || builds.length > 3 || !scenarios.length || scenarios.length > 6) throw Error('Choose two or three builds and one to six scenarios.');
  return builds.map(entry => {
    try {
      const evaluation = evaluateProfile(entry.build, data, profile, enemy, encounter);
      const result = evaluation.result;
      const metric = (id: string, label: string, value: number | null, unit = '') => {
        const eligibility = evaluateBuildMetricEligibility(evaluation, id);
        return { id, label, value, unit, verified: eligibility.status === 'eligible', reason: eligibility.reasons.join(' ') };
      };
      const metrics = [
        metric('resources.life', 'Life', result.resources.life.value),
        metric('resources.energyShield', 'Energy Shield', result.resources.energyShield.value),
        metric('resources.armour', 'Armour', result.resources.armour.value),
        metric('resources.evasion', 'Evasion', result.resources.evasion.value),
        metric('defences.chanceToEvadeIncomingHit', 'Evade chance', result.defences.chanceToEvadeIncomingHit.value, '%'),
        ...Object.entries(result.resistances).map(([type, value]) =>
          metric('resistances.' + type, type + ' resistance', value.effective, '%')),
      ];
      const hits = scenarios.map(scenario => measureDefensiveHit(evaluation, scenario.damage));
      return { entry, metrics, hits, diagnostics: result.diagnostics.length, weaponSet: evaluation.input.weaponSet, enemyAccuracy: evaluation.input.enemy?.accuracy, conditions: evaluation.input.conditions };
    } catch (error) {
      return { entry, error: String(error) };
    }
  });
}

function measureDefensiveHit(evaluation: Evaluation, damage: DefensiveScenario['damage']) {
  const amounts = Object.values(damage);
  const raw = amounts.reduce((sum, value) => sum + value, 0);
  if (!Number.isFinite(raw) || raw <= 0 || raw > 1e9 || amounts.some(value => value < 0 || !Number.isFinite(value)))
    return { raw, taken: null, preview: null, reason: 'Invalid source damage amounts.', byType: undefined };
  try {
    const result = evaluatePoe2({ ...evaluation.input, incomingHit: { damage } }).result;
    const eligibility = evaluateBuildMetricEligibility({ ...evaluation, result }, 'incomingHit.afterDefences');
    const after = result.incomingHit?.afterDefences;
    const finite = typeof after === 'number' && Number.isFinite(after);
    const trusted = eligibility.status === 'eligible' && finite;
    return {
      raw, taken: trusted ? after! : null, preview: !trusted && finite && eligibility.status !== 'rejected' ? after! : null,
      reason: eligibility.reasons.join(' ') || result.validity['incomingHit.afterDefences']?.reasons.join(' ') || 'Damage unavailable.',
      byType: trusted ? result.incomingHit?.byType : undefined,
    };
  } catch (error) { return { raw, taken: null, preview: null, reason: String(error), byType: undefined }; }
}

export function parseHitSizes(text: string) {
  const values = text.trim().split(/[\s,;]+/).filter(Boolean).map(Number);
  return values.length >= 2 && values.length <= 24 && values.every(value => Number.isFinite(value) && value > 0 && value <= 1e9) &&
    new Set(values).size === values.length ? values.sort((a, b) => a - b) : null;
}

/** Scale the authored composition, preserving the requested total hit size. */
export function scaleDamage(damage: DefensiveScenario['damage'], raw: number): DefensiveScenario['damage'] | null {
  const entries = encounterDamageTypes.flatMap(type => {
    const value = damage[type];
    return value !== undefined ? [[type, value] as const] : [];
  });
  if (!Number.isFinite(raw) || raw <= 0 || raw > 1e9 || entries.some(([, value]) => !Number.isFinite(value) || value < 0)) return null;
  const positive = entries.filter(([, value]) => value > 0);
  const sum = positive.reduce((total, [, value]) => total + value, 0);
  if (!Number.isFinite(sum) || sum <= 0 || sum > 1e9) return null;
  let remainder = raw;
  return Object.fromEntries(positive.map(([type, amount], index) => {
    const value = index === positive.length - 1 ? remainder : Math.min(remainder, raw * (amount / sum));
    remainder -= value;
    return [type, value];
  }));
}

export function runMixedThreshold(
  builds: readonly [DefensiveBuild, DefensiveBuild], data: Poe2CalculationData, profile: Profile,
  mix: DefensiveScenario['damage'], sizes: readonly number[], enemy: number, encounter: EncounterContext,
) {
  if (builds[0].id === builds[1].id || sizes.length < 2 || sizes.length > 24 ||
      new Set(sizes).size !== sizes.length || sizes.some(size => !scaleDamage(mix, size))) throw Error('Choose two different builds and 2–24 distinct valid hit sizes.');
  const sorted = [...sizes].sort((a, b) => a - b);
  return builds.map(entry => {
    try {
      const evaluation = evaluateProfile(entry.build, data, profile, enemy, encounter);
      const pool = (id: 'life' | 'energyShield') => {
        const value = evaluation.result.resources[id].value;
        const gate = evaluateBuildMetricEligibility(evaluation, 'resources.' + id);
        return { value: gate.status === 'eligible' ? value : null, reason: gate.reasons.join(' ') };
      };
      return {
        entry, points: sorted.map(raw => ({ ...measureDefensiveHit(evaluation, scaleDamage(mix, raw)!), raw })),
        life: pool('life'), energyShield: pool('energyShield'), diagnosticCount: evaluation.result.diagnostics.length,
        conditions: evaluation.input.conditions,
      };
    } catch (error) {
      return { entry, points: sorted.map(raw => ({ raw, taken: null, preview: null, reason: String(error), byType: undefined })),
        life: { value: null, reason: String(error) }, energyShield: { value: null, reason: String(error) }, diagnosticCount: undefined, conditions: undefined };
    }
  });
}