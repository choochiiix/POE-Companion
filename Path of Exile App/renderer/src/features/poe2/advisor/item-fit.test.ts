import assert from 'node:assert/strict';
import test from 'node:test';
import { itemFit } from './item-fit.ts';
import type { ItemRecord, TheoryRelation } from '../theory-data.ts';
import type { Profile } from './types.ts';

const skill = { id: 'gem', name: 'Example', card: { weapons: 'Bow' }, kind: 'active', weaponTypes: [] } as unknown as Profile['skill'];
const profile = { skill, draft: { level: 20, weaponSet: 2, weaponSets: { '1': { 'main-hand': { itemId: 'mace', itemClass: 'One Hand Mace' } }, '2': { 'main-hand': { itemId: 'bow', itemClass: 'Bow' }, 'off-hand': null } } },
  group: { skillId: 'gem', weaponSet: 2 }, definition: { weaponRestrictions: [] }, statSet: {},
  types: new Set(['Attack','Hit','Projectile','Bow']), components: new Set(['Fire']), attack: true, hit: true, manual: true,
  spell: false, dot: false, minion: false, blocked: [], unknown: [] } as unknown as Profile;
const item = (id: string, itemClass: string, slot: string, text: string[], level = 1): ItemRecord =>
  ({ id, name: id, itemClass, allowedSlots: [slot], requirements: { level }, explicit: text.map(text => ({ text })) });
const relation = (item: ItemRecord, skillId = 'gem'): TheoryRelation => ({
  id: item.id + ':relation', kind: 'skill-item', sourceId: skillId, targetId: item.id,
  explanation: item.name + ' · ' + item.explicit![0].text + '. Example matches the Attack scope.',
  conditions: [], sourceRefs: [],
});

test('item advisor limits matches to selected skill and active set, and rejects slot or level conflicts', () => {
  const quiver = item('quiver', 'Quiver', 'off-hand', ['10% increased Attack Damage']);
  const mace = item('other-mace', 'One Hand Mace', 'main-hand', ['10% increased Attack Damage']);
  const high = item('ring', 'Ring', 'ring-one', ['10% increased Attack Damage'], 50);
  const unrelated = item('unrelated','Ring','ring-two',['10% increased Attack Damage']);
  const fits = itemFit(profile, [quiver, mace, high, unrelated], [relation(quiver), relation(mace), relation(high), relation(unrelated, 'different-skill')]);
  assert.deepEqual(fits.map(value => [value.id,value.status]), [['quiver','candidate'], ['other-mace','blocked'], ['ring','blocked']]);
});

test('a one-handed off-hand item remains a candidate without a main-hand item', () => {
  const offHandProfile = { ...profile,
    skill: { ...skill, card: undefined },
    draft: { ...profile.draft, weaponSets: { '2': { 'off-hand': null } } },
  } as unknown as Profile;
  const offHand = item('off-hand-sword', 'One Hand Sword', 'off-hand', ['10% increased Attack Damage']);
  const [fit] = itemFit(offHandProfile, [offHand], [relation(offHand)]);
  assert.deepEqual(fit?.slots, ['off-hand']);
  assert.notEqual(fit?.status, 'blocked');
});

test('anti-synergy and tradeoffs remain visible; elemental modifier scope is checked against the profile', () => {
  const anti = item('anti', 'Ring', 'ring-one', ['25% increased Attack Damage','Deal no Elemental Damage']);
  const tradeoff = item('tradeoff','Ring','ring-one',['25% increased Attack Damage','40% less Attack Damage']);
  const wrong = item('wrong','Ring','ring-one',['25% increased Cold Damage']);
  const results = itemFit(profile, [anti, tradeoff, wrong], [relation(anti), relation(tradeoff), relation(wrong)]);
  assert.equal(results[0].status, 'blocked');
  assert.match(results[0].risks.join(' '), /Deal no Elemental Damage/);
  assert.equal(results[1].status, 'review');
  assert.match(results[1].risks.join(' '), /40% less Attack Damage/);
  assert.equal(results[2].status, 'blocked');
});
