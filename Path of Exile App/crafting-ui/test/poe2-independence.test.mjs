import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeServer } from '../server.mjs';

const app = fileURLToPath(new URL('../../', import.meta.url));
const read = path => readFile(resolve(app, path), 'utf8');

test('production calculation call graph uses the independent TypeScript provider only', async () => {
  const files = [
    'crafting-ui/server.mjs',
    'renderer/server.mjs',
    'renderer/vite.config.ts',
    'desktop/main.cjs',
    'renderer/src/features/poe2/Calculations.tsx',
    'renderer/src/features/poe2/Comparison.tsx',
    'renderer/src/features/poe2/Combat.tsx',
    'renderer/src/features/poe2/evaluation.ts',
    'renderer/src/features/poe2/intelligence/audit.ts',
    'renderer/src/features/poe2/calculations-adapter.ts',
    'calculation-engine/poe2/provider.ts',
  ];
  const forbidden = /native-evaluation|NativeResults|createPoe2Api|createPob2Runtime|native-runtime|native-contract|pob2-runtime-worker|POB2_HOME|\/api\/poe2(?:\/status|\/calculate)?/i;
  for (const path of files) assert.doesNotMatch(await read(path), forbidden, path);

  const evaluation = await read('renderer/src/features/poe2/evaluation.ts');
  const provider = await read('calculation-engine/poe2/provider.ts');
  const engine = await read('calculation-engine/poe2/engine.ts');
  assert.match(evaluation, /calculation-engine\/poe2\/provider\.ts/);
  assert.match(provider, /from '\.\/engine\.ts'/);
  assert.match(engine, /export function calculatePoe2/);

  const packageJson = JSON.parse(await read('package.json'));
  assert.equal(packageJson.scripts['pob2:setup'], undefined);
  assert.equal(packageJson.scripts['pob2:benchmark'], undefined);
  assert.equal(packageJson.scripts['pob2:reference'], undefined);
  const resources = packageJson.build.extraResources.flatMap(entry => entry.filter ?? []);
  assert.ok(!resources.some(path => /pob2-runtime-worker|native-runtime|native-contract|scripts\/\*\*/i.test(path)));
  // Vite bundles the independent engines. Electron only needs the renderer and local data.
  for (const path of ['renderer/dist/**', 'renderer/public/poe2/**', 'crafting-ui/server.mjs', 'crafting-ui/market/*.mjs']) {
    assert.ok(resources.includes(path), path);
  }
  assert.ok(!resources.some(path => /^(?:calculation-engine|crafting-engine|crafting-data|data-sources|glossary)\//.test(path)));
  assert.equal(packageJson.build.appId, 'com.exilecompanion.desktop');
  assert.equal(packageJson.build.productName, 'Exile Companion');
});

test('built renderer contains no native calculation client or endpoint', async () => {
  const assetRoot = resolve(app, 'renderer/dist/assets');
  const entries = await readdir(assetRoot, { withFileTypes: true });
  const bundles = await Promise.all(entries.filter(entry => entry.isFile() && entry.name.endsWith('.js'))
    .map(entry => readFile(resolve(assetRoot, entry.name), 'utf8')));
  assert.ok(bundles.length > 0, 'renderer build is present');
  const built = bundles.join('\n');
  assert.doesNotMatch(built, /\/api\/poe2\/(?:status|calculate)|native-evaluation|pob2-native|local native calculator/i);
  assert.match(built, /Companion independent TypeScript engine/);
});

test('normal server rejects removed PoE2 native endpoints without invoking a provider', async t => {
  const server = makeServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  for (const path of ['/api/poe2/status', '/api/poe2/calculate']) {
    assert.equal((await fetch(origin + path)).status, 404, `GET ${path}`);
    assert.equal((await fetch(origin + path, { method: 'POST', body: '{}' })).status, 404, `POST ${path}`);
  }
});
