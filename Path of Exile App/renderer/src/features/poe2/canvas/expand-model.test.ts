import assert from 'node:assert/strict';
import test from 'node:test';
import type { SkillRecord } from '../theory-data.ts';
import { canExpand, expansionRows, expansionCard, filterExpansion } from './expand-model.ts';
import type { Board, BoardNode, Kind, Sources } from './types.ts';

function card(kind: Kind, sourceId: string): BoardNode {
  return { kind, sourceId, title: sourceId, id: kind + sourceId, x: 0, y: 0 };
}
const skill = { id: 'skill', name: 'Spell example', kind: 'active', selectable: true, itemClass: 'Skill Gem',
  recommendedSupportIds: ['support'], skillDefinitions: [{ id: 'definition', primary: true, types: ['Hit', 'Spell'],
    manuallyCasted: true, statSets: [] }] } as unknown as SkillRecord;
const support = { id: 'support', name: 'Spell support', kind: 'support', selectable: true, itemClass: 'Support Gem',
  recommendedSupportIds: [], skillDefinitions: [{ id: 'support-definition', primary: true, types: [],
    supportRules: { allowedTypes: ['Spell'], excludedTypes: null, addedTypes: null, supportsGemsOnly: false },
    statSets: [] }] } as unknown as SkillRecord;
const data: Sources = {
  issues: [], skills: { gems: [skill, support], skillTypes: ['Spell', 'Hit'] },
  catalog: { uniques: [{ id: 'unique', name: 'Spell item', explicit: [{ text: '10% increased Spell Damage' }] },
    { id: 'false', name: 'Spell damage name only', explicit: [{ text: '10% increased Armour' }] }] },
  tree: { nodes: { passive: { id: 'passive', name: 'Spell notable', stats: ['10% increased Spell Damage'], isNotable: true } } },
};
const board: Board = { id: 'board', title: 'Research', nodes: [card('unique', 'unique')], edges: [] };

test('skill expansion uses eligibility and complete modifier scope, with existing board markers', () => {
  const rows = expansionRows(card('skill', 'skill'), board, data);
  assert.deepEqual(rows.map(row => row.sourceId).sort(), ['passive', 'support', 'unique']);
  assert.equal(rows.find(row => row.sourceId === 'unique')?.alreadyOnBoard, true);
  assert.ok(rows.find(row => row.sourceId === 'passive')?.evidence.conditions?.length);
  const matches = filterExpansion(rows, 'spell damage', 'unique');
  assert.deepEqual(matches.map(row => expansionCard(row)), [{ kind: 'unique', sourceId: 'unique', title: 'Spell item' }]);
});

test('reverse item, passive and support expansion uses the same source-backed pairs', () => {
  for (const [kind, id] of [['unique', 'unique'], ['passive', 'passive'], ['support', 'support']] as const) {
    assert.deepEqual(expansionRows(card(kind, id), board, data).map(row => row.sourceId), ['skill']);
  }
  assert.deepEqual(expansionRows(card('unique', 'false'), board, data), []);
  assert.equal(canExpand('note'), false);
});

test('mechanic expansion lists immediate documented neighbours and excludes longer trails', () => {
  const rows = expansionRows(card('mechanic', 'shock'), board, data);
  assert.ok(rows.some(row => row.sourceId === 'ignite' && row.evidence.conditions?.length));
  assert.ok(rows.some(row => row.sourceId === 'poison'));
  assert.ok(!rows.some(row => row.sourceId === 'freeze'));
});
