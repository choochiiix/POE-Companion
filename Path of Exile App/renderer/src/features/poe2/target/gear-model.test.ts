import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { createDraft, minimumRoll, structuredSnapshot } from '../item-editor/item-bridge.ts';
import { VaultStore } from '../item-vault/store.ts';
import { gearEvidence, targetGearChecklist, targetGearPlan, targetGearStatus } from './gear-model.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL('../../../../public/poe2/' + path, import.meta.url), 'utf8'));
const library = read('items/items.json');
const data = { catalog: parseCatalog(library), uniques: library.uniques, augments: read('augments/index.json').entries };
const raw = createDraft(data, 'Metadata/Items/Rings/FourRing1', 82);
const ring = structuredSnapshot(data, { ...raw, modifiers: [minimumRoll(data.catalog.mods.find(row => row.id === 'IncreasedLife1')!)] });

test('two identical target slots cannot consume the same saved Vault copy', () => {
  let saved: string | null = null;
  const vault = new VaultStore(data, { getItem: () => saved, setItem: (_key, value) => { saved = value; } });
  assert.ok(vault.create(ring, 'manual', 'First copy').ok);
  const target = { equipment: { 'ring-one': ring.item, 'ring-two': ring.item } };
  const plan = targetGearPlan({}, target, vault.entries, data);
  const changed = plan.rows.filter(row => !row.matched);
  assert.equal(changed.length, 2);
  assert.equal(changed.filter(row => row.assigned).length, 1);
  assert.equal(changed.filter(row => row.exact.length).length, 2);
  assert.equal(changed.filter(row => targetGearStatus(row, true) === 'Exact copy allocated elsewhere').length, 1);
  assert.match(targetGearChecklist(plan.rows, true), /First copy/);
  assert.ok(vault.create(ring, 'manual', 'Second copy').ok);
  const next = targetGearPlan({}, target, vault.entries, data);
  assert.equal(new Set(next.rows.flatMap(row => row.assigned ? [row.assigned.id] : [])).size, 2);
  assert.equal(gearEvidence({ ...ring.item, name: 'Renamed', itemId: 'other' }), gearEvidence(ring.item));
  assert.notEqual(gearEvidence({ ...ring.item, quality: 1 }), gearEvidence(ring.item));
});

test('target weapon sets are compared separately and unavailable third set is marked', () => {
  const target = { className: 'Duelist', ascendancy: 'Master at Arms',
    tree: { allocatedNodeIds: ['50042'] }, weaponSet: 3,
    weaponSets: { 1: { 'main-hand': { itemId: 'sword-one', name: 'First sword' } },
      2: { 'main-hand': { itemId: 'sword-two', name: 'Second sword' } },
      3: { 'off-hand': { itemId: 'shield-three', name: 'Third shield' } } } };
  const plan = targetGearPlan({ className: 'Warrior' }, target, []);
  assert.equal(plan.rows.length, 14);
  assert.deepEqual(plan.sets, [3, 1, 2]);
  assert.equal(plan.rows.find(row => row.key === '3:off-hand')?.lockedSet, true);
  assert.match(targetGearChecklist(plan.rows, false), /requires weapon set unlock/);
});

test('the conditional third ring is compared only when the target has its grant and preserves inactive evidence', () => {
  const target = { className: 'Huntress', ascendancy: 'Ritualist', level: 82,
    tree: { allocatedNodeIds: ['34785'] }, equipment: { 'ring-three': ring.item } };
  const row = targetGearPlan({}, target, [], data).rows.find(candidate => candidate.slot === 'ring-three');
  assert.ok(row);
  assert.equal(row.targetSlotActive, true);
  assert.equal(row.target?.name, ring.item.name);
  assert.equal(row.currentSlotActive, false);

  const refunded = { ...target, tree: { allocatedNodeIds: [] } };
  const inactive = targetGearPlan({}, refunded, [], data).rows.find(candidate => candidate.slot === 'ring-three');
  assert.ok(inactive);
  assert.equal(inactive.targetSlotActive, false);
  assert.equal(targetGearStatus(inactive, true), 'Inactive until Unfurled Finger is allocated');
});
