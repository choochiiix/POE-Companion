import assert from 'node:assert/strict';
import test from 'node:test';
import { resolvePoe2ChargeableMinionCount } from '../poe2/minion-reservation.ts';

const id = 'first_X_minions_have_0_base_spirit_reservation';
const warrior = [{ sourceIds: [id], valuesById: { [id]: 2 } }];

test('subtracts source-defined free minions without producing a negative count', () => {
  for (const [active, charged] of [[0, 0], [1, 0], [2, 0], [3, 1], [5, 3]]) {
    assert.deepEqual(resolvePoe2ChargeableMinionCount(active, warrior), { count: charged });
  }
  assert.deepEqual(resolvePoe2ChargeableMinionCount(3, []), { count: 3 });
});

test('unknown counts and malformed source values remain unresolved', () => {
  for (const count of [undefined, -1, 1.5, NaN, Infinity]) {
    assert.equal(resolvePoe2ChargeableMinionCount(count, warrior).count, null);
  }
  for (const value of [undefined, -1, 1.5, NaN, Infinity]) {
    assert.equal(resolvePoe2ChargeableMinionCount(3, [{ sourceIds: [id], valuesById: { [id]: value as number } }]).count, null);
  }
});

test('multiple source contributions follow the additive BASE stat', () => {
  assert.deepEqual(resolvePoe2ChargeableMinionCount(5, [...warrior, ...warrior]), { count: 1 });
});

import { resolvePoe2ReservationCosts } from '../poe2/spirit-reservation.ts';

test('multiple reservation rounds each minion before multiplying', () => {
  const group = { sourceId: 'warrior', skillId: 'warrior', level: 2, weaponSet: 1,
    enabled: true, persistent: true, baseSpirit: 44, reservationEfficiency: 20, chargeableMinionCount: 3 };
  assert.deepEqual(resolvePoe2ReservationCosts(group), { cost: 111, lifePercent: 0 });
  assert.equal(resolvePoe2ReservationCosts({ ...group, chargeableMinionCount: 0 }).cost, 0);
  assert.equal(resolvePoe2ReservationCosts({ ...group, chargeableMinionCount: -1 }).cost, null);
  assert.equal(resolvePoe2ReservationCosts({ ...group, supports: [{ id: 'life', lifePercentPerSpirit: 0.66 }] }).cost, null);
});

