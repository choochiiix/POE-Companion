import test from 'node:test';
import assert from 'node:assert/strict';
import { exportBuild, importBuild } from '../platform.ts';
import { reviewSnapshot } from './import-review.ts';

const data = { items: { bases: [] }, skills: { gems: [] }, characters: { classes: [{ name: 'Monk' }] },
  tree: { nodes: { '32905': {}, '18849': {} } } };
const file = (node: string) => exportBuild({ className: 'Monk', level: 40,
  tree: { allocatedNodeIds: [node] } }, 'poe2', 'old-snapshot');

test('a mismatched native file is inspected without changing the original or moving points', () => {
  const original = file('32905');
  assert.throws(() => importBuild(original), /active snapshot/);
  const review = reviewSnapshot(original, data);
  assert.equal(review.envelope.snapshotVersion, 'old-snapshot');
  assert.equal(review.impacts[0]?.change.kind, 'effect');
  assert.deepEqual(review.copy, JSON.parse(original).build);
  assert.notEqual(review.copy, review.envelope.build);
  assert.deepEqual(review.envelope.build, JSON.parse(original).build);
  assert.throws(() => reviewSnapshot(exportBuild({}), data), /already uses/);
});

test('missing, unresolved and malformed allocations cannot become copies', () => {
  assert.deepEqual(reviewSnapshot(file('99999'), data).missing, ['Passive 99999']);
  assert.equal(reviewSnapshot(file('99999'), data).copy, undefined);
  const topology = reviewSnapshot(file('18849'), data);
  assert.equal(topology.unresolved[0]?.change.kind, 'topology');
  assert.equal(topology.copy, undefined);
  assert.throws(() => reviewSnapshot(file('18849').replace('"18849"', '"18849","18849"'), data), /duplicates/);
});
