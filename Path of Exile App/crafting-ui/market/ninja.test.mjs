import test from 'node:test';
import assert from 'node:assert/strict';
import { categories, normalize, normalizeLeagues } from './ninja.mjs';
import { exchangeFixture, stashFixture } from './fixtures.mjs';

test('registry covers the documented PoE2 categories with exact API identifiers', () => {
  assert.equal(categories.length, 24);
  assert.equal(categories.filter((row) => row.feed === 'exchange').length, 15);
  assert.equal(categories.filter((row) => row.feed === 'stash').length, 9);
  assert.equal(new Set(categories.map((row) => row.type)).size, categories.length);
});

test('league normalization keeps ordered unique nonempty ids', () => {
  assert.deepEqual(
    normalizeLeagues([
      { id: 'Keepers' },
      { id: '' },
      { name: 'missing' },
      { id: 'Keepers' },
      { id: 'Standard' },
    ]),
    ['Keepers', 'Standard'],
  );
  assert.throws(() => normalizeLeagues({}), /array/);
});

for (const category of categories)
  test(`${category.type} normalizes a ${category.feed} line`, () => {
    const snapshot = normalize(
      category.feed === 'exchange' ? exchangeFixture : stashFixture,
      category.type,
      1000,
      2000,
    );
    assert.equal(snapshot.primary, category.feed === 'exchange' ? 'Exalted Orb' : 'Unknown');
    assert.equal(snapshot.items.length, category.type === 'Currency' ? 2 : 1);
    const item = snapshot.items[0];
    assert.equal(item.type, category.type);
    assert.equal(item.time, 1000);
    assert.equal(item.fetched, 2000);
    assert.equal(item.price, category.feed === 'exchange' ? 4 : 3.5);
    assert.ok(item.art?.startsWith('/poe2/') || item.art?.startsWith('https://'));
    if (category.feed === 'exchange') {
      assert.equal(item.id, '12');
      assert.equal(item.volume, 800);
      assert.equal(item.rate, 0.25);
      assert.deepEqual(item.trend, [0.2, -0.1, 0.25]);
      assert.equal(snapshot.providerRates['2'], 0.25);
      if (category.type !== 'Currency') return;
      const primaryReference = snapshot.items.find((row) => row.name === 'Exalted Orb');
      assert.equal(primaryReference.price, 1);
      assert.ok(primaryReference.art.startsWith('/poe2/'));
    } else {
      assert.equal(item.id, `${category.type}|Unique:Test||Dawn|false`);
      assert.equal(item.listings, 7);
      assert.equal(item.variant, 'Dawn');
      assert.deepEqual(item.stats, ['Test modifier']);
    }
  });

test('invalid identity rows are omitted and untrusted artwork is rejected', () => {
  assert.throws(
    () =>
      normalize(
        {
          lines: [
            { id: null, name: 'bad' },
            { id: 3, name: 'ok' },
          ],
        },
        'UniqueWeapons',
        1,
        2,
      ),
    /Missing item id/,
  );
  const snapshot = normalize(
    { lines: [{ id: 3, name: 'ok', icon: 'http://evil.test/a', primaryValue: -2 }] },
    'UniqueWeapons',
    1,
    2,
  );
  assert.equal(snapshot.items[0].price, null);
  assert.equal(snapshot.items[0].art, undefined);
});

test('malformed overview fails explicitly', () => {
  assert.throws(() => normalize(null, 'Currency', 1, 2), /overview/);
  assert.throws(() => normalize({}, 'Nope', 1, 2), /Unsupported/);
});

test('rate-only currency requires direction evidence and variants remain separate', () => {
  const core = {
    primary: 'p',
    secondary: 'b',
    items: [{ id: 'b', name: 'B' }],
    rates: { a: 0.05, b: 0.2 },
  };
  const snapshot = normalize(
    { core, lines: [{ id: 'a', name: 'A', primaryValue: 20 }] },
    'Currency',
    1,
    1,
  );
  assert.equal(snapshot.rates.b, 5);
  assert.equal(snapshot.items.find((i) => i.id === 'p').price, 1);
  const unknown = normalize(
    { core: { ...core, rates: { b: 0.2 } }, lines: [{ id: 'a', primaryValue: 20 }] },
    'Currency',
    1,
    1,
  );
  assert.equal(unknown.items.find((i) => i.id === 'b').price, null);
  const base = stashFixture.lines[0];
  const stash = normalize(
    { core, lines: [base, { ...base, corrupted: true }, { ...base, variant: 'Dusk' }] },
    'UniqueJewels',
    1,
    1,
  );
  assert.equal(new Set(stash.items.map((i) => i.id)).size, 3);
});
