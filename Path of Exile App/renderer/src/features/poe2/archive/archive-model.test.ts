import test from 'node:test';
import { omitOriginals } from './privacy.ts';
import { legacyHandoffBlock } from '../item-vault/legacy.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  archiveFormat, archiveCategoryFor, makeArchive, mergeArchiveCopy, parseArchive, previewRestore,
  remapArchiveCopy, validateArchive, prepareArchiveWrites, commitArchiveWrites,
  requireRestoreConsent,
} from './archive-model.ts';

const monk = JSON.parse(readFileSync(new URL('../intelligence/doctor-supported-fixture.json', import.meta.url), 'utf8')) as Record<string, unknown>;
const vaultFixture = JSON.parse(readFileSync(new URL('../item-vault/fixtures/previous-main-vault.json', import.meta.url), 'utf8')) as Record<string, unknown>;
const vaultRecord = (vaultFixture.entries as Array<Record<string, unknown>>)[0]!;
const vaultItem = (vaultRecord.snapshot as Record<string, unknown>).item as Record<string, unknown>;
const labKey = 'poe-companion.poe2.lab.v1';
const noteKey = 'poe-companion.poe2.notes.v1';
const targetKey = 'poe-companion.targets.v1.poe2';
const vaultKey = 'poe-companion.poe2.vault-loadouts.v1';
const itemVaultKey = 'poe-companion.poe2.item-vault.v1';
const recipeKey = 'poe-companion.poe2.recipe.v1';
const filterKey = 'poe-companion.poe2.loot-filter-sets.v1';
const fixedArchive = (entries: Parameters<typeof makeArchive>[0]) => makeArchive(entries, '2026-12-26T12:00:00.000Z');

test('private backup redacts raw imports and keeps clipboard loadout identities read-only', () => {
  const source = { id: 'saved', source: 'clipboard', snapshot: { status: 'reference',
    item: { name: 'Winter Reach', clipboardText: 'raw item', unresolvedLines: ['raw line'] }, warnings: [] } };
  const result = omitOriginals({ entries: [source], pobSource: { xml: 'raw XML' } }) as {
    entries: Array<{ id: string; snapshot: Parameters<typeof legacyHandoffBlock>[0] }>;
  };
  assert.equal(result.entries[0].id, 'saved');
  assert.match(legacyHandoffBlock(result.entries[0].snapshot)!, /omitted from the backup/);
  assert.doesNotMatch(JSON.stringify(result), /raw item|raw line|raw XML/);
  assert.equal(source.snapshot.item.clipboardText, 'raw item');
});

test('manifest uses the active game snapshot and rejects unsupported versions, keys and unsafe properties', () => {
  assert.ok(archiveCategoryFor('poe-companion.affix-targets.v1'));
  assert.ok(archiveCategoryFor('poe-companion.item-scout.v1'));
  assert.ok(archiveCategoryFor('poe-companion.poe2.goals.v1:variant-a'));
  assert.ok(archiveCategoryFor('poe-companion.poe2.item-plan.v1:variant-a'));
  assert.equal(archiveCategoryFor('poe-companion.poe2.protected-interactions.v1')?.defaultIncluded, false);
  assert.equal(archiveCategoryFor('poe-companion:market-trade-journal:v1:Standard')?.defaultIncluded, false);
  const archive = fixedArchive([{ key: noteKey, value: { format: 'poe-companion-poe2-notebook', version: 1, notes: [], activeId: '' } }]);
  assert.equal(parseArchive(JSON.stringify(archive)).format, archiveFormat);
  assert.throws(() => validateArchive({ ...archive, version: 9 }), /not supported/);
  assert.throws(() => validateArchive({ ...archive, snapshotVersion: 'old' }), /snapshot/);
  assert.throws(() => validateArchive({ ...archive, entries: [{ key: 'poe-companion.unknown', value: {} }] }), /unknown or duplicate/);
  assert.throws(() => parseArchive('{"format":"poe-companion-private-workspace","version":1,"createdAt":"2026-12-26","entries":[],"constructor":{}}'), /Unsafe archive property/);
});

test('schema-aware remapping preserves catalog IDs and prose while changing workspace identities and references', () => {
  const archive = fixedArchive([
    { key: noteKey, value: { format: 'poe-companion-poe2-notebook', version: 1, notes: [{ id: 'note-a', title: 'note-a', body: 'note-a and unique:345', links: [{ kind: 'unique', sourceId: 'unique:345', title: 'native', alias: 'native' }, { kind: 'note', sourceId: 'note-b', title: 'second note', alias: 'second' }] , created: 1, updated: 1, starred: false, buildId: 'variant-a' }, { id: 'note-b', title: 'second', body: '', links: [], created: 1, updated: 1, starred: false, buildId: 'variant-a' }], activeId: 'note-a' } },
    { key: labKey, value: { schemaVersion: 1, variants: [{ id: 'variant-a', name: 'variant-a', build: { className: 'Monk', level: 1 }, updatedAt: 1, checkpoints: [{ id: 'checkpoint-a', name: 'checkpoint-a', createdAt: 1, build: { className: 'Monk', level: 1 } }], notes: 'variant-a', milestones: [] }] } },
  ]);
  const copy = remapArchiveCopy(archive, [], (() => { const ids = ['new-note', 'new-note-b', 'new-variant', 'new-checkpoint']; return () => ids.shift()!; })());
  const notes = copy.entries[0].value as { notes: Array<Record<string, unknown>>; activeId: string };
  const lab = copy.entries[1].value as { variants: Array<Record<string, unknown>> };
  assert.equal(notes.notes[0].id, 'new-note');
  assert.equal(notes.activeId, 'new-note');
  assert.equal(notes.notes[0].buildId, 'new-variant');
  assert.equal(notes.notes[0].title, 'note-a');
  assert.equal(notes.notes[0].body, 'note-a and unique:345');
  assert.equal((notes.notes[0].links as Array<{ sourceId: string }>)[0].sourceId, 'unique:345');
  assert.equal((notes.notes[0].links as Array<{ sourceId: string }>)[1].sourceId, 'new-note-b');
  assert.equal(lab.variants[0].id, 'new-variant');
  assert.equal((lab.variants[0].checkpoints as Array<{ id: string }>)[0].id, 'new-checkpoint');
});

test('real Monk build restores into a new Lab variant with linked notebook, target, loadout, recipe, filter and planning copies', () => {
  const entries = [
    { key: 'poe-companion.poe2.build.v1', value: monk },
    { key: labKey, value: { schemaVersion: 1, variants: [{ id: 'monk-variant', name: 'Monk', build: monk, updatedAt: 1, checkpoints: [{ id: 'checkpoint-a', name: 'Monk checkpoint', createdAt: 1, build: monk }], notes: 'plan notes', milestones: [] }, { id: 'guide-variant', name: 'Guide stage', build: monk, updatedAt: 1, checkpoints: [], notes: '', milestones: [] }] } },
    { key: noteKey, value: { format: 'poe-companion-poe2-notebook', version: 1, notes: [{ id: 'monk-note', title: 'Monk plan', body: 'Keep monk-note in text', links: [{ kind: 'unique', sourceId: 'unique:345', title: 'Voltaxic', alias: 'Voltaxic' }], created: 1, updated: 1, starred: true, buildId: 'monk-variant' }], activeId: 'monk-note' } },
    { key: targetKey, value: [['checkpoint:monk-variant:checkpoint-a', 'guide-variant']] },
    { key: itemVaultKey, value: vaultFixture },
    { key: vaultKey, value: { version: 1, loadouts: [{ id: 'monk-loadout', name: 'Monk gear', pieces: { 'main-hand': { id: 'previous-serle', updatedAt: 1700000000000 } } }] } },
    { key: recipeKey, value: { version: 1, game: 'poe2', name: 'Ring plan', patch: '1.0.0.2.8', baseId: 'Metadata/Items/Rings/FourRing1', itemLevel: 82, seed: 1, steps: [], targets: [], summarySpend: {} } },
    { key: filterKey, value: [{ id: 'filter-a', name: 'Monk drops', rules: [{ id: 'iron-rule', label: 'Iron Ring', bases: ['Iron Ring'], minLevel: 82, enabled: true, border: 1 }] }] },
    { key: 'poe-companion.poe2.goals.v1:monk-variant', value: { life: 3000, cold: 75 } },
    { key: 'poe-companion.poe2.item-plan.v1:monk-variant', value: { buildId: 'monk-variant', name: 'Monk ring upgrade', slot: 'main-hand', item: vaultItem, goals: { life: 3000 }, rolls: { life: 100 }, baseId: vaultItem.baseId, itemLevel: vaultItem.itemLevel, snapshot: vaultFixture.snapshot, set: 1, encounter: { penalty: 0, enemy: 0 }, vaultId: vaultRecord.id, vaultRevision: vaultRecord.updatedAt } },
  ] as Array<{ key: string; value: unknown }>;
  const archive = fixedArchive(entries);
  const existing = new Map<string, string>([
    ['poe-companion.poe2.build.v1', JSON.stringify({ className: 'Ranger', level: 50 })],
    [labKey, JSON.stringify({ schemaVersion: 1, variants: [{ id: 'local-variant', name: 'Local', build: { className: 'Ranger', level: 50 }, updatedAt: 2, checkpoints: [], notes: '', milestones: [] }] })],
  ]);
  const port = { getItem: (key: string) => existing.get(key) ?? null, setItem: (key: string, value: string) => { existing.set(key, value); }, removeItem: (key: string) => { existing.delete(key); } };
  let n = 0;
  const writes = prepareArchiveWrites(archive, port as Storage, () => `copy-${++n}`);
  assert.equal(writes.some(row => row.key === 'poe-companion.poe2.build.v1'), false);
  const labWrite = writes.find(row => row.key === labKey)!;
  const lab = JSON.parse(labWrite.value) as { variants: Array<{ id: string; name: string; build: Record<string, unknown>; checkpoints: Array<{ id: string }> }> };
  assert.equal(lab.variants.length, 4);
  const imported = lab.variants.find(row => row.name === 'Archived working build')!;
  assert.equal(imported.build.className, 'Monk');
  assert.notEqual(imported.id, 'working');
  const noteWrite = JSON.parse(writes.find(row => row.key === noteKey)!.value) as { notes: Array<Record<string, unknown>>; activeId: string };
  const linkedNote = noteWrite.notes[0];
  const linkedVariant = lab.variants.find(row => row.name === 'Monk')!;
  assert.equal(linkedNote.buildId, linkedVariant.id);
  assert.equal(linkedNote.body, 'Keep monk-note in text');
  assert.equal((linkedNote.links as Array<{ sourceId: string }>)[0].sourceId, 'unique:345');
  assert.equal(noteWrite.activeId, linkedNote.id);
  assert.ok(writes.some(row => row.key === 'poe-companion.poe2.goals.v1:' + linkedVariant.id));
  const copiedItem = JSON.parse(writes.find(row => row.key === itemVaultKey)!.value) as { entries: Array<{ id: string; snapshot: { item: { itemId: string } } }> };
  const planWrite = writes.find(row => row.key.startsWith('poe-companion.poe2.item-plan.v1:'))!;
  assert.equal(planWrite.key, 'poe-companion.poe2.item-plan.v1:' + linkedVariant.id);
  const copiedPlan = JSON.parse(planWrite.value) as Record<string, unknown>;
  assert.equal(copiedPlan.buildId, linkedVariant.id);
  assert.equal(copiedPlan.vaultId, copiedItem.entries[0]!.id);
  const pairings = JSON.parse(writes.find(row => row.key === targetKey)!.value) as string[][];
  const copiedCheckpointId = (linkedVariant.checkpoints as Array<{ id: string }>)[0]!.id;
  assert.deepEqual(pairings, [[`checkpoint:${linkedVariant.id}:${copiedCheckpointId}`, lab.variants.find(row => row.name === 'Guide stage')!.id]]);
  assert.ok(writes.some(row => row.key === vaultKey));
  assert.ok(writes.some(row => row.key === itemVaultKey));
  const copiedLoadout = JSON.parse(writes.find(row => row.key === vaultKey)!.value) as { loadouts: Array<{ pieces: Record<string, { id: string }> }> };
  assert.equal(copiedLoadout.loadouts[0]!.pieces['main-hand']!.id, copiedItem.entries[0]!.id);
  assert.equal((copiedItem.entries[0]!.snapshot as { item: { itemId: string } }).item.itemId, 'poe2-crafted-design-Metadata/items/Weapons/OneHandWeapons/OneHandSwords/OneHandSwordDemigods1-0');
  assert.ok(writes.some(row => row.key === recipeKey));
  assert.ok(writes.some(row => row.key === filterKey));
  const filters = JSON.parse(writes.find(row => row.key === filterKey)!.value);
  assert.equal(filters[0].name, 'Monk drops');
  assert.notEqual(filters[0].id, 'filter-a');
  assert.notEqual(filters[0].rules[0].id, 'iron-rule');
  assert.deepEqual(filters[0].rules[0].bases, ['Iron Ring']);
  commitArchiveWrites(port as Storage, writes);
  assert.deepEqual(JSON.parse(existing.get('poe-companion.poe2.build.v1')!), { className: 'Ranger', level: 50 });
  assert.equal(JSON.parse(existing.get(labKey)!).variants.length, 4);
});

test('all writes validate before commit, storage failure restores previous values, consent is required, singleton merge fails closed', () => {
  assert.throws(() => requireRestoreConsent(false), /consent before restoring/);
  assert.doesNotThrow(() => requireRestoreConsent(true));
  assert.throws(() => mergeArchiveCopy({ id: 'existing' }, { id: 'copy' }), /single record/);
  const archive = fixedArchive([{ key: noteKey, value: { format: 'poe-companion-poe2-notebook', version: 1, notes: [], activeId: '' } }, { key: 'poe-companion.poe2.build.v1', value: monk }]);
  const data = new Map<string, string>([[noteKey, JSON.stringify({ format: 'poe-companion-poe2-notebook', version: 1, notes: [], activeId: '' })]]);
  let failed = false;
  const port = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); if (key.startsWith('poe-companion.poe2.lab') && !failed) { failed = true; throw new Error('quota'); } }, removeItem: (key: string) => { data.delete(key); } };
  let n = 0;
  const writes = prepareArchiveWrites(archive, port as Storage, () => `copy-${++n}`);
  assert.throws(() => commitArchiveWrites(port as Storage, writes), /quota.*Previous saved values were restored/);
  assert.equal(data.has(noteKey), true);
});

test('singleton and concurrent-edit conflicts stop before the first write', () => {
  const recipe = { version: 1, game: 'poe2', patch: '1.0.0 Hotfix 9', baseId: 'Rawhide Belt', itemLevel: 1, seed: 1, steps: [], targets: [], summarySpend: {} };
  const archive = fixedArchive([{ key: recipeKey, value: recipe }, { key: noteKey, value: { format: 'poe-companion-poe2-notebook', version: 1, notes: [], activeId: '' } }]);
  const localRecipe = JSON.stringify(recipe);
  const data = new Map<string, string>([[recipeKey, localRecipe]]);
  let writes = 0;
  const port = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { writes++; data.set(key, value); }, removeItem: (key: string) => { data.delete(key); } };
  assert.throws(() => prepareArchiveWrites(archive, port as Storage, () => 'copy-id'), /single record/);
  assert.equal(writes, 0);
  const notesOnly = fixedArchive([{ key: noteKey, value: { format: 'poe-companion-poe2-notebook', version: 1, notes: [], activeId: '' } }]);
  const prepared = prepareArchiveWrites(notesOnly, port as Storage, () => 'copy-id');
  data.set(noteKey, 'external edit');
  assert.throws(() => commitArchiveWrites(port as Storage, prepared), /changed after the archive was reviewed/);
  assert.equal(writes, 0);
});

test('preview reports store collisions and missing links; collection merge retains local records', () => {
  const archive = fixedArchive([{ key: noteKey, value: { format: 'poe-companion-poe2-notebook', version: 1, notes: [{ id: 'n2', title: 'x', body: '', links: [], created: 1, updated: 1, starred: false, buildId: 'missing' }], activeId: 'n2' } }]);
  const preview = previewRestore(archive, new Map([[noteKey, '{"notes":[]}']]));
  assert.deepEqual(preview.collisions, [noteKey]);
  assert.equal(preview.missingLinks.length, 1);
  const merged = mergeArchiveCopy({ notes: [{ id: 'old' }], activeId: 'old' }, { notes: [{ id: 'copy' }], activeId: 'copy' }, noteKey) as { notes: Array<{ id: string }>; activeId: string };
  assert.deepEqual(merged.notes.map(row => row.id), ['old', 'copy']);
  assert.equal(merged.activeId, 'copy');
});

test('layout copies survive a same-profile restore and the merged layout limit is enforced', () => {
  const key = 'poe-companion.workspace-layouts.v1.poe2';
  const layout = { id: 'layout-a', name: 'Field journal', left: 'theorycrafting', right: 'notes', ratio: 58 };
  const value = { version: 1, layouts: [layout] };
  const archive = fixedArchive([{ key, value }]);
  const port = { getItem: () => JSON.stringify(value), setItem: () => {}, removeItem: () => {} };
  const writes = prepareArchiveWrites(archive, port, () => 'copied-layout');
  assert.deepEqual(JSON.parse(writes[0]!.value), { version: 1, layouts: [
    layout, { ...layout, id: 'copied-layout', name: 'Field journal · copy 1' },
  ] });
  const full = Array.from({ length: 16 }, (_, i) => ({ ...layout, id: 'layout-' + i, name: 'Layout ' + i }));
  const fullPort = { ...port, getItem: () => JSON.stringify({ version: 1, layouts: full }) };
  assert.throws(() => prepareArchiveWrites(archive, fullPort, () => 'copy'), /Invalid workspace layouts/);
});

test('research collections merge and stay linked to the copied Lab variant', () => {
  const researchKey = 'poe-companion.poe2.research-notebooks.v1';
  const collection = { id: 'collection-a', buildId: 'variant-a', buildName: 'Monk', name: 'Voltaxic', notes: '', references: [] };
  const archive = fixedArchive([
    { key: researchKey, value: { schemaVersion: 1, collections: [collection] } },
    { key: labKey, value: { schemaVersion: 1, variants: [{ id: 'variant-a', name: 'Monk', build: monk, updatedAt: 1, checkpoints: [], notes: '', milestones: [] }] } },
  ]);
  const local = { ...collection, id: 'local-collection', buildId: 'local-variant', name: 'Local' };
  const existing = JSON.stringify({ schemaVersion: 1, collections: [local] });
  const port = { getItem: (key: string) => key === researchKey ? existing : null, setItem: () => {}, removeItem: () => {} };
  let n = 0;
  const writes = prepareArchiveWrites(archive, port, () => 'copy-' + ++n);
  const restored = JSON.parse(writes.find(row => row.key === labKey)!.value).variants[0];
  const notebooks = JSON.parse(writes.find(row => row.key === researchKey)!.value).collections;
  assert.notEqual(restored.id, collection.buildId);
  assert.notEqual(notebooks[1].id, collection.id);
  assert.deepEqual(notebooks, [local, { ...collection, id: notebooks[1].id, buildId: restored.id }]);
});
