import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openStore } from './store.mjs';

function fixture(time, price, extras = {}) {
  return {
    time,
    fetched: time + 100,
    primary: 'exalted',
    rates: { exalted: 1, chaos: 0.1, divine: 10 },
    items: [
      {
        id: 'alpha',
        type: 'Currency',
        name: 'Alpha Orb',
        price,
        primary: 'exalted',
        volume: 25,
        ...extras,
      },
      { id: 'beta', type: 'Currency', name: 'Beta Orb', price: 2, primary: 'exalted', volume: 4 },
    ],
  };
}

test('SQLite store persists scheduler values and idempotent snapshots across reopen', () => {
  const dir = mkdtempSync(join(tmpdir(), 'market-store-'));
  try {
    let store = openStore(dir);
    store.set('scheduler', { cursor: 42 });
    store.save('League One', 'Currency', fixture(1000, 5));
    store.save('League One', 'Currency', fixture(1000, 5));
    assert.deepEqual(store.get('scheduler'), { cursor: 42 });
    assert.equal(store.currencies('League One').length, 2);
    store.close();
    store = openStore(dir);
    assert.deepEqual(store.get('scheduler'), { cursor: 42 });
    assert.equal(store.item({ league: 'League One', type: 'Currency', id: 'alpha' }).price, 5);
    store.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('overview filters, sorts and paginates, and item quotes use stored rates', () => {
  const dir = mkdtempSync(join(tmpdir(), 'market-store-'));
  let store;
  try {
    store = openStore(dir);
    store.save('League One', 'Currency', fixture(1000, 5));
    const result = store.overview({
      league: 'League One',
      type: 'Currency',
      q: 'alpha',
      quote: 'chaos',
      limit: 10,
    });
    assert.equal(result.total, 1);
    assert.equal(result.items[0].price, 50);
    assert.equal(result.items[0].primary, 'chaos');
    assert.equal(
      store.item({ league: 'League One', type: 'Currency', id: 'alpha', quote: 'divine' }).price,
      0.5,
    );
  } finally {
    store?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('series and percentage changes use historical snapshots and requested bounds', () => {
  const dir = mkdtempSync(join(tmpdir(), 'market-store-'));
  try {
    const store = openStore(dir);
    const day = 86_400_000;
    store.save('League One', 'Currency', fixture(10 * day, 5));
    store.save('League One', 'Currency', fixture(11 * day, 10));
    const item = store.item({ league: 'League One', type: 'Currency', id: 'alpha' });
    assert.equal(item.changes[1], 100);
    assert.equal(item.changes[7], null);
    const series = store.series({
      league: 'League One',
      type: 'Currency',
      id: 'alpha',
      from: 10 * day,
      to: 11 * day,
    });
    assert.deepEqual(
      series.points.map((point) => point.value),
      [5, 10],
    );
    assert.equal(series.points[0].activity, 25);
    assert.equal(
      store.series({ league: 'League One', type: 'Currency', id: 'missing' }).points.length,
      0,
    );
    store.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('missing type searches across latest snapshots and latest snapshots remove absent items', () => {
  const dir = mkdtempSync(join(tmpdir(), 'market-store-'));
  let store;
  try {
    store = openStore(dir);
    store.save('League One', 'Currency', fixture(1000, 5));
    store.save('League One', 'Fragments', {
      ...fixture(1000, 8),
      items: [{ id: 'frag', type: 'Fragments', name: 'Alpha Shard', price: 8, primary: 'exalted' }],
    });
    const all = store.overview({ league: 'League One', q: 'alpha' });
    assert.equal(all.total, 2);
    store.save('League One', 'Currency', {
      time: 2000,
      fetched: 2000,
      primary: 'exalted',
      rates: {},
      items: [{ id: 'beta', type: 'Currency', name: 'Beta Orb', price: 3, primary: 'exalted' }],
    });
    assert.deepEqual(
      store.currencies('League One').map((x) => x.id),
      ['beta'],
    );
  } finally {
    store?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('unavailable and stale quote rates produce gaps, not old-rate conversions', () => {
  const dir = mkdtempSync(join(tmpdir(), 'market-store-'));
  let store;
  try {
    store = openStore(dir);
    store.save('League One', 'Currency', {
      time: 10_000_000,
      fetched: 10_000_100,
      primary: 'exalted',
      rates: { chaos: 0.1 },
      items: [{ id: 'alpha', type: 'Currency', name: 'Alpha Orb', price: 5, primary: 'exalted' }],
    });
    assert.equal(
      store.item({ league: 'League One', type: 'Currency', id: 'alpha', quote: 'missing' }).price,
      null,
    );
    store.save('League One', 'Currency', {
      time: 10_000_000 + 2 * 3_600_000,
      fetched: 20_000_000,
      primary: 'exalted',
      rates: {},
      items: [{ id: 'alpha', type: 'Currency', name: 'Alpha Orb', price: 6, primary: 'exalted' }],
    });
    assert.equal(
      store.item({ league: 'League One', type: 'Currency', id: 'alpha', quote: 'chaos' }).price,
      null,
    );
    const series = store.series({
      league: 'League One',
      type: 'Currency',
      id: 'alpha',
      quote: 'chaos',
      from: 10_000_000,
      to: 20_000_000,
    });
    assert.deepEqual(
      series.points.map((point) => point.value),
      [50, null],
    );
  } finally {
    store?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('rejects a database schema newer than the store understands', () => {
  const dir = mkdtempSync(join(tmpdir(), 'market-store-'));
  try {
    const db = new DatabaseSync(join(dir, 'market.sqlite'));
    db.exec('PRAGMA user_version = 9');
    db.close();
    assert.throws(() => openStore(dir), /Unsupported market database schema version 9/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('stash quote conversion can use nearby Currency reference rates', () => {
  const dir = mkdtempSync(join(tmpdir(), 'market-store-'));
  let store;
  try {
    store = openStore(dir);
    const time = 50_000_000;
    store.save('League One', 'Currency', {
      time: time + 30_000,
      fetched: time + 40_000,
      primary: 'exalted',
      rates: { chaos: 0.1 },
      items: [{ id: 'chaos', type: 'Currency', name: 'Chaos Orb', price: 0.1, primary: 'exalted' }],
    });
    store.save('League One', 'UniqueWeapons', {
      time,
      fetched: time + 5_000,
      primary: 'exalted',
      rates: {},
      items: [
        {
          id: 'sword',
          type: 'UniqueWeapons',
          name: 'Test Sword',
          price: 5,
          primary: 'exalted',
          listings: 3,
        },
      ],
    });
    assert.equal(
      store.item({ league: 'League One', type: 'UniqueWeapons', id: 'sword', quote: 'chaos' })
        .price,
      50,
    );
  } finally {
    store?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('long series use daily sampled averages and preserve the final activity without summing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'market-store-'));
  let store;
  try {
    store = openStore(dir);
    const day = 86_400_000;
    for (const [time, price, volume] of [
      [day, 4, 4],
      [day + 3_600_000, 6, 6],
      [day + 2 * 3_600_000, 8, 8],
    ]) {
      store.save('League One', 'Currency', {
        time,
        fetched: time,
        primary: 'exalted',
        rates: {},
        items: [
          {
            id: 'alpha',
            type: 'Currency',
            name: 'Alpha Orb',
            price,
            primary: 'exalted',
            volume,
            volumeUnit: 'exalted',
          },
        ],
      });
    }
    const result = store.series({
      league: 'League One',
      type: 'Currency',
      id: 'alpha',
      from: 0,
      to: 91 * day,
    });
    assert.equal(result.points.length, 1);
    assert.equal(result.points[0].value, 6);
    assert.equal(result.points[0].low, 4);
    assert.equal(result.points[0].high, 8);
    assert.equal(result.points[0].activity, 8);
    assert.match(result.source, /daily sampled average/);
    assert.equal(result.activityUnit, 'exalted');
  } finally {
    store?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('dashboard includes cross-category active items and liquid benchmark substitutes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'market-store-'));
  let store;
  try {
    store = openStore(dir);
    const time = 1_000_000;
    store.save('League One', 'Currency', {
      time,
      fetched: time,
      primary: 'exalted',
      rates: { m1: 100 },
      items: [
        {
          id: 'd1',
          type: 'Currency',
          name: 'Divine Orb',
          price: 10,
          primary: 'exalted',
          volume: 2,
        },
        { id: 'c1', type: 'Currency', name: 'Chaos Orb', price: 1, primary: 'exalted', volume: 3 },
        {
          id: 'm1',
          type: 'Currency',
          name: 'Mirror of Kalandra',
          price: 100,
          primary: 'exalted',
          volume: 1,
        },
        {
          id: 'alt',
          type: 'Currency',
          name: 'Other Currency',
          price: 2,
          primary: 'exalted',
          volume: 40,
        },
      ],
    });
    store.save('League One', 'Fragments', {
      time,
      fetched: time,
      primary: 'exalted',
      rates: { m1: 100 },
      items: [
        {
          id: 'frag',
          type: 'Fragments',
          name: 'Shard',
          price: 3,
          primary: 'exalted',
          volume: 100,
          volumeUnit: 'exalted',
        },
      ],
    });
    const dashboard = store.dashboard({ league: 'League One', quote: 'm1' });
    assert.equal(dashboard.cards.length, 3);
    assert.equal(
      dashboard.cards.some((x) => x.id === 'm1'),
      false,
    );
    assert.equal(dashboard.active[0].id, 'frag');
    assert.equal(dashboard.active[0].volume, 100);
    assert.equal(dashboard.active[0].volumeUnit, 'exalted');
    assert.equal(dashboard.volumeUnit, 'exalted');
  } finally {
    store?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
