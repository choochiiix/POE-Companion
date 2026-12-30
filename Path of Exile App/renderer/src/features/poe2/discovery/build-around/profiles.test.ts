import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Poe2ReferenceData, SkillRecord } from '../../theory-data.ts';
import { compatible, compatibleSet, researchIndex } from './profiles.ts';

const read = (path: string) => JSON.parse(readFileSync('renderer/public/poe2/' + path, 'utf8'));
const data: Poe2ReferenceData = {
  catalog: read('items/items.json'), skills: read('skills/data.json'), tree: read('tree/tree.json'), issues: [],
};
const index = researchIndex(data);
const named = (name: string, kind?: string) => (index.byName.get(name) ?? [])
  .find(row => kind === undefined || row.kind === kind);

test('exclusive gear slots conflict while a bow and its quiver coexist', () => {
  const chest = named('Bramblejack', 'unique');
  const otherChest = [...index.records.values()].find(row => row.item && row.name !== chest?.name &&
    row.slots?.includes('body-armour'));
  const bodyBlocker = named('The Bringer of Rain', 'unique');
  const bow = named('Voltaxic Rift', 'unique');
  const quiver = named('Beyond Reach', 'unique');
  assert.ok(chest && otherChest && bodyBlocker && bow && quiver);
  assert.equal(compatible(chest, otherChest), false);
  assert.equal(compatible(bodyBlocker, chest), false);
  assert.equal(compatible(bow, quiver), true);
});

test('ascendancy nodes from different ascendancies cannot be combined', () => {
  const stormweaver = [...index.records.values()].find(row => row.kind === 'ascendancy' && row.ascendancy);
  assert.ok(stormweaver);
  const other = [...index.records.values()].find(row => row.kind === 'ascendancy' &&
    row.ascendancy && row.ascendancy !== stormweaver.ascendancy);
  const same = [...index.records.values()].find(row => row.kind === 'ascendancy' &&
    row.ascendancy === stormweaver.ascendancy && row.id !== stormweaver.id);
  assert.ok(other && same);
  assert.equal(compatible(stormweaver, other), false);
  assert.equal(compatible(stormweaver, same), true);
  // Smith of Kitava's current tree row has no stat text and is therefore not
  // indexed as a research profile; apply its actual ascendancy name to a node
  // profile so the equipment block is covered directly.
  const smith = { ...other, ascendancy: 'Smith of Kitava' };
  assert.equal(compatible(named('Bramblejack', 'unique')!, smith), false);
});

test('explicit granted skill providers survive duplicate display names but respect weapon scope', () => {
  const requiem = data.skills!.gems!.find(row => row.name === 'Requiem')!;
  const duplicate = {
    ...requiem,
    id: requiem.id + ':bow-variant',
    card: { ...requiem.card, weapons: 'Bow' },
  } as SkillRecord;
  const duplicatedIndex = researchIndex({ ...data, skills: { ...data.skills, gems: [...data.skills!.gems!, duplicate] } });
  const variants = duplicatedIndex.byName.get('Requiem')!.filter(row => row.skill);
  assert.equal(variants.length, 2);
  const provider = duplicatedIndex.byName.get('The Last Lament')![0];
  assert.ok(provider.grants.includes('Requiem'));
  const ordinary = variants.find(row => row.id === requiem.id)!;
  const bowVariant = variants.find(row => row.id === duplicate.id)!;
  assert.ok(ordinary.providers?.some(row => row.id === provider.id));
  assert.ok(!bowVariant.providers?.some(row => row.id === provider.id));
  assert.equal(compatible(provider, bowVariant), false);
});

test('same named unique and granted skill stay distinct records', () => {
  const item = named('Requiem', 'unique');
  const skill = named('Requiem', 'skill');
  assert.ok(item && skill);
  assert.notEqual(item.id, skill.id);
  assert.equal(compatible(item, skill), false, 'the sword cannot share hands with the granting crossbow');
  assert.equal(compatible(named('The Last Lament', 'unique')!, skill), true);
});

test('explicit equipment limits apply in either order, even when basic slots match', () => {
  const check = (a: string, b: string, second = 'unique') => {
    const left = named(a, 'unique')!;
    const right = named(b, second)!;
    assert.equal(compatible(left, right), false);
    assert.equal(compatible(right, left), false);
  };
  check("Thief's Torment", 'Andvarius');
  check('Voltaxic Rift', 'Call of the Brotherhood');
  check('Redemption', 'Rapid Shot', 'skill');
  assert.ok(compatible(named('Redemption')!, named('Gas Grenade')!));
  assert.ok(compatible(named('Andvarius')!, named('Blackheart')!));
});

test('three pairwise overlaps must resolve to one shared hand configuration', () => {
  const first = { main: 'Bow', off: 'Quiver' };
  const second = { main: 'Crossbow', off: '' };
  const third = { main: 'Staff', off: '' };
  const a = { ...named('Fireball', 'skill')!, hands: new Set([first, second]) };
  const b = { ...named('Arc', 'skill')!, hands: new Set([second, third]) };
  const c = { ...named('Frostbolt', 'skill')!, hands: new Set([first, third]) };
  assert.ok(compatible(a, b) && compatible(a, c) && compatible(b, c));
  assert.equal(compatibleSet(a, b, c), false);
  c.hands.add(second);
  assert.equal(compatibleSet(a, b, c), true);
});
