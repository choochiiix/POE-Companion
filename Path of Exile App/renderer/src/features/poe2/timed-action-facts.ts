import { calculatePoe2UpfrontManaCost } from '../../../../calculation-engine/poe2/upfront-mana-cost.ts';
import type { TimingTerm } from '../../../../calculation-engine/poe2/delivery.ts';
import { type evaluateBuild, evaluateBuildMetricEligibility } from './evaluation.ts';

export type TimedActionEvaluation = ReturnType<typeof evaluateBuild>;

export type TimedActionFacts = {
  readonly status: 'ready';
  readonly skillName: string;
  readonly intervalMs: number;
  readonly releaseDelayMs: number;
  readonly manaCapacity: number;
  readonly manaCost: number;
  readonly damagePerAction: number;
  readonly hitsPerUse: number;
  readonly limitations: readonly string[];
} | {
  readonly status: 'blocked';
  readonly reasons: readonly string[];
};

/** A single stored-use cooldown constrains repeat starts; multi-use state is blocked. */
export function timedActionIntervalMs(rate: number, terms: readonly TimingTerm[]): number | undefined {
  if (!Number.isFinite(rate) || rate <= 0) return;
  const cooldowns = terms.filter(term => term.storedUses !== undefined);
  if (cooldowns.length > 1 || cooldowns.some(term => term.storedUses !== 1 ||
      !Number.isFinite(term.seconds) || term.seconds <= 0)) return;
  return Math.max(1000 / rate, cooldowns[0] ? cooldowns[0].seconds * 1000 : 0);
}

/** Resolve only facts already present on one production build evaluation. */
export function timedActionFacts(evaluation: TimedActionEvaluation): TimedActionFacts {
  const reasons: string[] = [];
  const skill = evaluation.input.skill;
  const offence = evaluation.result.offence;
  if (!skill || !offence) reasons.push('Select a calculated active skill with known timing and damage.');
  if (evaluation.legality.skill !== 'verified') reasons.push('The selected skill must pass the production legality gate.');
  if (evaluation.legality.equipment !== 'verified') reasons.push('Equipment legality must be verified before using its cadence.');
  if (evaluation.legality.passives !== 'verified') reasons.push('Passive legality must be verified before using its cadence.');
  if (evaluateBuildMetricEligibility(evaluation, 'offence.averageHit').status !== 'eligible') {
    reasons.push(...evaluateBuildMetricEligibility(evaluation, 'offence.averageHit').reasons);
  }
  if (evaluateBuildMetricEligibility(evaluation, 'offence.dps').status !== 'eligible') {
    reasons.push(...evaluateBuildMetricEligibility(evaluation, 'offence.dps').reasons);
  }
  const mana = evaluateBuildMetricEligibility(evaluation, 'resources.mana');
  if (mana.status !== 'eligible') reasons.push(...mana.reasons);
  if (evaluation.result.validity['resources.mana']?.status !== 'verified' ||
      evaluation.result.resources.mana.value === null) {
    reasons.push(...(evaluation.result.validity['resources.mana']?.reasons ?? ['Maximum Mana is unavailable.']));
  }
  if (evaluation.result.skillManaCost.value === null ||
      evaluation.result.validity.skillManaCost?.status !== 'verified' || !skill?.upfrontManaCost) {
    reasons.push('A verified flat upfront Mana cost is required.');
  }
  if (!offence || offence.rate === null || !Number.isFinite(offence.rate) || offence.rate <= 0) {
    reasons.push('A finite, verified action rate is required.');
  }
  if (skill?.cooldownSeconds !== undefined) {
    reasons.push('This skill has a cooldown rate that the single-action window does not resolve.');
  }
  const recharge = evaluation.input.componentTiming?.terms.filter(term => term.storedUses !== undefined) ?? [];
  if (recharge.some(term => term.storedUses !== 1)) {
    reasons.push('Multiple stored uses are visible; opening burst and repeated recharge are not yet combined.');
  }
  if (reasons.length || !skill || !offence || offence.rate === null ||
      evaluation.result.resources.mana.value === null || evaluation.result.skillManaCost.value === null) {
    return { status: 'blocked', reasons: [...new Set(reasons)] };
  }
  const manaCost = calculatePoe2UpfrontManaCost(skill.upfrontManaCost!);
  const iceNovaDirectProfile = skill.skillDefinitionId === 'ice_nova' &&
    skill.statSetId === 'IceNovaPlayer' && evaluation.result.skillIdentity?.statSetId === 'IceNovaPlayer' &&
    evaluation.result.skillIdentity?.skillDefinitionId === 'ice_nova' &&
    skill.mechanicProfile?.definitionId === 'ice_nova' && skill.mechanicProfile.actor === 'player' &&
    skill.mechanicProfile.delivery === 'spell' &&
    skill.mechanicProfile.dpsReasons.length === 0;
  // A verified rate or projectile count does not establish the time of impact.
  // Only a direct player-centred Nova has a reviewed zero-travel release here.
  if (!iceNovaDirectProfile || evaluation.context.nearFrostbolt !== false ||
      evaluation.context.skillInfusion !== 'none' || evaluation.context.supportIds.length) {
    return { status: 'blocked', reasons: ['The selected action lacks a reviewed payment, release and impact sequence.'] };
  }
  // This scenario explicitly fixes one target inside one player-centred nova.
  // A different contact count cannot inherit this release/impact schedule.
  const hitsPerUse = 1;
  if (manaCost === undefined || manaCost !== evaluation.result.skillManaCost.value) {
    return { status: 'blocked', reasons: ['The displayed Mana cost does not match the selected skill cost facts.'] };
  }
  if ((offence.delivery && offence.delivery.hitsPerUse !== hitsPerUse) ||
      (skill.hitsPerUse !== undefined && skill.hitsPerUse !== hitsPerUse)) {
    return { status: 'blocked', reasons: ['Only one contact per direct player-centred nova is modeled.'] };
  }
  const intervalMs = timedActionIntervalMs(offence.rate, recharge);
  if (intervalMs === undefined) {
    return { status: 'blocked', reasons: ['Cooldown evidence is ambiguous for this selected skill.'] };
  }
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) {
    return { status: 'blocked', reasons: ['A positive action interval could not be derived.'] };
  }
  return { status: 'ready', skillName: offence.skillName ?? skill.name ?? skill.id, intervalMs,
    releaseDelayMs: 1000 / offence.rate,
    manaCapacity: evaluation.result.resources.mana.value,
    manaCost, damagePerAction: offence.averageHit, hitsPerUse,
    limitations: [
      'This scenario assumes one contact on a living target inside each nova and a chosen starting Mana amount.',
      'Only verified flat upfront Mana cost is charged. Channel, ongoing and other resource costs are excluded.',
      'Continuous Mana recovery is a scenario input. No contact beyond the verified hits per use is counted.',
      'A paid action releases when its evaluated use interval completes. Cast time and window endpoints are distinct.',
      'No indefinite sustain is assumed. Multiple stored uses and trigger sequences remain unresolved.',
    ] };
}
