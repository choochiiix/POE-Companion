import test from 'node:test';
import assert from 'node:assert/strict';
import { mapNote } from './to-canvas-model.ts';
import { validateBoard } from '../canvas/storage.ts';
import { cardHeight, cardWidth, maxCards, maxEdges } from '../canvas/types.ts';
import type { Note, NoteLink } from './types.ts';

const note = (body: string, links: NoteLink[]): Note => ({
  id: 'note-1', title: 'Build plan', body, links, created: 1, updated: 1, starred: false,
});
const link = (kind: NoteLink['kind'], sourceId: string, alias: string): NoteLink => ({ kind, sourceId, alias, title: alias });
const options = { connectSameLine: true, includeExcerpt: false };

test('map uses exact deduplicated identities, synthetic tags and only same-line reference edges', () => {
  const source = note('Secret private detail. [[Spark]] #start\n[[Goldrim]]\n[[Spark]] #start', [
    link('skill', 'Meta/Spark', 'Spark'), link('unique', 'unique:goldrim', 'Goldrim'), link('skill', 'unused', 'Unused'),
  ]);
  const map = mapNote(source, { issues: [] }, options);
  assert.equal(map.diagram.nodes.length, 4);
  assert.equal(map.references, 2);
  assert.equal(map.tags, 1);
  assert.equal(map.diagram.nodes.filter(node => node.sourceId === 'Meta/Spark').length, 1);
  assert.equal(map.diagram.nodes.some(node => node.sourceId === 'unused'), false);
  assert.equal(map.diagram.edges.filter(edge => edge.label === 'Same line').length, 1);
  assert.ok(!JSON.stringify(map).includes('Secret private detail'));
  assert.deepEqual(mapNote(source, { issues: [] }, options), map);
  assert.equal(validateBoard({ id: 'new', title: map.title, ...map.diagram }).nodes.length, 4);
});

test('map only includes text excerpt when explicitly selected and maps unsupported kinds without fake source identity', () => {
  const source = note('Private body text [[Orb]] [[Freeze term]]', [link('currency', 'Meta/Orb', 'Orb'), link('term', 'keyword:Freeze', 'Freeze term')]);
  const map = mapNote(source, { issues: [] }, { ...options, includeExcerpt: true });
  assert.match(map.diagram.nodes[0].note ?? '', /Private body text/);
  assert.equal(map.diagram.nodes.find(node => node.sourceId === 'Meta/Orb')?.kind, 'note');
  assert.equal(map.diagram.nodes.find(node => node.sourceId === 'keyword:Freeze')?.kind, 'mechanic');
});

test('large note maps respect validated node/edge limits and nonoverlapping card geometry', () => {
  const links = Array.from({ length: 100 }, (_, index) => link('base', 'base:' + index, 'Base ' + index));
  const source = note(links.map(link => '[[' + link.alias + ']]').join(' '), links);
  const map = mapNote(source, { issues: [] }, options);
  assert.equal(map.diagram.nodes.length, maxCards);
  assert.equal(map.diagram.edges.length, maxEdges);
  assert.equal(map.omittedCards, 21);
  assert.ok(map.omittedConnections > 0);
  const nodes = map.diagram.nodes;
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++)
    assert.ok(Math.abs(nodes[i].x - nodes[j].x) >= cardWidth || Math.abs(nodes[i].y - nodes[j].y) >= cardHeight);
  validateBoard({ id: 'new', title: map.title, ...map.diagram });
});
