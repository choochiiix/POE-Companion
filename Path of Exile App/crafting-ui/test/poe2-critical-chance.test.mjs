import test from 'node:test';
import assert from 'node:assert/strict';
import { statSetCriticalChance } from '../../scripts/poe2-critical-chance.mjs';

test('alternate critical chance adjusts the primary base in either direction', () => {
  const primary = { static: { crit_chance: 900 }, per_level: { 2: { crit_chance: 1000 } } };
  const alternate = { static: { crit_chance: 200 } };
  assert.equal(statSetCriticalChance(primary, primary, 1), 9);
  assert.equal(statSetCriticalChance(alternate, primary, 1), 11);
  assert.equal(statSetCriticalChance(alternate, primary, 2), 12);
  assert.equal(statSetCriticalChance({ static: { crit_chance: -200 } }, primary, 1), 7);
  assert.equal(statSetCriticalChance({}, primary, 1, 9), 9);
  assert.equal(statSetCriticalChance(alternate, {}, 1, 8), 10);
});
