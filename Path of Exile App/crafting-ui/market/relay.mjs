import { categories } from './ninja.mjs';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { gggUserAgent } from './transport.mjs';

const providers = Object.freeze({
  leagues: ['https://poe.ninja/poe2/api/economy/leagues', 5 * 60_000],
  exchange: ['https://poe.ninja/poe2/api/economy/exchange/current/overview', 5 * 60_000],
  stash: ['https://poe.ninja/poe2/api/economy/stash/current/item/overview', 5 * 60_000],
  ggg: ['https://web.poecdn.com/api/currency-exchange/poe2', 60 * 60_000],
});
const MAX_BODY = 2 * 1024 * 1024;
const MAX_CACHE = 256;

function retryAt(value, now) {
  if (!value) return undefined;
  const seconds = Number(value);
  const result = Number.isFinite(seconds) ? now + seconds * 1000 : Date.parse(value);
  return Number.isFinite(result) ? Math.max(now, result) : undefined;
}

async function boundedBody(response, feed) {
  const limit = feed === 'ggg' ? 32 * 1024 * 1024 : feed === 'stash' ? 12 * 1024 * 1024 : MAX_BODY;
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > limit)
    throw new RangeError('Provider response too large');
  const reader = response.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new RangeError('Provider response too large');
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, size);
}

function providerUrl(url) {
  for (const key of url.searchParams.keys())
    if (!['feed', 'league', 'type', 'cursor'].includes(key))
      throw new TypeError('Unexpected query parameter');
  for (const key of ['feed', 'league', 'type', 'cursor'])
    if (url.searchParams.getAll(key).length > 1) throw new TypeError('Duplicate query parameter');
  const feed = url.searchParams.get('feed');
  const config = providers[feed];
  if (!Object.hasOwn(providers, feed)) throw new TypeError('Unknown feed');
  const keys = [...url.searchParams.keys()];
  const allowed =
    feed === 'leagues'
      ? ['feed']
      : feed === 'ggg'
        ? ['feed', 'cursor']
        : ['feed', 'league', 'type'];
  if (keys.some((key) => !allowed.includes(key)))
    throw new TypeError('Unexpected parameter for feed');
  let target = config[0];
  if (feed === 'ggg') {
    const cursor = url.searchParams.get('cursor');
    if (cursor !== null && !/^\d+$/.test(cursor)) throw new TypeError('Invalid GGG cursor');
    if (cursor !== null) target += `/${cursor}`;
  } else if (feed === 'exchange' || feed === 'stash') {
    const league = url.searchParams.get('league');
    const type = url.searchParams.get('type');
    if (!league || !type || league.length > 100 || type.length > 100)
      throw new TypeError('league and type are required');
    if (!categories.some((c) => c.feed === feed && c.type === type))
      throw new TypeError('Unsupported category');
    const query = new URLSearchParams({ league, type });
    target += `?${query}`;
  }
  return { feed, target, ttl: config[1] };
}

// In-memory, process-wide cache and in-flight deduplication serve every local client.
export function createRelayServer({
  contact = process.env.POE_MARKET_CONTACT,
  fetchImpl = fetch,
} = {}) {
  if (!contact?.trim())
    throw new Error('POE_MARKET_CONTACT must be a real contact address for the relay');
  const cache = new Map();
  const pending = new Map();
  const delayedUntil = new Map();
  const server = createServer(async (req, res) => {
    let url;
    try {
      url = new URL(req.url ?? '/', 'http://127.0.0.1');
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (req.method !== 'GET' || url.pathname !== '/market') {
      res.writeHead(404).end();
      return;
    }
    let selected;
    try {
      selected = providerUrl(url);
    } catch (error) {
      res.writeHead(400).end(error.message);
      return;
    }
    const key = selected.target;
    let entry = cache.get(key);
    if (!entry || entry.until <= Date.now()) {
      let promise = pending.get(key);
      if (!promise) {
        promise = (async () => {
          const origin = new URL(selected.target).origin;
          const wait = (delayedUntil.get(origin) ?? 0) - Date.now();
          if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
          const timeout = AbortSignal.timeout(15_000);
          const upstream = await fetchImpl(selected.target, {
            headers: {
              'User-Agent':
                selected.feed === 'ggg'
                  ? gggUserAgent(contact)
                  : `POE-Companion/1.0 (contact: ${contact.trim()})`,
              Accept: 'application/json',
              ...(entry?.etag ? { 'If-None-Match': entry.etag } : {}),
            },
            redirect: 'error',
            signal: timeout,
          });
          const retry = retryAt(upstream.headers.get('retry-after'), Date.now());
          const reset = retryAt(upstream.headers.get('x-ratelimit-reset'), Date.now());
          const next = Math.max(retry ?? 0, reset ?? 0);
          if (next) delayedUntil.set(origin, next);
          if (upstream.status === 304 && entry) {
            entry.until = Math.min(Date.now() + selected.ttl, next || Infinity);
            return entry;
          }
          const body = await boundedBody(upstream, selected.feed);
          const ttlHeader = Number(
            upstream.headers.get('cache-control')?.match(/max-age=(\d+)/i)?.[1],
          );
          const ttl = Number.isFinite(ttlHeader) ? Math.max(0, ttlHeader * 1000) : selected.ttl;
          const result = {
            status: upstream.status,
            body,
            etag: upstream.headers.get('etag'),
            type: upstream.headers.get('content-type') ?? 'application/json',
            until: Math.min(Date.now() + ttl, next || Infinity),
            retryAfter: upstream.headers.get('retry-after'),
            resetHeader: upstream.headers.get('x-ratelimit-reset'),
          };
          if (
            upstream.ok &&
            ttl > 0 &&
            !/no-store|private/.test(upstream.headers.get('cache-control') || '')
          ) {
            cache.set(key, result);
            while (
              cache.size > MAX_CACHE ||
              Array.from(cache.values()).reduce((n, v) => n + v.body.length, 0) > 128 * 1024 * 1024
            )
              cache.delete(cache.keys().next().value);
          }
          return result;
        })().finally(() => pending.delete(key));
        pending.set(key, promise);
      }
      try {
        entry = await promise;
      } catch {
        res.writeHead(502).end('Market provider unavailable');
        return;
      }
    }
    res.setHeader(
      'Cache-Control',
      `public, max-age=${Math.floor(Math.max(0, entry.until - Date.now()) / 1000)}`,
    );
    if (entry.etag) res.setHeader('ETag', entry.etag);
    if (entry.retryAfter) res.setHeader('Retry-After', entry.retryAfter);
    if (entry.resetHeader) res.setHeader('X-RateLimit-Reset', entry.resetHeader);
    if (req.headers['if-none-match'] === entry.etag && entry.etag) {
      res.writeHead(304).end();
      return;
    }
    res.writeHead(entry.status, { 'Content-Type': entry.type }).end(entry.body);
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createRelayServer();
  const port = Number(process.env.POE_MARKET_RELAY_PORT || 4318);
  server.listen(port, '127.0.0.1', () =>
    console.log(`POE Market relay listening on http://127.0.0.1:${port}/market`),
  );
}
