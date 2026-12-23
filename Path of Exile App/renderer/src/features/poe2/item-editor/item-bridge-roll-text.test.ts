import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine, createItem } from '../../../../../crafting-engine/poe2/engine.ts';
import { createDraft, craftedSnapshot, displayModText, resolveDraft, buildItemInstance } from './item-bridge.ts';
import type { ItemData } from './item-bridge.ts';

const catalogJson = JSON.parse(readFileSync(new URL('../../../../public/poe2/items/items.json', import.meta.url), 'utf8'));
const augmentJson = JSON.parse(readFileSync(new URL('../../../../public/poe2/augments/index.json', import.meta.url), 'utf8'));
const data = {
  catalog: { game: 'poe2', patch: catalogJson.patch, bases: catalogJson.bases, mods: catalogJson.mods },
  augments: augmentJson.entries,
  uniques: [],
} as ItemData;

test('bridge display formatting shows the exact Rawhide Belt per-second value', () => {
  const mod = data.catalog.mods.find(row => row.id === 'BeltFlaskChargeGeneration4')!;
  assert.equal(displayModText(mod, { generate_x_charges_for_any_flask_per_minute: 32 }),
    'Flasks gain 0.53 charges per Second');
});

test('bridge resolves a socket-bound Augment once and preserves its canonical flag', () => {
  const base = data.catalog.bases.find(row => row.name === 'Stocky Mitts')!;
  const draft = createDraft(data, base.id, 65);
  draft.sockets = [{ id: 'Metadata/Items/SoulCores/RuneWarpingAdditionalSuffix', socketBound: true }];
  const resolved = resolveDraft(data, draft);
  assert.equal(resolved.item.sockets.length, 1);
  assert.equal(resolved.item.sockets[0]?.id, 'Metadata/Items/SoulCores/RuneWarpingAdditionalSuffix');
  assert.equal(resolved.item.sockets[0]?.socketBound, true);

  const invalid = { ...draft, sockets: [{ id: draft.sockets[0]!.id, socketBound: false }] };
  assert.throws(() => resolveDraft(data, invalid), /Socket-bound state does not match/);
});

test('bridge item output omits rawImplicitRolls when no implicit rolls exist', () => {
  const base = data.catalog.bases.find(row => row.name === 'Stocky Mitts')!;
  const engine = createEngine(data.catalog, base);
  const item = createItem(base, 65);
  const instance = buildItemInstance(item, engine, 'raw-implicit-test', 0);
  assert.equal(Object.hasOwn(instance, 'rawImplicitRolls'), false);

  const draft = createDraft(data, base.id, 65);
  draft.sockets = [{ id: 'Metadata/Items/SoulCores/CarvedMajesty' }];
  const snapshot = craftedSnapshot(data, resolveDraft(data, draft).item);
  assert.equal(snapshot.status, 'structured');
  assert.equal(Object.entries(snapshot.item).some(([, value]) => value === undefined), false);
});
