import test from 'node:test';
import assert from 'node:assert/strict';
import type { Item } from '@legacy/market/model.ts';
import { convertTotal, conversionRate, isStale } from './convert.ts';

const item = (id: string, price: number | null, fetched = 1_000_000): Item => ({
  id,
  type: 'Currency',
  name: id,
  price,
  primary: 'Exalted Orb',
  time: fetched,
  fetched,
});

test('converts from source primary prices into the target currency', () => {
  const source = item('Source', 20);
  const target = item('Target', 5);
  assert.equal(conversionRate(source, target), 4);
  const result = convertTotal([{ currencyId: 'Source', quantity: 3 }], [source, target], target);
  assert.equal(result.total, 12);
  assert.equal(result.complete, true);
});

test('combines source quantities and reports incomplete totals instead of hiding unpriced legs', () => {
  const a = item('A', 20);
  const b = item('B', 5);
  const unknown = item('Unknown', null);
  const result = convertTotal(
    [
      { currencyId: 'A', quantity: 3 },
      { currencyId: 'B', quantity: 2 },
      { currencyId: 'Unknown', quantity: 8 },
    ],
    [a, b, unknown],
    b,
  );
  assert.equal(result.total, 14);
  assert.equal(result.complete, false);
  assert.equal(result.pricedCount, 2);
  assert.match(result.results[2]?.reason ?? '', /price is unavailable/);
});

test('handles identity and rejects unusable rates and quantities', () => {
  const zero = item('Zero', 0);
  assert.equal(conversionRate(zero, zero), 1);
  assert.equal(conversionRate(item('A', 2), item('B', 0)), null);
  const result = convertTotal([{ currencyId: 'A', quantity: -1 }], [item('A', 2)], item('B', 1));
  assert.equal(result.total, 0);
  assert.equal(result.complete, false);
  assert.match(result.results[0]?.reason ?? '', /non-negative/);
});

test('flags missing or older than two hour quote timestamps', () => {
  assert.equal(isStale(item('A', 1, 1000), 1000 + 2 * 60 * 60 * 1000), false);
  assert.equal(isStale(item('A', 1, 1000), 1001 + 2 * 60 * 60 * 1000), true);
  assert.equal(isStale(undefined), true);
});

test('different quote times and units are incompatible, tiny values remain positive', () => {
  const a = item('A', 1e-10);
  const b = item('B', 5);
  assert.ok(Math.abs(conversionRate(a, b)! / 2e-11 - 1) < 1e-14);
  assert.equal(conversionRate(a, { ...b, primary: 'Other' }), null);
  assert.equal(conversionRate(a, { ...b, time: b.time - 1 }), null);
  assert.equal(conversionRate(b, a), 5e10);
});
