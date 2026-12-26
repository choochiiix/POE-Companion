import assert from 'node:assert/strict';
import test from 'node:test';
import type { Step } from '../../../../../calculation-engine/poe2/discovery/types.ts';
import { graphNeighbor, height, layout, width } from './graph-model.ts';

function step(id: string, entity: string, parents: string[] = []): Step {
  return {
    rule: { id, entity } as Step['rule'],
    parents,
    missing: [],
    state: 'established',
  };
}

test('graph layout preserves a fork and convergence using rule-parent IDs', () => {
  const steps = [
    step('seed', 'bow'),
    step('freeze', 'quiver', ['seed']),
    step('shock', 'bow', ['seed']),
    step('payoff', 'amulet', ['freeze', 'shock']),
  ];
  const result = layout(steps, false);
  const groupByRule = new Map(result.groups.map((group) => [group.key, group]));
  assert.deepEqual(groupByRule.get('freeze')?.parents, ['seed']);
  assert.deepEqual(groupByRule.get('shock')?.parents, ['seed']);
  assert.deepEqual(new Set(groupByRule.get('payoff')?.parents), new Set(['freeze', 'shock']));
  assert.ok(result.points.payoff!.x > result.points.freeze!.x);
  assert.ok(result.points.payoff!.x > result.points.shock!.x);
  assert.ok(result.w >= width * 3);
  assert.ok(result.h >= height);
  const next = (id: string, arrow: string) =>
    graphNeighbor(result.groups, result.points, id, arrow, result.vertical)?.key;
  assert.equal(next('seed', 'ArrowRight'), 'freeze');
  assert.equal(next('freeze', 'ArrowDown'), 'shock');
  assert.equal(next('shock', 'ArrowLeft'), 'seed');
  assert.equal(next('shock', 'ArrowRight'), 'payoff');
  assert.equal(next('payoff', 'ArrowRight'), undefined);
});

test('vertical compact mode discloses shortcuts and navigates the real dependency chain', () => {
  const rows = [
    step('a', 'a'),
    step('b', 'b', ['a']),
    step('c', 'c', ['a', 'b']),
    step('d', 'd', ['c']),
  ];
  const compact = layout(rows, true),
    expanded = layout(rows, false);
  assert.equal(compact.vertical, true);
  assert.equal(compact.shortcuts, 1);
  assert.equal(expanded.shortcuts, 0);
  assert.deepEqual(expanded.groups[2]?.parents, ['a', 'b']);
  assert.deepEqual(compact.groups[2]?.parents, ['b']);
  assert.equal(graphNeighbor(compact.groups, compact.points, 'c', 'ArrowUp', true)?.key, 'b');
  assert.equal(graphNeighbor(compact.groups, compact.points, 'c', 'ArrowDown', true)?.key, 'd');
});

test('compact mode groups only adjacent same-source effects on a single-child chain', () => {
  const steps = [
    step('a1', 'same-source'),
    step('a2', 'same-source', ['a1']),
    step('b1', 'other-source', ['a2']),
  ];
  const expanded = layout(steps, false);
  const compact = layout(steps, true);
  assert.equal(expanded.groups.length, 3);
  assert.equal(compact.groups.length, 2);
  assert.deepEqual(compact.groups[0]?.members, [0, 1]);
  assert.deepEqual(compact.groups[1]?.parents, ['a1']);
});

test('branching same-source effects stay separate and cycle input remains finite', () => {
  const branch = layout(
    [
      step('start', 'same-source'),
      step('left', 'same-source', ['start']),
      step('right', 'same-source', ['start']),
    ],
    true,
  );
  assert.equal(branch.groups.length, 3);
  assert.equal(branch.groups[1]?.parents[0], 'start');
  assert.equal(branch.groups[2]?.parents[0], 'start');

  const cycle = layout([step('one', 'one', ['two']), step('two', 'two', ['one'])], false);
  assert.equal(cycle.groups.length, 2);
  assert.ok(
    Object.values(cycle.points).every(
      (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
    ),
  );
});

test('long routes use a vertical flow and only collapse redundant prerequisites in the compact view', () => {
  const steps = [
    step('a', 'activation'),
    step('b', 'driver', ['a']),
    step('c', 'driver', ['b']),
    step('d', 'energy', ['b', 'c']),
    step('e', 'payoff', ['a', 'd']),
  ];
  const compact = layout(steps, true);
  assert.ok(compact.vertical);
  assert.deepEqual(compact.groups.find((x) => x.key === 'b')?.members, [1, 2]);
  assert.deepEqual(compact.groups.find((x) => x.key === 'e')?.parents, ['d']);
  assert.ok(compact.points.e!.y > compact.points.d!.y);
  assert.equal(compact.points.e!.x, compact.points.a!.x);
  const full = layout(steps, false);
  assert.deepEqual(full.groups.find((x) => x.key === 'e')?.parents, ['a', 'd']);
  assert.equal(full.groups.length, 5);
});
