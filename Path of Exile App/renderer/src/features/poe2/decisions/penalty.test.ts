import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePenalty, penaltyText } from './penalty.ts';

test('an incomplete draft belongs only to the current encounter, even when a preset repeats its penalty', () => {
  const encounter = { penalty: -30, enemy: 0 };
  const draft = { encounter, text: '-' };
  assert.equal(penaltyText(encounter, draft), '-');
  assert.equal(penaltyText({ ...encounter }, draft), '-30');
  assert.equal(penaltyText({ penalty: 0 }, draft), '0');
});

test('empty, partial, invalid and out-of-range penalties cannot supply encounter evidence', () => {
  for (const text of ['', ' ', '-', '.', '-.', '-3.', 'NaN', 'Infinity', '0x0', '1e2', '1', '-200.1', '-201']) {
    assert.equal(parsePenalty(text), null, text);
  }
});

test('explicit zero, negative typing, fractional penalties and the lower boundary remain valid', () => {
  for (const text of ['0', '-3', '-30', '-0.5', '-.5', '-200']) {
    assert.equal(parsePenalty(text), Number(text), text);
  }
});
