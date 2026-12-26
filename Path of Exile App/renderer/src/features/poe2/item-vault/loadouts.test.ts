import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { createDraft, structuredSnapshot } from '../item-editor/item-bridge.ts';
import { VaultStore } from './store.ts';
import { LoadoutStore, loadoutKey, outfitCandidate, type Outfit } from './loadouts.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL('../../../../public/poe2/' + path, import.meta.url), 'utf8'));
const library = read('items/items.json');
const data = { catalog: parseCatalog(library), uniques: library.uniques, augments: read('augments/index.json').entries };
const ring = structuredSnapshot(data, createDraft(data, 'Metadata/Items/Rings/FourRing1', 82));

function disk() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) };
}

test('loadout applies two independent ring copies atomically to an isolated candidate', () => {
  const vault = new VaultStore(data, disk());
  assert.ok(vault.create(ring, 'manual', 'Left').ok);
  assert.ok(vault.create(ring, 'manual', 'Right').ok);
  const [left, right] = vault.entries;
  const pieces: Outfit = { 'ring-one': { id: left.id, updatedAt: left.updatedAt },
    'ring-two': { id: right.id, updatedAt: right.updatedAt } };
  const build = { className: 'Warrior', level: 82, equipment: { helmet: null } };
  const candidate = outfitCandidate(build, pieces, vault.entries, data);
  assert.deepEqual(build.equipment, { helmet: null });
  assert.deepEqual(candidate.equipment, { helmet: null, 'ring-one': ring.item, 'ring-two': ring.item });
  assert.notStrictEqual((candidate.equipment as Record<string, unknown>)['ring-one'], left.snapshot.item);
  assert.throws(() => outfitCandidate(build, { ...pieces, 'ring-two': pieces['ring-one'] }, vault.entries, data), /different Vault copy/);
  assert.throws(() => outfitCandidate(build, { helmet: pieces['ring-one'] }, vault.entries, data), /verified destination/);
  assert.throws(() => outfitCandidate(build, { 'ring-one': { ...pieces['ring-one']!, updatedAt: 0 } }, vault.entries, data), /changed or is missing/);
});

test('Vault ring three placement requires the allocated Unfurled Finger passive', () => {
  const vault = new VaultStore(data, disk());
  assert.ok(vault.create(ring, 'manual', 'Third').ok);
  const [entry] = vault.entries;
  const inactive = { className: 'Huntress', ascendancy: 'Ritualist', tree: { allocatedNodeIds: [] } };
  const staged: Outfit = { 'ring-three': { id: entry.id, updatedAt: entry.updatedAt } };
  assert.throws(() => outfitCandidate(inactive, staged, vault.entries, data), /no verified destination in Ring 3/);
  const active = { ...inactive, tree: { allocatedNodeIds: ['34785'] } };
  const candidate = outfitCandidate(active, staged, vault.entries, data);
  assert.equal((candidate.equipment as Record<string, { itemId?: string }>)['ring-three']?.itemId, ring.item.itemId);
});

test('saved loadout revisions persist separately and conflicts preserve earlier data', () => {
  const storage = disk();
  const first = new LoadoutStore(storage);
  const stale = new LoadoutStore(storage);
  first.save('Two resist rings', { 'ring-one': { id: 'one', updatedAt: 1 } });
  assert.deepEqual(new LoadoutStore(storage).rows, first.rows);
  const previous = storage.getItem(loadoutKey);
  assert.throws(() => stale.save('Other', { 'ring-two': { id: 'two', updatedAt: 2 } }), /changed elsewhere/);
  assert.equal(storage.getItem(loadoutKey), previous);
  storage.setItem(loadoutKey, 'corrupt archive');
  const corrupt = new LoadoutStore(storage);
  assert.throws(() => corrupt.save('Other', { 'ring-two': { id: 'two', updatedAt: 2 } }), /preserved/);
  assert.equal(storage.getItem(loadoutKey), 'corrupt archive');
  const denied = new LoadoutStore({ getItem: () => { throw Error('denied'); }, setItem: () => { throw Error('denied'); } });
  denied.save('Session', { 'ring-two': { id: 'two', updatedAt: 2 } });
  assert.equal(denied.rows.length, 1);
  assert.match(denied.warning, /session only/);
});
