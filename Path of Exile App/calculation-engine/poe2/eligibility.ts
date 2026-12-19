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
  readonly supportedCharacterContexts?: readonly {
    readonly className: string;
    readonly level: number;
  }[];
  readonly supportedSkillConfigurations?: readonly {
    readonly skillId: string;
    readonly parts: readonly number[];
    readonly supportSets: readonly (readonly string[])[];
  }[];
  readonly supportedReservationConfigurations?: readonly (readonly {
    readonly skillId: string;
    readonly level: number;
    readonly supportIds: readonly string[];
  }[])[];
  readonly resistancePenalties?: readonly number[];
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
    readonly resistancePenalty?: number;
    readonly skillId?: string;
    readonly skillPart?: number;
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
const attackSkill = 'Metadata/Items/Gems/SkillGemSkewer';
const spellSkill = 'Metadata/Items/Gems/SkillGemPowerSiphon';
const heavySwing = 'Metadata/Items/Gems/SupportGemHeavySwing';
const deliberation = 'Metadata/Items/Gem/SupportGemDeliberation';
const heraldOfAsh = 'Metadata/Items/Gems/SkillGemHeraldOfAsh';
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
  options: Pick<Poe2Phase4MetricScope, 'supportedCharacterContexts' |
    'supportedSkillConfigurations' | 'supportedReservationConfigurations' | 'resistancePenalties'> = {},
): Poe2Phase4MetricScope {
  return { verificationStatus: 'verified', evidenceTypes: external, fixtureIds, requiredLegality, reason, ...options };
}

const characterLegality = ['equipment', 'passives'] as const;
const offenceLegality = ['equipment', 'passives', 'skill'] as const;
const defenceLegality = ['equipment', 'passives'] as const;
const reservationLegality = ['skill', 'reservation'] as const;

const characterContexts = [
  { className: 'Ranger', level: 1 }, { className: 'Ranger', level: 2 },
  { className: 'Ranger', level: 80 }, { className: 'Ranger', level: 100 },
  { className: 'Warrior', level: 1 }, { className: 'Warrior', level: 80 },
  { className: 'Sorceress', level: 1 },
] as const;
const lifeContexts = [
  ...characterContexts,
  { className: 'Warrior', level: 3 }, { className: 'Warrior', level: 10 },
  { className: 'Warrior', level: 50 }, { className: 'Sorceress', level: 3 },
] as const;
const offenceContexts = [
  { className: 'Warrior', level: 1 }, { className: 'Warrior', level: 3 },
  { className: 'Sorceress', level: 1 }, { className: 'Sorceress', level: 3 },
] as const;
const warriorLevel10 = [{ className: 'Warrior', level: 10 }] as const;
const warriorLevel50 = [{ className: 'Warrior', level: 50 }] as const;
const armourContexts = [{ className: 'Warrior', level: 3 }, ...warriorLevel10] as const;
const noSupport = [] as const;
const offenceConfigurations = [
  { skillId: attackSkill, parts: [1], supportSets: [noSupport, [heavySwing]] },
  { skillId: spellSkill, parts: [1], supportSets: [noSupport, [deliberation]] },
] as const;
const sourceBackedReason = 'Pinned PoB2 v0.26.0 numerical fixtures establish this bounded input scope.';

/** Only the pinned, explicitly captured numerical domain is registered as external evidence. */
export const poe2Phase4MetricScope: Readonly<Record<string, Poe2Phase4MetricScope>> = Object.freeze({
  'attributes.strength': scope(characterCases, characterLegality, sourceBackedReason, { supportedCharacterContexts: characterContexts }),
  'attributes.dexterity': scope(characterCases, characterLegality, sourceBackedReason, { supportedCharacterContexts: characterContexts }),
  'attributes.intelligence': scope(characterCases, characterLegality, sourceBackedReason, { supportedCharacterContexts: characterContexts }),
  'resources.life': scope([...characterCases, ...defenceCases, ...attackCases, ...spellCases], characterLegality, sourceBackedReason, { supportedCharacterContexts: lifeContexts }),
  'resources.mana': scope(characterCases, characterLegality, sourceBackedReason, { supportedCharacterContexts: characterContexts }),
  'resources.spirit': scope(reservationCases, characterLegality, sourceBackedReason, { supportedCharacterContexts: warriorLevel50 }),
  'resources.armour': scope([...defenceCases, 'real-attack-skewer-local-rolls-no-support', 'real-attack-skewer-passive-armour-node'], defenceLegality, sourceBackedReason, { supportedCharacterContexts: armourContexts }),
  'resources.evasion': scope(defenceCases, defenceLegality, sourceBackedReason, { supportedCharacterContexts: warriorLevel10 }),
  'resources.energyShield': scope(defenceCases, defenceLegality, sourceBackedReason, { supportedCharacterContexts: warriorLevel10 }),
  'resistances.fire': scope([...characterCases, ...defenceCases], characterLegality, sourceBackedReason, { supportedCharacterContexts: [...characterContexts, ...warriorLevel10], resistancePenalties: [0, -60] }),
  'resistances.cold': scope([...characterCases, ...defenceCases], characterLegality, sourceBackedReason, { supportedCharacterContexts: [...characterContexts, ...warriorLevel10], resistancePenalties: [0, -60] }),
  'resistances.lightning': scope([...characterCases, ...defenceCases], characterLegality, sourceBackedReason, { supportedCharacterContexts: [...characterContexts, ...warriorLevel10], resistancePenalties: [0, -60] }),
  'resistances.chaos': scope([...characterCases, ...defenceCases], characterLegality, sourceBackedReason, { supportedCharacterContexts: [...characterContexts, ...warriorLevel10], resistancePenalties: [0, -60] }),
  'defences.playerAccuracy': scope([...characterCases, ...attackCases, ...spellCases], characterLegality, sourceBackedReason, { supportedCharacterContexts: [...characterContexts, ...offenceContexts] }),
  'defences.playerEvasion': scope(defenceCases, defenceLegality, sourceBackedReason, { supportedCharacterContexts: warriorLevel10 }),
  'defences.outgoingChanceToHit': scope(attackCases, offenceLegality, sourceBackedReason, { supportedCharacterContexts: [{ className: 'Warrior', level: 1 }, { className: 'Warrior', level: 3 }], supportedSkillConfigurations: [offenceConfigurations[0]] }),
  'defences.incomingChanceToHit': scope(defenceCases, defenceLegality, sourceBackedReason, { supportedCharacterContexts: warriorLevel10 }),
  'defences.chanceToEvadeIncomingHit': scope(defenceCases, defenceLegality, sourceBackedReason, { supportedCharacterContexts: warriorLevel10 }),
  'reservation.capacity': scope(reservationCases, characterLegality, sourceBackedReason, { supportedCharacterContexts: warriorLevel50 }),
  'reservation.used': scope(reservationCases, reservationLegality, sourceBackedReason, { supportedCharacterContexts: warriorLevel50,
    supportedReservationConfigurations: [[{ skillId: heraldOfAsh, level: 1, supportIds: noSupport }]] }),
  'reservation.remaining': scope(reservationCases, reservationLegality, sourceBackedReason, { supportedCharacterContexts: warriorLevel50,
    supportedReservationConfigurations: [[{ skillId: heraldOfAsh, level: 1, supportIds: noSupport }]] }),
  'offence.averageHit': scope([...attackCases, ...spellCases], offenceLegality, sourceBackedReason, { supportedCharacterContexts: offenceContexts, supportedSkillConfigurations: offenceConfigurations }),
  'offence.dps': scope([...attackCases, ...spellCases], offenceLegality, sourceBackedReason, { supportedCharacterContexts: offenceContexts, supportedSkillConfigurations: offenceConfigurations }),
  'incomingHit.afterDefences': scope(defenceCases, defenceLegality, sourceBackedReason, { supportedCharacterContexts: warriorLevel10, resistancePenalties: [0] }),
});

/** Combines runtime input validity, registered numerical evidence, and applicable build legality. */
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
    if (metricScope.supportedCharacterContexts && !metricScope.supportedCharacterContexts.some(
      candidate => candidate.className === context?.className && candidate.level === context?.level,
    )) {
      rejected = true;
      reasons.push(`Class/level ${context?.className ?? '(unknown)'}/${context?.level ?? '(unknown)'} is outside the evidenced scope for ${metricId}.`);
    }
    if (metricScope.resistancePenalties && !metricScope.resistancePenalties.includes(context?.resistancePenalty ?? NaN)) {
      rejected = true;
      reasons.push(`Resistance penalty is outside the evidenced scope for ${metricId}.`);
    }
    if (metricScope.supportedSkillConfigurations) {
      const supports = [...(context?.supportIds ?? [])].sort();
      const supported = metricScope.supportedSkillConfigurations.some(configuration =>
        configuration.skillId === context?.skillId &&
        configuration.parts.includes(context?.skillPart ?? -1) &&
        configuration.supportSets.some(supportSet => {
          const accepted = [...supportSet].sort();
          return accepted.length === supports.length && accepted.every((id, index) => id === supports[index]);
        }));
      if (!supported) {
        rejected = true;
        reasons.push('Selected skill, part, or support configuration is outside the evidenced offence subset.');
      }
    }
    if (metricScope.supportedReservationConfigurations) {
      const reservationSkills = [...(context?.reservationSkills ?? [])]
        .map(skill => ({ ...skill, supportIds: [...skill.supportIds].sort() }))
        .sort((a, b) => `${a.skillId}:${a.level}`.localeCompare(`${b.skillId}:${b.level}`));
      const supported = metricScope.supportedReservationConfigurations.some(configuration => {
        const expected = [...configuration]
          .map(skill => ({ ...skill, supportIds: [...skill.supportIds].sort() }))
          .sort((a, b) => `${a.skillId}:${a.level}`.localeCompare(`${b.skillId}:${b.level}`));
        return JSON.stringify(expected) === JSON.stringify(reservationSkills);
      });
      if (!supported) {
        rejected = true;
        reasons.push('Enabled persistent skills, levels, or supports are outside the evidenced reservation subset.');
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
