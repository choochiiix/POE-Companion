import test from 'node:test';
import assert from 'node:assert/strict';
import type { Item } from '@legacy/market/model.ts';
import { emptyShopping, validateShopping } from './shopping-model.ts';
import type { ShoppingSave } from './shopping-model.ts';
import { checkedExistingShopping, makeNoteBasket } from './notes-basket-model.ts';
import type { NoteBasketEntry } from './notes-basket-model.ts';

const league = 'League', quote = 'exalted-orb';
const item: Item = { id: 'divine', type: 'Currency', name: 'Divine Orb', primary: quote, price: 30, time: 100, fetched: 100 };
const entry: NoteBasketEntry = { item, canonicalName: 'Divine Orb', quantity: 3,
  source: { noteId: 'note-a', kind: 'currency', sourceId: 'Metadata/Items/Divine' } };
const existing: ShoppingSave = {
  ...emptyShopping(league),
  selectedId: 'old',
  baskets: [{ id: 'old', name: 'Prior basket', quote, budget: 100, lines: [] }],
};

test('creates a separate named basket with stable note reference and original cached observation', () => {
  const result = makeNoteBasket(existing, league, quote, 'New note basket', [entry], 'fresh', 500);
  assert.deepEqual(result.save.baskets[0], existing.baskets[0]);
  assert.equal(result.save.selectedId, 'fresh');
  assert.deepEqual(result.basket.lines[0].source, entry.source);
  assert.equal(result.basket.lines[0].quantity, 3);
  assert.equal(result.basket.lines[0].filled, 0);
  assert.equal(result.basket.lines[0].ceiling, null);
  assert.deepEqual(result.basket.lines[0].snapshot, { quote, price: 30, observed: 100 });
  assert.deepEqual(validateShopping(result.save, league), result.save);
  assert.equal(existing.baskets.length, 1);
});

test('rejects duplicate names, duplicate item or source identity, and uncertain or mismatched scope', () => {
  assert.throws(() => makeNoteBasket(existing, league, quote, 'prior BASKET', [entry], 'fresh'), /name/i);
  assert.throws(() => makeNoteBasket(existing, league, quote, 'New', [entry, entry], 'fresh'), /Duplicate/);
  assert.throws(() => makeNoteBasket(existing, league, 'divine-orb', 'New', [entry], 'fresh'), /scoped/);
  assert.throws(() => makeNoteBasket(existing, 'Other', quote, 'New', [entry], 'fresh'), /league/);
  assert.throws(() => makeNoteBasket(existing, league, quote, 'New', [{ ...entry, item: { ...item, price: null } }], 'fresh'), /exact/);
  assert.throws(() => makeNoteBasket(existing, league, quote, 'New', [{ ...entry, canonicalName: 'Wrong' }], 'fresh'), /exact/);
});

test('new integration refuses to overwrite a malformed or lossy existing save', () => {
  assert.deepEqual(checkedExistingShopping(null, league), emptyShopping(league));
  assert.deepEqual(checkedExistingShopping(existing, league), existing);
  assert.throws(() => checkedExistingShopping({ ...existing, baskets: [{ ...existing.baskets[0], budget: -5 }] }, league), /review/);
  assert.throws(() => checkedExistingShopping({ ...existing, unrecognized: true }, league), /review/);
});
