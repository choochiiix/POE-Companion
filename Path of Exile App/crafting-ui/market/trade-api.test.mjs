import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createMarket } from './api.mjs';

test('retired live trade endpoints reject even same-origin requests', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'trade-test-'));
  const market = createMarket({ POE_MARKET_DIR: dir });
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
  for (const path of ['leagues', 'search', 'parse']) {
    const response = await post(path, {});
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'Unknown Market endpoint' });
  }
});
