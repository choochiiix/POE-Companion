import test from 'node:test';
import assert from 'node:assert/strict';
import { recordBuild } from './history.ts';

test('rewind across edits, retry without recording duplicates, and branch after undo', () => {
  const initial = recordBuild(undefined, { level: 2 });
  const edited = recordBuild(initial, { level: 3 });
  assert.equal(recordBuild(edited, { level: 3 }), edited);
  const rewind = recordBuild(edited, { level: 2 }, initial.revisions[0]);
  assert.equal(rewind.cursor, 0);
  assert.equal(rewind.revisions.length, 2);
  const redo = recordBuild(rewind, { level: 3 }, rewind.revisions[1]);
  assert.equal(redo.cursor, 1);
  const branch = recordBuild(rewind, { level: 4 });
  assert.deepEqual(branch.revisions.map(entry => entry.build.level), [2, 4]);
  assert.equal(branch.revisions[1].label, 'Level 4');
});

test('unrelated changes during a restore are recorded as edits, and memory stays bounded', () => {
  let history = recordBuild(undefined, {});
  history = recordBuild(history, { level: 3 });
  history = recordBuild(history, { level: 5 }, history.revisions[0]);
  assert.equal(history.cursor, 2);
  for (let level = 6; level <= 100; level++) history = recordBuild(history, { level });
  assert.equal(history.revisions.length, 40);
  for (let level = 1; level <= 7; level++) history = recordBuild(history, { level, notes: 'x'.repeat(450_000) });
  assert.equal(history.revisions.length, 5);
  assert.equal(history.revisions[history.cursor].build.level, 7);
});
