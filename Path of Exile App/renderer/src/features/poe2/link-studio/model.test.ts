import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { adviceBaseline, buildWithLinks, editLink, linkChanges, readLinks } from './model.ts';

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

test('advice uses just the selected draft on its exact group, part and set',()=>{
  const current={skillId:'a',groupId:'target',weaponSet:2,level:9,quality:10,skillDefinitionId:'spell',statSetId:'explosion',
    supports:['old'],selected:false};
  const other={...current,groupId:'other',selected:true};
  const first={...other,weaponSet:1};
  const links={supports:['new'],supportMetadata:{new:{level:4,quality:6,socket:4,enabled:false}}};
  const groups=[other,current,first];
  const draft=adviceBaseline(groups,current,'a',2,links,1,0)!;
  assert.deepEqual(draft.chosen,{...current,...links,selected:true});
  assert.equal(draft.draft[0]!.selected,false);
  assert.equal(draft.draft[2],first);
  assert.equal(other.selected,true);
  assert.deepEqual(current.supports,['old']);
  links.supportMetadata.new.socket=5;
  assert.equal(draft.chosen.supportMetadata?.new?.socket,4);
  assert.equal(adviceBaseline(groups,current,'a',1,links,1,0),undefined);
  assert.equal(adviceBaseline(groups,undefined,'a',2,links,1,0),undefined);
  assert.equal(adviceBaseline([...groups,{...current}],current,'a',2,links,1,0),undefined);
  const disabled={...current,enabled:false};
  assert.equal(adviceBaseline([disabled],disabled,'a',2,links,1,0),undefined);
  assert.equal(adviceBaseline([],undefined,'a',2,links,11,5)?.chosen.level,11);
});
