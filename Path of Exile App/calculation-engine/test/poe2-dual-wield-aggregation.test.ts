import assert from 'node:assert/strict';
import test from 'node:test';
import { combineDualWieldHands } from '../poe2/dual-wield-aggregation.ts';

test('alternating and separate hits use the harmonic attack speed', () => {
  const main = { time: 0.5, averageDamage: 100 };
  const off = { time: 1, averageDamage: 200 };
  assert.deepEqual(combineDualWieldHands(main, off, 'alternating'),
    { speed: 4 / 3, averageDamage: 150, dps: 200 });
  assert.deepEqual(combineDualWieldHands(main, off, 'separate-hits'),
    { speed: 4 / 3, averageDamage: 150, dps: 400 });
  assert.deepEqual(combineDualWieldHands(off, main, 'alternating'),
    combineDualWieldHands(main, off, 'alternating'));
});

test('invalid hand inputs are unavailable', () => {
  const hand = { time: 1, averageDamage: 10 };
  for (const invalid of [{ time: 0, averageDamage: 10 }, { time: 1, averageDamage: NaN },
    { time: Infinity, averageDamage: 10 }, { time: 1, averageDamage: -1 }]) {
    assert.equal(combineDualWieldHands(hand, invalid, 'alternating'), undefined);
  }
});

import { dualWieldModeFromSource } from '../poe2/dual-wield-aggregation.ts';
test('source mode follows PoB2 dual-wield stat mappings', () => {
  assert.equal(dualWieldModeFromSource([], true), 'alternating');
  assert.equal(dualWieldModeFromSource(['active_skill_damage_+%_final_while_dual_wielding'], true), 'separate-hits');
  assert.equal(dualWieldModeFromSource(['skill_double_hits_when_dual_wielding'], true), 'separate-hits');
  assert.equal(dualWieldModeFromSource(['skill_combines_hits_when_dual_wielding'], true), undefined);
  assert.equal(dualWieldModeFromSource(['display_hits_X_additional_times_while_dual_wielding'], true), undefined);
  assert.equal(dualWieldModeFromSource([], false), undefined);
});
