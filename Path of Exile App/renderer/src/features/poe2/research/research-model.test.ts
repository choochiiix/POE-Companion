import assert from 'node:assert/strict';
import test from 'node:test';
import { findTextCitations, followExplicitLinks, rememberReference, type ResearchRecord } from './research-model.ts';

function record(id: string, name: string, kind: string, definition: string, aliases: string[] = [], relatedIds: string[] = []): ResearchRecord {
  return { id, name, kind, definition, aliases, relatedIds };
}

test('research follows exact glossary markup and avoids same-name collisions', () => {
  const chill = record('keyword:Chill', 'Chill', 'keyword', 'Chill applies [Slow|Slows].');
  const slow = record('keyword:Slow', 'Slow', 'keyword', 'A debuff.');
  const goddess = record('status:goddess_slow', 'Slow', 'status', 'You are slowed.');
  assert.deepEqual(findTextCitations(chill, [chill, slow, goddess]), [
    { targetId: slow.id, evidence: 'Chill applies Slows.', direction: 'mentions' },
  ]);
  assert.deepEqual(findTextCitations(slow, [chill, slow, goddess]), [
    { targetId: chill.id, evidence: 'Chill applies Slows.', direction: 'mentioned-by' },
  ]);
});

test('literal citations use source skill text and word boundaries', () => {
  const term = record('keyword:Shock', 'Shock', 'keyword', 'An ailment.');
  const skill = { ...record('skill', 'Gem', 'support', 'A gem.'), referenceText: '15% increased chance to Shock' };
  const unique = record('unique', 'Item', 'unique', 'Shocking effect');
  const passive = record('passive', 'Passive', 'passive', 'Cannot be affected by Shock');
  assert.deepEqual(findTextCitations(term, [term, skill, unique, passive]).map(citation => citation.targetId), ['skill','passive']);
});

test('explicit source links work in both directions and deduplicate', () => {
  const source = record('skill', 'Skill', 'skill', '', [], ['support','support','missing']);
  const target = record('support', 'Support', 'support', '');
  assert.deepEqual(followExplicitLinks(source, [source, target]), [{ targetId: 'support', evidence: 'Linked by this source record' }]);
  assert.deepEqual(followExplicitLinks(target, [source, target]), [{ targetId: 'skill', evidence: 'Links to this source record' }]);
});

test('reading history is recent, unique and bounded', () => {
  assert.deepEqual(rememberReference(['a','b','c'], 'b', 2), ['b','a']);
});
