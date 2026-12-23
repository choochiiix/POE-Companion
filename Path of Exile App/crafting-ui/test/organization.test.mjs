import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

test('shared production styles use defined design tokens', async () => {
  const root = new URL('../', import.meta.url);
  const files = (await readdir(root, { recursive: true })).filter(file => file.endsWith('.css'));
  const styles = await Promise.all(files.map(file => readFile(new URL(file.replaceAll('\\', '/'), root), 'utf8')));
  const definitions = new Set(styles.join('\n').matchAll(/(--[\w-]+)\s*:/g).map(match => match[1]));
  for (let index = 0; index < files.length; index++) {
    for (const [, token] of styles[index].matchAll(/var\((--[\w-]+)/g)) {
      assert.ok(definitions.has(token), `${files[index]}: undefined ${token}`);
    }
  }
});
