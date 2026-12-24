import assert from 'node:assert/strict';
import test from 'node:test';
import { recentForBuild } from './recent-notes-model.ts';
import type { Note } from '../notes/types.ts';

function note(id: string, updated: number, body: string, buildId?: string): Note {
  return { id, title: id, body, buildId, links: [], starred: false, created: 1, updated };
}

test('recent notes prioritize active build and actual source references, not stale link metadata', () => {
  const linked = { ...note('linked', 8, 'Build [[Current]]\n- [ ] Review #mechanics\n- [x] Confirm'),
    links: [{ kind: 'build' as const, sourceId: 'a', title: 'Current', alias: 'Current' }] };
  const stale = { ...linked, id: 'stale', body: 'No remaining reference', updated: 10 };
  const own = note('own', 5, 'Active note', 'a');
  const result = recentForBuild([stale, linked, own], 'a');
  assert.equal(result.relevant, 2);
  assert.deepEqual(result.entries.map(entry => entry.note.id), ['linked','own']);
  assert.equal(result.entries[0].total, 2);
  assert.equal(result.entries[0].done, 1);
  assert.equal(recentForBuild([stale, linked, own], 'b').entries[0].note.id, 'stale');
});
