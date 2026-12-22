import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';

const input = {
  version: 1 as const, ruleset: poe2Rules.id, pools: {}, sources: [],
  skill: { id: 'spell', kind: 'spell' as const, damage: { cold: { min: 20, max: 20 } },
    baseTime: 1, baseCritChance: 10 },
};

test('verified hits per use scale DPS without changing the hit or activation rate', () => {
  const single = calculatePoe2(input).offence!;
  const multiple = calculatePoe2({ ...input, skill: { ...input.skill, hitsPerUse: 5 } }).offence!;
  assert.equal(multiple.averageHit, single.averageHit);
  assert.deepEqual(multiple.damage, single.damage);
  assert.equal(multiple.rate, single.rate);
  assert.equal(multiple.dps, single.dps! * 5);
  assert.equal(multiple.dpsBeforeHitChance, single.dpsBeforeHitChance! * 5);
});

test('hits per use must be a positive safe integer', () => {
  for (const hitsPerUse of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => calculatePoe2({ ...input, skill: { ...input.skill, hitsPerUse } }),
      /hits per use must be a positive safe integer/);
  }
});
