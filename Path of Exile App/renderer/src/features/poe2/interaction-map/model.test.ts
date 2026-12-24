import assert from 'node:assert/strict';
import test from 'node:test';
import type { ItemRecord, SkillRecord, TheoryRelation, TreeNode } from '../theory-data.ts';
import { buildConnectionMap, filterConnections, type MapSupport } from './model.ts';

const skill = { id: 'fireball', name: 'Fireball', recommendedSupportIds: ['fire'] } as SkillRecord;
const supports: MapSupport[] = [
  {
    support: { id: 'fire', name: 'Fire Attunement', description: 'Gain fire damage' } as SkillRecord,
    result: { state: 'recommended', message: 'Source type rules allow pairing', evidence: ['Spell type'] },
  },
  {
    support: { id: 'speed', name: 'Cast Speed', supportEligibility: { conditions: ['Self cast'] } } as SkillRecord,
    result: { state: 'eligible', message: 'Source type rules allow pairing', evidence: ['Cast speed'] },
  },
];
const items: ItemRecord[] = [{ id: 'gloves', name: 'Unique gloves', icon: '/art.webp' }];
const nodes: TreeNode[] = [{ id: 'notable', name: 'Spell focus' }, { id: 'ascend', name: 'Archmage' }];
const relation = (kind: TheoryRelation['kind'], targetId: string, sourceId = skill.id): TheoryRelation => ({
  id: [kind, targetId, sourceId].join(':'),
  sourceId,
  targetId,
  kind,
  explanation: 'Matches the skill’s spell damage scope',
  conditions: ['Matching hit component'],
  sourceRefs: [{ dataset: 'Reference', recordId: targetId }],
  status: 'conditional',
});
const relations = [
  relation('skill-item', 'gloves'),
  relation('skill-passive', 'notable'),
  relation('skill-ascendancy', 'ascend'),
  relation('skill-item', 'missing'),
  relation('skill-item', 'gloves', 'other'),
  relation('item-skill', 'fireball'),
];

test('preserves source assertions and limits edges to the selected skill and resolved targets', () => {
  const rows = buildConnectionMap(skill, supports, relations, items, nodes, new Set(['speed']));
  assert.equal(rows.length, 5);
  assert.equal(rows[0]?.target.id, 'speed');
  assert.equal(rows[0]?.linked, true);
  assert.equal(rows[0]?.status, 'eligible');
  assert.equal(rows[0]?.sourceRecommended, false);
  assert.equal(rows.find(row => row.target.id === 'fire')?.sourceRecommended, true);
  assert.deepEqual(rows[0]?.conditions, ['Self cast']);
  const item = rows.find(row => row.branch === 'item');
  assert.equal(item?.target, items[0]);
  assert.equal(item?.status, 'conditional');
  assert.deepEqual(item?.conditions, ['Matching hit component']);
  assert.deepEqual(item?.sources, [{ dataset: 'Reference', recordId: 'gloves' }]);
  assert.equal(rows.filter(row => row.branch === 'passive').length, 1);
  assert.equal(rows.filter(row => row.branch === 'ascendancy').length, 1);
});

test('finds evidence and individual conditions across categories and limits category results', () => {
  const rows = buildConnectionMap(skill, supports, relations, items, nodes, new Set());
  assert.deepEqual(filterConnections(rows, 'all', '  CAST self ').map(row => row.target.id), ['speed']);
  assert.deepEqual(filterConnections(rows, 'item', 'matching hit').map(row => row.target.id), ['gloves']);
  assert.equal(filterConnections(rows, 'support', 'matching hit').length, 0);
  assert.equal(filterConnections(rows, 'all', '').length, 5);
  assert.equal(filterConnections(rows, 'ascendancy', 'no match').length, 0);
});

test('missing target data produces no fabricated relationships', () => {
  const rows = buildConnectionMap(skill, [], relations, [], [], new Set());
  assert.deepEqual(rows, []);
});
