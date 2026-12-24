import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuery, searchCatalog } from './query.ts';
import type { ItemRecord } from '../items-types.ts';

const item: ItemRecord = {
  id: 'ring', name: 'Aureate Band', category: 'Ring', itemClass: 'Ring', family: 'band',
  rarity: 'Unique', baseType: 'Gold Ring', tags: ['ring'], level: 5, dropLevel: null,
  icon: null, allowedSlots: ['ring-one', 'ring-two'], properties: [], modifiers: [],
  explicit: [], implicit: [], baseStats: {}, search: 'aureate band gold ring', modPoolGroups: [], modPool: [],
  requirements: { level: 5, strength: 0, dexterity: 0, intelligence: 12 },
  source: { dataset: 'fixture', recordId: 'ring' },
  variants: ['Fire Resistance', 'Cold Resistance'].map((text, index) => ({
    id: String(index), label: text, implicit: [], explicit: [{ id: String(index), stats: [], text }],
  })),
};
function run(query: string, scoutTerms: string[] = []) {
  return searchCatalog([item], parseQuery(query), { equipped: new Set(['ring']),
    shortlisted: new Set(), scoutTerms }, 'Catalog order');
}
test('advanced search respects quotes, alternatives, numeric boundaries and scoped equipment', () => {
  assert.equal(run('slot:ring is:equipped int>=12 level<=5 -is:shortlist').results.length, 1);
  assert.equal(run('name:missing | base:"Gold Ring" -has:art').results.length, 1);
  assert.equal(run('drop<=50').results.length, 0);
  assert.equal(run('class:ring str>0').results.length, 0);
  assert.ok(parseQuery('mod:"unfinished').error);
  assert.ok(parseQuery('level<=').error);
  assert.equal(parseQuery("Kaom's Heart").advanced, false);
});
test('numeric and textual tests cannot combine exclusive source versions or contradict Scout', () => {
  assert.deepEqual(run('mod:"Cold resistance" -mod:fire').variants.get('ring'), ['1']);
  assert.equal(run('mod:fire mod:cold').results.length, 0);
  assert.equal(run('mod:fire', ['cold']).results.length, 0);
  assert.deepEqual(run('', ['fire']).variants.get('ring'), ['0']);
});
