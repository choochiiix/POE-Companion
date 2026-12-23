import test from 'node:test';
import assert from 'node:assert/strict';
import { makeServer } from '../server.mjs';

test('React shell serves PoE2 data and rejects retired PoE1 endpoints', async t => {
  const server = makeServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;

  const shell = await fetch(origin + '/');
  assert.equal(shell.status, 200);
  assert.match(shell.headers.get('content-type'), /text\/html/);
  const html = await shell.text();
  assert.match(html, /<div id="root"><\/div>/);
  for (const path of [
    '/poe2/tree/tree.json',
    '/poe2/items/items.json',
    '/poe2/skills/data.json',
  ]) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type'), /application\/json/);
    assert.ok((await response.text()).length > 0, path);
  }

  for (const path of [
    '/data/repoe-poe1.json',
    '/calculation-data.json',
    '/catalog-data.json',
    '/skills-data.json',
    '/tag-data.json',
    '/tooltip-data.json',
    '/buff-data.json',
    '/unique-art.json',
    '/tree-data/tree.json',
    '/assets/ascendancies/witch.png',
    '/assets/currency/chaos.webp',
    '/assets/uniques/000000000000000000000000.png',
    '/calculation-engine/src/index.ts',
    '/test/fixtures.ts',
    '/src/index.ts',
    '/crafting-engine/src/engine.ts',
    '/app.js',
    '/character.js',
    '/odds-worker.js',
    '/style.css',
    '/features/character/character.js',
    '/package.json',
  ]) {
    assert.equal((await fetch(origin + path)).status, 404, path);
  }
  assert.equal((await fetch(origin + '/poe2/items/index.js')).status, 404);
  assert.equal((await fetch(origin + '/poe2/items/%2e%2e%2fpackage.json')).status, 404);
});
