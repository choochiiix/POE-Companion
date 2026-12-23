import test from 'node:test';
import assert from 'node:assert/strict';
import { exportSelection, importCopies, notebookMarkdown, outgoingNotes, plainMarkdown } from './transfer-model.ts';
import { parseNotebook, serializeNotebook } from './storage.ts';
import type { Note } from './types.ts';

const note = (id: string, title: string, links: Note['links'] = []): Note => ({
  id, title, body: '# Original\n\nTest [[alias]].', links, created: 10, updated: 12, starred: true, buildId: 'build:123',
});
const first = note('first', 'Map plan', [
  { kind: 'note', sourceId: 'second', title: 'Second', alias: 'alias' },
  { kind: 'skill', sourceId: 'Metadata/Skill', title: 'Skill', alias: 'skill' },
  { kind: 'note', sourceId: 'external', title: 'External', alias: 'external' },
]);
const second = note('second', 'Second', [{ kind: 'note', sourceId: 'first', title: 'Map plan', alias: 'back' }]);
const third = note('third', 'Private');

test('exports selected direct outgoing note bodies only and keeps source IDs', () => {
  const all = [first, second, third];
  assert.deepEqual(outgoingNotes(all, first.id).map((entry) => entry.id), ['second']);
  const selected = exportSelection(all, first.id, 'active', ['second', 'third']);
  assert.deepEqual(selected.notes.map((entry) => entry.id), ['first', 'second']);
  assert.deepEqual(parseNotebook(serializeNotebook(selected.notes, selected.activeId)), selected);
  assert.equal(exportSelection(all, first.id, 'all', []).notes.length, 3);
  const filtered = exportSelection(all, first.id, 'active', [], ['skill']);
  assert.equal(filtered.notes[0].body, first.body);
  assert.deepEqual(filtered.notes[0].links, [first.links[1]]);
});

test('rekeys copies and internal note refs, preserves external and build/source IDs', () => {
  const generated = ['first', 'existing', 'copy-a', 'copy-b'];
  const result = importCopies({ notes: [first, second], activeId: 'second' }, [note('existing', 'Existing')],
    () => generated.shift()!);
  assert.equal(result.incoming.activeId, 'copy-b');
  assert.equal(result.incoming.notes[0].id, 'copy-a');
  assert.equal(result.incoming.notes[0].links[0].sourceId, 'copy-b');
  assert.equal(result.incoming.notes[1].links[0].sourceId, 'copy-a');
  assert.equal(result.incoming.notes[0].links[1].sourceId, 'Metadata/Skill');
  assert.equal(result.incoming.notes[0].links[2].sourceId, 'external');
  assert.equal(result.incoming.notes[0].buildId, 'build:123');
  assert.equal(result.internalLinks, 2);
  assert.equal(result.externalNoteLinks, 1);
  assert.equal(result.sourceLinks, 1);
  assert.equal(result.linkedBuilds, 2);
  assert.equal(first.links[0].sourceId, 'second');
});

test('Markdown preserves original body and explicit source-ID key; plain import reconstructs no metadata', () => {
  const output = notebookMarkdown({ notes: [first], activeId: first.id });
  assert.ok(output.includes(first.body));
  assert.ok(output.includes('## Source key'));
  assert.ok(output.includes('Metadata/Skill'));
  assert.ok(output.includes('build:123'));
  const plain = plainMarkdown('# Title\n\nOriginal [[text]]', () => 'new', 20);
  assert.equal(plain.notes[0].title, 'Title');
  assert.equal(plain.notes[0].body, '# Title\n\nOriginal [[text]]');
  assert.deepEqual(plain.notes[0].links, []);
});

test('import rejects combined capacity overflow and identity collisions', () => {
  const existing = Array.from({ length: 300 }, (_, index) => note('note-' + index, 'Entry'));
  assert.throws(() => importCopies({ notes: [first], activeId: first.id }, existing), /limit/);
  assert.throws(() => importCopies({ notes: [first], activeId: first.id }, [], () => 'first'), /identity/);
});
