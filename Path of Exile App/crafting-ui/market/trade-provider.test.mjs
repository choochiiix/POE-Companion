import test from 'node:test';
import assert from 'node:assert/strict';
import { createTradeProvider } from './trade-provider.mjs';

const json = (body, headers = {}) => Response.json(body, { headers });

test('search fetches at most ten listings and normalizes public item data', async () => {
  const calls = [];
  const provider = createTradeProvider({
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.includes('/search/')) return json({ id: 'search-id', total: 12,
        result: Array.from({ length: 12 }, (_, index) => `item${index}`) });
      return json({ result: [
        { id: 'item0', listing: { price: { amount: 2, currency: 'exalted' }, indexed: 'today' },
          item: { name: 'Example', baseType: 'Ring', implicitMods: ['Implicit'],
            explicitMods: [{ description: '[Stat|Explicit]' }, 2] } },
        { id: 'item1', listing: {}, item: {} },
      ] });
    },
  });
  const query = { status: { option: 'online' } };
  const [first, second] = await Promise.all([provider.search('Test League', query), provider.search('Test League', query)]);
  assert.deepEqual(first, { id: 'search-id', total: 12, offers: [
    { id: 'item0', amount: 2, currency: 'exalted', indexed: 'today', name: 'Example', base: 'Ring', mods: ['Implicit', 'Explicit'] },
  ] });
  assert.deepEqual(first, second);
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /\/api\/trade2\/search\/poe2\/Test%20League$/);
  assert.deepEqual(JSON.parse(calls[0].options.body), { query, sort: { price: 'asc' } });
  assert.equal(calls[0].options.method, 'POST');
  assert.match(calls[0].options.headers['User-Agent'], /POECompanion\/0\.3\.0/);
  assert.equal(calls[0].options.redirect, 'error');
  assert.ok(calls[0].options.signal instanceof AbortSignal);
  assert.match(calls[1].url, /\/fetch\/item0,item1,item2,item3,item4,item5,item6,item7,item8,item9\?query=search-id&realm=poe2$/);
});

test('leagues returns only PoE2 league identifiers and caches them', async () => {
  let count = 0;
  const provider = createTradeProvider({ fetchImpl: async (url) => {
    count++;
    assert.match(url, /\/api\/trade2\/data\/leagues$/);
    return json({ result: [{ id: 'Test League', realm: 'poe2' }, { id: 'Other', realm: 'pc' }] });
  } });
  assert.deepEqual(await provider.leagues(), ['Test League']);
  await provider.leagues();
  assert.equal(count, 1);
});

test('fetch preserves long search identifiers', async () => {
  const id = 'a'.repeat(2000);
  const provider = createTradeProvider({ fetchImpl: async (url) => {
    if (url.includes('/search/')) return json({ id, total: 1, result: ['item'] });
    assert.equal(new URL(url).searchParams.get('query'), id);
    return json({ result: [] });
  } });
  assert.deepEqual(await provider.search('League', {}), { id, total: 1, offers: [] });
});

test('stats flatten groups and cache results', async () => {
  let count = 0;
  const provider = createTradeProvider({ fetchImpl: async (url) => {
    count++;
    assert.match(url, /\/api\/trade2\/data\/stats$/);
    return json({ result: [{ entries: [{ id: 'explicit.1', text: 'A', type: 'explicit' }, { id: 'bad' }] },
      { entries: [{ id: 'implicit.2', text: 'B' }] }] });
  } });
  assert.deepEqual(await provider.stats(), [{ id: 'explicit.1', text: 'A' }, { id: 'implicit.2', text: 'B' }]);
  await provider.stats();
  assert.equal(count, 1);
});

test('rate limiting respects retry time and prevents repeated calls', async () => {
  let count = 0;
  const provider = createTradeProvider({ fetchImpl: async () => {
    count++;
    return new Response('private upstream details', { status: 429, headers: { 'Retry-After': '30' } });
  } });
  const check = (error) => error.status === 429 && error.retryAt > Date.now() && !error.message.includes('private');
  await assert.rejects(provider.stats(), check);
  await assert.rejects(provider.search('League', {}), check);
  assert.equal(count, 1);
});

test('rate-limit state on a successful response prevents additional requests', async () => {
  let count = 0;
  const provider = createTradeProvider({ fetchImpl: async () => {
    count++;
    return json({ result: [] }, { 'X-Rate-Limit-Rules': 'ip', 'X-Rate-Limit-Ip': '2:10:60',
      'X-Rate-Limit-Ip-State': '2:10:0' });
  } });
  await provider.stats();
  await assert.rejects(provider.search('League', {}), (error) => error.status === 429);
  assert.equal(count, 1);
});

test('invalid input, upstream errors and malformed data have safe status errors', async () => {
  const provider = createTradeProvider({ fetchImpl: async () => { throw new Error('secret details'); } });
  await assert.rejects(provider.search('', {}), (error) => error.status === 400);
  await assert.rejects(provider.search('League', []), (error) => error.status === 400);
  await assert.rejects(provider.stats(), (error) => error.status === 503 && !error.message.includes('secret'));
  const timeout = createTradeProvider({ fetchImpl: async () => { throw new DOMException('timeout', 'TimeoutError'); } });
  await assert.rejects(timeout.stats(), (error) => error.status === 504);
  const malformed = createTradeProvider({ fetchImpl: async () => new Response('not json') });
  await assert.rejects(malformed.stats(), (error) => error.status === 502);
  const empty = createTradeProvider({ fetchImpl: async () => json({ id: 'x', total: 0, result: [] }) });
  assert.deepEqual(await empty.search('League', {}), { id: 'x', total: 0, offers: [] });
});
