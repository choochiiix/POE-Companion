import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexNotebook, searchNotebook, parseNotebookQuery } from './notebook-model.ts';
import type { Note } from '../notes/types.ts';
const note: Note = {
  id: 'a', title: 'Fire project', body: '# Upgrades\n#campaign\n- [ ] Buy Ruby Ring\n- [x] Get a staff\nRead [[Flame]] for burn scaling.\n    - [ ] hidden code',
  updated: 10, created: 10, starred: false, links: [
    { kind: 'skill', sourceId: 'skill1', title: 'Flame Wall', alias: 'Flame' },
    { kind: 'skill', sourceId: 'skill2', title: 'Unused Skill', alias: 'Unused' },
  ],
};
const rows = indexNotebook([note], new Map());
test('full note text and linked source titles match', () => {
  assert.equal(searchNotebook(rows, parseNotebookQuery('note: burn scaling')).notes[0].note.id, note.id);
  assert.equal(searchNotebook(rows, parseNotebookQuery('Flame Wall')).notes[0].links.length, 1);
  assert.equal(searchNotebook(rows, parseNotebookQuery('Unused Skill')).notes.length, 0);
});
test('task and exact tag scopes use live parsed checks', () => {
  assert.equal(searchNotebook(rows, parseNotebookQuery('task: Ruby Ring #campaign'), true).tasks[0].task?.done, false);
  assert.equal(searchNotebook(rows, parseNotebookQuery('#camp')).notes.length, 0);
  assert.equal(searchNotebook(rows, parseNotebookQuery('task: Get a staff'), true).tasks[0].task?.done, true);
});
