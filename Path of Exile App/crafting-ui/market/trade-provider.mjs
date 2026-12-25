const ORIGIN = 'https://www.pathofexile.com';
const USER_AGENT = 'POECompanion/0.3.0 (+https://github.com/choochiiix/POE-Companion)';
const TIMEOUT_MS = 15_000;
const MAX_BYTES = 4 * 1024 * 1024;
const SEARCH_TTL = 15_000;
const STATS_TTL = 10 * 60_000;

const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const string = (value) => (typeof value === 'string' ? value : '');
const failure = (status, message, retryAt) =>
  Object.assign(new Error(message), { status, ...(retryAt ? { retryAt } : {}) });

function retryTime(value, now) {
  if (!value) return undefined;
  const seconds = Number(value);
  const date = Number.isFinite(seconds) ? now + Math.max(0, seconds) * 1000 : Date.parse(value);
  return Number.isFinite(date) ? Math.max(now, date) : undefined;
}

function rateLimitTime(headers, now) {
  let next = retryTime(headers.get('retry-after'), now);
  for (const rule of (headers.get('x-rate-limit-rules') ?? '').split(',')) {
    const name = rule.trim().toLowerCase();
    if (!/^[a-z0-9-]+$/.test(name)) continue;
    const limits = (headers.get(`x-rate-limit-${name}`) ?? '').split(',');
    const states = (headers.get(`x-rate-limit-${name}-state`) ?? '').split(',');
    for (let i = 0; i < limits.length; i++) {
      const [limit, period] = limits[i].split(':').map(Number);
      const [hits, , penalty] = (states[i] ?? '').split(':').map(Number);
      if (limit > 0 && hits >= limit && period > 0) {
        next = Math.max(next ?? 0, now + Math.max(period, penalty || 0) * 1000);
      } else if (penalty > 0) {
        next = Math.max(next ?? 0, now + penalty * 1000);
      }
    }
  }
  return next;
}

async function readJson(response) {
  const length = Number(response.headers.get('content-length'));
  if (length > MAX_BYTES) throw failure(502, 'Trade provider response is too large.');
  const reader = response.body?.getReader();
  if (!reader) throw failure(502, 'Trade provider returned an empty response.');
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw failure(502, 'Trade provider response is too large.');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw failure(502, 'Trade provider returned invalid data.');
  }
}

function normalizeOffer(row) {
  const price = row?.listing?.price;
  const item = row?.item;
  if (!string(row?.id) || !record(price) || !Number.isFinite(price.amount) ||
      price.amount <= 0 || !string(price.currency) || !record(item)) return undefined;
  const mods = ['implicitMods', 'explicitMods', 'craftedMods', 'enchantMods', 'runeMods',
    'fracturedMods', 'desecratedMods'].flatMap((key) =>
    Array.isArray(item[key]) ? item[key].map((mod) =>
      (string(mod) || string(mod?.description)).replace(/\[[^\]|]+\|([^\]]+)\]/g, '$1')
    ).filter(Boolean) : []);
  return {
    id: row.id,
    amount: price.amount,
    currency: price.currency,
    indexed: string(row.listing.indexed),
    name: string(item.name),
    base: string(item.baseType),
    mods,
  };
}

export function createTradeProvider({ fetchImpl = fetch } = {}) {
  let cooldown = 0;
  let queue = Promise.resolve();
  const cache = new Map();

  function request(path, body) {
    const task = queue.then(async () => {
      const now = Date.now();
      if (cooldown > now) throw failure(429, 'Trade provider rate limit reached. Try again later.', cooldown);
      let response;
      try {
        response = await fetchImpl(`${ORIGIN}${path}`, {
          method: body === undefined ? 'GET' : 'POST',
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'application/json',
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
          redirect: 'error',
        });
      } catch (error) {
        if (error?.name === 'TimeoutError' || error?.name === 'AbortError')
          throw failure(504, 'Trade provider request timed out.');
        throw failure(503, 'Trade provider is unavailable.');
      }
      const next = rateLimitTime(response.headers, Date.now());
      if (next) cooldown = Math.max(cooldown, next);
      if (response.status === 429) {
        cooldown = Math.max(cooldown, Date.now() + (next ? 0 : 60_000));
        throw failure(429, 'Trade provider rate limit reached. Try again later.', cooldown);
      }
      if (!response.ok) throw failure(502, 'Trade provider could not complete the request.');
      try {
        return await readJson(response);
      } catch (error) {
        if (error?.status) throw error;
        if (error?.name === 'TimeoutError' || error?.name === 'AbortError')
          throw failure(504, 'Trade provider request timed out.');
        throw failure(502, 'Trade provider returned invalid data.');
      }
    });
    queue = task.catch(() => {});
    return task;
  }

  function cached(key, ttl, load) {
    const existing = cache.get(key);
    if (existing && existing.expires > Date.now()) return existing.promise;
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    const entry = { expires: Infinity, promise: undefined };
    entry.promise = Promise.resolve().then(load).then((value) => {
      entry.expires = Date.now() + ttl;
      return value;
    }).catch((error) => {
      if (cache.get(key) === entry) cache.delete(key);
      throw error;
    });
    cache.set(key, entry);
    return entry.promise;
  }

  async function search(league, query) {
    if (typeof league !== 'string' || !league.trim() || league.length > 100 || !record(query))
      throw failure(400, 'A valid league and trade query are required.');
    return cached(`search:${JSON.stringify([league, query])}`, SEARCH_TTL, async () => {
      const result = await request(`/api/trade2/search/poe2/${encodeURIComponent(league)}`,
        { query, sort: { price: 'asc' } });
      if (!string(result?.id) || !Array.isArray(result.result) ||
          !Number.isSafeInteger(result.total) || result.total < 0)
        throw failure(502, 'Trade provider returned invalid search data.');
      const ids = result.result.filter((id) => typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id)).slice(0, 10);
      if (!ids.length) return { id: result.id, total: result.total, offers: [] };
      const fetched = await request(`/api/trade2/fetch/${ids.join(',')}?${new URLSearchParams({ query: result.id, realm: 'poe2' })}`);
      if (!Array.isArray(fetched?.result)) throw failure(502, 'Trade provider returned invalid listing data.');
      return { id: result.id, total: result.total, offers: fetched.result.map(normalizeOffer).filter(Boolean) };
    });
  }

  async function stats() {
    return cached('stats', STATS_TTL, async () => {
      const data = await request('/api/trade2/data/stats');
      if (!Array.isArray(data?.result)) throw failure(502, 'Trade provider returned invalid stats data.');
      return data.result.flatMap((group) => Array.isArray(group?.entries) ? group.entries : [])
        .filter((entry) => string(entry?.id) && string(entry?.text))
        .map(({ id, text }) => ({ id, text }));
    });
  }

  async function leagues() {
    return cached('leagues', STATS_TTL, async () => {
      const data = await request('/api/trade2/data/leagues');
      if (!Array.isArray(data?.result)) throw failure(502, 'Trade provider returned invalid league data.');
      return data.result.filter((entry) => entry?.realm === 'poe2' && string(entry.id))
        .map((entry) => entry.id);
    });
  }

  return { search, stats, leagues };
}
