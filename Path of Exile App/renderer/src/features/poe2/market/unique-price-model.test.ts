import assert from 'node:assert/strict';
import test from 'node:test';
import type { Item } from '@legacy/market/model.ts';
import { byPrice, comparablePrices, displayPrice, priceLabel, uniqueFeed, uniquePrices } from './unique-price-model.ts';

const record = {
  name: 'Bramblejack',
  category: 'Body Armour',
  baseType: 'Rusted Cuirass',
  variant: 'Current',
};
const row: Item = {
  id: 'ninja-1',
  type: 'UniqueArmours',
  name: 'Bramblejack',
  baseType: 'Rusted Cuirass',
  price: 0.00076,
  primary: 'divine',
  listings: 35,
  corrupted: false,
  time: 101,
  fetched: 101,
};
const prices = (...items: Item[]) => uniquePrices(record, [record], { items, total: items.length });

const exalted = { ...row, id: 'exalted', type: 'Currency', name: 'Exalted Orb', price: 0.0025 };
const chaos = { ...exalted, id: 'chaos-orb', name: 'Chaos Orb', price: 0.04 };

test('display uses whole Divine, Chaos or Exalted units before fractional smaller orbs', () => {
  const at = (price: number) => displayPrice({ ...row, price }, [exalted, chaos]);
  assert.deepEqual(at(1), { amount: '1', orb: 'divine', missingRate: false });
  assert.deepEqual(at(0.12), { amount: '3', orb: 'chaos', missingRate: false });
  assert.deepEqual(at(0.04), { amount: '1', orb: 'chaos', missingRate: false });
  assert.deepEqual(at(0.015), { amount: '6', orb: 'exalted', missingRate: false });
  assert.deepEqual(at(0.00075), { amount: '0.3', orb: 'exalted', missingRate: false });
  assert.deepEqual(at(0.00000001), { amount: '<0.1', orb: 'exalted', missingRate: false });
  assert.equal(at(0), undefined);
});

test('currency ranking follows actual values and rejects incompatible observations', () => {
  const quote = { ...row, price: 0.01 };
  assert.equal(displayPrice(quote, [exalted, { ...chaos, price: 0.001 }])?.orb, 'exalted');
  assert.equal(displayPrice(quote, [chaos])?.amount, '0.3');
  assert.deepEqual(
    displayPrice(quote, [
      { ...exalted, price: 0 },
      { ...chaos, time: row.time + 3_600_001 },
      { ...chaos, primary: 'exalted' },
      { ...chaos, price: NaN },
    ]),
    { amount: '<1', orb: 'divine', missingRate: true },
  );
});

test('catalog categories use their PoE2 stash feeds', () => {
  assert.equal(uniqueFeed('Quiver'), 'UniqueArmours');
  assert.equal(uniqueFeed('Focus'), 'UniqueArmours');
  assert.equal(uniqueFeed('Talisman'), 'UniqueWeapons');
  assert.equal(uniqueFeed('Ring'), 'UniqueAccessories');
  assert.equal(uniqueFeed('Jewel'), 'UniqueJewels');
  assert.equal(uniqueFeed('Unknown'), undefined);
});

test('a catalog version is independent of the provider base, variant and corruption', () => {
  const alternate = { ...row, baseType: 'Runemastered Rusted Cuirass', price: 7 };
  const variant = { ...row, variant: 'Fire', corrupted: true, price: 11 };
  const match = prices(alternate, variant, row);
  assert.equal(match.primary, row);
  assert.deepEqual(match.others, [alternate, variant]);
  assert.equal(priceLabel(variant), 'Rusted Cuirass · Fire · Corrupted');
  assert.equal(prices(alternate, variant).primary, undefined);
  assert.equal(
    prices({ ...row, name: ' BRAMBLEJACK ', baseType: 'Rusted  Cuirass' }).primary?.price,
    row.price,
  );
});

test('partial searches and duplicate local or market identities never promote a price', () => {
  assert.equal(prices(row, { ...row, id: 'ninja-2' }).primary, undefined);
  assert.equal(uniquePrices(record, [record], { items: [row], total: 101 }).primary, undefined);
  assert.equal(
    uniquePrices(record, [record, record], { items: [row], total: 1 }).primary,
    undefined,
  );
});

test('unrelated results and missing, nonpositive or invalid observations stay unpriced', () => {
  assert.deepEqual(
    prices(
      { ...row, name: 'Bramblejack Replica' },
      { ...row, type: 'Currency' },
      { ...row, price: null },
      { ...row, price: 0 },
      { ...row, price: NaN },
      { ...row, primary: 'Unknown' },
      { ...row, time: 0 },
      { ...row, baseType: undefined },
    ),
    { primary: undefined, others: [] },
  );
});

test('price sorting compares raw values across orbs and leaves missing estimates last both ways', () => {
  const prices = new Map([
    ['cheap', { ...row, price: 1.001 }],
    ['dear', { ...row, price: 1.002 }],
    ['small', { ...row, price: 0.12 }],
    ['unknown', { ...row, price: null }],
  ]);
  const values = comparablePrices(prices, [exalted, chaos]);
  const sort = (direction: 1 | -1) => ['unknown', 'dear', 'none', 'cheap', 'small']
    .map(id => ({ id })).sort(byPrice(values, direction)).map(item => item.id);
  assert.deepEqual(sort(1), ['small', 'cheap', 'dear', 'unknown', 'none']);
  assert.deepEqual(sort(-1), ['dear', 'cheap', 'small', 'unknown', 'none']);
  assert.equal(comparablePrices(prices, []).has('small'), false);
});

test('different feed currencies share a comparison unit only with usable rates', () => {
  const prices = new Map([
    ['large', { ...row, price: 2 }],
    ['small', { ...row, price: 100, primary: 'exalted' }],
  ]);
  const values = comparablePrices(prices, [exalted]);
  assert.ok(values.get('small')! < values.get('large')!);
  assert.equal(comparablePrices(prices, []).size, 1);
});
