import test from 'node:test';
import assert from 'node:assert/strict';
import { compareColumns, gearChanges, skillChanges, treeChanges } from './comparison-board-model.ts';

test('direct gear changes use active weapon set and preserve distinct saved modifier fields', () => {
  const before = { weaponSet: 2, equipment: { 'main-hand': { name: 'Legacy' } },
    weaponSets: { '2': { 'main-hand': { name: 'Spear', quality: 0 } } } };
  const after = { ...before, weaponSets: { '2': { 'main-hand': { quality: 10, name: 'Spear' } } } };
  const diff = gearChanges(before, after);
  assert.equal(diff.length, 1);
  assert.equal(diff[0].slot, 'Main Hand');
  assert.deepEqual(diff[0].changedFields, ['quality']);
});

test('tree and skill comparisons distinguish direct inputs and selection changes', () => {
  const before = { tree: { allocatedNodeIds: ['1', '2'], masterySelections: { '2': 'A' } },
    poe2Skills: [{ groupId: 'main', skillId: 'Spark', level: 1 }] };
  const after = { tree: { allocatedNodeIds: ['2', '3'], masterySelections: { '2': 'B' } },
    poe2Skills: [{ level: 2, skillId: 'Spark', groupId: 'main' }] };
  assert.deepEqual(treeChanges(before, after), { added: ['3'], removed: ['1'],
    changed: [{ field: 'masterySelections', id: '2', before: 'A', after: 'B' }] });
  assert.equal(skillChanges(before, after).length, 1);
});

test('comparison suppresses deltas across different levels and unavailable skills', () => {
  const entries = [
    { id: 'a', name: 'A', build: { className: 'Warrior', level: 10 } },
    { id: 'b', name: 'B', build: { className: 'Warrior', level: 20 } },
  ];
  const data = { characters: { classes: [{ name: 'Warrior', ascendancies: [],
    baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 } }] } };
  const comparison = compareColumns(entries, data, { penalty: 0, enemy: 0 });
  const life = comparison.rows.find(row => row.metric.id === 'resources.life')!;
  assert.notEqual(life.cells[0].value, life.cells[1].value);
  assert.equal(life.cells[1].difference, null);
  const dps = comparison.rows.find(row => row.metric.id === 'offence.dps')!;
  assert.equal(dps.cells[1].value, null);
  assert.equal(dps.cells[1].difference, null);
});
