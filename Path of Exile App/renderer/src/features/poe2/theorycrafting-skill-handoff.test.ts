import assert from 'node:assert/strict';
import test from 'node:test';
import { supportSockets } from './skills-model.ts';
import { validateBuild } from './platform.ts';
import { theorycraftingSkillHandoff, type SkillGroupSave } from './theorycrafting-skill-handoff.ts';

const skill = { id: 'skill', name: 'Skill' };
const source: SkillGroupSave = {
  groupId: 'source', name: 'Custom skill', skillId: 'skill', selected: true, weaponSet: 1,
  level: 13, quality: 7, skillPart: 2, skillDefinitionId: 'definition', statSetId: 'part',
  enabled: false, skillInfusion: 'fire', projectileHits: 2, socketedSkillIds: ['other-active'],
  supports: ['linked'],
  supportMetadata: { linked: { socket: 4, enabled: false, verified: false, level: 5, quality: 20, statSetId: 'stat' } },
};
const otherSet: SkillGroupSave = { ...source, groupId: 'set-2', weaponSet: 2 };
const sameSet: SkillGroupSave = { ...source, groupId: 'copy', selected: false };

test('selecting a matching group keeps source metadata and prefers the selected same-set copy', () => {
  const input = [sameSet, otherSet, source];
  const before = structuredClone(input);
  const result = theorycraftingSkillHandoff(input, skill, 1);
  assert.deepEqual(result, before);
  assert.deepEqual(input, before);
  assert.notEqual(result![2], source);
  assert.notEqual(result![2].supports, source.supports);
  assert.deepEqual(supportSockets(result![2].supports!, result![2].supportMetadata), ['', '', '', 'linked', '']);
});

test('reselecting a different skill toggles only the active weapon set and respects legacy set 1', () => {
  const legacy: SkillGroupSave = { groupId: 'legacy', skillId: 'legacy', name: 'Legacy', selected: false };
  const next = theorycraftingSkillHandoff([source, otherSet, legacy], { id: 'legacy', name: 'Legacy' }, 1)!;
  assert.equal(next[0].selected, false);
  assert.deepEqual(next[1], otherSet);
  assert.deepEqual(next[2], { ...legacy, selected: true, weaponSet: 1, level: 1, quality: 0, supports: [] });
});

test('adding a link fills the first free socket without losing explicit or legacy links', () => {
  const mixed: SkillGroupSave = {
    ...source, supports: ['linked', 'legacy'],
    supportMetadata: { ...source.supportMetadata, legacy: { verified: false }, new: { socket: 5, enabled: false } },
  };
  const before = structuredClone(mixed);
  const [result] = theorycraftingSkillHandoff([mixed], skill, 1, 'new')!;
  assert.deepEqual(result.supports, ['linked', 'legacy', 'new']);
  assert.deepEqual(result.supportMetadata, {
    linked: before.supportMetadata!.linked, legacy: { verified: false }, new: { socket: 2 },
  });
  assert.deepEqual(supportSockets(result.supports!, result.supportMetadata), ['legacy', 'new', '', 'linked', '']);
  assert.deepEqual(mixed, before);
  assert.deepEqual(theorycraftingSkillHandoff([result], skill, 1, 'new'), [result]);
});

test('a full normal socket rack blocks additions and preserves imported extras on selection', () => {
  const full: SkillGroupSave = { ...source, supports: ['a', 'b', 'c', 'd', 'e', 'extra'] };
  assert.equal(theorycraftingSkillHandoff([full], skill, 1, 'new'), undefined);
  assert.deepEqual(theorycraftingSkillHandoff([full], skill, 1), [full]);
  assert.deepEqual(theorycraftingSkillHandoff([full], skill, 1, 'extra'), [full]);
});

test('new skill group starts clean in the selected set and respects the group limit', () => {
  const fresh = { id: 'fresh', name: 'Fresh' };
  const result = theorycraftingSkillHandoff([source, otherSet], fresh, 2, 'new')!;
  assert.deepEqual(result[0], source);
  assert.deepEqual(result[1], { ...otherSet, selected: false });
  assert.match(result[2].groupId!, /^[a-f0-9-]{36}$/);
  assert.deepEqual(result[2], {
    groupId: result[2].groupId, name: 'Fresh', skillId: 'fresh', level: 1, quality: 0,
    supports: ['new'], supportMetadata: { new: { socket: 1 } }, selected: true, weaponSet: 2,
  });
  assert.equal(theorycraftingSkillHandoff(Array.from({ length: 100 }, (_, index) =>
    ({ ...source, groupId: String(index) })), fresh, 1), undefined);
});

test('metadata is copied from own keys only for imported unknown support IDs', () => {
  const imported: SkillGroupSave = {
    ...source, supports: ['constructor', 'toString'], supportMetadata: {},
  };
  const initial = validateBuild({ poe2Skills: [imported] }).poe2Skills as SkillGroupSave[];
  const [next] = theorycraftingSkillHandoff(initial, skill, 1, 'new')!;
  assert.deepEqual(next.supports, ['constructor', 'toString', 'new']);
  assert.deepEqual(next.supportMetadata, { new: { socket: 3 } });
  assert.deepEqual(validateBuild({ poe2Skills: [next] }).poe2Skills, [next]);
});