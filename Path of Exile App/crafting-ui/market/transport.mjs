import { categories } from './ninja.mjs';
const NINJA = 'https://poe.ninja';
const GGG = 'https://web.poecdn.com/api/currency-exchange/poe2';
const feeds = new Set(['leagues', 'exchange', 'stash', 'ggg']);
const types = (feed) => new Set(categories.filter((c) => c.feed === feed).map((c) => c.type));
const exchangeTypes = types('exchange');
const stashTypes = types('stash');
const MAX_BODY = 2 * 1024 * 1024;
const projectContact = 'https://github.com/choochiiix/POE-Companion';
const contactFor = (contact) => String(contact ?? '').trim() || projectContact;
export const marketUserAgent = (contact) =>
  `POE-Companion/1.0 (contact: ${contactFor(contact)})`;
export const gggUserAgent = (contact) =>
  `OAuth POE-Companion/1.0 (contact: ${contactFor(contact)})`;

function retryAt(value, now) {
  if (!value) return undefined;
  const seconds = Number(value);
  const parsed = Number.isFinite(seconds) ? now + seconds * 1000 : Date.parse(value);
  return Number.isFinite(parsed) ? Math.max(now, parsed) : undefined;
}

export function createTransport(env = process.env) {
  const relay = String(env.POE_MARKET_RELAY ?? '').trim();
  const contact = String(env.POE_MARKET_CONTACT ?? '').trim();
  const packaged = env.POE_MARKET_PACKAGED === '1';
  let configMessage = '';
  let relayUrl;
  if (relay) {
    try {
      relayUrl = new URL(relay);
      const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(relayUrl.hostname);
      if (
        (relayUrl.protocol !== 'https:' && !(relayUrl.protocol === 'http:' && loopback)) ||
        relayUrl.username ||
        relayUrl.password ||
        relayUrl.search ||
        relayUrl.hash
      )
        throw new Error();
    } catch {
      configMessage =
        'POE_MARKET_RELAY must be an HTTPS URL or a loopback HTTP URL without credentials, query, or fragment.';
    }
  }
  if (!relay && packaged) {
    configMessage = 'Configure POE_MARKET_RELAY to enable market data in the packaged app.';
  }
  const request = async ({ feed, league, type, cursor, etag, signal } = {}) => {
    if (!feeds.has(feed)) throw new TypeError('Unsupported market feed');
    if (configMessage) throw new Error(configMessage);
    if (feed === 'exchange' && (!league || !exchangeTypes.has(type)))
      throw new TypeError('Invalid exchange league or category');
    if (feed === 'stash' && (!league || !stashTypes.has(type)))
      throw new TypeError('Invalid stash league or category');
    if (
      feed === 'ggg' &&
      cursor !== undefined &&
      (!/^\d+$/.test(String(cursor)) || String(cursor).length > 16)
    )
      throw new TypeError('Invalid GGG cursor');
    if (relay) {
      const url = new URL('/market', relayUrl);
      url.searchParams.set('feed', feed);
      for (const [key, value] of Object.entries({ league, type, cursor })) {
        if (value !== undefined) url.searchParams.set(key, String(value));
      }
      const headers = etag ? { 'If-None-Match': etag } : {};
      return timedRead(url, headers, signal, feed);
    }
    let url;
    if (feed === 'ggg') {
      url = cursor === undefined ? GGG : `${GGG}/${encodeURIComponent(cursor)}`;
    } else if (feed === 'leagues') {
      url = `${NINJA}/poe2/api/economy/leagues`;
    } else {
      if (!league || !type) throw new TypeError(`${feed} requires league and type`);
      const path =
        feed === 'exchange'
          ? '/poe2/api/economy/exchange/current/overview'
          : '/poe2/api/economy/stash/current/item/overview';
      const query = new URLSearchParams({ league, type });
      url = `${NINJA}${path}?${query}`;
    }
    const headers = {
      'User-Agent': feed === 'ggg' ? gggUserAgent(contact) : marketUserAgent(contact),
      Accept: 'application/json',
    };
    if (etag) headers['If-None-Match'] = etag;
    return timedRead(url, headers, signal, feed);
  };
  return { request, configMessage };
}

async function timedRead(url, headers, signal, feed) {
  const timeout = AbortSignal.timeout(15_000);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  return read(await fetch(url, { headers, signal: combined, redirect: 'error' }), feed);
}

async function read(response, feed) {
  const limit = feed === 'ggg' ? 32 * 1024 * 1024 : feed === 'stash' ? 12 * 1024 * 1024 : MAX_BODY;
  const now = Date.now();
  const result = { status: response.status };
  const etag = response.headers.get('etag');
  const retry = retryAt(response.headers.get('retry-after'), now);
  const cache = retryAt(response.headers.get('x-ratelimit-reset'), now);
  const maxAge = Number(response.headers.get('cache-control')?.match(/max-age=(\d+)/i)?.[1]);
  const times = [retry, cache, Number.isFinite(maxAge) ? now + maxAge * 1000 : undefined].filter(
    Number.isFinite,
  );
  if (times.length) result.next = Math.max(...times);
  if (etag) result.etag = etag;
  if (response.status === 304 || response.status === 204) return result;
  if (!response.ok)
    throw Object.assign(new Error(`Market provider returned HTTP ${response.status}`), {
      status: response.status,
      next: result.next,
    });
  const length = Number(response.headers.get('content-length'));
  if (Number.isFinite(length) && length > limit)
    throw new RangeError('Market response exceeds ' + limit / 1048576 + ' MiB');
  const reader = response.body?.getReader();
  const chunks = [];
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new RangeError('Market response exceeds ' + limit / 1048576 + ' MiB');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const body = JSON.parse(new TextDecoder().decode(bytes));
  result.raw = body;
  if (typeof body?.next_change_id === 'number') result.time = body.next_change_id * 1000;
  return result;
}
