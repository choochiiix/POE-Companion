import test from 'node:test';
import assert from 'node:assert/strict';
import type { Item } from '@legacy/market/model.ts';
import {
  convertTotal,
  conversionRate,
  isStale,
  automaticQuote,
  inspectionUnit,
  quoteRates,
  rowConversion,
} from './convert.ts';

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

test('row quotes use the displayed denomination and preserve fractional prices', () => {
  const currencies = [item('Exalted Orb', 1), item('divine-orb', 120), item('chaos-orb', 4)];
  const row = { ...item('Staff', 6.75), type: 'UniqueWeapons' };
  const rates = quoteRates(currencies, row.primary);
  assert.equal(rowConversion(row, rates, 'divine'), 6.75 / 120);
  assert.equal(rowConversion(row, rates, 'chaos'), 6.75 / 4);
  const repriced = { ...row, price: 6.75 / 120, primary: 'divine-orb' };
  const alternate = quoteRates(currencies, repriced.primary);
  assert.equal(rowConversion(repriced, alternate, 'divine'), repriced.price);
  assert.equal(rowConversion(repriced, alternate, 'chaos'), 6.75 / 4);
  assert.equal(rowConversion(row, alternate, 'chaos'), null);
  assert.equal(rowConversion({ ...row, time: row.time + 3_600_001 }, rates, 'divine'), null);
  assert.equal(rowConversion({ ...row, price: null }, rates, 'chaos'), null);
  assert.equal(rowConversion(row, { ...rates, divine: undefined }, 'divine'), null);
  assert.equal(rowConversion(row, { ...rates, chaos: item('chaos', 0) }, 'chaos'), null);
});

test('Auto promotes at whole Chaos and Divine thresholds before display rounding', () => {
  const source = item('Exalted Orb', 1);
  const rates = quoteRates([source, item('chaos-orb', 4), item('divine-orb', 120)], source.id);
  const price = (n: number) => automaticQuote(item('Staff', n), rates);
  assert.deepEqual(price(3.99), { value: 3.99, unit: 'exalted' });
  assert.deepEqual(price(4), { value: 1, unit: 'chaos' });
  assert.deepEqual(price(6), { value: 1.5, unit: 'chaos' });
  assert.equal(price(119.999).unit, 'chaos');
  assert.deepEqual(price(120), { value: 1, unit: 'divine' });
  assert.deepEqual(price(180), { value: 1.5, unit: 'divine' });
  assert.equal(automaticQuote(item('Staff', 8), { ...rates, chaos: undefined }).unit, 'exalted');
  assert.equal(automaticQuote(item('Staff', 130, 8_000_000), rates).unit, 'exalted');
  const other = quoteRates([source, item('chaos', 8), item('divine', 150)], source.id);
  assert.deepEqual(automaticQuote(item('Staff', 120), other), { value: 15, unit: 'chaos' });
});

test('Auto accepts a Divine-based league feed and does not change the stored quote', () => {
  const currencies = [
    item('exalted-orb', 0.0025),
    item('chaos-orb', 0.04),
    item('divine-orb', 1),
  ].map((currency) => ({ ...currency, primary: 'divine-orb' }));
  const rates = quoteRates(currencies, 'exalted-orb');
  const row = { ...item('Staff', 16), primary: 'exalted-orb' };
  assert.deepEqual(automaticQuote(row, rates), { value: 1, unit: 'chaos' });
  assert.equal(row.price, 16);
  assert.equal(rowConversion(row, rates, 'divine'), 0.04);
  assert.equal(rowConversion(row, rates, 'exalted'), 16);
});

test('currency inspections price the orb against another unit and request matching history', () => {
  const currencies = [
    item('exalted-orb', 1),
    item('chaos-orb', 27.3),
    item('divine-orb', 1010),
  ].map((i) => ({ ...i, primary: 'exalted-orb' }));
  const [exalted, chaos, divine] = currencies;
  const rates = quoteRates(currencies, exalted.id);
  assert.deepEqual(automaticQuote(chaos, rates), { value: 27.3, unit: 'exalted' });
  assert.deepEqual(automaticQuote(divine, rates), { value: 1010, unit: 'exalted' });
  assert.equal(inspectionUnit(exalted, currencies, exalted.id, true), chaos.id);
  assert.equal(inspectionUnit(chaos, currencies, chaos.id, false), exalted.id);
  assert.equal(inspectionUnit(chaos, currencies, divine.id, false), divine.id);
  assert.equal(
    inspectionUnit({ ...chaos, type: 'UniqueWeapons', id: 'blade' }, currencies, exalted.id, true),
    chaos.id,
  );
});
