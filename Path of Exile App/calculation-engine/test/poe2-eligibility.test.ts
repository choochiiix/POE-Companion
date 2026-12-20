import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePoe2,
  evaluatePoe2Phase4Eligibility,
  isPoe2MetricAuthoritative,
  isPoe2MetricInputComplete,
  poe2Rules,
} from '../poe2/index.ts';
import { poe2CampaignRewardIds } from '../poe2/model.ts';
import { poe2RuleRegistry } from '../poe2/rules.ts';
import type { Poe2CampaignRewardState, Poe2CalculationInput } from '../poe2/model.ts';

const allRewardsAbsent = Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) as Poe2CampaignRewardState;
const input: Poe2CalculationInput = {
  version: 1,
  ruleset: poe2Rules.id,
  sources: [],
  pools: {},
  character: {
    className: 'Ranger', level: 1,
    baseAttributes: { strength: 7, dexterity: 15, intelligence: 7 },
    baseLife: 16, baseMana: 30,
  },
  campaignRewards: allRewardsAbsent,
};
const rangerLevelOne = { className: 'Ranger', level: 1 } as const;

test('runtime completeness and a supported context still require explicit legality', () => {
  const result = calculatePoe2(input);
  assert.equal(result.validity['resources.life']?.status, 'verified');
  assert.equal(isPoe2MetricInputComplete(result, 'resources.life'), true);
  assert.equal(isPoe2MetricAuthoritative(result, 'resources.life'), false);

  const eligibility = evaluatePoe2Phase4Eligibility({
    result, metricId: 'resources.life', context: rangerLevelOne,
  });
  assert.equal(eligibility.status, 'unknown');
  assert.equal(eligibility.runtimeStatus, 'verified');
  assert.equal(eligibility.verificationStatus, 'verified');
  assert.ok(eligibility.reasons.includes('equipment legality is not established.'));
  assert.ok(eligibility.reasons.includes('passives legality is not established.'));
});

test('progression eligibility accepts the supported domain and checks the calculated identity', () => {
  const result = calculatePoe2(input);
  const eligible = evaluatePoe2Phase4Eligibility({
    result,
    metricId: 'resources.life',
    legality: { equipment: 'verified', passives: 'verified' },
    comparisonContextMatches: true,
    context: rangerLevelOne,
  });
  assert.equal(eligible.status, 'eligible');
  assert.deepEqual(eligible.reasons, []);

  const otherResult = calculatePoe2({ ...input, character: { ...input.character!, level: 3 } });
  const otherLevel = evaluatePoe2Phase4Eligibility({
    result: otherResult,
    metricId: 'resources.life',
    legality: { equipment: 'verified', passives: 'verified' },
    context: { className: 'Ranger', level: 3 },
  });
  assert.equal(otherLevel.status, 'eligible');
  const mismatchedIdentity = evaluatePoe2Phase4Eligibility({ result, metricId: 'resources.life',
    legality: { equipment: 'verified', passives: 'verified' }, context: { className: 'Ranger', level: 3 } });
  assert.equal(mismatchedIdentity.status, 'rejected');
  for (const context of [{ className: 'Templar', level: 1 }, { className: 'Ranger', level: 101 },
    { className: 'Ranger', level: 1, characterIdentityValid: false }]) {
    assert.equal(evaluatePoe2Phase4Eligibility({ result, metricId: 'resources.life',
      legality: { equipment: 'verified', passives: 'verified' }, context }).status, 'rejected');
  }
});

test('rules registry records bounded Phase 4 evidence, context, and legality', () => {
  const rule = poe2RuleRegistry.rules.find(row => row.id === 'validity.phase4-objective-eligibility');
  assert.equal(poe2RuleRegistry.version, 4);
  assert.equal(rule?.status, 'conditional');
  assert.equal(rule?.formulaId, 'runtime-evidence-legality-context-gate-v1');
  assert.ok(rule?.tests.includes('PoE2 Phase 3.2: runtime completeness remains separate from bounded evidence, exact context, and legality eligibility'));
});

test('incomplete and illegal runtime outcomes cannot receive Phase 4 eligibility', () => {
  const result = calculatePoe2({ ...input, campaignRewards: {} });
  const incomplete = evaluatePoe2Phase4Eligibility({
    result, metricId: 'resources.life', context: rangerLevelOne,
  });
  assert.equal(incomplete.status, 'unknown');

  const completeResult = calculatePoe2(input);
  const illegalResult = {
    ...completeResult,
    validity: {
      ...completeResult.validity,
      'resources.life': { status: 'illegal' as const, reasons: ['Synthetic illegal requirement.'] },
    },
  };
  const illegal = evaluatePoe2Phase4Eligibility({
    result: illegalResult,
    metricId: 'resources.life',
    legality: { equipment: 'verified', passives: 'verified' },
    context: rangerLevelOne,
  });
  assert.equal(illegal.status, 'rejected');
  assert.ok(illegal.reasons.includes('Synthetic illegal requirement.'));

  const mismatched = evaluatePoe2Phase4Eligibility({
    result: completeResult,
    metricId: 'resources.life',
    legality: { equipment: 'verified', passives: 'verified' },
    context: rangerLevelOne,
    comparisonContextMatches: false,
  });
  assert.equal(mismatched.status, 'unknown');
  assert.ok(mismatched.reasons.includes('Comparison contexts do not match.'));
});

test('unregistered objectives are rejected while known-zero metrics remain numerically complete', () => {
  const result = calculatePoe2(input);
  assert.equal(result.resources.armour.value, 0);
  assert.equal(isPoe2MetricInputComplete(result, 'resources.armour'), true);
  assert.equal(isPoe2MetricAuthoritative(result, 'resources.armour'), false);
  assert.equal(evaluatePoe2Phase4Eligibility({ result, metricId: 'custom.metric' }).status, 'rejected');
});

test('missing offence and reservation contexts cannot establish eligibility', () => {
  const result = calculatePoe2(input);
  const verified = { status: 'verified' as const, reasons: [] };
  const withMetrics = { ...result, validity: { ...result.validity,
    'offence.averageHit': verified, 'reservation.used': verified } };
  const legality = { equipment: 'verified', passives: 'verified', skill: 'verified',
    reservation: 'verified' } as const;
  assert.equal(evaluatePoe2Phase4Eligibility({ result: withMetrics, metricId: 'offence.averageHit',
    legality, context: rangerLevelOne }).status, 'unknown');
  const reservation = evaluatePoe2Phase4Eligibility({ result: { ...withMetrics,
    characterIdentity: { className: 'Warrior', level: 50 } },
    metricId: 'reservation.used', legality, context: { className: 'Warrior', level: 50 } });
  assert.equal(reservation.status, 'unknown');
  assert.ok(reservation.reasons.includes('The enabled persistent skill configuration is not established.'));
});

test('reservation eligibility binds requested skills to calculated groups', () => {
  const result = calculatePoe2(input);
  const withMetric = { ...result, validity: { ...result.validity,
    'reservation.used': { status: 'verified' as const, reasons: [] } } };
  const reservation = evaluatePoe2Phase4Eligibility({ result: withMetric, metricId: 'reservation.used',
    legality: { skill: 'verified', reservation: 'verified' },
    context: { className: 'Warrior', level: 50, reservationSkills: [{
      skillId: 'Metadata/Items/Gems/SkillGemHeraldOfAsh', level: 1, supportIds: [],
    }] } });
  assert.equal(reservation.status, 'rejected');
  assert.ok(reservation.reasons.includes('Calculated persistent skill identities do not match the requested context.'));
});

test('reservation eligibility uses complete selected sets and supports across groups', () => {
  const result = calculatePoe2({ ...input, reservationGroups: [
    { sourceId: 'a', skillId: 'new-aura', statSetId: 'a-set', level: 3, weaponSet: 1,
      enabled: true, persistent: true, baseSpirit: 0 },
    { sourceId: 'b', skillId: 'other-aura', statSetId: 'b-set', level: 4, weaponSet: 1,
      enabled: true, persistent: true, baseSpirit: 10, supports: [{ id: 'support', level: 2 }] },
  ] });
  const context = { ...rangerLevelOne, reservationSkills: [
    { skillId: 'new-aura', level: 3, supportIds: [] },
    { skillId: 'other-aura', level: 4, supportIds: ['support'] },
  ] };
  const request = { result, metricId: 'reservation.used', context,
    legality: { skill: 'verified', reservation: 'verified' } as const };
  assert.equal(evaluatePoe2Phase4Eligibility(request).status, 'eligible');
  const missingSet = { ...result, reservation: { ...result.reservation,
    groups: result.reservation.groups.map(({ statSetId: _statSetId, ...group }) => group) } };
  assert.equal(evaluatePoe2Phase4Eligibility({ ...request, result: missingSet }).status, 'unknown');
  const wrongSupport = { ...context, reservationSkills: context.reservationSkills.map(group => ({
    ...group, supportIds: [],
  })) };
  assert.equal(evaluatePoe2Phase4Eligibility({ ...request, context: wrongSupport }).status, 'rejected');
});

test('remaining Spirit requires legal equipment and passives and known campaign capacity', () => {
  const result = calculatePoe2(input);
  const request = { result, metricId: 'reservation.remaining',
    context: { ...rangerLevelOne, reservationSkills: [] },
    legality: { equipment: 'verified', passives: 'verified', skill: 'verified', reservation: 'verified' } as const };
  assert.equal(evaluatePoe2Phase4Eligibility(request).status, 'eligible');
  for (const domain of ['equipment', 'passives'] as const) {
    assert.equal(evaluatePoe2Phase4Eligibility({ ...request,
      legality: { ...request.legality, [domain]: 'illegal' } }).status, 'rejected');
  }
  const campaignRewards = { ...allRewardsAbsent };
  delete campaignRewards['act1.king-in-mists.spirit'];
  const unknown = calculatePoe2({ ...input, campaignRewards });
  assert.notEqual(evaluatePoe2Phase4Eligibility({ ...request, result: unknown }).status, 'eligible');
});

test('offence eligibility uses the resolved mechanic profile and binds its identity', () => {
  const base = calculatePoe2(input);
  const identity = {
    skillId: 'unseen-gem', skillDefinitionId: 'unseen-definition', statSetId: 'unseen-set',
    skillPart: 1, supportIds: [], supportMechanicsVerified: true,
    mechanicProfile: { definitionId: 'unseen-definition', statSetId: 'unseen-set', level: 2,
      actor: 'player' as const, delivery: 'strike' as const, formula: 'weapon' as const,
      hitReasons: [], dpsReasons: ['Multiplicity unresolved.'] },
  };
  const result = { ...base, skillIdentity: identity, validity: { ...base.validity,
    'offence.averageHit': { status: 'verified' as const, reasons: [] },
    'offence.dps': { status: 'verified' as const, reasons: [] } } };
  const request = { result, metricId: 'offence.averageHit',
    legality: { equipment: 'verified', passives: 'verified', skill: 'verified', reservation: 'verified' } as const,
    context: { ...rangerLevelOne, skillId: identity.skillId, skillDefinitionId: identity.skillDefinitionId,
      statSetId: identity.statSetId, skillPart: 1, supportIds: [] } };
  assert.equal(evaluatePoe2Phase4Eligibility(request).status, 'eligible');
  assert.equal(evaluatePoe2Phase4Eligibility({ ...request, metricId: 'offence.dps' }).status, 'unknown');
  assert.equal(evaluatePoe2Phase4Eligibility({ ...request, context: { ...request.context, skillPart: 2 } }).status, 'rejected');
  assert.equal(evaluatePoe2Phase4Eligibility({ ...request, result: { ...result,
    skillIdentity: { ...identity, supportMechanicsVerified: false } } }).status, 'unknown');
  assert.equal(evaluatePoe2Phase4Eligibility({ ...request, result: { ...result,
    skillIdentity: { ...identity, mechanicProfile: { ...identity.mechanicProfile, hitReasons: ['Unknown effect.'] } } } }).status, 'unknown');
});
