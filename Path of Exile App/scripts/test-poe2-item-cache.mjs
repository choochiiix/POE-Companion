import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

// Exercise the actual adapter with a local cache-identity stub and controlled fetches.
const require = createRequire(new URL('../renderer/package.json', import.meta.url));
const ts = require('typescript');
let source = await readFile(new URL('../renderer/src/adapters/api.ts', import.meta.url), 'utf8');
source = source.replace("import { cacheIdentity, poe2SnapshotVersion } from '@/features/poe2/platform';", "const cacheIdentity = (...parts: string[]) => parts.join('|'); const poe2SnapshotVersion = 'test';");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { fetchJson, evictItemJsonIfSame } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const original = globalThis.fetch;
const requests = [];
globalThis.fetch = path => new Promise(resolve => requests.push({path,resolve}));
const response = value => ({ ok: true, json: async () => value });
try {
  const path = '/poe2/items/items.json', sibling = '/poe2/augments/index.json';
  const old = fetchJson(path), coalesced = fetchJson(path), other = fetchJson(sibling);
  assert.equal(old, coalesced); assert.equal(requests.length, 2);
  requests[0].resolve(response({invalid:true})); requests[1].resolve(response({entries:[1]}));
  await Promise.all([old,other]);
  assert.equal(evictItemJsonIfSame(path, old), true);
  const newer = fetchJson(path);
  assert.equal(requests.length, 3);
  assert.equal(evictItemJsonIfSame(path, old), false, 'Old request cannot evict a newer in-flight request');
  requests[2].resolve(response({valid:true})); await newer;
  assert.equal(evictItemJsonIfSame(path, old), false, 'Old request cannot evict a newer resolved value');
  assert.equal(fetchJson(path), newer); assert.equal(fetchJson(sibling), other);
  assert.equal(requests.length, 3, 'Valid sibling stays cached');
  console.log('PASS targeted cache eviction, coalescing, newer request and sibling preservation');
} finally { globalThis.fetch = original; }
