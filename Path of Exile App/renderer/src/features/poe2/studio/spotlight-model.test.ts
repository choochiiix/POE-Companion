import assert from 'node:assert/strict';
import test from 'node:test';
import { spotlightActions } from './spotlight-model.ts';
import type { GuideData } from '../guide/types.ts';
import type { Note } from '../notes/types.ts';

const note: Note = { id: 'note', title: 'Guide plan', body: '- [ ] **Acquire** [[Ring]]', links: [], buildId: 'working', starred: false, created: 1, updated: 2 };
const baseData = { items: { bases: [], uniques: [] }, skills: { gems: [], skillTypes: [] } } as unknown as GuideData;

test('spotlight stays absent for empty/unrelated state and highlights a real linked note task', () => {
  assert.deepEqual(spotlightActions({}, 'working', baseData, undefined, [], [note]), []);
  assert.deepEqual(spotlightActions({ level: 1 }, 'other', baseData, undefined, [], [note]), []);
  const actions = spotlightActions({ level: 1 }, 'working', baseData, undefined, [], [note]);
  assert.equal(actions[0].noteId, 'note');
  assert.equal(actions[0].title, 'Acquire Ring');
});

test('missing weapon checks the exact saved active set and skips unarmed source options', () => {
  const build = { level: 10, weaponSet: 2, weaponSets: { '1': { 'main-hand': { itemId: 'bow' } }, '2': {} },
    poe2Skills: [{ skillId: 'gem', selected: true, weaponSet: 2, level: 1, supports: ['support'] }] };
  const gem = { id: 'gem', name: 'Arrow', kind: 'active', card: { weapons: 'Bow' }, skillDefinitions: [], recommendedSupportIds: [] };
  const data = { ...baseData, skills: { gems: [gem], skillTypes: [] } } as unknown as GuideData;
  assert.equal(spotlightActions(build, 'working', data, undefined, [], [])[0].id, 'weapon-missing');
  const unarmed = { ...baseData, skills: { gems: [{ ...gem, card: { weapons: 'Any Melee Martial Weapon or Unarmed' } }], skillTypes: [] } } as unknown as GuideData;
  assert.deepEqual(spotlightActions(build, 'working', unarmed, undefined, [], []), []);
});
