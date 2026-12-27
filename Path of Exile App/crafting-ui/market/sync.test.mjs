import test from 'node:test';
import assert from 'node:assert/strict';
import { createSync } from './sync.mjs';
import { exchangeFixture, stashFixture } from './fixtures.mjs';

const tick = () => new Promise((resolve) => setImmediate(resolve));
async function harness(t, handler) {
  const values = new Map(),
    saved = [],
    calls = [];
  let clock = 1700000000000,
    cursor = 3600;
  const store = {
    get: (k, d) => values.get(k) ?? d,
    set: (k, v) => values.set(k, structuredClone(v)),
    save: (...args) => saved.push(args),
    currencies: () => [{ primary: 'Exalted Orb' }],
  };
  const history = {
    status: () => ({ cursor }),
    ingest: (raw) => {
      cursor = raw.next_change_id;
    },
  };
  const request = async (options) => {
    calls.push(options);
    return (
      (await handler?.(options, calls)) ?? {
        status: 200,
        etag: 'v1',
        raw:
          options.feed === 'leagues'
            ? [{ id: 'One' }, { id: 'Two' }]
            : options.feed === 'ggg'
              ? { next_change_id: 7200 }
              : options.feed === 'stash'
                ? stashFixture
                : exchangeFixture,
      }
    );
  };
  const sync = createSync(store, history, request, '', () => clock, 60000);
  t.after(() => sync.close());
  async function act(action = 'refresh', id, type) {
    sync.control(action, id, type);
    await tick();
  }
  return { calls, sync, act, saved, advance: (delta) => (clock += delta) };
}

test('one serial pass, shared cursor, stationary wait, manual refresh and 304 do not duplicate data', async (t) => {
  const h = await harness(t, (o) => (o.etag ? { status: 304 } : undefined));
  assert.equal(h.sync.status().online, false);
  await h.act('online');
  for (let i = 0; i < 30; i++) await h.act();
  assert.equal(h.saved.length, 24);
  assert.equal(h.calls.length, 26);
  assert.equal(h.calls.find((c) => c.feed === 'ggg').cursor, 3600);
  assert.equal(h.sync.status().cursor, 7200);
  h.advance(60000);
  await h.act();
  await h.act();
  assert.equal(h.calls.length, 27);
  assert.equal(h.calls.at(-1).cursor, 7200);
  const prior = h.sync.status().feeds.Currency;
  h.advance(3600000);
  await h.act();
  await h.act();
  assert.equal(h.saved.length, 24);
  assert.equal(h.sync.status().feeds.Currency.data, prior.data);
  assert.equal(h.sync.status().feeds.Currency.success, prior.success);
  assert.ok(h.sync.status().feeds.Currency.checked > prior.checked);
});

test('browsing uniques prioritizes the last category without bypassing pacing or resampling', async (t) => {
  const h = await harness(t);
  await h.act('online');
  await h.act();
  await h.act('prioritize', 'One', 'UniqueArmours');
  await h.act('prioritize', 'One', 'UniqueAccessories');
  assert.equal(h.calls.length, 2);
  await h.act();
  assert.equal(h.calls.at(-1).type, 'UniqueAccessories');
  await h.act('prioritize', 'One', 'UniqueAccessories');
  await h.act();
  assert.equal(h.calls.filter((job) => job.type === 'UniqueAccessories').length, 1);
});

test('league selection isolates validators, cancels the old request and prioritizes the visible category', async (t) => {
  let release;
  const h = await harness(t, (o) =>
    o.league === 'One' ? new Promise((r) => (release = r)) : undefined,
  );
  await h.act('online');
  await h.act();
  const pending = h.calls.at(-1);
  await h.act('select', 'Two', 'Essences');
  assert.ok(pending.signal.aborted);
  release({ status: 200, raw: exchangeFixture });
  await tick();
  await h.act();
  await h.act();
  assert.deepEqual(
    h.saved.map((a) => a.slice(0, 2)),
    [
      ['Two', 'Currency'],
      ['Two', 'Essences'],
    ],
  );
  await h.act('select', 'One');
  await h.act('offline');
  assert.ok(h.calls.at(-1).signal.aborted);
  assert.equal(h.sync.status().feeds.Currency, undefined);
});

test('429 blocks ninja, not GGG; a malformed response cannot overwrite a successful category', async (t) => {
  let err = true;
  const h = await harness(t, (o) => {
    if (o.type === 'Currency' && err) return { status: 429, next: 1700001000000 };
    if (o.type === 'Currency' && o.etag) return { status: 200, raw: { lines: [] } };
  });
  await h.act('online');
  await h.act();
  await h.act();
  await h.act();
  assert.deepEqual(
    h.calls.map((c) => c.feed),
    ['leagues', 'exchange', 'ggg'],
  );
  err = false;
  h.advance(1000001);
  await h.act();
  assert.equal(h.saved.length, 1);
  h.advance(3600000);
  await h.act();
  await h.act();
  assert.match(h.sync.status().feeds.Currency.error, /empty/);
  assert.equal(h.saved.length, 1);
});

test('missing provider identity remains offline', () => {
  const sync = createSync(
    { get: (_, d) => d },
    { status: () => ({}) },
    () => assert.fail(),
    'Configure contact',
  );
  assert.equal(sync.control('online').online, false);
  assert.equal(sync.status().message, 'Configure contact');
  sync.close();
});

test('league rollover archives old snapshots after a 404 without refreshing archived categories', async (t) => {
  let rollover = false;
  const h = await harness(t, (o) => {
    if (o.feed === 'leagues' && rollover) return { status: 200, raw: [{ id: 'Two' }] };
    if (o.type === 'Fragments') return { status: 404 };
  });
  await h.act('online');
  await h.act();
  h.advance(301000);
  rollover = true;
  await h.act();
  await h.act();
  assert.equal(h.sync.status().leagues.find((l) => l.id === 'One').archived, true);
  assert.equal(h.sync.status().league, 'One');
  assert.equal(h.saved.length, 1);
  await h.act('select', 'Two');
  assert.equal(h.saved.at(-1)[0], 'Two');
});

test('timeout and valid empty categories stay isolated', async (t) => {
  const h = await harness(t, (o) => {
    if (o.type === 'Currency') throw new DOMException('Timed out', 'TimeoutError');
    if (o.type === 'Fragments') return { status: 200, raw: { lines: [] } };
  });
  await h.act('online');
  await h.act();
  await h.act();
  assert.match(h.sync.status().feeds.Currency.error, /Timed out/);
  assert.equal(h.sync.status().feeds.Fragments.empty, true);
  await h.act('pause');
  const count = h.calls.length;
  await h.act();
  assert.equal(h.calls.length, count);
  await h.act('resume');
  assert.equal(h.calls.length, count + 1);
});
