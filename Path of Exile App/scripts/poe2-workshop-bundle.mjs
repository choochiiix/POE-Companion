import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

// Rebuild in memory. A verification run must never repair a stale distribution.
process.chdir(fileURLToPath(new URL('../renderer/', import.meta.url)));
const requireRenderer = createRequire(new URL('../renderer/package.json', import.meta.url));
const { build } = await import(pathToFileURL(requireRenderer.resolve('vite')).href);
const built = await build({ logLevel: 'error', build: { write: false } });
const expected = new Map();
for (const bundle of [built].flat()) {
  for (const file of bundle.output) {
    expected.set(file.fileName, Buffer.from(file.type === 'asset' ? file.source : file.code));
  }
}
assert.ok(expected.has('index.html') && expected.size > 1, 'Vite build was empty');
const files = await readdir('dist', { recursive: true, withFileTypes: true });
const actual = files.filter(file => file.isFile()).map(file =>
  path.relative('dist', path.join(file.parentPath, file.name)).split(path.sep).join('/'));
assert.deepEqual(actual.sort(), [...expected.keys()].sort(), 'Stale renderer/dist file list');
for (const [name, contents] of expected) {
  assert.ok(contents.length && contents.equals(await readFile(path.join('dist', name))),
    'Stale renderer/dist/' + name);
}
console.log('Matched', expected.size, 'tracked renderer files to an in-memory production build.');
