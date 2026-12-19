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

test('registered numerical evidence grants eligibility only for its exact class/level scope', () => {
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

  const unsupportedPair = evaluatePoe2Phase4Eligibility({
    result,
    metricId: 'resources.life',
    legality: { equipment: 'verified', passives: 'verified' },
    context: { className: 'Ranger', level: 3 },
  });
  assert.equal(unsupportedPair.status, 'rejected');
  assert.ok(unsupportedPair.reasons.some(reason => reason.includes('Ranger/3')));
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
