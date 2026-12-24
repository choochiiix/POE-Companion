import assert from 'node:assert/strict';
import test from 'node:test';

test('guide edits preserve an outline that becomes unreadable after initialization', async () => {
  const key = 'poe-companion.poe2.guide-outline.v1';
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (name: string) => values.get(name) ?? null,
    setItem: (name: string, value: string) => { values.set(name, value); },
  } });
  const outline = await import('./outline.ts');
  outline.changeOutline('first', { title: 'Initial' });
  assert.match(values.get(key)!, /Initial/);
  values.set(key, '{"version":2,"foreign":"keep"}');
  outline.changeOutline('first', { title: 'Session edit' });
  assert.equal(values.get(key), '{"version":2,"foreign":"keep"}');
  outline.changeOutline('second', { title: 'Another session edit' });
  assert.equal(values.get(key), '{"version":2,"foreign":"keep"}');
});
