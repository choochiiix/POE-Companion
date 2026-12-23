import assert from 'node:assert/strict';
import test from 'node:test';
import { libraryRows, searchLibrary } from './library-model.ts';
import type { Sources } from './types.ts';

test('canvas library ranks exact source names and IDs and searches passive stats / mechanic aliases', () => {
  const data: Sources = { issues: [], tree: { nodes: {
    one: { id: 'one', name: 'Chill damage', stats: ['Cold resistance'] },
    two: { id: 'two', name: 'Chill', stats: ['Freeze buildup'] },
  } } };
  const rows = libraryRows(data, [{ id: 'test-build', name: 'Cold build', build: { level: 80 } }]);
  assert.equal(searchLibrary(rows, 'chill', 'passive')[0].sourceId, 'two');
  assert.equal(searchLibrary(rows, 'cold resistance', 'passive')[0].sourceId, 'one');
  assert.equal(searchLibrary(rows, 'test-build', 'all')[0].kind, 'build');
  assert.ok(searchLibrary(rows, 'flammability', 'mechanic').some(row => row.sourceId === 'ignite'));
  assert.equal(searchLibrary(rows, 'test-build', 'passive').length, 0);
});
