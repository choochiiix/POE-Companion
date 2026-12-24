import assert from 'node:assert/strict';
import test from 'node:test';
import { addReference, notebookMarkdown, parseNotebook, safeSourceUrl, saveReference, savedCitation, type NotebookCollection } from './notebook-model.ts';

const source = { id: 'keyword:Ignite', kind: 'keyword', name: 'Ignite', category: 'Keyword', definition: 'Pinned old text.', sourceRefs: [{ dataset: 'Snapshot', recordId: 'Ignite', revision: 'rev1', url: 'https://example.com/source' }] };
const context = { ...source, id: 'skill-1', name: 'Skill', kind: 'skill' };
const collection: NotebookCollection = { id: 'c1', buildId: 'working', buildName: 'Working Character', name: 'Theory', notes: 'Test condition', references: [] };

test('notebook preserves existing notes and pinned sources when saving a citation again', () => {
  const first = addReference(collection, saveReference(source, 'v1'));
  first.references[0].notes = 'My note';
  const citation = savedCitation(context, 'Mentions Ignite', 'mentions', source);
  const next = addReference(first, saveReference({ ...source, definition: 'New text' }, 'v2'), citation);
  assert.equal(next.references[0].excerpt, 'Pinned old text.');
  assert.equal(next.references[0].notes, 'My note');
  assert.equal(next.references[0].citations.length, 1);
  assert.equal(addReference(next, saveReference(source, 'v1'), citation).references[0].citations.length, 1);
  assert.deepEqual(parseNotebook(JSON.stringify({ schemaVersion: 1, collections: [next] })).collections[0], next);
  assert.match(notebookMarkdown(next), /My note/);
  assert.match(notebookMarkdown(next), /rev1/);
});

test('notebook names are unique per build; source links permit web URLs only', () => {
  assert.throws(() => parseNotebook(JSON.stringify({ schemaVersion: 1, collections: [collection, { ...collection, id: 'c2', name: 'theory' }] })));
  assert.equal(parseNotebook(JSON.stringify({ schemaVersion: 1, collections: [collection, { ...collection, id: 'c2', buildId: 'variant' }] })).collections.length, 2);
  assert.equal(safeSourceUrl('javascript:alert(1)'), undefined);
});
