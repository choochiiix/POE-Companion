import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import type { Poe2CalculationInput } from '../poe2/model.ts';

const input: Poe2CalculationInput = {
  version: 1, ruleset: poe2Rules.id, pools: {}, sources: [], enemy: { evasion: 0, resistances: { fire: 75 } },
  skill: { id: 'sequence', statSetId: 'opening', kind: 'attack', damage: {},
    weaponDamage: { physical: { min: 100, max: 100 } }, baseCritChance: 0, accuracy: 100,
    damageEffectiveness: 1, baseTime: 1, baseSpeedModifier: 100,
    intrinsicPhysicalConversion: { destination: 'fire', percent: 100 } },
};

test('single-part hit delivery remains available when explicitly requested', () => {
  const result = calculatePoe2({ ...input, skill: { ...input.skill!, hitsPerUse: 1 } }).offence!;
  assert.equal(result.delivery?.usesPerSecond, 2);
  assert.equal(result.delivery?.damagePerUse, 25);
  assert.equal(result.delivery?.scenarioDps, 50);
});

test('attack sequence resolves each part’s own timing and conversion', () => {
  const opening = { statSetId: 'opening', uses: 2, hitsPerUse: 1, baseTime: 1,
    damageEffectiveness: 1, baseSpeedModifier: 100,
    intrinsicPhysicalConversion: { destination: 'fire' as const, percent: 100 } };
  const ending = { statSetId: 'ending', uses: 1, hitsPerUse: 2, baseTime: 1, damageEffectiveness: 1 };
  const result = calculatePoe2({ ...input, skill: { ...input.skill!, hitsPerUse: 1, attackSequence: [opening, ending] } }).offence!;
  assert.equal(result.averageHit, 25);
  assert.equal(result.rate, 1.5);
  assert.equal(result.dps, (25 * 2 + 100 * 2) / 2);
  assert.equal(Object.hasOwn(result, 'delivery'), false);
});

test('simultaneous sequence impacts share their action time', () => {
  const step = { uses: 1, hitsPerUse: 1, baseTime: 2, damageEffectiveness: 1 };
  const result = calculatePoe2({ ...input, skill: { ...input.skill!, hitsPerUse: 1, attackSequenceSharesActivation: true,
    attackSequence: [{ ...step, statSetId: 'opening' }, { ...step, statSetId: 'ending', damageEffectiveness: 2 }] } }).offence!;
  assert.equal(result.rate, 0.5);
  assert.equal(result.dps, 150);
  assert.equal(Object.hasOwn(result, 'delivery'), false);
});

test('sequence without actionable rate has no part delivery', () => {
  const step = { statSetId: 'opening', uses: 1, hitsPerUse: 1, baseTime: 1, damageEffectiveness: 1 };
  const result = calculatePoe2({ ...input, sources: [{ id: 'stop', kind: 'configuration',
    modifiers: [{ id: 'stop', stat: 'attackSpeed', kind: 'MORE', value: -100 }] }],
    skill: { ...input.skill!, hitsPerUse: 1, attackSequence: [step] } }).offence!;
  assert.equal(result.dps, null);
  assert.equal(result.dpsBeforeHitChance, null);
  assert.equal(Object.hasOwn(result, 'delivery'), false);
});
