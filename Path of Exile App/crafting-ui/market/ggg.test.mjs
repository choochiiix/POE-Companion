import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openHistory, GGG_CROSSWALK_VERSION, GGG_CURRENCY_CROSSWALK } from './ggg.mjs';

const chaos = 'Metadata/Items/Currency/CurrencyRerollRare';
const exalted = 'Metadata/Items/Currency/CurrencyAddModToRare';
const chaosId = 'chaos-orb';
const exaltedId = 'exalted-orb';
const hour = 1_800_000_000;
const digest = (cursor = hour, markets = []) => ({ next_change_id: cursor, markets });
const market = (league, vol = { [chaos]: 2, [exalted]: 20 }) => ({
  league,
  market_id: `${chaos}|${exalted}`,
  market_pair: [chaos, exalted],
  volume_traded: vol,
  lowest_stock: { [chaos]: 10, [exalted]: 100 },
  highest_stock: { [chaos]: 30, [exalted]: 300 },
  lowest_ratio: { [exalted]: 8 },
  highest_ratio: { [exalted]: 12 },
});

test('imports GGG pages atomically across leagues and exposes second cursor separately from ms history', () => {
  const db = new DatabaseSync(':memory:');
  const history = openHistory(db);
  assert.equal(GGG_CROSSWALK_VERSION, 1);
  assert.equal(GGG_CURRENCY_CROSSWALK[chaos], chaosId);
  assert.equal(GGG_CURRENCY_CROSSWALK[exalted], exaltedId);
  assert.equal(
    db.prepare("SELECT value FROM market_ggg_state WHERE key='crosswalk_version'").get().value,
    '1',
  );
  assert.deepEqual(history.status(), {});

  const first = history.ingest(
    digest(hour, [market('League A'), market('League B')]),
    9_000_000_000_001,
  );
  const observedHour = (hour - 3600) * 1000;
  assert.deepEqual(first, { first: observedHour, last: observedHour, cursor: hour });
  assert.equal(
    history.series({
      league: 'League A',
      id: chaosId,
      quote: exaltedId,
      from: String(observedHour),
      to: String((hour + 3600) * 1000),
    }).points[0].value,
    10,
  );
  assert.equal(
    history.series({
      league: 'League B',
      id: chaosId,
      quote: exaltedId,
      from: String(observedHour),
      to: String(observedHour),
    }).points.length,
    1,
  );

  // A stationary response means caught up and cannot create a repeat observation.
  history.ingest(
    digest(hour, [market('League A', { [chaos]: 99, [exalted]: 1 })]),
    9_000_000_000_002,
  );
  const rows = db.prepare('SELECT COUNT(*) n FROM market_ggg_history').get();
  assert.equal(rows.n, 2);
  assert.equal(
    history.series({
      league: 'League A',
      id: chaosId,
      quote: exaltedId,
      from: String(observedHour),
      to: String(observedHour),
    }).points[0].value,
    10,
  );
  db.close();
});

test('rejects malformed pages, invalid times and backwards cursors without changing checkpoint', () => {
  const db = new DatabaseSync(':memory:');
  const history = openHistory(db);
  history.ingest(digest(hour), 12);
  assert.throws(
    () => history.ingest({ next_change_id: hour + 1, markets: [] }, 20),
    /hour-aligned/,
  );
  assert.throws(() => history.ingest(digest(hour - 3600), 20), /backwards/);
  assert.throws(
    () => history.ingest(digest(hour, [{ ...market('A'), volume_traded: { [chaos]: -1 } }]), 20),
    /Invalid amount/,
  );
  assert.throws(() => history.ingest(digest(hour), -1), /epoch milliseconds/);
  assert.deepEqual(history.status(), { cursor: hour });
  assert.throws(
    () => history.series({ league: 'A', id: chaos, quote: exalted, from: '20', to: '10' }),
    /range/,
  );
  db.close();
});

test('preserves unmapped markets for later crosswalk resolution and returns no fabricated observations', () => {
  const db = new DatabaseSync(':memory:');
  const history = openHistory(db);
  const unknown = 'Metadata/Items/Currency/UnknownCurrency';
  history.ingest(
    digest(hour, [
      {
        league: 'A',
        market_id: `${unknown}|${chaos}`,
        market_pair: [unknown, chaos],
        volume_traded: { [unknown]: 5, [chaos]: 20 },
      },
    ]),
    50,
  );
  const stored = db.prepare('SELECT market_id,volume_json FROM market_ggg_history').get();
  assert.match(stored.market_id, /UnknownCurrency/);
  assert.equal(JSON.parse(stored.volume_json)[unknown], 5);
  assert.deepEqual(
    history.series({
      league: 'A',
      id: chaosId,
      quote: unknown,
      from: String((hour - 3600) * 1000),
      to: String((hour - 3600) * 1000),
    }).points,
    [],
  );
  db.close();
});

test('daily aggregation sums pair amounts before deriving the 17.5 quote-per-base ratio', () => {
  const db = new DatabaseSync(':memory:');
  const history = openHistory(db);
  const one = hour;
  history.ingest(digest(one, [{ ...market('A', { [chaos]: 1, [exalted]: 10 }) }]), 10);
  history.ingest(digest(one + 3600, [{ ...market('A', { [chaos]: 3, [exalted]: 60 }) }]), 11);
  const series = history.series({
    league: 'A',
    id: chaosId,
    quote: exaltedId,
    from: String((one - 8 * 24 * 3600) * 1000),
    to: String((one + 3600) * 1000),
  });
  assert.equal(series.step, 86_400_000);
  assert.equal(series.points.length, 1);
  assert.equal(series.points[0].value, 17.5);
  assert.equal(series.points[0].activity, 4);
  assert.equal(series.activityUnit, chaosId);
  db.close();
});

test('reopens persisted history and cursor without duplicating leagues or hourly pair data', () => {
  const dir = mkdtempSync(join(tmpdir(), 'market-ggg-'));
  const file = join(dir, 'history.sqlite');
  try {
    let db = new DatabaseSync(file);
    let history = openHistory(db);
    history.ingest(digest(hour, [market('A'), market('B')]), 10);
    db.close();
    db = new DatabaseSync(file);
    history = openHistory(db);
    assert.deepEqual(history.status(), {
      first: (hour - 3600) * 1000,
      last: (hour - 3600) * 1000,
      cursor: hour,
    });
    history.ingest(digest(hour, [market('A', { [chaos]: 100, [exalted]: 1 })]), 20);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM market_ggg_history').get().n, 2);
    assert.equal(
      history.series({
        league: 'A',
        id: chaosId,
        quote: exaltedId,
        from: String((hour - 3600) * 1000),
        to: String((hour - 3600) * 1000),
      }).points[0].value,
      10,
    );
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('opposite ordering is counted once and inverse quotes use the matching side', () => {
  const db = new DatabaseSync(':memory:');
  const history = openHistory(db);
  const row = market('A');
  const reversed = { ...row, market_pair: [exalted, chaos], market_id: exalted + '|' + chaos };
  history.ingest(digest(hour, [row, reversed]), hour * 1000);
  const result = history.series({
    league: 'A',
    id: exaltedId,
    quote: chaosId,
    from: (hour - 3600) * 1000,
    to: hour * 1000,
  });
  assert.equal(result.points.length, 1);
  assert.equal(result.points[0].value, 0.1);
  assert.equal(result.points[0].activity, 20);
  assert.throws(
    () =>
      history.ingest(digest(hour + 3600, [row, { ...row, volume_traded: undefined }]), hour * 1000),
    /Invalid amount/,
  );
  assert.equal(history.status().cursor, hour);
  db.close();
});
