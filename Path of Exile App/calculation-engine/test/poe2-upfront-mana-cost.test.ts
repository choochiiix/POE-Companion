import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePoe2UpfrontManaCost as cost } from '../poe2/upfront-mana-cost.ts';

test('upfront mana cost follows separate rounding stages', () => {
  assert.equal(cost({ base: 15, supportMultipliers: [1.2, 1.3] }), 23);
  assert.equal(cost({ base: 15, increasedManaCost: -20, moreManaCost: 0.7,
    moreGenericCost: 0.7, efficiencyFactor: 1.25, flatCost: 2 }), 8);
  assert.equal(cost({ base: 10, supportMultipliers: [1.2],
    baseWithoutSupportMultiplier: 3, flatCost: 2 }), 17);
  assert.equal(cost({ base: 1, efficiencyFactor: 2 }), 1);
  assert.equal(cost({ base: 3, efficiencyFactor: 2 }), 2);
  assert.equal(cost({ base: 3, increasedManaCost: -200 }), 0);
});
test('invalid factors and nonfinite values remain unavailable', () => {
  assert.equal(cost({ base: 10, efficiencyFactor: 0 }), undefined);
  assert.equal(cost({ base: 10, supportMultipliers: [NaN] }), undefined);
  assert.equal(cost({ base: -1 }), undefined);
});


import { calculatePoe2 } from '../poe2/engine.ts';

test('engine exposes scoped mana cost without changing reservation', () => {
  const input = { version: 1 as const, ruleset: 'test', sources: [], pools: { spirit: 100 },
    skill: { id: 'test', kind: 'spell' as const, damage: {},
      upfrontManaCost: { base: 15, moreGenericCost: 0.7, efficiencyFactor: 1.25 } } };
  const result = calculatePoe2(input);
  assert.equal(result.skillManaCost.value, 9);
  assert.equal(result.validity.skillManaCost?.status, 'verified');
  assert.equal(result.reservation.used.value, 0);
  const { upfrontManaCost: _cost, ...withoutCost } = input.skill;
  const missing = calculatePoe2({ ...input, skill: withoutCost });
  assert.equal(missing.skillManaCost.value, null);
  assert.equal(missing.validity.skillManaCost?.status, 'unavailable');
});

test('pinned PoB2 four-decimal support precision at an integer boundary', () => {
  // Fireball level 13, Considered Casting and Brutality I. PoB floors
  // 1.15 × 1.2 to 1.3799, so 50 × 1.3799 floors to 68.
  assert.equal(cost({ base: 50, supportMultipliers: [1.15, 1.2] }), 68);
  assert.equal(cost({ base: 50, supportMultipliers: [1.15, 1.2],
    moreGenericCost: 0.7, efficiencyFactor: 1.25 }), 38);
});
