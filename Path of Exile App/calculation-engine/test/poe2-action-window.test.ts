import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateTimedActionWindow } from '../poe2/action-window.ts';

const synthetic = {
  windowMs: 4000,
  intervalMs: 500,
  manaCapacity: 100,
  startingMana: 100,
  manaPerSecond: 10,
  manaCost: 30,
  damagePerAction: 100,
  actor: 'player',
  target: 'test target',
  action: 'test skill',
  part: '1',
  cause: 'hand-computed fixture',
} as const;

test('resource-limited action window follows the hand-computed half-open timeline', () => {
  const result = evaluateTimedActionWindow(synthetic);
  assert.ok(result);
  assert.equal(result.attempts, 8);
  assert.equal(result.paidUses, 4);
  assert.equal(result.unaffordableUses, 4);
  assert.equal(result.firstUnaffordableAtMs, 1500);
  assert.equal(result.damage, 400);
  assert.equal(result.averagePerSecond, 100);
  assert.equal(result.finalMana, 20);
  const payments = result.events.filter(event => event.phase === 'payment');
  assert.deepEqual(payments.filter(event => event.outcome === 'paid').map(event => event.timeMs), [0, 500, 1000, 2000]);
  assert.deepEqual(payments.map(event => event.outcome), [
    'paid', 'paid', 'paid', 'unaffordable', 'paid', 'unaffordable', 'unaffordable', 'unaffordable',
  ]);
  assert.equal(payments[3]?.timeMs, 1500);
  assert.equal(payments[3]?.mana, 25);
  assert.ok(result.events.every(event => event.actor === 'player' && event.target === 'test target' &&
    event.action === 'test skill' && event.part === '1' && event.cause === 'hand-computed fixture'));
  assert.deepEqual(result.events.slice(0, 4).map(event => event.phase), ['start', 'payment', 'release', 'impact']);
});

test('one-unit cost, starting Mana, and endpoint changes independently alter the result', () => {
  const cost = evaluateTimedActionWindow({ ...synthetic, manaCost: 31 });
  const start = evaluateTimedActionWindow({ ...synthetic, startingMana: 70 });
  const end = evaluateTimedActionWindow({ ...synthetic, windowMs: 3500 });
  assert.equal(cost?.paidUses, 4);
  assert.equal(cost?.damage, 400);
  assert.equal(cost?.events.filter(event => event.phase === 'payment' && event.outcome === 'paid').at(-1)?.timeMs, 2500);
  assert.equal(cost?.finalMana, 16);
  assert.equal(start?.paidUses, 3);
  assert.equal(start?.finalMana, 20);
  assert.equal(end?.attempts, 7);
  assert.equal(end?.paidUses, 4);
  assert.equal(end?.damage, 400);
  assert.equal(end?.finalMana, 15);
});

test('invalid timing and oversized work are rejected instead of silently truncated', () => {
  assert.equal(evaluateTimedActionWindow({ ...synthetic, intervalMs: 0 }), undefined);
  assert.equal(evaluateTimedActionWindow({ ...synthetic, startingMana: 101 }), undefined);
  assert.equal(evaluateTimedActionWindow({ ...synthetic, maxAttempts: 4 }), undefined);
  assert.equal(evaluateTimedActionWindow({ ...synthetic, windowMs: Infinity }), undefined);
});

test('cast completion and the half-open endpoint are separate from paid starts', () => {
  const result = evaluateTimedActionWindow({ ...synthetic, windowMs: 1000, intervalMs: 500,
    releaseDelayMs: 500, manaPerSecond: 0 });
  assert.ok(result);
  assert.equal(result.attempts, 2);
  assert.equal(result.paidUses, 2);
  assert.equal(result.completedUses, 1);
  assert.equal(result.unfinishedUses, 1);
  assert.equal(result.damage, 100);
  assert.deepEqual(result.events.filter(event => event.phase === 'impact').map(event => event.timeMs), [500]);
});

test('simultaneous completion precedes the next payment and the work cap cannot be raised', () => {
  const window = evaluateTimedActionWindow({ ...synthetic, releaseDelayMs: 500 });
  assert.deepEqual(window?.events.filter(e => e.timeMs === 500).map(e => e.phase),
    ['release', 'impact', 'start', 'payment']);
  assert.equal(evaluateTimedActionWindow({ ...synthetic, maxAttempts: 1e12 }), undefined);
  assert.equal(evaluateTimedActionWindow({ ...synthetic, startingMana: 0, manaPerSecond: 0,
    manaCost: 1e-11 })?.paidUses, 0);
});
