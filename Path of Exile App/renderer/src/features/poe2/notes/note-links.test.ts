import test from 'node:test';
import assert from 'node:assert/strict';
import { bindNoteAlias, unresolvedAliases, backlinks } from './indexing.ts';
import { importCopies } from './transfer-model.ts';
import type { Note } from './types.ts';

function note(id: string, body = '', links: Note['links'] = []): Note {
  return { id, title: id, body, links, created: 1, updated: 1, starred: false };
}
test('explicit note repair retains Markdown and unrelated link aliases', () => {
  const original = note('a', '[[missing]] and [[missing]]\n`[[literal]]`\n[[gem]]', [
    {kind:'skill',sourceId:'skill',title:'Gem',alias:'gem'},
  ]);
  assert.deepEqual(unresolvedAliases(original), ['missing']);
  const repaired = bindNoteAlias(original, 'missing', note('b'));
  assert.equal(repaired.body, original.body);
  assert.deepEqual(backlinks([repaired], {kind:'note',sourceId:'b',title:'b'}).map(row => row.id), ['a']);
  assert.throws(() => bindNoteAlias(repaired, 'gem', note('other')), /already/);
  assert.equal(bindNoteAlias(repaired, 'missing', note('restored')).links.find(link => link.alias === 'missing')?.sourceId,'restored');
});
test('import avoids reusing a deleted note identity referenced in existing notebook', () => {
  const existing = note('a','[[old]]',[{kind:'note',sourceId:'old-id',title:'Old',alias:'old'}]);
  const incoming = note('incoming');
  const ids = ['old-id','copy-id'];
  const result = importCopies({notes:[incoming],activeId:incoming.id},[existing],()=>ids.shift()!);
  assert.equal(result.incoming.activeId,'copy-id');
});
