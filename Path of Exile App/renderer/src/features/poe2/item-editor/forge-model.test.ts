import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { createDraft, minimumRoll, structuredSnapshot } from './item-bridge.ts';
import { affixPreset, forgeAffixes, forgeValue, forgeVariant, rollPosition, type ForgeStat } from './forge-model.ts';
import { VaultStore } from '../item-vault/store.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL('../../../../public/poe2/' + path, import.meta.url), 'utf8'));
const library = read('items/items.json');
const data = { catalog: parseCatalog(library), uniques: library.uniques, augments: read('augments/index.json').entries };
const mod = (id: string) => minimumRoll(data.catalog.mods.find(row => row.id === id)!);

test('forge generates validated source-bound copies while preserving fracture, quality, and original draft', () => {
  const raw = { ...createDraft(data, 'Metadata/Items/Rings/FourRing1', 82),
    modifiers: [mod('IncreasedLife1'), mod('ColdResist1')], quality: 20, qualityType: 'Flesh Catalyst',
    fracturedId: 'IncreasedLife1' };
  const original = structuredClone(raw);
  const rows = forgeAffixes(data, raw);
  const fractured = rows.find(row => row.field === 'modifiers' && row.index === 0)!;
  const natural = rows.find(row => row.field === 'modifiers' && row.index === 1)!;
  assert.equal(fractured.locked, 'Fracture locked');
  assert.ok(natural.stats.some(stat => stat.min !== stat.max));
  for (const mode of ['minimum', 'midpoint', 'maximum'] as const) {
    const snapshot = forgeVariant(data, raw, mode);
    assert.equal(snapshot.status, 'structured');
    assert.deepEqual(snapshot.raw!.modifiers[0], raw.modifiers[0]);
    assert.equal(snapshot.raw!.quality, 20);
    for (const stat of natural.stats) {
      assert.equal(snapshot.raw!.modifiers[1].values[stat.id], forgeValue(stat, mode));
    }
  }
  const custom = forgeVariant(data, raw, 'custom', { ...affixPreset(natural, 'maximum'),
    ...Object.fromEntries(fractured.stats.map(stat => [stat.key, String(stat.max)])) });
  assert.deepEqual(custom.raw!.modifiers[0], raw.modifiers[0]);
  assert.deepEqual(custom.raw!.modifiers[1], forgeVariant(data, raw, 'maximum').raw!.modifiers[1]);
  assert.throws(() => forgeVariant(data, raw, 'custom', { [natural.stats[0].key]: '1.5' }), /requires an integer/);
  assert.deepEqual(raw, original);
});

test('multi-stat forge retains socket binding and can save separate independently validated copies', () => {
  const raw = { ...createDraft(data, 'Metadata/Items/Armours/BodyArmours/FourBodyStrDex1', 90),
    modifiers: [mod('LocalBaseArmourAndEvasionRating1')], sockets: [{ id: 'Metadata/Items/SoulCores/AmanamusGaze' }, null] };
  const rows = forgeAffixes(data, raw);
  const hybrid = rows.find(row => row.field === 'modifiers')!;
  assert.equal(hybrid.stats.length, 2);
  const chosen = forgeVariant(data, raw, 'custom', { [hybrid.stats[0].key]: String(hybrid.stats[0].max),
    [hybrid.stats[1].key]: String(hybrid.stats[1].min) });
  assert.equal(chosen.raw!.modifiers[0].values[hybrid.stats[0].id], hybrid.stats[0].max);
  assert.equal(chosen.raw!.modifiers[0].values[hybrid.stats[1].id], hybrid.stats[1].min);
  assert.deepEqual(chosen.raw!.sockets, raw.sockets);
  let saved: string | null = null;
  const vault = new VaultStore(data, { getItem: () => saved, setItem: (_k, value) => { saved = value; } });
  assert.ok(vault.create(structuredSnapshot(data, raw), 'manual', 'Original').ok);
  assert.ok(vault.create(chosen, 'manual', 'Forged custom').ok);
  assert.deepEqual(vault.entries.map(entry => entry.label), ['Original', 'Forged custom']);
  assert.deepEqual(vault.entries[0].snapshot.raw, raw);
});

test('numeric range position represents signed ranges without inferring stat preference', () => {
  const stat: ForgeStat = { id: 'signed', key: 'signed', min: -11, max: -2, current: -8 };
  assert.equal(forgeValue(stat, 'minimum'), -11);
  assert.equal(forgeValue(stat, 'midpoint'), -7);
  assert.equal(forgeValue(stat, 'maximum'), -2);
  assert.equal(rollPosition(stat, -11), 0);
  assert.equal(rollPosition(stat, -2), 100);
  assert.equal(rollPosition({ ...stat, max: -11 }, -11), null);
  assert.throws(() => forgeValue(stat, 'custom', false, { signed: '0' }));
});
