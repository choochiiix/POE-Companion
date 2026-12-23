import test from 'node:test';
import assert from 'node:assert/strict';
import type { Item } from '@legacy/market/model.ts';
import { measurePosition, parseAmount, parsePortfolio, positionKey, summarizePortfolio } from './portfolio-model.ts';
import type { Position } from './portfolio-model.ts';

const position: Position = {
  id: 'divine-orb', type: 'Currency', name: 'Divine Orb',
  quantity: 10, cost: 20, target: 40, direction: 'above',
};
const quote = 'exalted-orb';
const now = 20_000_000;
const item: Item = {
  id: position.id, type: position.type, name: position.name,
  price: 50, primary: quote, time: now, fetched: now,
};
const save = { version: 1, league: 'League', quote, positions: [position] };

test('computes valuation and unrealized gain in acquisition currency with inclusive targets', () => {
  assert.deepEqual(measurePosition(position, item, quote, now), {
    price: 50, value: 500, cost: 200, pnl: 300, stale: false, targetMet: true,
  });
  assert.equal(measurePosition({ ...position, direction: 'below', target: 50 }, item, quote, now).targetMet, true);
  assert.equal(measurePosition({ ...position, direction: 'below', target: 49 }, item, quote, now).targetMet, false);
});

test('missing or mismatched estimates cannot fabricate value or trigger alerts', () => {
  for (const estimate of [null, { ...item, primary: 'chaos-orb' }, { ...item, price: 0 }, { ...item, id: 'other' }]) {
    const result = measurePosition(position, estimate, quote, now);
    assert.equal(result.value, null);
    assert.equal(result.pnl, null);
    assert.equal(result.targetMet, false);
  }
});

test('portfolio exposes partial holdings, unknown basis, watch alerts and old observations', () => {
  const missing = { ...position, id: 'missing' };
  const unknownCost = { ...position, id: 'unknown', cost: null };
  const watch = { ...position, id: 'watch', quantity: 0 };
  const estimates = new Map([
    [positionKey(position), { ...item, time: 1 }],
    [positionKey(unknownCost), { ...item, id: 'unknown', price: 8 }],
    [positionKey(watch), { ...item, id: 'watch' }],
  ]);
  const summary = summarizePortfolio([position, missing, unknownCost, watch], estimates, quote, now);
  assert.equal(summary.held, 3);
  assert.equal(summary.priced, 2);
  assert.equal(summary.value, 580);
  assert.equal(summary.pnl, 300);
  assert.equal(summary.comparable, 1);
  assert.equal(summary.stale, 1);
  assert.equal(summary.alerts.length, 2);
  assert.equal(summary.allocation.length, 2);
});

test('validates imports strictly and scopes them to a league', () => {
  assert.deepEqual(parsePortfolio(save, 'League'), save);
  assert.equal(parsePortfolio(save, 'Other'), null);
  assert.equal(parsePortfolio({ ...save, positions: [position, position] }, 'League'), null);
  assert.equal(parsePortfolio({ ...save, positions: [{ ...position, cost: -1 }] }, 'League'), null);
  assert.equal(parsePortfolio({ ...save, positions: [{ ...position, quantity: 0.5 }] }, 'League'), null);
  assert.equal(parsePortfolio({ ...save, positions: [{ ...position, target: Infinity }] }, 'League'), null);
  assert.equal(parsePortfolio({ ...save, positions: [{ ...position, direction: 'random' }] }, 'League'), null);
  assert.equal(parsePortfolio({ ...save, positions: [{ ...position, quantity: 0, cost: null, target: null }] }, 'League')?.positions.length, 1);
});

test('accepts explicit zero and finite whole quantities and rejects empty or malformed amounts', () => {
  assert.equal(parseAmount('0', true), 0);
  assert.equal(parseAmount('0.5'), 0.5);
  for (const value of ['', ' ', 'Infinity', '-1', 'NaN', '1.25']) {
    assert.equal(parseAmount(value, true), null);
  }
});
