import test from 'node:test';
import assert from 'node:assert/strict';
import type { Item } from '@legacy/market/model.ts';
import { positionKey } from './portfolio-model.ts';
import { ceilingTotals, measureBasket, shoppingText, validateShopping } from './shopping-model.ts';
import type { Basket } from './shopping-model.ts';

const quote = 'exalted-orb';
const line = { id: 'a', type: 'Currency', name: 'A', quantity: 5, filled: 2, ceiling: 10 };
const basket: Basket = { id: 'basket', name: 'Build', quote, budget: 50, lines: [line] };
const item: Item = { id: 'a', type: 'Currency', name: 'A', price: 12, primary: quote, time: 100, fetched: 100 };

test('values remaining quantities and unit ceiling gaps in original currency', () => {
  const result = measureBasket(basket, new Map([[positionKey(line), item]]), 10_000_000);
  assert.equal(result.estimate, 36);
  assert.equal(result.ceiling, 30);
  assert.equal(result.remainingUnits, 3);
  assert.equal(result.budgetGap, 14);
  assert.equal(result.rows[0].unitGap, 2);
  assert.equal(result.rows[0].stale, true);
});

test('unknown or mismatched currency prices cannot produce budget affordability', () => {
  const summary = measureBasket(basket, new Map([[positionKey(line), { ...item, primary: 'divine-orb' }]]));
  assert.equal(summary.estimate, null);
  assert.equal(summary.budgetGap, null);
  assert.equal(summary.ceiling, 30);
  assert.equal(measureBasket({ ...basket, lines: [{ ...line, filled: 5 }] }, new Map()).estimate, 0);
});

test('groups target ceilings without combining currencies', () => {
  const totals = ceilingTotals([basket, { ...basket, quote: 'divine-orb' }, { ...basket, id: 'other', lines: [{ ...line, ceiling: null }] }]);
  assert.deepEqual(totals, [
    { quote, known: 30, pending: 2, capped: 1 },
    { quote: 'divine-orb', known: 30, pending: 1, capped: 1 },
  ]);
});

test('validates scoped storage, duplicates, quantity bounds, and copy text', () => {
  const save = { version: 1, league: 'League', selectedId: 'basket', baskets: [basket] };
  assert.deepEqual(validateShopping(save, 'League'), save);
  assert.equal(validateShopping(save, 'Other').baskets.length, 0);
  assert.equal(validateShopping({ ...save, baskets: [{ ...basket, lines: [line, line] }] }, 'League').baskets.length, 0);
  assert.equal(validateShopping({ ...save, baskets: [{ ...basket, lines: [{ ...line, filled: 6 }] }] }, 'League').baskets.length, 0);
  assert.match(shoppingText(basket, 'League'), /3 × A · Max 10 exalted-orb each/);
});
