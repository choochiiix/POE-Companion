import test from 'node:test';
import assert from 'node:assert/strict';
import type { Dashboard, Item } from '@legacy/market/model.ts';
import { compareKey, pinFromItem } from './compare-model.ts';
import { watchlistRows } from './watchlist-model.ts';

function item(name: string, price: number, change?: number): Item {
  return {
    id: name,
    type: 'Currency',
    name,
    price,
    primary: 'Exalted',
    time: 100,
    fetched: 100,
    changes: { 1: change ?? null, 7: change == null ? null : -change, 30: null },
  };
}

const chaos = item('Chaos', 4, -2);
const divine = item('Divine', 120, 10);
const mirror = item('Mirror', 12000);
const dashboard: Dashboard = {
  cards: [divine, chaos, mirror],
  gainers: [],
  losers: [],
  eligibility: '',
  volumeUnit: 'Exalted',
  active: [chaos, item('Exalted', 1), item('Gold', 24, 0), item('Silver', 8), item('Bronze', 2)],
};

test('watchlist keeps benchmarks and fills from active items without duplicate or self quotes', () => {
  const rows = watchlistRows(dashboard, [], new Map(), 7, { column: 'name', ascending: true });
  assert.deepEqual(
    rows.map((row) => row.name),
    ['Chaos', 'Divine', 'Gold', 'Mirror', 'Silver'],
  );
  assert.ok(rows.every((row) => !row.pinned));
});

test('saved identities take precedence, even with missing prices and shared IDs across categories', () => {
  const pins = [pinFromItem(chaos), { id: chaos.id, type: 'Runes', name: 'Rune' }];
  const quotes = new Map([[compareKey(chaos), chaos]]);
  const rows = watchlistRows(dashboard, pins, quotes, 1, { column: 'price', ascending: false });
  assert.deepEqual(
    rows.map((row) => row.name),
    ['Mirror', 'Divine', 'Gold', 'Chaos', 'Rune'],
  );
  assert.deepEqual(
    rows.filter((row) => row.pinned).map((row) => row.name),
    ['Chaos', 'Rune'],
  );
  assert.equal(rows.at(-1)?.item, undefined);
  assert.equal(pins.length, 2);
});

test('numeric sorting follows the selected period and leaves missing observations last', () => {
  const sort = (period: 1 | 7 | 30, ascending: boolean) =>
    watchlistRows(dashboard, [], new Map(), period, { column: 'change', ascending }).map(
      (row) => row.change,
    );
  assert.deepEqual(sort(1, false), [10, 0, -2, null, null]);
  assert.deepEqual(sort(1, true), [-2, 0, 10, null, null]);
  assert.deepEqual(sort(7, false), [2, -0, -10, null, null]);
  assert.deepEqual(sort(30, true), [null, null, null, null, null]);
});
