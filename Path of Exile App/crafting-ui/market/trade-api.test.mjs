import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createMarket } from './api.mjs';

test('live search enforces local controls and forwards only selected criteria', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'trade-test-'));
  const calls = [];
  const trade = {
    leagues: async () => ['Test League'],
    stats: async () => [{ id: 'explicit.stat_3299347043', text: '# to maximum Life' }],
    search: async (...args) => {
      calls.push(args);
      return { id: 'abc', total: 0, offers: [] };
    },
  };
  const market = createMarket({ POE_MARKET_DIR: dir }, trade);
  const server = createServer(market.handle).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((done) => server.close(done));
    market.close();
    await rm(dir, { recursive: true, force: true });
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const post = (path, data, headers = {}) => fetch(origin + '/api/market/trade/' + path, {
    method: 'POST',
    headers: { origin, 'x-market-control': '1', 'content-type': 'application/json', ...headers },
    body: JSON.stringify(data),
  });
  assert.equal((await post('search', {}, { origin: 'https://example.org' })).status, 403);
  assert.equal((await post('search', {}, { 'x-market-control': '' })).status, 403);
  assert.equal((await post('parse', { text: 'private text' })).status, 400);
  assert.deepEqual((await (await post('leagues', {})).json()).leagues, ['Test League']);
  const text = 'Rarity: Rare\nSecret Name\nGold Ring\n--------\nItem Level: 82\n--------\n+90 to maximum Life';
  const item = await (await post('parse', { text })).json();
  const input = { ...item, league: 'Test League', text, query: { unwanted: true } };
  for (const overrides of [{ league: '../' }, { mods: [null] }, { mods: [{ id: 'x', min: 3 }] }])
    assert.equal((await post('search', { ...input, ...overrides })).status, 400);
  assert.equal(calls.length, 0);
  const result = await (await post('search', input)).json();
  assert.equal(result.url, 'https://www.pathofexile.com/trade2/search/poe2/Test%20League/abc');
  assert.deepEqual(calls, [['Test League', {
    status: { option: 'securable' },
    type: 'Gold Ring',
    stats: [{ type: 'and', filters: [{ id: 'explicit.stat_3299347043', value: { min: 90 } }] }],
    filters: { type_filters: { filters: { rarity: { option: 'rare' } } } },
  }]]);
});
