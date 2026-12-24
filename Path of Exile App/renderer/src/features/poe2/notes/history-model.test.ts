import assert from 'node:assert/strict';
import test from 'node:test';
import type { Note } from './types.ts';
import { compactDiff, createNoteHistory, diffNoteBody, relativeRevisionAge } from './history-model.ts';

const note = (body: string, id = 'a'): Note => ({ id, title: 'Plan', body, links: [], created: 0, updated: 0, starred: false });

test('automatic snapshots coalesce rapid edits and keep independent per-note revisions', () => {
  const history = createNoteHistory();
  history.observe(note('Initial'), 1000);
  history.observe(note('I'), 1010);
  history.observe(note('Idea'), 1020);
  assert.deepEqual(history.revisions(note('Idea')).map(row => row.note.body), ['Initial']);
  history.observe(note('New idea'), 3000);
  history.observe(note('Other note', 'b'), 3100);
  assert.deepEqual(history.revisions(note('New idea')).map(row => row.note.body), ['Idea', 'Initial']);
  assert.deepEqual(history.revisions(note('Other note', 'b')), []);
});
test('restore checkpoint preserves current content, and revision snapshots are independently copied', () => {
  const history = createNoteHistory();
  const current = note('Initial');
  current.links.push({ kind: 'skill', sourceId: 'id', title: 'Gem', alias: 'Gem' });
  history.observe(current, 10);
  current.links[0]!.title = 'Changed';
  current.body = 'Current';
  history.observe(current, 20);
  const prior = history.revisions(current)[0]!;
  assert.equal(prior.note.body, 'Initial');
  assert.equal(prior.note.links[0]?.title, 'Gem');
  history.checkpoint(current, 25);
  history.observe(prior.note, 30);
  assert.equal(history.revisions(prior.note)[0]?.note.body, 'Current');
  prior.note.body = 'Mutated copy';
  assert.equal(history.revisions(note('Different')).some(row => row.note.body === 'Mutated copy'), false);
});
test('session history caps per-note revisions', () => {
  const history = createNoteHistory();
  for(let index = 0; index < 50; index++) history.observe(note(String(index)), index * 2000);
  assert.equal(history.revisions(note('49')).length, 18);
  assert.equal(history.revisions(note('49'))[0]?.note.body, '48');
});
test('line diff preserves exact changed lines and unchanged context', () => {
  const diff = diffNoteBody('one\ntwo\nthree', 'one\nupdated\nthree');
  assert.deepEqual(diff.lines, [
    { kind: 'same', text: 'one' }, { kind: 'removed', text: 'two' },
    { kind: 'added', text: 'updated' }, { kind: 'same', text: 'three' },
  ]);
  assert.equal(diff.added, 1); assert.equal(diff.removed, 1); assert.equal(diff.bounded, false);
  const long = Array.from({length:24},(_,i)=>'line '+i).join('\n');
  assert.deepEqual(compactDiff(diffNoteBody(long,long)),[{kind:'omitted',count:24}]);
  assert.equal(diffNoteBody('a\n'.repeat(700),'b\n'.repeat(700)).bounded,true);
});
test('relative age uses the provided capture time', () => {
  assert.equal(relativeRevisionAge(0, 20_000), 'Just now');
  assert.equal(relativeRevisionAge(0, 120_000), '2 min ago');
  assert.equal(relativeRevisionAge(0, 86_400_000), '1 day ago');
});
