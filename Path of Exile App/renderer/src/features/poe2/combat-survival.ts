import type { Poe2DamageType } from '../../../../calculation-engine/poe2/model.ts';
import { evaluatePoe2 } from '../../../../calculation-engine/poe2/provider.ts';
import { evaluateBuildMetricEligibility, type evaluateBuild } from './evaluation.ts';

type Evaluation = ReturnType<typeof evaluateBuild>;
type MetricEligibility = ReturnType<typeof evaluateBuildMetricEligibility>;

export type IncomingDamage = Partial<Record<Poe2DamageType, number>>;

export interface LandedHitOutcome {
  readonly rawByType: IncomingDamage;
  readonly raw: number;
  readonly mitigation?: NonNullable<Evaluation['result']['incomingHit']>['byType'];
  readonly takenByType: Readonly<Record<Poe2DamageType, number | null>>;
  readonly taken: number | null;
  readonly lifeBefore: number | null;
  readonly lifeLost: number | null;
  readonly lifeRemaining: number | null;
  readonly overkill: number | null;
  readonly survives: boolean | null;
  readonly trusted: boolean;
  readonly reasons: readonly string[];
  readonly boundary: {
    readonly largestSurvivableIntegerHit: number;
    readonly firstLethalIntegerHit: number;
    readonly damage: IncomingDamage;
    readonly takenBelow: number;
    readonly takenAt: number;
  } | null;
  readonly boundaryReason?: string;
}

const damageTypes: readonly Poe2DamageType[] = ['physical', 'fire', 'cold', 'lightning', 'chaos'];
const maximumHit = 1_000_000_000;

function validDamage(damage: IncomingDamage): boolean {
  const entries = Object.entries(damage);
  return entries.length > 0 && entries.every(([type, value]) =>
    damageTypes.includes(type as Poe2DamageType) && typeof value === 'number' &&
    Number.isFinite(value) && value >= 0 && value <= maximumHit) &&
    entries.reduce((sum, [, value]) => sum + Number(value), 0) <= maximumHit;
}

function eligibility(evaluation: Evaluation, result: Evaluation['result'], id: string): MetricEligibility {
  return evaluateBuildMetricEligibility({ ...evaluation, result }, id);
}

function uniqueReasons(values: readonly (string | undefined)[]): string[] {
  return values.filter((value): value is string => !!value)
    .filter((value, index, all) => all.indexOf(value) === index);
}

function forward(evaluation: Evaluation, damage: IncomingDamage) {
  const evaluated = evaluatePoe2({ ...evaluation.input, incomingHit: { damage } });
  const result = evaluated.result;
  const hitEligibility = eligibility(evaluation, result, 'incomingHit.afterDefences');
  const lifeEligibility = eligibility(evaluation, result, 'resources.life');
  const esEligibility = eligibility(evaluation, result, 'resources.energyShield');
  // Ward has no independent comparison scope in this engine yet. Its runtime
  // zero is usable only when the engine has no unresolved Ward input.
  const wardRuntime = result.validity['resources.ward'];
  const hit = result.incomingHit;
  const life = result.resources.life.value;
  const energyShield = result.resources.energyShield.value;
  const ward = result.resources.ward.value;
  const taken = hit?.afterDefences;
  const trusted = hitEligibility.status === 'eligible' && lifeEligibility.status === 'eligible' &&
    esEligibility.status === 'eligible' && wardRuntime?.status === 'verified' &&
    typeof taken === 'number' && Number.isFinite(taken) && typeof life === 'number' &&
    Number.isFinite(life) && life > 0 && energyShield === 0 && ward === 0;
  const reasons = uniqueReasons([
    ...hitEligibility.reasons,
    ...lifeEligibility.reasons,
    ...esEligibility.reasons,
    ...(wardRuntime?.reasons ?? []),
    energyShield !== 0 ? 'Energy Shield routing is outside this life-only survival result.' : undefined,
    ward !== 0 ? 'Ward routing is outside this life-only survival result.' : undefined,
  ]);
  if (!trusted || !hit) {
    return { result, hitEligibility, lifeEligibility, trusted: false, reasons,
      taken: typeof taken === 'number' && Number.isFinite(taken) ? taken : null,
      life: typeof life === 'number' && Number.isFinite(life) ? life : null,
      energyShield, ward };
  }
  return { result, hitEligibility, lifeEligibility, trusted: true, reasons, taken, life,
    energyShield, ward };
}

/**
 * Evaluates a landed hit against one actual evaluateBuild result. Pool routing is
 * intentionally limited to a verified Life-only character with no Energy Shield
 * or Ward; unsupported routes retain mitigation evidence but withhold survival.
 */
export function evaluateLandedHitSurvival(
  evaluation: Evaluation,
  damage: IncomingDamage,
): LandedHitOutcome {
  if (!validDamage(damage)) {
    return {
      rawByType: damage,
      raw: Object.values(damage).reduce((sum, value) => sum + (typeof value === 'number' ? value : 0), 0),
      takenByType: { physical: null, fire: null, cold: null, lightning: null, chaos: null },
      taken: null, lifeBefore: null, lifeLost: null, lifeRemaining: null, overkill: null,
      survives: null, trusted: false, reasons: ['Enter a finite, non-negative damage mix totaling at most 1,000,000,000.'],
      boundary: null, boundaryReason: 'A valid damage mix is required.',
    };
  }

  const measured = forward(evaluation, damage);
  const byType = measured.result.incomingHit?.byType;
  const { life, taken } = measured;
  const raw = Object.values(damage).reduce((sum, value) => sum + (value ?? 0), 0);
  const known = measured.hitEligibility.status === 'eligible';
  const base: LandedHitOutcome = {
    rawByType: damage, raw,
    ...(known && byType ? { mitigation: byType } : {}),
    takenByType: Object.fromEntries(damageTypes.map(type =>
      [type, known ? byType?.[type].afterDefences ?? null : null])) as LandedHitOutcome['takenByType'],
    taken: known ? taken : null,
    lifeBefore: measured.lifeEligibility.status === 'eligible' ? life : null,
    lifeLost: null, lifeRemaining: null, overkill: null, survives: null,
    trusted: false, reasons: measured.reasons, boundary: null,
  };
  if (!measured.trusted || life === null || taken === null || !byType) {
    return { ...base, boundaryReason: 'Survival needs verified mitigation, Life and life-only pool routing.' };
  }
  const hit = { ...base, trusted: true, lifeLost: Math.min(life, taken),
    lifeRemaining: Math.max(0, life - taken), overkill: Math.max(0, taken - life), survives: taken < life };
  if (raw === 0) return { ...hit, boundaryReason: 'A zero hit has no proportions to scale.' };

  // With fixed proportions, applied defence, resistances and nonnegative
  // multipliers, Armour reduction can only decrease as the hit grows. Each
  // rounded term, and therefore the sum, is nondecreasing. Exclude other routes.
  if (damageTypes.some(type => {
    const stage = byType[type].stages;
    return (damage[type] ?? 0) > 0 && (!stage || stage.takenMultiplier < 0 ||
      stage.resistance > 100 || stage.appliedDefence < 0);
  })) return { ...hit, boundaryReason: 'A monotone damage profile could not be established.' };
  const scale = (amount: number): IncomingDamage => Object.fromEntries(damageTypes.map(type =>
    [type, (damage[type] ?? 0) * amount / raw]));
  const probe = (amount: number) => {
    const result = forward(evaluation, scale(amount));
    return result.trusted && result.life === life ? result.taken : null;
  };
  const unavailable = { ...hit, boundaryReason: 'The forward calculation could not verify both adjacent hits.' };
  let low = 0;
  let high = maximumHit;
  const maximumTaken = probe(high);
  if (maximumTaken === null) return unavailable;
  if (maximumTaken < life) return { ...hit,
    boundaryReason: 'No lethal integer hit found through 1,000,000,000 raw damage. No finite boundary is reported.' };
  while (low + 1 < high) {
    const middle = Math.floor((low + high) / 2);
    const loss = probe(middle);
    if (loss === null) return unavailable;
    if (loss < life) low = middle;
    else high = middle;
  }
  const takenBelow = probe(low);
  const takenAt = probe(high);
  if (takenBelow === null || takenAt === null || takenBelow >= life || takenAt < life) return unavailable;
  return { ...hit, boundary: { largestSurvivableIntegerHit: low, firstLethalIntegerHit: high,
    damage: scale(high), takenBelow, takenAt } };
}
