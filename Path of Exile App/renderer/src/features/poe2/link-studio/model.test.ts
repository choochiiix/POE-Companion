import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { buildWithLinks, editLink, linkChanges, readLinks } from './model.ts';

test('slot edits preserve metadata, leave source unchanged and reject duplicates', () => {
  const current = { supports: ['a', 'b'], supportMetadata: { a: { socket: 2, level: 3 }, b: { socket: 5, enabled: false } } };
  const next = editLink(current, 1, 'c');
  assert.deepEqual(next, { supports: ['c', 'b'], supportMetadata: { c: { socket: 2 }, b: { socket: 5, enabled: false } } });
  assert.deepEqual(current.supports, ['a', 'b']);
  assert.equal(editLink(current, 0, 'a'), current);
  assert.deepEqual(linkChanges(current, next), { added: ['c'], removed: ['a'], retained: ['b'] });
});

test('applying a draft keeps the group identity, scenarios and unrelated weapon sets', () => {
  const group = { groupId: 'g', name: 'Original', skillId: 'skill', supports: ['a'], level: 12, quality: 3, weaponSet: 1, selected: false, skillInfusion: 'fire' };
  const sameSet = { groupId: 'x', weaponSet: 1, selected: true };
  const otherSet = { groupId: 'y', weaponSet: 2, selected: true };
  const groups = [group, sameSet, otherSet];
  const draft = { id: 1, name: 'Variant', supports: ['b'], supportMetadata: { b: { socket: 3 } } };
  const next = buildWithLinks({ groups, group, draft, skillId: 'skill', level: 1, quality: 0, weaponSet: 1, copy: false });
  assert.deepEqual(next[0], { ...group, supports: ['b'], supportMetadata: { b: { socket: 3 } }, selected: true });
  assert.equal(next[1].selected, false);
  assert.equal(next[2], otherSet);
  assert.deepEqual(group.supports, ['a']);
});

test('saving as group preserves the original and creates an independently reusable named copy', () => {
  const group = { groupId: 'skill-skill-links', name: 'Original', skillId: 'skill', supports: ['a'], level: 12, quality: 3, weaponSet: 1, selected: true, skillInfusion: 'fire' };
  const groups = [group];
  const draft = { ...readLinks(group), id: 1, name: 'Boss links' };
  const next = buildWithLinks({ groups, group, draft, skillId: 'skill', level: 1, quality: 0, weaponSet: 1, copy: true });
  assert.equal(next.length, 2);
  assert.equal(next[0].selected, false);
  assert.equal(next[1].name, 'Boss links');
  assert.equal(next[1].groupId, 'skill-skill-links-2');
  assert.equal(next[1].skillInfusion, 'fire');
  assert.equal(next[1].level, 12);
  assert.equal(next[1].selected, true);
  assert.notEqual(next[1].supports, group.supports);
  assert.equal(group.selected, true);
  const full = Array.from({ length: 100 }, (_, index) => ({ groupId: String(index), weaponSet: 1 }));
  assert.equal(buildWithLinks({ groups: full, draft, skillId: 'skill', level: 1, quality: 0, weaponSet: 1, copy: true }), full);
});
