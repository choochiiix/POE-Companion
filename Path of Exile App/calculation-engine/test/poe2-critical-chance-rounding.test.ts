import assert from 'node:assert/strict';
import test from 'node:test';
import { roundCriticalChancePercent } from '../poe2/critical-chance-rounding.ts';

test('critical roll is rounded to permyriad precision before accuracy confirmation', () => {
  assert.equal(roundCriticalChancePercent(7.234), 7.23);
  assert.equal(roundCriticalChancePercent(7.236), 7.24);
  assert.ok(Math.abs(roundCriticalChancePercent(7.236) * 0.8 - 5.792) < 1e-12);
});

