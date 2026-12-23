import assert from 'node:assert/strict';
import test from 'node:test';
import { buildConstellation, constellationKey, filterConstellation, sharedWithReferences } from './constellation-model.ts';
import type { Note, NoteLink } from './types.ts';

const link = (kind: NoteLink['kind'], sourceId: string, title: string, alias = title): NoteLink => ({ kind, sourceId, title, alias });
const note = (id: string, body: string, links: NoteLink[] = []): Note => ({
  id, body, links, title: id, updated: 1, created: 1, starred: false,
});

test('graph follows actual inline source identities and typed tags, excluding unused or code references', () => {
  const focus = note('focus', '[[Fire]] [[Second Fire]] #burn `[[Unused]] #code`', [
    link('skill', 'fireball', 'Fireball', 'Fire'),
    link('skill', 'fireball', 'Fireball', 'Second Fire'),
    link('support', 'unused', 'Unused'),
  ]);
  const shared = note('shared', '[[Different alias]] #burn', [link('skill', 'fireball', 'Fireball', 'Different alias')]);
  const separate = note('separate', '[[Other]] #Burn', [link('support', 'unused', 'Unused', 'Other')]);
  const incoming = note('incoming', '[[Visit]]', [link('note', focus.id, 'Focus', 'Visit')]);
  const noLongerLinked = note('unused alias', 'No reference in body.', [link('skill', 'fireball', 'Fireball')]);
  const graph = buildConstellation(focus, [focus, shared, separate, incoming, noLongerLinked]);
  assert.equal(graph.references.length, 2);
  assert.equal(graph.shared.length, 2);
  assert.deepEqual(graph.references.map(row => row.shared), [1, 1]);
  const skillKey = constellationKey({ kind: 'skill', sourceId: 'fireball' });
  assert.deepEqual(new Set(graph.shared.find(row => row.note.id === shared.id)!.referenceKeys),
    new Set([skillKey, constellationKey({ kind: 'tag', sourceId: 'burn' })]));
  assert.equal(graph.shared.find(row => row.note.id === incoming.id)!.incoming, true);

  const filtered = filterConstellation(graph, ['skill', 'support'], 'Fire');
  assert.equal(filtered.length, 1);
  assert.deepEqual(sharedWithReferences(graph, filtered, false).map(row => row.note.id), [shared.id]);
  assert.deepEqual(new Set(sharedWithReferences(graph, filtered, true).map(row => row.note.id)), new Set([shared.id, incoming.id]));
});
