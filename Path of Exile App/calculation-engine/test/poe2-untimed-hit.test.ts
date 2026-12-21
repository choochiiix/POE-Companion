import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';

test('missing activation timing preserves independently verified hit and critical chance', () => {
  const result = calculatePoe2({
    version: 1, ruleset: poe2Rules.id, pools: {}, sources: [],
    skill: { id: 'untimed', kind: 'spell', baseCritChance: 10,
      damage: { physical: { min: 10, max: 20 } } },
  });
  assert.equal(result.offence?.averageHit, 16.5);
  assert.equal(result.offence?.criticalChance, 10);
  assert.equal(result.offence?.rate, null);
  assert.equal(result.offence?.dps, null);
  assert.equal(result.offence?.dpsBeforeHitChance, null);
  assert.equal(result.validity['offence.averageHit']?.status, 'verified');
  assert.equal(result.validity['offence.dps']?.status, 'unavailable');
  assert.ok(result.validity['offence.dps']?.reasons.some(reason => reason.includes('timing')));
});

test('provided invalid activation time is rejected', () => {
  for (const baseTime of [0, -1, NaN, Infinity]) {
    assert.throws(() => calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, sources: [],
      skill: { id: 'invalid', kind: 'spell', baseTime, damage: {} } }), RangeError);
  }
});
