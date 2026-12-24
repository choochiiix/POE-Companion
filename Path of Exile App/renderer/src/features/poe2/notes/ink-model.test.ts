import test from 'node:test';
import assert from 'node:assert/strict';
import { addReference } from './indexing.ts';
import { atomicRange, deleteRange, inkParts, insertText, lineMarker, pickerAt, validBody } from './ink-model.ts';
import type { Note } from './types.ts';

const makeNote = (body: string): Note => ({
  id: 'ink-test', title: 'Ink note', body, created: 1, updated: 1, starred: false,
  links: [{ kind: 'unique', sourceId: 'unique-id', title: 'Exact unique', alias: 'Alias' }],
});

test('render parts retain every raw character including CRLF, Markdown and exact aliases', () => {
  const note = makeNote('## Heading\r\n[[Alias]] + #Goal\n`[[Alias]]`\n\\[[Alias]]\n[[alias]]\n');
  const parts = inkParts(note);
  assert.equal(parts.map(part => part.text).join(''), note.body);
  assert.deepEqual(parts.filter(part => part.link).map(part => [part.text, part.link?.kind]), [['[[Alias]]', 'unique'], ['#Goal', 'tag']]);
});

test('atomic reference edits remove or replace the entire saved raw token', () => {
  const note = makeNote('A [[Alias]] B');
  const start = note.body.indexOf('[['), end = note.body.indexOf(']]') + 2;
  assert.deepEqual(deleteRange(note, { start: end, end }, 'deleteContentBackward'), { start, end });
  assert.deepEqual(deleteRange(note, { start, end: start }, 'deleteContentForward'), { start, end });
  assert.deepEqual(atomicRange(note, { start: start+2, end: end-2 }), { start, end, backward: undefined });
  assert.equal(insertText(note.body, deleteRange(note, { start: end, end }, 'deleteContentBackward'), '').body, 'A  B');
});

test('Unicode, line breaks and text limits are preserved for ordinary editing', () => {
  const note = makeNote('A😀\r\nB');
  assert.deepEqual(deleteRange(note, { start: 3, end: 3 }, 'deleteContentBackward'), { start: 1, end: 3 });
  assert.deepEqual(deleteRange(note, { start: 5, end: 5 }, 'deleteContentBackward'), { start: 3, end: 5 });
  assert.equal(validBody('A\r\n😀\tB'), undefined);
  assert.match(validBody('a\u0000b') ?? '', /unsupported/);
  assert.match(validBody('x'.repeat(60001)) ?? '', /limit/);
});

test('picker offsets replace an exact trigger and preserve reference identities', () => {
  const note = makeNote('Try [[Fire');
  const picker = pickerAt(note.body, { start: note.body.length, end: note.body.length })!;
  assert.equal(picker.query, 'Fire');
  const inserted = addReference(note, { kind: 'skill', sourceId: 'fire-id', title: 'Fireball' }, picker.start, picker.end);
  assert.equal(inserted.note.body, 'Try [[Fireball]] ');
  assert.equal(inserted.note.links.at(-1)?.sourceId, 'fire-id');
  assert.equal(inkParts(inserted.note).map(part => part.text).join(''), inserted.note.body);
});

test('heading and task actions modify only the selected source line', () => {
  const heading = lineMarker('Before\nText', { start: 9, end: 9 }, '## ');
  assert.equal(heading.body, 'Before\n## Text');
  assert.equal(lineMarker(heading.body, heading.selection, '## ').body, 'Before\nText');
  const task = lineMarker('\nNext', { start: 0, end: 0 }, '- [ ] ');
  assert.equal(task.body, '- [ ] \nNext');
});

test('a trailing source newline receives an empty rendered caret anchor without altering raw text', () => {
  const note = makeNote('Picked [[Alias]] #Goal \n');
  const parts = inkParts(note);
  assert.equal(parts.at(-1)?.text, '');
  assert.equal(parts.at(-1)?.start, note.body.length);
  assert.equal(parts.at(-1)?.end, note.body.length);
  assert.equal(parts.map(part => part.text).join(''), note.body);
  const inserted = insertText(note.body, { start: note.body.length, end: note.body.length }, '- [ ] Pick support');
  assert.equal(inserted.body, 'Picked [[Alias]] #Goal \n- [ ] Pick support');
});
