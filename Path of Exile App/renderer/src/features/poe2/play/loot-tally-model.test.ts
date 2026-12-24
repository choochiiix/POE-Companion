import test from 'node:test';
import assert from 'node:assert/strict';
import { tally, tallyValue, undoTally, validateLoot, validateCurrencyCatalog } from './loot-tally-model.ts';
import type { LootSession } from './loot-tally-model.ts';
import type { Item } from '@legacy/market/model.ts';

const session: LootSession = { id: 'session', name: 'Run', league: 'League', quote: 'exalted-orb', started: 100, updated: 100, lines: [], undo: [] };
const currency = { id: 'currency', name: 'Divine Orb' };
const item: Item = { id: 'divine-orb', name: 'Divine Orb', type: 'Currency', primary: session.quote, price: 20, time: 100, fetched: 100 };

test('tally records drops and spent currency independently and undo reverses last action', () => {
  const gained = tally(session, currency, 5);
  const spent = tally(gained, currency, -2);
  assert.equal(spent.lines[0].gained, 5);
  assert.equal(spent.lines[0].spent, 2);
  assert.equal(undoTally(spent).lines[0].spent, 0);
  assert.equal(undoTally(gained).lines[0].gained, 0);
});

test('cached valuation stays partial and validates exact name and denomination', () => {
  const run = tally(tally(session, currency, 5), currency, -2);
  const measured = tallyValue(run, new Map([[currency.id, item]]));
  assert.equal(measured.net, 60);
  assert.equal(measured.knownSpent, 40);
  assert.equal(tallyValue(run, new Map([[currency.id, { ...item, primary: 'divine-orb' }]])).net, null);
  assert.equal(tallyValue(run, new Map()).net, null);
});

test('persistent named sessions and local catalog rows validate defensively', () => {
  const valid = { version: 1, favorites: ['currency'], sessions: [tally(session, currency, 1)], selectedId: session.id };
  assert.equal(validateLoot(valid).sessions.length, 1);
  assert.equal(validateLoot({ ...valid, sessions: [{ ...session, league: '' }] }).sessions.length, 0);
  assert.deepEqual(validateCurrencyCatalog({ currencies: [
    { ...currency, category: 'Orbs', icon: '/poe2/crafting/currency/divine.webp' },
    { ...currency, id: 'other', category: 'Orbs', icon: 'https://external.invalid/art.png' },
  ] }).map((entry) => entry.icon), ['/poe2/crafting/currency/divine.webp', null]);
});
