import type { Poe2CalculationResult } from './model.ts';

export type Poe2Phase4LegalityState = 'verified' | 'illegal' | 'unknown';
export type Poe2Phase4LegalityDomain = 'equipment' | 'passives' | 'skill' | 'reservation';
export type Poe2Phase4EvidenceType =
  | 'game-observed'
  | 'pinned-external-reference'
  | 'source-backed-independent-calculation'
  | 'synthetic-analytical';
export type Poe2Phase4EligibilityStatus = 'eligible' | 'rejected' | 'unknown';

export interface Poe2Phase4MetricScope {
  readonly verificationStatus: 'verified' | 'open';
  readonly evidenceTypes: readonly Poe2Phase4EvidenceType[];
  readonly fixtureIds: readonly string[];
  readonly requiredLegality: readonly Poe2Phase4LegalityDomain[];
  readonly requireMechanicProfile?: boolean;
  readonly requireReservationProfile?: boolean;
  readonly characterDomain?: 'released-level-1-100';
  readonly supportedCharacterContexts?: readonly {
    readonly className: string;
    readonly level: number;
  }[];
  readonly supportedSkillConfigurations?: readonly {
    readonly skillId: string;
    readonly skillDefinitionId: string;
    readonly statSetId: string;
    readonly parts: readonly number[];
    readonly supportSets: readonly (readonly string[])[];
  }[];
  readonly supportedReservationConfigurations?: readonly (readonly {
    readonly skillId: string;
    readonly level: number;
    readonly supportIds: readonly string[];
  }[])[];
  readonly resistancePenalties?: readonly number[];
  readonly resistancePenaltyDomain?: 'finite-negative-200-to-zero';
  readonly reason: string;
}

export interface Poe2Phase4MetricEligibility {
  readonly status: Poe2Phase4EligibilityStatus;
  readonly metricId: string;
  readonly runtimeStatus: Poe2CalculationResult['validity'][string]['status'] | 'missing';
  readonly verificationStatus: Poe2Phase4MetricScope['verificationStatus'] | 'unsupported';
  readonly reasons: readonly string[];
}

export interface Poe2Phase4EligibilityRequest {
  readonly result: Poe2CalculationResult;
  readonly metricId: string;
  readonly legality?: Partial<Record<Poe2Phase4LegalityDomain, Poe2Phase4LegalityState>>;
  readonly comparisonContextMatches?: boolean;
  readonly context?: {
    readonly className?: string;
    readonly level?: number;
    readonly characterIdentityValid?: boolean;
    readonly resistancePenalty?: number;
    readonly skillId?: string;
    readonly skillPart?: number;
    readonly skillDefinitionId?: string;
    readonly statSetId?: string;
    readonly supportIds?: readonly string[];
    readonly reservationSkills?: readonly {
      readonly skillId: string;
      readonly level: number;
      readonly supportIds: readonly string[];
    }[];
  };
}

const external = ['pinned-external-reference'] as const;
const characterCases = ['ranger-level-1', 'ranger-level-2', 'ranger-level-80', 'ranger-level-100',
  'warrior-level-1', 'warrior-level-80', 'sorceress-level-1', 'ranger-strength-reward-only',
  'ranger-dexterity-reward-only', 'sorceress-intelligence-reward-only',
  'ranger-campaign-rewards-endgame-penalty'] as const;
const defenceCases = ['real-geared-armour-evasion-energy-shield-and-hits'] as const;
const attackCases = ['real-attack-skewer-level-one-plain-sword',
  'real-attack-skewer-level-one-at-level-three', 'real-attack-skewer-level-two-plain-sword',
  'real-attack-skewer-local-rolls-no-support', 'real-attack-skewer-local-rolls-and-heavy-swing',
  'real-attack-skewer-global-damage-30', 'real-attack-skewer-passive-armour-node'] as const;
const spellCases = ['real-spell-power-siphon-level-one-plain',
  'real-spell-power-siphon-level-one-deliberation', 'real-spell-power-siphon-level-two',
  'real-spell-power-siphon-level-one-at-level-three'] as const;
const reservationCases = ['real-spirit-herald-of-ash-with-three-rewards'] as const;

function scope(
  fixtureIds: readonly string[],
  requiredLegality: readonly Poe2Phase4LegalityDomain[],
  reason: string,
  options: Pick<Poe2Phase4MetricScope, 'characterDomain' | 'supportedCharacterContexts' |
    'supportedSkillConfigurations' | 'supportedReservationConfigurations' | 'resistancePenalties' |
    'resistancePenaltyDomain' | 'requireMechanicProfile' | 'requireReservationProfile'> = {},
): Poe2Phase4MetricScope {
  return { verificationStatus: 'verified', evidenceTypes: external, fixtureIds, requiredLegality, reason, ...options };
}

const characterLegality = ['equipment', 'passives'] as const;
const offenceLegality = ['equipment', 'passives', 'skill', 'reservation'] as const;
const defenceLegality = ['equipment', 'passives'] as const;
// Reservation legality checks every enabled persistent group's own skill and
// support requirements. The separately selected offensive skill can be absent.
const reservationLegality = ['reservation'] as const;
const remainingReservationLegality = ['equipment', 'passives', 'reservation'] as const;

const sourceBackedReason = 'Pinned PoB2 v0.26.0 numerical fixtures establish this bounded input scope.';
const progressionReason = 'Pinned class records and common progression rules are checked against PoB2 across all released classes and boundary levels.';
const defenceReason = 'Common rating and directional evasion rules are source-backed and checked against pinned PoB2 character and nonzero equipment cases.';
// The released class identities are the filtered RePoE character catalogue,
// not the twelve raw character records (which also include unreleased classes).
const releasedClasses = new Set(['Witch', 'Ranger', 'Duelist', 'Shadow', 'Warrior',
  'Sorceress', 'Huntress', 'Mercenary', 'Monk', 'Druid']);
const progressionDomain = { characterDomain: 'released-level-1-100' } as const;
const resistanceDomain = { ...progressionDomain, resistancePenaltyDomain: 'finite-negative-200-to-zero' } as const;
const progressionCases = [...characterCases, ...[...releasedClasses].flatMap(className =>
  [1, 2, 37, 99, 100].map(level => `phase33-${className.toLowerCase()}-${level}`))];
const resistanceCases = [...progressionCases, ...[...releasedClasses].flatMap(className =>
  [37, 120].map(penalty => `phase33-${className.toLowerCase()}-37-penalty-${penalty}`))];

/** Only the pinned, explicitly captured numerical domain is registered as external evidence. */
export const poe2Phase4MetricScope: Readonly<Record<string, Poe2Phase4MetricScope>> = Object.freeze({
  'attributes.strength': scope(progressionCases, characterLegality, progressionReason, progressionDomain),
  'attributes.dexterity': scope(progressionCases, characterLegality, progressionReason, progressionDomain),
  'attributes.intelligence': scope(progressionCases, characterLegality, progressionReason, progressionDomain),
  'resources.life': scope([...progressionCases, ...defenceCases, ...attackCases, ...spellCases], characterLegality, progressionReason, progressionDomain),
  'resources.mana': scope(progressionCases, characterLegality, progressionReason, progressionDomain),
  'resources.spirit': scope(reservationCases, characterLegality, progressionReason, progressionDomain),
  'resources.armour': scope([...progressionCases, ...defenceCases, 'real-attack-skewer-local-rolls-no-support', 'real-attack-skewer-passive-armour-node'], defenceLegality, defenceReason, progressionDomain),
  'resources.evasion': scope([...progressionCases, ...defenceCases], defenceLegality, defenceReason, progressionDomain),
  'resources.energyShield': scope([...progressionCases, ...defenceCases], defenceLegality, defenceReason, progressionDomain),
  'resistances.fire': scope([...resistanceCases, ...defenceCases], characterLegality, defenceReason, resistanceDomain),
  'resistances.cold': scope([...resistanceCases, ...defenceCases], characterLegality, defenceReason, resistanceDomain),
  'resistances.lightning': scope([...resistanceCases, ...defenceCases], characterLegality, defenceReason, resistanceDomain),
  'resistances.chaos': scope([...resistanceCases, ...defenceCases], characterLegality, defenceReason, progressionDomain),
  'defences.playerAccuracy': scope([...progressionCases, ...attackCases, ...spellCases], characterLegality, progressionReason, progressionDomain),
  'defences.playerEvasion': scope([...progressionCases, ...defenceCases], defenceLegality, defenceReason, progressionDomain),
  'defences.outgoingChanceToHit': scope([...attackCases, 'phase33-monk-10-real-attack-skewer-level-one-plain-sword'], offenceLegality, sourceBackedReason, { ...progressionDomain, requireMechanicProfile: true }),
  'defences.incomingChanceToHit': scope(defenceCases, defenceLegality, defenceReason, progressionDomain),
  'defences.chanceToEvadeIncomingHit': scope(defenceCases, defenceLegality, defenceReason, progressionDomain),
  'reservation.capacity': scope(reservationCases, characterLegality, progressionReason, progressionDomain),
  'reservation.used': scope(reservationCases, reservationLegality, sourceBackedReason, { ...progressionDomain, requireReservationProfile: true }),
  'reservation.remaining': scope(reservationCases, remainingReservationLegality, sourceBackedReason, { ...progressionDomain, requireReservationProfile: true }),
  'offence.averageHit': scope([...attackCases, ...spellCases, 'phase33-monk-10-real-attack-skewer-level-one-plain-sword', 'phase33-monk-10-real-spell-power-siphon-level-one-plain'], offenceLegality, sourceBackedReason, { ...progressionDomain, requireMechanicProfile: true }),
  'offence.dps': scope([...attackCases, ...spellCases, 'phase33-monk-10-real-attack-skewer-level-one-plain-sword', 'phase33-monk-10-real-spell-power-siphon-level-one-plain'], offenceLegality, sourceBackedReason, { ...progressionDomain, requireMechanicProfile: true }),
  'offence.dotPerSecond': {
    ...scope(['initial-contagion-no-spread'], offenceLegality,
      'Initial unlinked Contagion debuff on one target, before Decay or spread.', progressionDomain),
    evidenceTypes: ['source-backed-independent-calculation'],
  },
  'incomingHit.afterDefences': scope(defenceCases, defenceLegality, defenceReason, resistanceDomain),
});

/** Conditional rule decision over supplied legality and context. This function does not
 * validate a canonical build or its source catalogs. UI callers should use the
 * renderer's evaluateBuildForMetric or evaluateBuildMetricEligibility with an
 * evaluateBuild result to obtain independently derived legality. */
export function evaluatePoe2Phase4Eligibility(
  request: Poe2Phase4EligibilityRequest,
): Poe2Phase4MetricEligibility {
  const { result, metricId } = request;
  const runtime = result.validity[metricId];
  const metricScope = poe2Phase4MetricScope[metricId];
  const reasons: string[] = [];
  let rejected = false;

  if (!metricScope) {
    rejected = true;
    reasons.push(`Metric ${metricId} is outside the registered Phase 4 objective subset.`);
  }
  if (!runtime) {
    reasons.push('Runtime input validity is unavailable for this metric.');
  } else if (runtime.status === 'illegal') {
    rejected = true;
    reasons.push(...runtime.reasons);
  } else if (runtime.status !== 'verified') {
    reasons.push(...runtime.reasons);
  }

  if (metricScope) {
    const context = request.context;
    if (metricScope.characterDomain && (
      !context?.className || !releasedClasses.has(context.className) ||
      !Number.isInteger(context.level) || context.level! < 1 || context.level! > 100 ||
      context.characterIdentityValid === false ||
      result.characterIdentity?.className !== context.className || result.characterIdentity?.level !== context.level
    )) {
      rejected = true;
      reasons.push('A matching released class and integer level 1–100 are required.');
    }
    if (metricScope.supportedCharacterContexts && !metricScope.supportedCharacterContexts.some(
      candidate => candidate.className === context?.className && candidate.level === context?.level,
    )) {
      rejected = true;
      reasons.push(`Class/level ${context?.className ?? '(unknown)'}/${context?.level ?? '(unknown)'} is outside the evidenced scope for ${metricId}.`);
    }
    if (metricScope.supportedCharacterContexts && context?.className !== undefined && context.level !== undefined && (
      result.characterIdentity?.className !== context?.className ||
      result.characterIdentity?.level !== context?.level ||
      context?.characterIdentityValid === false
    )) {
      rejected = true;
      reasons.push('Calculated character identity does not match the requested context.');
    }
    if (metricScope.resistancePenalties && !metricScope.resistancePenalties.includes(context?.resistancePenalty ?? NaN)) {
      rejected = true;
      reasons.push(`Resistance penalty is outside the evidenced scope for ${metricId}.`);
    }
    if (metricScope.resistancePenaltyDomain && (
      typeof context?.resistancePenalty !== 'number' || !Number.isFinite(context.resistancePenalty) ||
      context.resistancePenalty < -200 || context.resistancePenalty > 0 ||
      context.resistancePenalty !== result.resistancePenalty
    )) {
      rejected = true;
      reasons.push('A matching elemental resistance penalty from −200 to 0 is required.');
    }
    if (metricId === 'offence.dotPerSecond') {
      if (!result.dot || result.dot.skillId !== context?.skillId || context.skillPart !== 1 ||
          context.skillDefinitionId !== 'contagion' || context.statSetId !== 'ContagionPlayer' ||
          context.supportIds?.length !== 0) {
        reasons.push('An exact, unlinked initial Contagion application is required.');
      }
    }
    if (metricScope.requireMechanicProfile) {
      const identity = result.skillIdentity;
      const profile = identity?.mechanicProfile;
      if (!context?.skillId || !context.skillDefinitionId || !context.statSetId ||
          !Number.isInteger(context.skillPart) || context.skillPart! < 1 || !context.supportIds || !identity || !profile) {
        if (!identity && context?.supportIds) rejected = true;
        reasons.push('Exact source-backed skill profile and support identity are required.');
      } else {
        if (identity.skillId !== context.skillId || identity.skillPart !== context.skillPart ||
            identity.skillDefinitionId !== context.skillDefinitionId || identity.statSetId !== context.statSetId ||
            (identity.supportMechanicsVerified && JSON.stringify(identity.supportIds ?? []) !== JSON.stringify([...context.supportIds].sort())) ||
            profile.definitionId !== identity.skillDefinitionId || profile.statSetId !== identity.statSetId) {
          rejected = true;
          reasons.push('Calculated skill profile or support identity does not match the requested context.');
        }
        if (new Set(context.supportIds).size !== context.supportIds.length) {
          rejected = true;
          reasons.push('Selected support identities must be unique.');
        }
        if (!identity.supportMechanicsVerified) reasons.push('Selected support mechanics are not verified.');
        reasons.push(...profile.hitReasons);
        if (metricId === 'offence.dps') reasons.push(...profile.dpsReasons);
        if (metricId === 'defences.outgoingChanceToHit' && profile.formula !== 'weapon') {
          rejected = true;
          reasons.push('Outgoing accuracy requires a weapon attack profile.');
        }
      }
    }
    if (metricScope.requireReservationProfile) {
      if (!context?.reservationSkills) reasons.push('The enabled persistent skill configuration is not established.');
      if (context?.reservationSkills) {
        const calculated = result.reservation.groups.map(group =>
          JSON.stringify([group.skillId, group.level, (group.supports ?? []).map(s => s.id).sort()])).sort();
        const requested = context.reservationSkills.map(group =>
          JSON.stringify([group.skillId, group.level, [...group.supportIds].sort()])).sort();
        if (JSON.stringify(calculated) !== JSON.stringify(requested)) {
          rejected = true;
          reasons.push('Calculated persistent skill identities do not match the requested context.');
        }
      }
      for (const group of result.reservation.groups) {
        if (!group.skillId || !group.statSetId || !Number.isInteger(group.level) || group.level < 1 ||
            group.cost === null || !Number.isFinite(group.cost) || group.cost < 0) {
          reasons.push(`Reservation source ${group.sourceId} lacks a complete selected stat set, level, or cost.`);
        }
        for (const support of group.supports ?? []) {
          if (!Number.isInteger(support.level) || support.level! < 1 || support.unresolved?.length) {
            reasons.push(`Reservation support ${support.id} is unresolved.`);
          }
        }
      }
    }
    if (metricScope.verificationStatus !== 'verified') reasons.push(metricScope.reason);
    for (const domain of metricScope.requiredLegality) {
      const state = request.legality?.[domain];
      if (state === 'illegal') {
        rejected = true;
        reasons.push(`${domain} legality is failed.`);
      } else if (state !== 'verified') {
        reasons.push(`${domain} legality is not established.`);
      }
    }
  }
  if (request.comparisonContextMatches === false) reasons.push('Comparison contexts do not match.');

  const status = rejected ? 'rejected'
    : reasons.length ? 'unknown' : 'eligible';
  return {
    status,
    metricId,
    runtimeStatus: runtime?.status ?? 'missing',
    verificationStatus: metricScope?.verificationStatus ?? 'unsupported',
    reasons: [...new Set(reasons)],
  };
}

export function isPoe2Phase4MetricEligible(
  result: Poe2CalculationResult,
  metricId: string,
  legality?: Partial<Record<Poe2Phase4LegalityDomain, Poe2Phase4LegalityState>>,
): boolean {
  return evaluatePoe2Phase4Eligibility({ result, metricId, ...(legality ? { legality } : {}) }).status === 'eligible';
}
