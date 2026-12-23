import assert from 'node:assert/strict';
import test from 'node:test';
import { addReference, backlinks, filterNotes, referenceSpans, tagsOf, triggerAt, usedLinks } from './indexing.ts';
import { maxAlias, maxBody, maxLinks, type Note, type LinkChoice } from './types.ts';

const blank = (body = '', id = 'note'): Note => ({ id, title: 'Research', body, links: [], created: 1, updated: 1, starred: false });
const fire: LinkChoice = { kind: 'skill', sourceId: 'gem:fireball', title: 'Fireball' };
const item: LinkChoice = { kind: 'unique', sourceId: 'item:fireball', title: 'Fireball' };
const tag: LinkChoice = { kind: 'tag', sourceId: 'Fire', title: '#Fire' };

test('reference insertion is immutable, preserves exact identities and disambiguates case-sensitive aliases', () => {
  const note = blank('Try @Fire later');
  const trigger = triggerAt(note.body, 9)!;
  assert.deepEqual(trigger, { start: 4, query: 'Fire', tagsOnly: false });
  const first = addReference(note, fire, trigger.start, 9);
  assert.equal(first.note.body, 'Try [[Fireball]]  later');
  assert.equal(first.caret, 'Try [[Fireball]] '.length);
  assert.deepEqual(note.links, []);
  const second = addReference(first.note, item, first.caret, first.caret);
  assert.notEqual(second.note.links[1]?.alias, first.note.links[0]?.alias);
  assert.ok(second.note.body.includes('[[' + second.note.links[1]!.alias + ']]'));
  const repeated = addReference(second.note, { ...fire, title: 'Renamed' }, second.caret, second.caret);
  assert.equal(repeated.note.links.length, 2);
  assert.ok(repeated.note.body.includes('[[Fireball]]'));
  const lower = addReference(blank(''), { ...item, title: 'fireball' }, 0, 0);
  assert.equal(lower.note.links[0]?.alias, 'fireball');
});

test('indexing excludes code, escaped references, links and URL fragments, and keeps exact tags', () => {
  const note = addReference(blank(''), fire, 0, 0).note;
  const body = [
    '[[Fireball]] [[fireball]] #Fire #fire #漢字',
    '\`[[Fireball]] #ignored\` \\#escaped \\[[Fireball]]',
    '\`\`\`md', '[[Fireball]] #fenced', '\`\`\`',
    '~~~', '#tilde', '~~~',
    '[label #link](https://example.com/#fragment) https://example.com/#no ##heading # heading',
  ].map(line => line.replaceAll('\\`', '`')).join('\n');
  const full = { ...note, body };
  assert.deepEqual(tagsOf(full), ['Fire', 'fire', '漢字']);
  assert.equal(usedLinks(full).length, 1);
  assert.deepEqual(usedLinks({ ...note, body: '`[[Fireball]]` [[fireball]]' }), []);
  assert.deepEqual(backlinks([full, blank('#Other', 'other')], tag).map(row => row.id), ['note']);
  assert.deepEqual(backlinks([full, blank('Fireball', 'other')], fire).map(row => row.id), ['note']);
  assert.deepEqual(filterNotes([full, blank('#fire', 'other')], '#Fire').map(row => row.id), ['note']);
  assert.equal(filterNotes([full], 'gem:fireball').length, 1);
});

test('raw tag references retain identity without adding duplicate aliases or index entries', () => {
  const first = addReference(blank('#Fir'), tag, 0, 4);
  assert.equal(first.note.body, '#Fire ');
  assert.equal(first.note.links[0]?.sourceId, 'Fire');
  assert.deepEqual(tagsOf(first.note), ['Fire']);
  assert.equal(usedLinks(first.note).length, 1);
  const repeated = addReference(first.note, tag, first.caret, first.caret);
  assert.equal(repeated.note.links.length, 1);
  assert.deepEqual(tagsOf(repeated.note), ['Fire']);
  assert.throws(() => addReference(blank(), { ...tag, sourceId: '#Fire' }, 0, 0), /Tags must/);
});

test('trigger detection handles wiki drafts, multi-word names and tag grammar without opening code or existing references', () => {
  for (const [body, start, query, tagsOnly] of [
    ['Plan [[Cold Att', 5, 'Cold Att', false],
    ['Try @Cold Attunement', 4, 'Cold Attunement', false],
    ['Plan #tag-name', 5, 'tag-name', true],
    ['#', 0, '', true],
    ['@', 0, '', false],
  ] as const) assert.deepEqual(triggerAt(body, body.length), { start, query, tagsOnly });
  assert.equal(triggerAt('mail@example.com', 16), undefined);
  assert.equal(triggerAt('`code @Fire', 11), undefined);
  assert.equal(triggerAt('[[Fireball]]', 6), undefined);
  assert.equal(triggerAt('\\#Fire', 6), undefined);
  assert.equal(triggerAt('##heading', 9), undefined);
  assert.equal(triggerAt('# heading', 9), undefined);
});

test('insertion respects body/link/source limits and fits long readable aliases', () => {
  assert.throws(() => addReference(blank('x'.repeat(maxBody)), fire, 0, 0), /character limit/);
  const full = { ...blank(), links: Array.from({ length: maxLinks }, (_, i) => ({ ...fire, sourceId: 'gem:' + i, alias: 'Alias ' + i })) };
  assert.throws(() => addReference(full, fire, 0, 0), /reference limit/);
  assert.throws(() => addReference(blank(), { ...fire, sourceId: 'a'.repeat(421) }, 0, 0), /identity/);
  const long = { ...fire, title: 'A'.repeat(200) };
  const first = addReference(blank(), long, 0, 0).note;
  const second = addReference(first, { ...long, sourceId: 'gem:other' }, 0, 0).note;
  assert.ok(first.links[0]!.alias.length <= maxAlias);
  assert.ok(second.links[1]!.alias.length <= maxAlias);
  assert.notEqual(first.links[0]?.alias, second.links[1]?.alias);
});

test('reference spans retain exact UTF-16 positions and omit indented, quoted and fenced code', () => {
 const note=addReference(blank(),fire,0,0).note;
 const body=['🙂 [[Fireball]] #tag','    [[Fireball]] #indented','> ```','> [[Fireball]] #quoted','> ```',
  '[[fireball]] [#url](https://example.com) `#code`','- list #nested','    continuation #inside-list'].join('\n');
 const spans=referenceSpans({...note,body});
 assert.deepEqual(spans.map(span=>body.slice(span.start,span.end)), ['[[Fireball]]','#tag','#nested','#inside-list']);
 assert.equal(spans[1]?.link.sourceId,'tag');
 assert.equal(spans[1]?.link.title,'#tag');
 assert.equal(triggerAt('    @Fire',9),undefined);
});