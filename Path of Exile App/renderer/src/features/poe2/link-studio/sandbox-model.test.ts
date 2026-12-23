import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { changedSockets } from './sandbox-model.ts';
import { editLink, readLinks } from './model.ts';

test('A/B socket differences preserve sparse placements and exact pinned metadata', () => {
  const baseline = { supports: ['a', 'b'], supportMetadata: { a: { socket: 2, quality: 0 }, b: { socket: 5, enabled: false } } };
  const reference = readLinks(baseline);
  const candidate = editLink(reference, 1, 'c');
  assert.deepEqual(changedSockets(reference, candidate), [{ index: 1, before: 'a', after: 'c', changedSettings: [] }]);
  assert.deepEqual(reference, baseline);
  assert.deepEqual(changedSockets(reference, readLinks(reference)), []);
  assert.deepEqual(changedSockets(reference, { ...reference, supportMetadata: { ...reference.supportMetadata, a: { socket: 2, quality: 3 } } }), [{ index: 1, before: 'a', after: 'a', changedSettings: ['quality'] }]);
});
