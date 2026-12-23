import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { makeServer } from '../server.mjs';
import { openStore } from './store.mjs';
import { normalize } from './ninja.mjs';
import { exchangeFixture, stashFixture } from './fixtures.mjs';

async function server(t) {
  const dir = mkdtempSync(join(tmpdir(), 'market-api-'));
  process.env.POE_MARKET_DIR = dir;
  const instance = makeServer().listen(0, '127.0.0.1');
  await once(instance, 'listening');
  const origin = 'http://127.0.0.1:' + instance.address().port;
  t.after(async () => {
    instance.close();
    await once(instance, 'close');
    rmSync(dir, { recursive: true, force: true });
  });
  return { dir, origin, get: (path, init) => fetch(origin + '/api/market/' + path, init) };
}
test('offline restart exposes both feeds and rejects cross-origin controls and invalid parameters', async (t) => {
  const { dir, get, origin } = await server(t);
  const store = openStore(dir);
  store.set('leagues', [{ id: 'A', archived: true }]);
  store.set('league', 'A');
  store.save('A', 'Currency', normalize(exchangeFixture, 'Currency', 1000, 2000));
  store.save(
    'A',
    'UniqueWeapons',
    normalize({ ...stashFixture, core: exchangeFixture.core }, 'UniqueWeapons', 1000, 2000),
  );
  store.close();
  const status = await (await get('status')).json();
  assert.equal(status.online, false);
  assert.equal(status.leagues[0].archived, true);
  const overview = await (await get('overview?league=A')).json();
  assert.equal(overview.total, 3);
  for (const item of overview.items) {
    const p = new URLSearchParams({
      league: 'A',
      type: item.type,
      id: item.id,
      quote: item.primary,
      from: '0',
      to: '5000',
    });
    const series = await (await get('series?' + p)).json();
    assert.equal(series.points[0].value, item.price);
    if (item.art) assert.match(item.art, /^\/(poe2|api\/market\/art)/);
  }
  for (const path of [
    'overview?league=B',
    'overview?league=A&limit=101',
    'overview?league=A&type=bad',
    'overview?league=A&league=A',
    'art?url=https://invalid.example',
    'series?league=A&from=2&to=1',
  ]) {
    assert.equal((await get(path)).status, 400, path);
  }
  const post = (origin) =>
    get('sync?action=offline', { method: 'POST', headers: { origin, 'x-market-control': '1' } });
  assert.equal((await post('https://invalid.example')).status, 403);
  assert.equal((await post(origin)).status, 200);
  assert.equal((await get('sync?action=online')).status, 405);
});
test('inaccessible market directory leaves the renderer available', async (t) => {
  const { dir, get, origin } = await server(t);
  const file = join(dir, 'file');
  writeFileSync(file, 'preserve');
  process.env.POE_MARKET_DIR = file;
  assert.equal((await get('status')).status, 503);
  assert.equal((await fetch(origin)).status, 200);
});
