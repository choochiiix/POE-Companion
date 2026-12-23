import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DAY = 86_400_000;
const RATE_TOLERANCE = 3_600_000;
const safeNumber = (value) =>
  value != null && Number.isFinite(Number(value)) ? Number(value) : null;
const validKey = (value) => typeof value === 'string' && value.length > 0;

export function openStore(dir) {
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, 'market.sqlite'));
  db.exec('PRAGMA busy_timeout = 5000');
  const schemaVersion = db.prepare('PRAGMA user_version').get().user_version;
  if (schemaVersion !== 0 && schemaVersion !== 1) {
    db.close();
    throw new Error(`Unsupported market database schema version ${schemaVersion}`);
  }
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS market_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS market_snapshots (
      league TEXT NOT NULL, type TEXT NOT NULL, time INTEGER NOT NULL, fetched INTEGER NOT NULL,
      primary_currency TEXT NOT NULL, rates TEXT NOT NULL,
      PRIMARY KEY (league, type, time)
    );
    CREATE TABLE IF NOT EXISTS market_items (
      league TEXT NOT NULL, type TEXT NOT NULL, id TEXT NOT NULL, time INTEGER NOT NULL,
      fetched INTEGER NOT NULL, primary_currency TEXT NOT NULL, price REAL, volume REAL,
      listings REAL, item TEXT NOT NULL,
      PRIMARY KEY (league, type, id, time),
      FOREIGN KEY (league, type, time) REFERENCES market_snapshots(league, type, time) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS market_reference (
      league TEXT NOT NULL, type TEXT NOT NULL, time INTEGER NOT NULL,
      secondary TEXT, raw_rates TEXT NOT NULL, PRIMARY KEY(league,type,time)
    );
    CREATE INDEX IF NOT EXISTS market_items_latest ON market_items(league, type, id, time DESC);
    CREATE INDEX IF NOT EXISTS market_items_lookup ON market_items(league, type, time DESC);
  `);
  if (schemaVersion === 0) db.exec('PRAGMA user_version = 1');

  const kvGet = db.prepare('SELECT value FROM market_meta WHERE key = ?');
  const kvSet = db.prepare(
    'INSERT INTO market_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
  );
  const latestRows = db.prepare(`SELECT i.item FROM market_items i
    WHERE i.league=? AND i.type=? AND i.time=(SELECT MAX(time) FROM market_snapshots WHERE league=? AND type=?)`);
  const latestRowsAll = db.prepare(`SELECT i.item FROM market_items i
    JOIN (SELECT type,MAX(time) time FROM market_snapshots WHERE league=? GROUP BY type) s ON s.type=i.type AND s.time=i.time
    WHERE i.league=?`);
  const readRow = db.prepare(
    'SELECT item,primary_currency,time,fetched FROM market_items WHERE league=? AND type=? AND id=? ORDER BY time DESC LIMIT 1',
  );
  const history = db.prepare(
    'SELECT item,time,fetched FROM market_items WHERE league=? AND type=? AND id=? AND time>=? AND time<=? ORDER BY time',
  );
  const atOrBefore = db.prepare(
    'SELECT item,primary_currency,time FROM market_items WHERE league=? AND type=? AND id=? AND time BETWEEN ? AND ? ORDER BY abs(time-?),time LIMIT 1',
  );
  const rateNear = db.prepare(
    `SELECT rates,primary_currency,time FROM market_snapshots WHERE league=? AND type=? AND time BETWEEN ? AND ? ORDER BY ABS(time-?) LIMIT 1`,
  );
  const latestAt = db.prepare(
    'SELECT time,fetched,primary_currency,rates FROM market_snapshots WHERE league=? AND type=? ORDER BY time DESC LIMIT 1',
  );
  function quotePrice(item, snapshot, quote) {
    if (item.price == null) return null;
    if (!quote || quote === item.primary) return item.price;
    if (!snapshot || Math.abs(snapshot.time - item.time) > RATE_TOLERANCE) return null;
    const rates = JSON.parse(snapshot.rates);
    const sourceRate =
      item.primary === snapshot.primary_currency ? 1 : safeNumber(rates?.[item.primary]);
    const targetRate = quote === snapshot.primary_currency ? 1 : safeNumber(rates?.[quote]);
    if (!(sourceRate > 0 && targetRate > 0)) return null;
    return (item.price * sourceRate) / targetRate;
  }
  function makeContext(league, type, items) {
    const latest = latestAt.get(league, type);
    const context = { league, type, latest, rates: new Map(), history: new Map() };
    for (let offset = 0; offset < items.length; offset += 500) {
      const batch = items.slice(offset, offset + 500).filter((x) => Number.isFinite(x.time));
      if (!batch.length) continue;
      const values = [];
      const bindings = [];
      for (const item of batch)
        for (const days of [1, 7, 30]) {
          const target = item.time - days * DAY;
          values.push('(?,?)');
          bindings.push(item.id, target);
        }
      bindings.push(league, type);
      const rows = db
        .prepare(
          `WITH wanted(id,target) AS (VALUES ${values.join(',')})
        SELECT * FROM (
          SELECT w.id,w.target,i.item,i.time,ROW_NUMBER() OVER (
            PARTITION BY w.id,w.target ORDER BY ABS(i.time-w.target),i.time
          ) AS rank FROM wanted w LEFT JOIN market_items i
          ON i.league=? AND i.type=? AND i.id=w.id
          AND i.time BETWEEN w.target-3600000 AND w.target+3600000
        ) WHERE rank=1`,
        )
        .all(...bindings);
      for (const row of rows)
        context.history.set(
          `${row.id}\0${row.target}`,
          row.item == null
            ? null
            : { time: row.time, item: row.item, parsed: JSON.parse(row.item) },
        );
    }
    return context;
  }
  function nearestRate(context, time) {
    if (!context) return null;
    if (context.rates.has(time)) return context.rates.get(time);
    let rate = rateNear.get(
      context.league,
      context.type,
      time - RATE_TOLERANCE,
      time + RATE_TOLERANCE,
      time,
    );
    if (!rate && context.type !== 'Currency')
      rate = rateNear.get(
        context.league,
        'Currency',
        time - RATE_TOLERANCE,
        time + RATE_TOLERANCE,
        time,
      );
    context.rates.set(time, rate || null);
    return rate || null;
  }
  function historicalItem(context, id, time) {
    const key = `${id}\0${time}`;
    if (context.history.has(key)) return context.history.get(key);
    const row = atOrBefore.get(
      context.league,
      context.type,
      id,
      time - RATE_TOLERANCE,
      time + RATE_TOLERANCE,
      time,
    );
    const result = row ? { ...row, parsed: JSON.parse(row.item) } : null;
    context.history.set(key, result);
    return result;
  }
  function quoted(item, context, quote) {
    const value = quotePrice(item, nearestRate(context, item.time), quote);
    if (value != null || quote === item.primary || context.type === 'Currency') return value;
    const currencyContext = makeContext(context.league, 'Currency', []);
    return quotePrice(item, nearestRate(currencyContext, item.time), quote);
  }
  function converted(item, league, quote, type = item.type, context = null) {
    const row = context
      ? { time: item.time, fetched: item.fetched }
      : readRow.get(league, type, item.id);
    if (!row) return item;
    const latest = context?.latest || latestAt.get(league, type);
    const latestSnapshot =
      latest && Math.abs(latest.time - item.time) <= RATE_TOLERANCE ? latest : null;
    let price = quotePrice(item, latestSnapshot, quote || item.primary);
    if (price == null && quote && quote !== item.primary && type !== 'Currency')
      price = quoted(item, context || makeContext(league, type, []), quote);
    const result = {
      ...item,
      price,
      primary: quote || item.primary,
      time: row.time,
      fetched: row.fetched,
    };
    result.changes = {};
    for (const days of [1, 7, 30]) {
      const old = historicalItem(
        context || makeContext(league, type, []),
        item.id,
        row.time - days * DAY,
      );
      const oldTime = old?.time;
      const historical = old
        ? context
          ? nearestRate(context, oldTime)
          : rateNear.get(league, type, oldTime - RATE_TOLERANCE, oldTime + RATE_TOLERANCE, oldTime)
        : null;
      const oldItem = old ? old.parsed || JSON.parse(old.item) : null;
      let oldPrice = oldItem ? quotePrice(oldItem, historical, quote || oldItem.primary) : null;
      if (oldPrice == null && oldItem && quote && quote !== oldItem.primary && type !== 'Currency')
        oldPrice = quoted(oldItem, context || makeContext(league, type, []), quote);
      result.changes[days] = oldPrice > 0 && price != null ? (price / oldPrice - 1) * 100 : null;
    }
    return result;
  }
  function filtered(params = {}) {
    const league = params.league || '';
    const type = params.type || '';
    if (!league) return [];
    let items = (
      type ? latestRows.all(league, type, league, type) : latestRowsAll.all(league, league)
    ).map((row) => JSON.parse(row.item));
    const q = String(params.q || '')
      .trim()
      .toLocaleLowerCase();
    if (q)
      items = items.filter((x) =>
        `${x.name} ${x.baseType || ''} ${x.variant || ''}`.toLocaleLowerCase().includes(q),
      );
    const quote = params.quote || null;
    const contexts = new Map();
    for (const typeKey of new Set(items.map((x) => x.type))) {
      contexts.set(
        typeKey,
        makeContext(
          league,
          typeKey,
          items.filter((x) => x.type === typeKey),
        ),
      );
    }
    items = items.map((x) =>
      converted(x, league, quote || x.primary, x.type, contexts.get(x.type)),
    );
    if (params.min != null)
      items = items.filter((x) => x.price != null && x.price >= Number(params.min));
    if (params.max != null)
      items = items.filter((x) => x.price != null && x.price <= Number(params.max));
    if (params.activity != null)
      items = items.filter((x) => (x.volume ?? x.listings ?? 0) >= Number(params.activity));
    if (params.direction)
      items = items.filter((x) =>
        params.direction === 'up'
          ? (x.changes?.[7] ?? 0) > 0
          : params.direction === 'down'
            ? (x.changes?.[7] ?? 0) < 0
            : true,
      );
    if (params.baseType) items = items.filter((x) => x.baseType === params.baseType);
    if (params.rarity) items = items.filter((x) => x.rarity === params.rarity);
    if (params.corrupted != null)
      items = items.filter(
        (x) => x.corrupted === (params.corrupted === true || params.corrupted === 'true'),
      );
    const sortKey = [
      'name',
      'price',
      'volume',
      'listings',
      'time',
      'change',
      'change1',
      'change7',
      'change30',
    ].includes(params.sort)
      ? params.sort
      : 'name';
    const sign = params.dir === 'desc' ? -1 : 1;
    items.sort((a, b) => {
      const av =
        sortKey === 'volume'
          ? (a.volume ?? a.listings)
          : sortKey.startsWith('change')
            ? a.changes?.[sortKey === 'change' ? 7 : Number(sortKey.slice(6))]
            : a[sortKey];
      const bv =
        sortKey === 'volume'
          ? (b.volume ?? b.listings)
          : sortKey.startsWith('change')
            ? b.changes?.[sortKey === 'change' ? 7 : Number(sortKey.slice(6))]
            : b[sortKey];
      if (av == null) return 1;
      if (bv == null) return -1;
      return (typeof av === 'string' ? av.localeCompare(bv) : av - bv) * sign;
    });
    return items;
  }

  return {
    db,
    close: () => db.close(),
    get(key, fallback = null) {
      if (!validKey(key)) return fallback;
      const row = kvGet.get(key);
      if (!row) return fallback;
      try {
        return JSON.parse(row.value);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      if (!validKey(key)) throw new TypeError('key must be a non-empty string');
      kvSet.run(key, JSON.stringify(value));
    },
    save(league, type, snapshot) {
      if (!validKey(league) || !validKey(type) || !snapshot || !Array.isArray(snapshot.items))
        throw new TypeError('invalid snapshot');
      const time = safeNumber(snapshot.time ?? snapshot.items[0]?.time);
      const fetched = safeNumber(snapshot.fetched ?? snapshot.items[0]?.fetched ?? time);
      if (time == null || fetched == null)
        throw new TypeError('snapshot requires time and fetched milliseconds');
      const primary = String(snapshot.primary || snapshot.items[0]?.primary || '');
      const rates = snapshot.rates && typeof snapshot.rates === 'object' ? snapshot.rates : {};
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare(
          `INSERT INTO market_snapshots VALUES(?,?,?,?,?,?) ON CONFLICT(league,type,time) DO UPDATE SET fetched=excluded.fetched,primary_currency=excluded.primary_currency,rates=excluded.rates`,
        ).run(league, type, time, fetched, primary, JSON.stringify(rates));
        db.prepare('INSERT OR REPLACE INTO market_reference VALUES(?,?,?,?,?)').run(
          league,
          type,
          time,
          snapshot.secondary == null ? null : String(snapshot.secondary),
          JSON.stringify(snapshot.providerRates || {}),
        );
        const put = db.prepare(
          `INSERT INTO market_items VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(league,type,id,time) DO UPDATE SET fetched=excluded.fetched,primary_currency=excluded.primary_currency,price=excluded.price,volume=excluded.volume,listings=excluded.listings,item=excluded.item`,
        );
        for (const item of snapshot.items) {
          if (!validKey(item?.id)) continue;
          const normalized = {
            ...item,
            volumeUnit: item.volumeUnit ?? (item.volume != null ? primary : undefined),
            type: item.type || type,
            primary: item.primary || primary,
            time,
            fetched,
          };
          put.run(
            league,
            type,
            item.id,
            time,
            fetched,
            normalized.primary,
            safeNumber(item.price),
            safeNumber(item.volume),
            safeNumber(item.listings),
            JSON.stringify(normalized),
          );
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    currencies(league) {
      return filtered({ league, type: 'Currency' });
    },
    overview(params = {}) {
      const items = filtered(params);
      const offset = Math.max(0, Number(params.offset) || 0);
      const limit = Math.max(1, Math.min(500, Number(params.limit) || 100));
      return { items: items.slice(offset, offset + limit), total: items.length };
    },
    dashboard(params = {}) {
      const all = filtered({ ...params, quote: params.quote });
      const items = all.filter((x) => x.type === 'Currency' || x.volume != null);
      const currencies = items.filter((x) => x.type === 'Currency');
      const benchmarks = [
        ['divine-orb', /divine orb/i],
        ['chaos-orb', /chaos orb/i],
        ['mirror-of-kalandra', /mirror of kalandra/i],
      ];
      const chosen = new Set();
      const cards = benchmarks
        .map(([id, name]) => {
          const exact = currencies.find((x) => x.id.toLowerCase() === id || name.test(x.name));
          const usable = (x) =>
            x &&
            x.price != null &&
            x.price > 0 &&
            !chosen.has(x.id) &&
            x.id.toLowerCase() !== String(params.quote || '').toLowerCase();
          const substitute = [...currencies]
            .filter(usable)
            .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))[0];
          const card = usable(exact) ? exact : substitute;
          if (card) chosen.add(card.id);
          return card
            ? {
                ...card,
                benchmarkLabel: card === exact ? undefined : `Liquid alternative · ${card.name}`,
              }
            : null;
        })
        .filter(Boolean)
        .slice(0, 3);
      const currencyRateContext = makeContext(params.league, 'Currency', []);
      const normalizedVolume = (item) => {
        if (item.volume == null) return null;
        const unit = item.volumeUnit || item.primary;
        if (unit === currencyRateContext.latest?.primary_currency) return item.volume;
        const rate = nearestRate(currencyRateContext, item.time);
        if (!rate || rate.primary_currency !== currencyRateContext.latest?.primary_currency)
          return null;
        const factor = safeNumber(JSON.parse(rate.rates)[unit]);
        return factor > 0 ? item.volume * factor : null;
      };
      const activeCandidates = items
        .map((x) => ({ ...x, _rankVolume: normalizedVolume(x) }))
        .filter((x) => x._rankVolume >= 1);
      const eligible = activeCandidates.filter((x) => x.price > 0 && x.changes?.[7] != null);
      const gainers = eligible
        .filter((x) => x.changes[7] > 0)
        .sort((a, b) => b.changes[7] - a.changes[7])
        .slice(0, 10);
      const losers = eligible
        .filter((x) => x.changes[7] < 0)
        .sort((a, b) => a.changes[7] - b.changes[7])
        .slice(0, 10);
      const active = activeCandidates
        .sort((a, b) => b._rankVolume - a._rankVolume)
        .slice(0, 10)
        .map(({ _rankVolume, ...x }) => x);
      const primaryUnit =
        latestAt.get(params.league, 'Currency')?.primary_currency || currencies[0]?.primary || '';
      return {
        cards,
        gainers: gainers.map(({ _rankVolume, ...x }) => x),
        losers: losers.map(({ _rankVolume, ...x }) => x),
        active,
        volumeUnit: primaryUnit,
        eligibility:
          'Movers rank exchange items across categories after volume is valued in the league primary currency. They require a positive current price, at least one unit of comparable exchange volume, and a comparable observation within one hour of seven days earlier. Most active shows original volume values and units.',
      };
    },
    series(params = {}) {
      const type = params.type || '';
      const itemId = params.id;
      if (!validKey(params.league) || !validKey(type) || !validKey(itemId))
        return {
          points: [],
          step: 0,
          unit: params.quote || '',
          activityUnit: '',
          source: 'poe.ninja snapshots',
        };
      const end = safeNumber(params.to) ?? latestAt.get(params.league, type)?.time ?? 0;
      const start = safeNumber(params.from) ?? 0;
      const rows = history.all(params.league, type, itemId, start, end);
      const context = makeContext(params.league, type, []);
      const points = rows.map((row) => {
        const item = JSON.parse(row.item);
        const rate = nearestRate(context, row.time);
        return {
          time: row.time,
          value: params.quote
            ? quoted(item, context, params.quote)
            : quotePrice(item, rate, item.primary),
          activity: item.volume ?? item.listings,
        };
      });
      let outputPoints = points;
      let source = 'poe.ninja snapshots';
      if (end - start > 90 * DAY) {
        const days = new Map();
        for (const point of points) {
          const day = Math.floor(point.time / DAY) * DAY;
          let bucket = days.get(day);
          if (!bucket) days.set(day, (bucket = []));
          bucket.push(point);
        }
        outputPoints = [...days]
          .sort(([a], [b]) => a - b)
          .map(([time, bucket]) => {
            const values = bucket.map((x) => x.value).filter((x) => x != null);
            return {
              time,
              value: values.length ? values.reduce((sum, x) => sum + x, 0) / values.length : null,
              low: values.length ? Math.min(...values) : undefined,
              high: values.length ? Math.max(...values) : undefined,
              activity: bucket[bucket.length - 1].activity,
            };
          });
        source =
          'poe.ninja snapshots · daily sampled average; activity is the last reported observation per day';
      }
      const firstItem = rows[0] ? JSON.parse(rows[0].item) : null;
      return {
        points: outputPoints,
        step: end - start > 90 * DAY ? DAY : 3600000,
        unit: params.quote || firstItem?.primary || '',
        activityUnit:
          type.startsWith('Unique') || type === 'PrecursorTablets'
            ? 'listings'
            : firstItem?.volumeUnit || firstItem?.primary || 'primary currency',
        source,
      };
    },
    item(params = {}) {
      if (!validKey(params.league) || !validKey(params.type) || !validKey(params.id)) return null;
      const row = readRow.get(params.league, params.type, params.id);
      const value = row && JSON.parse(row.item);
      return value
        ? converted(
            value,
            params.league,
            params.quote || value.primary,
            params.type,
            makeContext(params.league, params.type, []),
          )
        : null;
    },
  };
}
