import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { buildMentions } from './build-links-model.ts';
import type { Note, NoteLink } from './types.ts';
import type { Sources } from '../canvas/types.ts';

const links: NoteLink[] = [
  { kind: 'base', sourceId: 'base', title: 'Base', alias: 'Base' },
  { kind: 'unique', sourceId: 'unique', title: 'Unique', alias: 'Unique' },
  { kind: 'support', sourceId: 'support', title: 'Support', alias: 'Support' },
  { kind: 'passive', sourceId: 'passive', title: 'Passive', alias: 'Passive' },
  { kind: 'skill', sourceId: 'missing', title: 'Missing', alias: 'Missing' },
  { kind: 'skill', sourceId: 'unknown', title: 'Unknown', alias: 'Unknown' },
];
const note: Note = { id: 'n', title: 'Note', body: links.map(row => `[[${row.alias}]]`).join(' '), links, created: 0, updated: 0, starred: false };
const data: Sources = { issues: [], catalog: { bases: [{ id: 'base', name: 'Base' }], uniques: [{ id: 'unique', name: 'Unique', baseId: 'base' }] },
  skills: { gems: [{ id: 'support', kind: 'support' }, { id: 'missing', kind: 'active' }] as never }, tree: { nodes: { passive: { id: 'passive' } } } };

test('build mentions distinguish active, inactive, known-missing and unresolved exact identities', () => {
  const rows = buildMentions(note, data, { weaponSet: 1, weaponSets: { '2': { 'main-hand': { itemId: 'unique' } } },
    poe2Skills: [{ skillId: 'other', weaponSet: 1, supports: ['support'], supportMetadata: { support: { enabled: false } } }],
    tree: { allocatedNodeIds: ['passive'], nodeWeaponSets: {} } });
  assert.deepEqual(rows.map(row => row.state), ['inactive','inactive','inactive','present','missing','unresolved']);
  assert.match(rows[0].detail, /Set 2/);
  assert.match(rows[2].detail, /disabled/);
  const ambiguous = buildMentions(note, data, { equipment: { 'main-hand': { itemId: 'imported-unknown', rarity: 'Unique' } } });
  assert.equal(ambiguous[1].state, 'unresolved');
});
