import assert from 'node:assert/strict';
import test from 'node:test';
import { evidenceFor, inspectEvidence } from './evidence.ts';
import type { BoardNode, Kind, Sources } from './types.ts';

const node = (kind: Kind, sourceId: string): BoardNode => ({ id: sourceId + kind, kind, sourceId, title: sourceId, x: 0, y: 0 });
const data: Sources = { issues: [] };
test('mechanic trail preserves source conditions and distinguishes custom hypotheses', () => {
  const evidence = inspectEvidence(node('mechanic', 'shock'), node('mechanic', 'ignite'), data);
  assert.equal(evidence.state, 'linked');
  assert.ok(evidence.conditions?.some(condition => condition.includes('Shocked')));
  assert.ok(evidence.details?.some(detail => detail.includes('shock')));
  assert.equal(evidenceFor(node('note', 'custom'), node('skill', 'missing'), data).state, 'unknown');
});
test('missing exact sources cannot create compatibility evidence', () => {
  assert.equal(evidenceFor(node('skill', 'missing'), node('support', 'missing'), data).state, 'unknown');
  assert.equal(evidenceFor(node('skill', 'missing'), node('unique', 'missing'), data).state, 'unknown');
  assert.equal(evidenceFor(node('build', 'a'), node('build', 'b'), data).state, 'unknown');
});
test('direct keyword relation is recognized without an invented mechanical gain', () => {
  const reference: Sources = { issues: [], theory: { relations: [], terms: [
    { id: 'keyword:a', name: 'A', category: 'Test', definition: 'A relates to B.', relatedIds: ['keyword:b'], sourceRefs: [] },
    { id: 'keyword:b', name: 'B', category: 'Test', definition: 'B exists.', sourceRefs: [] },
  ] } };
  const evidence = evidenceFor(node('mechanic', 'keyword:a'), node('mechanic', 'keyword:b'), reference);
  assert.equal(evidence.state, 'linked');
  assert.match(evidence.explanation, /without establishing numerical synergy/);
});
