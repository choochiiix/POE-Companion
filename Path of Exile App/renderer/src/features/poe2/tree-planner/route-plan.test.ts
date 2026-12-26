import test from 'node:test';
import assert from 'node:assert/strict';
import type { IndexedTreeNode } from '../tree-model.ts';
import type { TreeSnapshot } from '../tree-types.ts';
import { planRoute } from './route-plan.ts';

const graph = new Map<string, IndexedTreeNode>();
function node(id: string, links: string[], extras: Partial<IndexedTreeNode> = {}) {
  graph.set(id, {
    id, name: id, type: 'small', links: new Set(links), search: id, ...extras,
  } as IndexedTreeNode);
}
node('start', ['a'], { type: 'classStart', classStartIndexes: [0] });
node('a', ['start', 'b', 'c'], { type: 'attribute', isGenericAttribute: true });
node('b', ['a'], { isNotable: true });
node('c', ['a', 'foreign']);
node('foreign', ['c'], { ascendancyId: 'other' });

const snapshot: TreeSnapshot = {
  className: 'Warrior', ascendancy: '', allocatedNodeIds: [], nodeWeaponSets: {},
  attributeSelections: {}, variantSelections: {}, masterySelections: {},
  passivePointBudget: 3, ascendancyPointBudget: 0,
  weaponSetPointBudgets: { '1': 0, '2': 0, '3': 0 },
};
const plan = (goals: string[], initial = snapshot) => planRoute(graph, ['start'], initial, 0, '', goals);

test('planned goals share the connected trunk and retain deterministic choices', () => {
  const result = plan(['b', 'c']);
  assert.deepEqual(result.rows.map(row => row.passive), [2, 1]);
  assert.deepEqual(result.routes, [['start', 'a', 'b'], ['a', 'c']]);
  assert.deepEqual(result.next.attributeSelections, { a: 'strength' });
  assert.deepEqual(result.next.allocatedNodeIds, ['a', 'b', 'c']);
  assert.equal(result.canApply, true);
  assert.deepEqual(snapshot.attributeSelections, {});
});

test('over-budget and unavailable goals preview without authorizing application', () => {
  const overBudget = plan(['b', 'c'], { ...snapshot, passivePointBudget: 2 });
  assert.equal(overBudget.after.passive, 3);
  assert.equal(overBudget.canApply, false);
  assert.match(overBudget.errors[0], /budget/);
  assert.equal(plan(['b', 'foreign']).rows[1].error?.includes('different class'), true);
  assert.equal(plan(['b', 'foreign']).canApply, false);
  assert.equal(plan(['b'], { ...snapshot, pointBudgetProvenance: 'unverified' }).canApply, false);
});

test('shared routes cannot depend on weapon-set-only nodes', () => {
  const result = plan(['b'], {
    ...snapshot, allocatedNodeIds: ['a'], nodeWeaponSets: { a: [1] },
    weaponSetPointBudgets: { '1': 1, '2': 0, '3': 0 },
  });
  assert.equal(result.canApply, false);
  assert.match(result.rows[0].error ?? '', /shared path/);
});

test('cached routes preserve path order, restrictions and individual budgets', () => {
  const frontiers = new Map();
  const locked: TreeSnapshot = {
    ...snapshot, allocatedNodeIds: ['a'], nodeWeaponSets: { a: [1] },
    weaponSetPointBudgets: { '1': 1, '2': 0, '3': 0 },
  };
  const query = (goals: string[], initial = snapshot, avoided: string[] = [], asc = '') => {
    const start = ['start'];
    const args = [graph, start, initial, 0, asc, goals, new Set(avoided)] as const;
    const result = planRoute(...args, frontiers);
    assert.deepEqual(result, planRoute(...args));
    return result;
  };
  assert.deepEqual(query(['a']).routes, [['start', 'a']]);
  assert.deepEqual(query(['c']).routes, [['start', 'a', 'c']]);
  assert.equal(frontiers.size, 1);
  assert.deepEqual(query(['b', 'c']).routes, [['start', 'a', 'b'], ['a', 'c']]);
  assert.equal(query(['b'], locked).canApply, false);
  assert.equal(query(['b'], snapshot, ['a']).canApply, false);
  assert.equal(query(['c'], { ...snapshot, passivePointBudget: 1 }).canApply, false);
  assert.deepEqual(query(['foreign'], snapshot, [], 'other').routes, [['start', 'a', 'c', 'foreign']]);
  assert.equal(query(['foreign']).canApply, false);
  for (let i = 0; i < 30; i++) query(['b'], snapshot, ['exclude-' + i]);
  assert.ok(frontiers.size <= 16);
});
