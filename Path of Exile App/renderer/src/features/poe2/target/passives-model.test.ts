import assert from 'node:assert/strict';
import test from 'node:test';
import type { Poe2TreeData, Poe2TreeNode } from '../tree-types.ts';
import { compareTargetPassives } from './passives-model.ts';

function node(id: string, name: string, links: string[], type: Poe2TreeNode['type'], extra: Partial<Poe2TreeNode> = {}): Poe2TreeNode {
  return { id, sourceId: 'source-' + id, name, links, type, stats: [], x: 0, y: 0, group: 'g', orbit: 0, orbitIndex: 0, ...extra };
}
const nodes = {
  root: node('root', 'Warrior start', ['travel'], 'classStart', { classStartIndexes: [0] }),
  otherRoot: node('otherRoot', 'Witch start', ['travel'], 'classStart', { classStartIndexes: [1] }),
  travel: node('travel', 'Travel', ['root', 'otherRoot', 'notable', 'variant', 'extra'], 'small'),
  notable: node('notable', 'Target notable', ['travel', 'mastery'], 'notable', { stats: ['Increased spell damage'] }),
  variant: node('variant', 'Variant', ['travel'], 'variant', { variantEffects: [{ effectId: 1, stats: ['Cold'] }, { effectId: 2, stats: ['Fire'] }] }),
  extra: node('extra', 'Extra Keystone', ['travel'], 'keystone'),
  mastery: node('mastery', 'Spell Mastery', ['notable'], 'masteryMarker', { isMastery: true }),
};
const data: Poe2TreeData = {
  game: 'poe2', version: 'test', sourceCommit: '', retrievedOn: '', bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
  classes: [{ name: 'Warrior', treeIndex: 0, startNodeId: 'root', baseAttributes: { strength: 0, dexterity: 0, intelligence: 0 }, ascendancies: [] },
    { name: 'Witch', treeIndex: 1, startNodeId: 'otherRoot', baseAttributes: { strength: 0, dexterity: 0, intelligence: 0 }, ascendancies: [] }],
  ascendancies: {}, classStartNodeIds: { Warrior: 'root', Witch: 'otherRoot' }, ascendancyStartNodeIds: {},
  rootConnections: [], groups: {}, nodes, classNodeOverrides: { Witch: { notable: { stats: ['Witch-specific effect'] } } }, jewelSlots: [], assetAtlases: [],
};

test('compares node identities, selected variant effects, recorded mastery and path links', () => {
  const current = { className: 'Warrior', tree: { allocatedNodeIds: ['travel', 'extra', 'variant'], variantSelections: { variant: 1 } } };
  const target = { className: 'Warrior', tree: { allocatedNodeIds: ['travel', 'notable', 'variant'], variantSelections: { variant: 2 }, masterySelections: { mastery: 'selected-mastery' } } };
  const result = compareTargetPassives(current, target, data);
  assert.deepEqual(result.counts, { missing: 2, extra: 1, overlap: 1, changed: 1 });
  assert.deepEqual(result.paths, { missing: 1, extra: 1, overlap: 2, current: 3, target: 3 });
  const variant = result.rows.find(row => row.id === 'variant')!;
  assert.deepEqual(variant.current?.stats, ['Cold']);
  assert.deepEqual(variant.target?.stats, ['Fire']);
  const mastery = result.rows.find(row => row.id === 'mastery')!;
  assert.equal(mastery.name, 'Spell Mastery');
  assert.match(mastery.target!.issues[0]!, /effect is unavailable/);
  assert.equal(mastery.target?.connectedNames.length, 0);
});

test('compares each class override and distinct weapon set scope without bridging disjoint allocations', () => {
  const current = { className: 'Warrior', weaponSet: 1, tree: {
    allocatedNodeIds: ['travel', 'notable'], nodeWeaponSets: { travel: [1], notable: [2] },
  } };
  const target = { className: 'Witch', weaponSet: 2, tree: {
    allocatedNodeIds: ['travel', 'notable'], nodeWeaponSets: { travel: [2], notable: [2] },
  } };
  const all = compareTargetPassives(current, target, data);
  assert.equal(all.sameIdentity, false);
  assert.equal(all.rows.find(row => row.id === 'notable')?.status, 'changed');
  assert.deepEqual(all.rows.find(row => row.id === 'notable')?.target?.stats, ['Witch-specific effect']);
  assert.equal(all.paths.current, 1);
  assert.equal(all.paths.target, 2);
  assert.ok(all.warnings.some(warning => warning.includes('disconnected')));
  const active = compareTargetPassives(current, target, data, 'active');
  assert.equal(active.rows.find(row => row.id === 'notable')?.status, 'missing');
});

test('retains unresolved recorded IDs and distinguishes empty saved allocation records', () => {
  const result = compareTargetPassives({ className: 'Warrior' }, { className: 'Warrior', tree: { allocatedNodeIds: ['unknown'] } }, data);
  assert.equal(result.current.hasAllocationRecord, false);
  assert.equal(result.rows[0]?.kind, 'Unresolved');
  assert.equal(result.rows[0]?.status, 'missing');
  assert.ok(result.warnings.some(warning => warning.includes('no recorded passive allocation')));
});
