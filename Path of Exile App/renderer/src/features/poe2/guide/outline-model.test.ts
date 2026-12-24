import assert from 'node:assert/strict';
import test from 'node:test';
import { sections } from './types.ts';
import { defaultOutline, labels, moveSection, normalizeOutline, outlineLimits, parseOutlineStore } from './outline.ts';

test('default outline contains every section exactly once and hides notes by default', () => {
  const state = defaultOutline();
  assert.deepEqual(state.order, [...sections]);
  assert.deepEqual(state.hidden, ['notes']);
  assert.deepEqual(Object.keys(labels).sort(), [...sections].sort());
});
test('normalization repairs duplicates and new/missing sections and validates bounded editor fields', () => {
  const state = normalizeOutline({
    order: ['skills', 'skills', 'invalid', 'portrait'],
    hidden: ['gear', 'gear', 'invalid'],
    title: 'A guide',
    intro: 'x'.repeat(outlineLimits.intro + 1),
    comments: { skills: 'Use this link', gear: 'x'.repeat(outlineLimits.comment + 1), unknown: 'not a section' },
    notes: [{ id: 'private' }],
  });
  assert.deepEqual(state.order, ['skills', 'portrait', 'gear', 'tree', 'progression', 'combat', 'notes']);
  assert.deepEqual(state.hidden, ['gear']);
  assert.equal(state.title, 'A guide');
  assert.equal(state.intro, '');
  assert.deepEqual(state.comments, { skills: 'Use this link' });
  assert.equal('notes' in state, false);
});
test('serialized outline entries distinguish exact build IDs and reject invalid root documents', () => {
  const parsed = parseOutlineStore(JSON.stringify({ version: 1, entries: [
    ['working', { title: 'Working guide' }],
    ['checkpoint:variant:checkpoint', { title: 'Checkpoint guide', hidden: ['tree'] }],
    ['working', { title: 'Updated guide' }],
    ['invalid id', {}],
  ] }))!;
  assert.equal(parsed.size, 2);
  assert.equal(parsed.get('working')?.title, 'Updated guide');
  assert.deepEqual(parsed.get('checkpoint:variant:checkpoint')?.hidden, ['tree']);
  assert.equal(parseOutlineStore('invalid json'), undefined);
  assert.equal(parseOutlineStore(JSON.stringify({ version: 2, entries: [] })), undefined);
});
test('moving sections preserves any intended order and does not mutate the input', () => {
  const order = defaultOutline().order;
  assert.deepEqual(moveSection(order, 'skills', -1).slice(0, 2), ['skills', 'portrait']);
  assert.deepEqual(moveSection(order, 'notes', -1).slice(-2), ['notes', 'combat']);
  assert.equal(moveSection(order, 'portrait', -1), order);
  assert.deepEqual(order, [...sections]);
});
