import test from 'node:test';
import assert from 'node:assert/strict';
import type { IndexedTreeNode } from '../tree-model.ts';
import type { TreeSnapshot } from '../tree-types.ts';
import { comparePassiveTrees } from './tree-diff.ts';

const nodes = new Map<string, IndexedTreeNode>();
function node(id: string, extras: Partial<IndexedTreeNode> = {}) {
  nodes.set(id, { id, name: id, type: 'small', links: new Set(), search: id, ...extras } as IndexedTreeNode);
}
node('root', { type: 'classStart' });
node('current');
node('reference');
node('shared');
node('attribute', { type: 'attribute', isGenericAttribute: true });
node('weapon');
node('variant', { type: 'variant', variantEffects: [
  { effectId: 10, stats: ['Same stat'] }, { effectId: 20, stats: ['Same stat'] },
] });

const snapshot: TreeSnapshot = {
  className: 'Warrior', ascendancy: '',
  allocatedNodeIds: ['root', 'current', 'shared', 'attribute', 'weapon', 'variant'],
  nodeWeaponSets: { weapon: [2, 1] }, attributeSelections: {}, variantSelections: {}, masterySelections: {},
  passivePointBudget: 10, ascendancyPointBudget: 0, weaponSetPointBudgets: { '1': 1, '2': 1, '3': 0 },
};

test('separates added and removed allocations from changed choices and unchanged shared nodes', () => {
  const reference: TreeSnapshot = {
    ...snapshot, allocatedNodeIds: ['reference', 'shared', 'attribute', 'weapon', 'variant'],
    nodeWeaponSets: { weapon: [1, 2] }, attributeSelections: { attribute: 'dexterity' },
    variantSelections: { variant: 20 },
  };
  const diff = comparePassiveTrees(nodes, ['root'], snapshot, reference);
  assert.deepEqual(diff.counts, { current: 1, reference: 1, shared: 2, changed: 2 });
  assert.equal(diff.statuses.get('current'), 'current');
  assert.equal(diff.statuses.get('reference'), 'reference');
  assert.equal(diff.statuses.get('weapon'), 'shared');
  assert.deepEqual(diff.rows.find(row => row.id === 'attribute')?.choices,
    [{ label: 'Attribute', current: 'Strength', reference: 'Dexterity' }]);
  assert.match(diff.rows.find(row => row.id === 'variant')?.choices[0].reference ?? '', /20/);
  assert.equal(diff.referenceAllocated.has('root'), true);
  assert.equal(diff.statuses.has('root'), false);
  assert.deepEqual(snapshot.nodeWeaponSets.weapon, [2, 1]);
});

test('normalizes defaults and detects weapon-set membership changes', () => {
  const reference: TreeSnapshot = {
    ...snapshot, nodeWeaponSets: { weapon: [1] },
    attributeSelections: { attribute: 'strength' }, variantSelections: { variant: 10 },
  };
  const diff = comparePassiveTrees(nodes, ['root'], snapshot, reference);
  assert.equal(diff.counts.changed, 1);
  assert.deepEqual(diff.rows.find(row => row.id === 'weapon')?.choices,
    [{ label: 'Allocation', current: 'Weapon set 1, 2', reference: 'Weapon set 1' }]);
});

test('blocks comparisons across incompatible tree identity or missing nodes', () => {
  assert.match(comparePassiveTrees(nodes, ['root'], snapshot, { ...snapshot, ascendancy: 'Titan' }).limitation ?? '', /same class and ascendancy/);
  assert.match(comparePassiveTrees(nodes, ['root'], snapshot, { ...snapshot, allocatedNodeIds: ['missing'] }).limitation ?? '', /missing/);
});
