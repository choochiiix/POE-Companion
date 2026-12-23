import test from 'node:test';
import assert from 'node:assert/strict';
import type { Item } from '@legacy/market/model.ts';
import { positionKey } from './portfolio-model.ts';
import { ceilingTotals, lineFromItem, measureBasket, shoppingText, shortlistQuote, validateShopping } from './shopping-model.ts';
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

test('snapshots shortlist prices in their original currency and measures comparable changes', () => {
  const tracked = { ...lineFromItem(item, quote, 150), quantity: 5, filled: 2, ceiling: 20 };
  assert.deepEqual(tracked.snapshot, { quote, price: 12, observed: 100 });
  const updated = { ...item, price: 15, time: 200 };
  const result = measureBasket({ ...basket, lines: [tracked] }, new Map([[positionKey(tracked), updated]]), 300);
  assert.equal(result.compared, 1);
  assert.equal(result.knownChange, 9);
  assert.equal(result.rows[0].changePercent, 25);
  assert.equal(measureBasket({ ...basket, lines: [tracked] }, new Map([[positionKey(tracked), { ...updated, time: 80 }]]), 300).compared, 0);
  assert.equal(shortlistQuote(tracked, { ...item, primary: 'divine-orb' }, quote), undefined);
  const saved = validateShopping({ version: 1, league: 'League', selectedId: basket.id, baskets: [{ ...basket, lines: [tracked] }] }, 'League');
  assert.deepEqual(saved.baskets[0].lines[0].snapshot, tracked.snapshot);
});

test('ordered budget queue allocates only fresh capped prices and never duplicates budget', () => {
  const entries = [
    { ...line, id: 'first', quantity: 3, filled: 0, ceiling: 10 },
    { ...line, id: 'second', quantity: 5, filled: 0, ceiling: 10 },
    { ...line, id: 'stale', quantity: 2, filled: 0, ceiling: 20 },
    { ...line, id: 'above', quantity: 2, filled: 0, ceiling: 1 },
    { ...line, id: 'uncapped', quantity: 2, filled: 0, ceiling: null },
  ];
  const now = 10_000_000;
  const quotes = new Map(entries.map((entry) => [positionKey(entry), { ...item, id: entry.id,
    price: 8, time: entry.id === 'stale' ? 100 : now - 1000 }]));
  const result = measureBasket({ ...basket, budget: 44, lines: entries }, quotes, now);
  assert.deepEqual(result.rows.map((row) => row.planned), [3, 2, 0, 0, 0]);
  assert.equal(result.plannedUnits, 5);
  assert.equal(result.plannedCost, 40);
  assert.equal(result.availableBudget, 4);
  assert.equal(result.rows[0].reason, 'Fits queue');
  assert.equal(result.rows[1].reason, 'Part fits queue');
  assert.equal(result.rows[2].reason, 'Stale price');
  assert.equal(result.rows[3].reason, 'Above ceiling');
  assert.equal(result.rows[4].reason, 'Set buy ceiling');
  assert.equal(measureBasket({ ...basket, budget: null, lines: entries }, quotes, now).plannedUnits, 0);
});
