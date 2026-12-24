import test from 'node:test';
import assert from 'node:assert/strict';
import { diagramFromBuild } from './from-build.ts';
import type { SkillRecord } from '../theory-data.ts';
import type { Sources } from './types.ts';

const skill = (id: string, kind: 'active' | 'support') => ({ id, name: id, kind, skillDefinitions: [] } as unknown as SkillRecord);
const data: Sources = {
  skills: { gems: [skill('active', 'active'), skill('other-active', 'active'), skill('support', 'support')] },
  catalog: { uniques: [{ id: 'unique-ring', name: 'Pinned unique ring' }], bases: [{ id: 'base-ring', name: 'Pinned ring base' }] },
  tree: { nodes: { notable: { id: 'notable', name: 'Notable', type: 'notable' }, key: { id: 'key', name: 'Keystone', type: 'keystone' }, small: { id: 'small', name: 'Small', type: 'small' } } }, issues: [],
};

const build = {
  level: 55, className: 'Warrior', weaponSet: 2,
  equipment: { 'ring-one': { itemId: 'unique-ring', name: 'Unique ring', rarity: 'Unique' }, 'ring-two': { itemId: 'unique-ring', name: 'Unique ring', rarity: 'Unique' } },
  poe2Skills: [
    { skillId: 'active', selected: true, weaponSet: 2, level: 7, supports: ['support'] },
    { skillId: 'active', selected: false, weaponSet: 2, level: 2, supports: ['support'], supportMetadata: { support: { enabled: false, socket: 3 } } },
    { skillId: 'unresolved', weaponSet: 2 },
  ],
  tree: { allocatedNodeIds: ['notable', 'key', 'small'] },
  poe2MechanicDraft: { id: 'ignite', catalogVersion: 'poe2-mechanics-2' },
};

test('build diagram connects actual positional duplicate gems and gear, with canonical source IDs', () => {
  const before = structuredClone(build);
  const diagram = diagramFromBuild({ id: 'variant', name: 'My build', build }, data);
  assert.deepEqual(build, before);
  assert.equal(diagram.nodes[0].sourceId, 'variant');
  assert.equal(diagram.nodes[1].sourceId, 'active');
  assert.equal(diagram.nodes.filter(node => node.sourceId === 'active').length, 2);
  assert.equal(diagram.nodes.filter(node => node.sourceId === 'support').length, 2);
  assert.equal(diagram.nodes.filter(node => node.sourceId === 'unique-ring').length, 2);
  assert.equal(diagram.nodes.filter(node => node.sourceId === 'small').length, 0);
  assert.equal(diagram.nodes.filter(node => node.sourceId === 'unresolved').length, 0);
  assert.ok(diagram.nodes.some(node => node.kind === 'mechanic' && node.sourceId === 'ignite'));
  assert.ok(diagram.nodes.every(node => node.x === 0 && node.y === 0));
  const internal = new Set(diagram.nodes.map(node => node.id));
  assert.equal(internal.size, diagram.nodes.length);
  assert.equal(diagram.edges.length, diagram.nodes.length - 1);
  assert.ok(diagram.edges.every(edge => internal.has(edge.from) && internal.has(edge.to)));
  assert.equal(diagram.edges.filter(edge => edge.label === 'disabled link').length, 1);
  assert.ok(diagram.nodes[0].note?.includes('unresolved references'));
});

test('card cap holds with long allocated trees while retaining selected skill, unique gear and keystones', () => {
  const nodes = Object.fromEntries(Array.from({ length: 100 }, (_, index) => [`notable-${index}`, { id: `notable-${index}`, type: index === 99 ? 'keystone' : 'notable', name: `Passive ${index}` }]));
  const diagram = diagramFromBuild({ id: 'variant', name: 'My build', build: { ...build, tree: { allocatedNodeIds: Object.keys(nodes) } } }, { ...data, tree: { nodes } });
  assert.equal(diagram.nodes.length, 36);
  assert.ok(diagram.nodes.some(node => node.sourceId === 'notable-99'));
  assert.ok(diagram.nodes.some(node => node.kind === 'unique'));
  assert.ok(diagram.nodes.some(node => node.kind === 'skill' && node.sourceId === 'active'));
  assert.ok(diagram.nodes[0].note?.includes('omitted at card limit'));
  assert.equal(diagram.edges.length, 35);
});

test('missing source slices never manufacture catalog records', () => {
  const diagram = diagramFromBuild({ id: 'working', name: 'Working', build: { ...build, poe2MechanicDraft: { id: 'nonexistent' } } }, { issues: ['offline'] });
  assert.equal(diagram.nodes.length, 1);
  assert.equal(diagram.edges.length, 0);
  assert.equal(diagram.nodes[0].sourceId, 'working');
  assert.ok(diagram.nodes[0].note?.includes('unresolved references'));
});
