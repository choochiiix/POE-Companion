// GGG's public PoE2 currency exchange digest. Cursor values are provider Unix
// seconds; all persisted and returned observation/fetch times are milliseconds.
export const GGG_CROSSWALK_VERSION = 1;

// Explicit, reviewable metadata-ID mappings. Unknown pairs are retained in raw
// history and can be added here when a source-backed mapping is established.
export const GGG_CURRENCY_CROSSWALK = Object.freeze({
  'Metadata/Items/Currency/CurrencyRerollRare': 'chaos-orb',
  'Metadata/Items/Currency/CurrencyAddModToRare': 'exalted-orb',
  'Metadata/Items/Currency/CurrencyModValues': 'divine-orb',
  'Metadata/Items/Currency/CurrencyDuplicate': 'mirror-of-kalandra',
});

const HOUR_SECONDS = 3600;
const HOUR_MS = HOUR_SECONDS * 1000;
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const finiteNonnegative = (value) => Number.isSafeInteger(value) && value >= 0;

function validateDigest(raw) {
  if (
    !isRecord(raw) ||
    !finiteNonnegative(raw.next_change_id) ||
    raw.next_change_id < HOUR_SECONDS ||
    !Array.isArray(raw.markets)
  ) {
    throw new TypeError('Invalid GGG currency exchange digest');
  }
  if (raw.next_change_id % HOUR_SECONDS !== 0)
    throw new TypeError('GGG cursor is not hour-aligned');
  for (const market of raw.markets) {
    if (
      !isRecord(market) ||
      typeof market.league !== 'string' ||
      !market.league ||
      typeof market.market_id !== 'string' ||
      !Array.isArray(market.market_pair) ||
      market.market_pair.length !== 2 ||
      market.market_pair.some((id) => typeof id !== 'string' || !id) ||
      market.market_id !== market.market_pair.join('|')
    ) {
      throw new TypeError('Invalid GGG market identity');
    }
    if (
      market.market_pair[0] === market.market_pair[1] ||
      !isRecord(market.volume_traded) ||
      !market.market_pair.every((id) => own(market.volume_traded, id))
    ) {
      throw new TypeError('Invalid amount in volume_traded');
    }
    for (const field of [
      'volume_traded',
      'lowest_stock',
      'highest_stock',
      'lowest_ratio',
      'highest_ratio',
    ]) {
      if (market[field] !== undefined && !isRecord(market[field]))
        throw new TypeError(`Invalid ${field}`);
      for (const amount of Object.values(market[field] ?? {})) {
        if (!finiteNonnegative(amount)) throw new TypeError(`Invalid amount in ${field}`);
      }
    }
  }
}

export function openHistory(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS market_ggg_history (
      league TEXT NOT NULL,
      market_id TEXT NOT NULL,
      pair_key TEXT NOT NULL,
      id_a TEXT NOT NULL,
      id_b TEXT NOT NULL,
      time_ms INTEGER NOT NULL,
      fetched_ms INTEGER NOT NULL,
      volume_json TEXT NOT NULL,
      lowest_stock_json TEXT,
      highest_stock_json TEXT,
      lowest_ratio_json TEXT,
      highest_ratio_json TEXT,
      PRIMARY KEY (league, pair_key, time_ms)
    );
    CREATE INDEX IF NOT EXISTS market_ggg_series_idx
      ON market_ggg_history (league, time_ms, id_a, id_b);
    CREATE INDEX IF NOT EXISTS market_ggg_bounds_idx ON market_ggg_history (time_ms);
    CREATE TABLE IF NOT EXISTS market_ggg_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const readState = db.prepare('SELECT value FROM market_ggg_state WHERE key = ?');
  const writeState = db.prepare(`INSERT INTO market_ggg_state(key,value) VALUES(?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value`);
  writeState.run('crosswalk_version', String(GGG_CROSSWALK_VERSION));
  const bounds = db.prepare(
    'SELECT MIN(time_ms) AS first, MAX(time_ms) AS last FROM market_ggg_history',
  );
  const insert = db.prepare(`INSERT INTO market_ggg_history
    (league,market_id,pair_key,id_a,id_b,time_ms,fetched_ms,volume_json,lowest_stock_json,highest_stock_json,lowest_ratio_json,highest_ratio_json)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(league,pair_key,time_ms) DO UPDATE SET
    market_id=excluded.market_id, id_a=excluded.id_a, id_b=excluded.id_b,
    fetched_ms=excluded.fetched_ms, volume_json=excluded.volume_json,
    lowest_stock_json=excluded.lowest_stock_json, highest_stock_json=excluded.highest_stock_json,
    lowest_ratio_json=excluded.lowest_ratio_json, highest_ratio_json=excluded.highest_ratio_json`);

  function status() {
    const range = bounds.get();
    const rawCursor = readState.get('cursor')?.value;
    return {
      ...(range.first === null ? {} : { first: range.first, last: range.last }),
      ...(rawCursor === undefined ? {} : { cursor: Number(rawCursor) }),
    };
  }

  function ingest(raw, fetched) {
    validateDigest(raw);
    if (!Number.isSafeInteger(fetched) || fetched < 0)
      throw new TypeError('fetched must be epoch milliseconds');
    const previous = readState.get('cursor')?.value;
    if (previous !== undefined && raw.next_change_id < Number(previous)) {
      throw new RangeError('GGG cursor moved backwards');
    }
    // GGG returns a continuation cursor marking the end of the digest hour.
    // The observed trades therefore belong to the preceding UTC hour.
    // A stationary page contains no new historical hour and must not be saved.
    if (previous !== undefined && raw.next_change_id === Number(previous)) return status();
    db.exec('BEGIN IMMEDIATE');
    try {
      const time = (raw.next_change_id - HOUR_SECONDS) * 1000;
      for (const market of raw.markets) {
        const canonicalId = [...market.market_pair].sort().join('|');
        insert.run(
          market.league,
          market.market_id,
          canonicalId,
          market.market_pair[0],
          market.market_pair[1],
          time,
          fetched,
          JSON.stringify(market.volume_traded ?? {}),
          market.lowest_stock === undefined ? null : JSON.stringify(market.lowest_stock),
          market.highest_stock === undefined ? null : JSON.stringify(market.highest_stock),
          market.lowest_ratio === undefined ? null : JSON.stringify(market.lowest_ratio),
          market.highest_ratio === undefined ? null : JSON.stringify(market.highest_ratio),
        );
      }
      writeState.run('cursor', String(raw.next_change_id));
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return status();
  }

  function series(params) {
    if (
      !isRecord(params) ||
      typeof params.league !== 'string' ||
      !params.league ||
      typeof params.id !== 'string' ||
      !params.id ||
      typeof params.quote !== 'string' ||
      !params.quote ||
      !/^\d+$/.test(String(params.from)) ||
      !/^\d+$/.test(String(params.to))
    ) {
      throw new TypeError('series requires league, id, quote, from, and to');
    }
    const from = Number(params.from),
      to = Number(params.to);
    if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from > to)
      throw new RangeError('Invalid series range');
    const gggId = (id) =>
      Object.entries(GGG_CURRENCY_CROSSWALK).find(([, ninjaId]) => ninjaId === id)?.[0];
    const rawBase = gggId(params.id),
      rawQuote = gggId(params.quote);
    if (!rawBase || !rawQuote)
      return {
        points: [],
        step: HOUR_MS,
        unit: `${params.quote} per ${params.id}`,
        activityUnit: 'traded currency units',
        source: 'GGG Currency Exchange',
      };
    const dayAggregate = to - from > 7 * 24 * HOUR_MS;
    const step = dayAggregate ? 24 * HOUR_MS : HOUR_MS;
    const stmt = db.prepare(`SELECT time_ms,id_a,id_b,volume_json FROM market_ggg_history
      WHERE league=? AND time_ms BETWEEN ? AND ? AND pair_key=?
      ORDER BY time_ms,market_id`);
    const buckets = new Map();

    for (const row of stmt.iterate(params.league, from, to, [rawBase, rawQuote].sort().join('|'))) {
      const volume = JSON.parse(row.volume_json);
      const baseAmount = Number(volume[rawBase] ?? 0);
      const quoteAmount = Number(volume[rawQuote] ?? 0);
      const time = dayAggregate ? Math.floor(row.time_ms / step) * step : row.time_ms;
      const bucket = buckets.get(time) ?? { baseAmount: 0, quoteAmount: 0 };
      if (baseAmount > 0 && quoteAmount > 0) {
        bucket.baseAmount += baseAmount;
        bucket.quoteAmount += quoteAmount;
      }
      buckets.set(time, bucket);
    }
    const points = [...buckets]
      .sort(([a], [b]) => a - b)
      .map(([time, totals]) => ({
        time,
        value:
          totals.baseAmount > 0 && totals.quoteAmount > 0
            ? totals.quoteAmount / totals.baseAmount
            : null,
        ...(totals.baseAmount > 0 ? { activity: totals.baseAmount } : {}),
      }));
    return {
      points,
      step,
      unit: `${params.quote} per ${params.id}`,
      activityUnit: params.id,
      source: 'GGG Currency Exchange',
    };
  }

  return { status, ingest, series };
}
