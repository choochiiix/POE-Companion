import test from 'node:test';
import assert from 'node:assert/strict';
import type { Item, Results } from '@legacy/market/model.ts';
import type { NoteLink } from './types.ts';
import { priceLinks, resolvePriceIdentity, resolvePriceMatch, priceSubtotal, validQuantity } from './price-check-model.ts';

const uniqueLink: NoteLink = { kind: 'unique', sourceId: 'u', title: 'Old display label', alias: 'U' };
const currencyLink: NoteLink = { kind: 'currency', sourceId: 'c', title: 'Currency label', alias: 'C' };
const unique = { id: 'u', name: 'Unique', baseType: 'Ring' };
const currency = { id: 'c', name: 'Orb', category: 'Orbs' };
const quote = 'exalted-orb';
const item: Item = { id: 'market-u', name: 'Unique', type: 'UniqueAccessories', baseType: 'Ring', primary: quote, price: 20, time: 100, fetched: 100 };
const result = (items: Item[], total = items.length): Results => ({ items, total });

test('resolves source IDs instead of stored titles and deduplicates aliases', () => {
  assert.equal(priceLinks([uniqueLink, { ...uniqueLink, alias: 'Other' }, currencyLink]).length, 2);
  assert.equal(resolvePriceIdentity(uniqueLink, [unique], [])?.name, 'Unique');
  assert.equal(resolvePriceIdentity({ ...uniqueLink, sourceId: 'wrong' }, [unique], []), undefined);
  assert.equal(resolvePriceIdentity(currencyLink, [], [currency])?.name, 'Orb');
  assert.equal(resolvePriceIdentity(currencyLink, [], [currency, { ...currency, id: 'another' }])?.ambiguous, true);
});

test('unique matches require exact base and variant and reject incomplete or ambiguous prices', () => {
  const identity = resolvePriceIdentity(uniqueLink, [unique], [])!;
  assert.equal(resolvePriceMatch(identity, result([item]), quote, new Set()).item?.price, 20);
  assert.equal(resolvePriceMatch(identity, result([{ ...item, baseType: 'Amulet' }]), quote, new Set()).item, undefined);
  assert.equal(resolvePriceMatch(identity, result([{ ...item, corrupted: true }]), quote, new Set()).item, undefined);
  assert.equal(resolvePriceMatch(identity, result([item, { ...item, id: 'second' }]), quote, new Set()).item, undefined);
  assert.equal(resolvePriceMatch(identity, result([item], 101), quote, new Set()).item, undefined);
  assert.equal(resolvePriceMatch({ ...identity, variant: 'Current' }, result([item]), quote, new Set()).item, undefined);
  assert.equal(resolvePriceMatch(identity, result([item]), 'divine-orb', new Set()).item, undefined);
});

test('currency quotes must belong to known exchange categories', () => {
  const identity = resolvePriceIdentity(currencyLink, [], [currency])!;
  const orb: Item = { ...item, name: 'Orb', type: 'Currency' };
  assert.equal(resolvePriceMatch(identity, result([orb]), quote, new Set(['Currency'])).item?.price, 20);
  assert.equal(resolvePriceMatch(identity, result([{ ...orb, type: 'UniqueWeapons' }]), quote, new Set(['Currency'])).item, undefined);
});

test('subtotals preserve separate denominators and explicit missing quantity coverage', () => {
  const rows = priceSubtotal([
    { quantity: validQuantity('2'), quote, match: { item, reason: '' } },
    { quantity: null, quote, match: { item, reason: '' } },
    { quantity: 3, quote: 'divine-orb', match: { item, reason: '' } },
  ]);
  assert.deepEqual(rows, [
    { quote, total: 40, priced: 1, selected: 2 },
    { quote: 'divine-orb', total: 0, priced: 0, selected: 1 },
  ]);
  assert.equal(validQuantity('0.5'), null);
});
