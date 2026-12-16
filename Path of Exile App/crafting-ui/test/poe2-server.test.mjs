import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { extname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeServer } from '../server.mjs';

test('PoE2 public catalogs and artwork are packaged and served without exposing source archives', async t => {
  const app = fileURLToPath(new URL('../../', import.meta.url));
  const root = resolve(app, 'renderer/public/poe2');
  const config = JSON.parse(await readFile(resolve(app, 'package.json'), 'utf8'));
  const resources = config.build.extraResources.find(entry => entry.from === '.' && entry.to === '.');
  assert.ok(resources.filter.includes('renderer/public/poe2/**'));
  assert.ok(resources.filter.includes('renderer/dist/**'));
  const server = makeServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const types = { '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.jpg': 'image/jpeg' };
  const files = (await readdir(root, {recursive: true, withFileTypes: true}))
    .filter(entry => entry.isFile())
    .map(entry => relative(root, resolve(entry.parentPath, entry.name)).split(sep).join('/'));
  for (const section of ['skills', 'tree', 'items']) {
    assert.ok(files.some(file => file.startsWith(section + '/') && file.endsWith('.json')), section);
  }
  const formats = new Set();
  for (const file of files) {
    const extension = extname(file);
    assert.ok(types[extension], file);
    const group = file.split('/')[0] + extension;
    if (formats.has(group)) continue;
    formats.add(group);
    const response = await fetch(origin + '/poe2/' + file);
    assert.equal(response.status, 200, file);
    assert.equal(response.headers.get('content-type'), types[extension]);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.ok(bytes.length > 0 && bytes.equals(await readFile(resolve(root, file))), file);
  }
  for (const path of ['/poe2/items/index.js', '/poe2/tree/data.json.zip', '/poe2/other/data.json',
    '/data-sources/poe2/tree/data.json', '/renderer/public/poe2/items/items.json', '/poe2/items/%2e%2e%2fpackage.json']) {
    assert.equal((await fetch(origin + path)).status, 404, path);
  }
  t.diagnostic(files.length + ' public files, checked ' + formats.size + ' section and MIME combinations');
});
