import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { deal, diagramFromDeal } from './draft.ts';
import type { SkillRecord } from '../theory-data.ts';
import type { Sources } from './types.ts';

const active = { id: 'spell', name: 'Spell', kind: 'active', gemType: 'active', selectable: true,
  grantIds: ['spell'], recommendedSupportIds: ['spell-support'], skillDefinitions: [{ id: 'spell', primary: true,
    types: ['Spell','Hit'], manuallyCasted: true, statSets: [{ id: 'set', levels: [{ level: 1, statLines: [] }] }] }],
} as unknown as SkillRecord;
const support = (id: string, type: string) => ({ id, name: id, kind: 'support', gemType: 'support', selectable: true,
  grantIds: [id], skillDefinitions: [{ id, supportRules: { allowedTypes: [type], excludedTypes: null, addedTypes: null, supportsGemsOnly: false } }],
} as unknown as SkillRecord);
const data: Sources = {
  issues: [], skills: { gems: [active, support('spell-support','Spell'),support('attack-support','Attack')], skillTypes: ['Spell','Hit','Attack'] },
  catalog: { uniques: [{ id: 'unique', name: 'Spell Unique', explicit: [{ text: '20% increased Spell Damage' }] }] },
  tree: { nodes: { passive: { id: 'passive', name: 'Spell Notable', isNotable: true, stats: ['15% increased Spell Damage'] } } },
};

test('seeded deal uses eligible supports and exact interaction edges, with deterministic cards', () => {
  const a = deal(data, 'same-seed')!;
  const b = deal(data, 'same-seed')!;
  assert.deepEqual(a, b);
  assert.equal(a.support?.sourceId, 'spell-support');
  assert.equal(a.unique?.sourceId, 'unique');
  assert.equal(a.passive?.sourceId, 'passive');
  const diagram = diagramFromDeal(a);
  assert.equal(diagram.nodes.length, 4);
  assert.equal(diagram.edges.length, 3);
  assert.ok(diagram.nodes.every(node => node.x === 0 && node.y === 0));
});

test('locked unmatched cards survive exactly without asserted edges', () => {
  const locked = { kind: 'support' as const, sourceId: 'attack-support', title: 'Held', note: 'Manual note' };
  const result = deal(data, 'reroll', { support: locked })!;
  assert.equal(result.support, locked);
  assert.equal(diagramFromDeal(result).edges.some(edge => edge.to === 'deal-support'), false);
  const original = deal(data, 'same-seed')!;
  const next = deal(data, 'another-seed', { skill: original.skill, passive: original.passive, unique: original.unique })!;
  assert.equal(next.skill, original.skill);
  assert.equal(next.unique, original.unique);
  assert.equal(next.passive, original.passive);
  assert.equal(diagramFromDeal(next).edges.length, 3);
});

test('sparse catalog leaves unavailable slots empty and unverified reconstructed edges absent', () => {
  assert.equal(deal({ issues: [] }, 'empty'), undefined);
  const sparse = deal({ issues: [], skills: { gems: [active] } }, 'sparse')!;
  assert.deepEqual(Object.keys(sparse), ['skill']);
  assert.deepEqual(diagramFromDeal(sparse).edges, []);
  assert.deepEqual(diagramFromDeal({ ...deal(data, 'same-seed')! }).edges, []);
});
