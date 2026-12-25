import { homedir } from 'node:os';
import { join } from 'node:path';
import { openStore } from './store.mjs';
import { openHistory } from './ggg.mjs';
import { createSync } from './sync.mjs';
import { createTransport } from './transport.mjs';
import { categories } from './ninja.mjs';
import { createArtwork } from './art.mjs';
import { createTradeProvider } from './trade-provider.mjs';
import { handleTrade } from './trade-api.mjs';

const controls = ['online', 'offline', 'select', 'prioritize', 'pause', 'resume', 'refresh'];
const fields = {
  status: '',
  leagues: '',
  categories: '',
  rates: 'league',
  dashboard: 'league quote',
  item: 'league type id quote',
  series: 'league type id quote from to source',
  overview:
    'league type quote q sort dir min max activity direction baseType rarity corrupted offset limit',
  sync: 'action league type',
  art: 'key',
};
function valid(path, p, status) {
  if (Object.keys(p).some((k) => !fields[path].split(' ').includes(k))) return false;
  if (Object.values(p).some((v) => v.length > 512 || /[\x00-\x1f]/.test(v))) return false;
  if (
    (p.league || !['sync', 'status', 'categories', 'leagues', 'art'].includes(path)) &&
    !status.leagues.some((l) => l.id === p.league)
  )
    return false;
  if (p.type && !categories.some((c) => c.type === p.type)) return false;
  if (path === 'sync')
    return (
      controls.includes(p.action) &&
      (p.action !== 'select' || !!p.league) &&
      (p.action !== 'prioritize' || !!p.type)
    );
  if (['item', 'series'].includes(path) && (!p.type || !p.id || !p.quote)) return false;
  if (p.sort && !['volume', 'listings', 'change', 'price', 'time', 'name'].includes(p.sort))
    return false;
  if (p.dir && !['asc', 'desc'].includes(p.dir)) return false;
  if (p.direction && !['up', 'down'].includes(p.direction)) return false;
  if (p.corrupted && !['true', 'false'].includes(p.corrupted)) return false;
  if (path === 'series' && (!p.from || !p.to)) return false;
  if (p.source && !['local', 'ggg'].includes(p.source)) return false;
  if (p.source === 'ggg' && (p.type !== 'Currency' || p.id === p.quote)) return false;
  for (const key of ['limit', 'offset', 'from', 'to', 'min', 'max', 'activity']) {
    if (p[key] === undefined) continue;
    const n = Number(p[key]);
    if (!p[key] || !Number.isFinite(n) || n < 0) return false;
    if (!['min', 'max', 'activity'].includes(key) && !Number.isSafeInteger(n)) return false;
  }
  return !(
    p.limit > 100 ||
    p.limit === '0' ||
    p.offset > 1000000 ||
    Number(p.min) > Number(p.max) ||
    Number(p.from) > Number(p.to) ||
    p.to > 8640000000000000 ||
    p.from > 8640000000000000
  );
}

export function createMarket(env = process.env, trade = createTradeProvider()) {
  const dir = env.POE_MARKET_DIR || join(env.LOCALAPPDATA || homedir(), 'ExileCompanion', 'market');
  const store = openStore(dir);
  try {
    const history = openHistory(store.db);
    const { request, configMessage } = createTransport(env);
    const sync = createSync(store, history, request, configMessage);
    const art = createArtwork(store.db, env);
    async function handle(req, res) {
      const send = (code, data) => {
        res.writeHead(code, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(
          JSON.stringify(data, (key, value) => (key === 'art' ? art.register(value) : value)),
        );
      };
      try {
        const host = req.headers.host;
        const origin = req.headers.origin;
        if (
          !/^(127\.0\.0\.1|localhost):\d{1,5}$/.test(host) ||
          (origin && origin !== 'http://' + host) ||
          req.headers['sec-fetch-site'] === 'cross-site'
        )
          return send(403, { error: 'Local origin required' });
        const url = new URL(req.url, 'http://' + host);
        const path = url.pathname.slice('/api/market/'.length);
        if (['trade/parse', 'trade/search', 'trade/leagues'].includes(path)) {
          if (req.method !== 'POST') return send(405, { error: 'POST required' });
          if (!origin || req.headers['x-market-control'] !== '1')
            return send(403, { error: 'Same-origin control required' });
          if (url.search) return send(400, { error: 'Unexpected query parameters' });
          return await handleTrade(req, path, trade, send);
        }
        if (!Object.hasOwn(fields, path)) return send(404, { error: 'Unknown Market endpoint' });
        if (req.method !== (path === 'sync' ? 'POST' : 'GET'))
          return send(405, { error: 'Unsupported method' });
        if (path === 'sync' && (!origin || req.headers['x-market-control'] !== '1'))
          return send(403, { error: 'Same-origin control required' });
        const p = Object.fromEntries(url.searchParams);
        const status = sync.status();
        if (url.searchParams.size !== Object.keys(p).length || !valid(path, p, status))
          return send(400, { error: 'Invalid market parameters' });
        if (path === 'art') return await art.serve(p.key, res, status.online && !status.paused);
        if (path === 'sync') {
          if (['offline', 'pause'].includes(p.action)) art.cancel();
          return send(200, sync.control(p.action, p.league, p.type));
        }
        if (path === 'status') return send(200, status);
        if (path === 'leagues') return send(200, status.leagues);
        if (path === 'categories') return send(200, categories);
        if (path === 'rates') return send(200, store.currencies(p.league));
        if (
          p.quote &&
          !store.currencies(p.league).some((i) => i.id === p.quote || i.primary === p.quote)
        )
          return send(400, { error: 'Unknown quote currency' });
        if (path === 'series' && p.source === 'ggg') return send(200, history.series(p));
        return send(200, store[path](p));
      } catch {
        return send(503, { error: 'Market unavailable. Check database access and free space.' });
      }
    }
    return {
      handle,
      close() {
        sync.close();
        art.cancel();
        store.close();
      },
    };
  } catch (error) {
    store.close();
    throw error;
  }
}
