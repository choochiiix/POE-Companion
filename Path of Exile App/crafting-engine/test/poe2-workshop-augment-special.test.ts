import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AUGMENT_RULES } from '../poe2/augment-rules.ts';
import {
  aldurLegacyRuneId, augmentSpecialIdentityCounts, getAugmentSpecialRule, specialSocketTransformation,
} from '../poe2/augment-special.ts';
import type { Augment, Item } from '../poe2/engine.ts';

const item = (itemClass: string, sockets: readonly (Augment | null)[], extra: Partial<Item> = {}): Item => ({
  base: { id: 'test-base', name: 'Test Base', baseType: 'Test Base', itemClass, category: itemClass,
    rarity: 'normal', tags: [], level: 1, dropLevel: 1, requirements: {}, allowedSlots: [], baseStats: {},
    implicit: [], explicit: [], modPool: [], icon: null, source: {} },
  itemLevel: 80, rarity: 'normal', modifiers: [], sockets, ...extra,
});

test('special identity census includes all Aldur output Runes and known socket-bound families', () => {
  assert.equal(augmentSpecialIdentityCounts.aldurDerivedRunes,
    Object.values(AUGMENT_RULES).filter(rule => rule.limit === "1 Aldur's Legacy").length);
  assert.equal(augmentSpecialIdentityCounts.aldurDerivedRunes, 73);
  assert.equal(Object.values(AUGMENT_RULES).filter(rule => getAugmentSpecialRule(rule.id)?.socketBound).length, 90);
  for (const n of [29, 30, 31, 32]) {
    const rule = getAugmentSpecialRule(`Metadata/Items/SoulCores/SoulCoreSpecial${n}`);
    assert.equal(rule?.socketBound, true);
    assert.equal(rule?.placement, 'ordinary');
  }
  assert.equal(getAugmentSpecialRule('Metadata/Items/SoulCores/IdolCorrupted1'), undefined);
  const uniqueData = JSON.parse(readFileSync(new URL('../../data-sources/poe2/items/raw/uniques.json', import.meta.url), 'utf8')) as
    Readonly<Record<string, { readonly id: string; readonly item_class: string }>>;
  const uniqueRows = Object.values(uniqueData);
  const uniqueIds = new Set(uniqueRows.map(unique => unique.id));
  for (const rule of Object.values(AUGMENT_RULES).filter(entry => entry.limit === "1 Aldur's Legacy")) {
    const uniqueId = uniqueRows.find(unique => aldurLegacyRuneId(unique.id) === rule.id)?.id;
    const unique = uniqueRows.find(row => aldurLegacyRuneId(row.id) === rule.id);
    assert.ok(unique, `missing unique identity for ${rule.id}`);
    assert.ok(uniqueIds.has(unique.id));
  }
});

test('Cadigan consumes its socket action and records one Jewel socket plus destroyed Augments', () => {
  const old: Augment = { id: 'old', name: 'Old', effects: [], icon: null };
  const before = item('Gloves', [null, old]);
  const result = specialSocketTransformation(before,
    'Metadata/Items/SoulCores/RuneWarpingCreateJewelSocket', 0);
  assert.ok(result?.ok);
  if (!result?.ok) return;
  assert.deepEqual(result.item.socketTopology, { augmentSockets: 0, jewelSockets: 1,
    changedBy: 'Metadata/Items/SoulCores/RuneWarpingCreateJewelSocket' });
  assert.deepEqual(result.item.sockets, []);
  assert.deepEqual(result.destroyedAugments, [old]);
  assert.equal(before.sockets[1], old);
});

test('Cadigan refuses to destroy an existing socket-bound Augment or target a non-Glove', () => {
  const permanent: Augment = { id: 'bound', name: 'Bound', effects: [], icon: null, socketBound: true };
  const result = specialSocketTransformation(item('Gloves', [null, permanent]),
    'Metadata/Items/SoulCores/RuneWarpingCreateJewelSocket', 0);
  assert.equal(result?.ok, false);
  if (result && !result.ok) assert.match(result.reason, /socket-bound/);
  const wrongClass = specialSocketTransformation(item('Helmet', [null]),
    'Metadata/Items/SoulCores/RuneWarpingCreateJewelSocket', 0);
  assert.equal(wrongClass?.ok, false);
});

test('Masterwork upgrades supported Greater Runes in place to their catalogued Perfect tier', () => {
  const greater = AUGMENT_RULES['Metadata/Items/SoulCores/RuneColdGreater']!;
  const source: Augment = { id: greater.id, name: greater.name, effects: greater.targets[0]!.effects, icon: greater.icon };
  const before = item('Body Armour', [source]);
  const result = specialSocketTransformation(before, 'Metadata/Items/SoulCores/RuneUpgrade', 0);
  assert.ok(result?.ok);
  if (!result?.ok) return;
  assert.equal(result.item.sockets[0]?.id, 'Metadata/Items/SoulCores/RuneColdPerfect');
  assert.equal(before.sockets[0]?.id, 'Metadata/Items/SoulCores/RuneColdGreater');

  const lesserRule = Object.values(AUGMENT_RULES).find(rule => rule.name === 'Lesser Glacial Rune')!;
  const lesser: Augment = { id: lesserRule.id, name: lesserRule.name,
    effects: lesserRule.targets[0]!.effects, icon: lesserRule.icon };
  const lesserResult = specialSocketTransformation(item('Body Armour', [lesser]),
    'Metadata/Items/SoulCores/RuneUpgrade', 0);
  assert.ok(lesserResult?.ok);
  assert.equal(lesserResult.item.sockets[0]?.id, 'Metadata/Items/SoulCores/RuneCold');
  const normal = specialSocketTransformation(lesserResult.item, 'Metadata/Items/SoulCores/RuneUpgrade', 0);
  assert.ok(normal?.ok);
  assert.equal(normal.item.sockets[0]?.id, greater.id);
});

test('Masterwork blocks empty, non-tiered, incompatible, and socket-bound targets', () => {
  for (const socket of [null, { id: 'plain', name: 'Plain', effects: [], icon: null },
    { id: 'bound', name: 'Bound', effects: [], icon: null, socketBound: true }] as const) {
    const result = specialSocketTransformation(item('Body Armour', [socket]),
      'Metadata/Items/SoulCores/RuneUpgrade', 0);
    assert.equal(result?.ok, false);
  }
  const bow = AUGMENT_RULES['Metadata/Items/SoulCores/RuneAccuracyGreater']!;
  const result = specialSocketTransformation(item('Ring', [{ id: bow.id, name: bow.name,
    effects: bow.targets[0]!.effects, icon: bow.icon }]), 'Metadata/Items/SoulCores/RuneUpgrade', 0);
  assert.equal(result?.ok, false);
});

test('Aldur consumes a supported Unique and returns its exact pinned Legacy Rune', () => {
  const before = item('Body Armour', [null], { rarity: 'unique', special: { uniqueId: 'Bramblejack' } });
  const result = specialSocketTransformation(before, 'Metadata/Items/SoulCores/RuneWarpingOlrothsLegacy', 0);
  assert.ok(result?.ok);
  if (!result?.ok) return;
  assert.equal(result.item.special?.destroyed, true);
  assert.equal(result.secondaryAugments?.[0]?.id,
    'Metadata/Items/SoulCores/RuneOlrothsLegacyBramblejack');
  assert.equal(before.special?.destroyed, undefined);
});

test('Aldur blocks non-Unique, unknown identity, and identity with no verified output', () => {
  for (const candidate of [item('Body Armour', [null]),
    item('Body Armour', [null], { rarity: 'unique' }),
    item('Body Armour', [null], { rarity: 'unique', special: { uniqueId: 'Unknown' } })]) {
    const result = specialSocketTransformation(candidate,
      'Metadata/Items/SoulCores/RuneWarpingOlrothsLegacy', 0);
    assert.equal(result?.ok, false);
  }
  const wrongClass = item('Helmet', [null], { rarity: 'unique', special: { uniqueId: 'Bramblejack' } });
  assert.equal(specialSocketTransformation(wrongClass,
    'Metadata/Items/SoulCores/RuneWarpingOlrothsLegacy', 0)?.ok, false);
});

test('Ordinary placement delegates conversion and modifier capacity rules to the engine', () => {
  for (const id of [
    'Metadata/Items/SoulCores/RuneConvertChaos', 'Metadata/Items/SoulCores/RuneConvertCold',
    'Metadata/Items/SoulCores/RuneConvertFire', 'Metadata/Items/SoulCores/RuneConvertLightning',
    'Metadata/Items/SoulCores/RuneWarpingAdditionalSuffix',
    'Metadata/Items/SoulCores/RuneWarpingAdditionalCraftedMod',
  ]) assert.equal(getAugmentSpecialRule(id)?.placement, 'ordinary');
});

test('nine 0.5.4 restricted Augments reject Corrupted and Sanctified equipment', () => {
  const restricted = [
    'Metadata/Items/SoulCores/RuneWarpingAdditionalCraftedMod',
    'Metadata/Items/SoulCores/RuneWarpingDecayInfluence',
    'Metadata/Items/SoulCores/RuneWarpingMarksmanInfluence',
    'Metadata/Items/SoulCores/RuneWarpingSoulInfluence',
    'Metadata/Items/SoulCores/RuneWarpingAdditionalSuffix',
    'Metadata/Items/SoulCores/RuneWarpingDestructionInfluence',
    'Metadata/Items/SoulCores/RuneWarpingTimeInfluence',
    'Metadata/Items/SoulCores/AugmentAnoint',
    'Metadata/Items/SoulCores/RuneWarpingBerserkerInfluence',
  ];
  for (const id of restricted) {
    assert.equal(getAugmentSpecialRule(id)?.disallowCorruptedOrSanctified, true, id);
    for (const special of [{ corrupted: true }, { sanctified: true }]) {
      const result = specialSocketTransformation(item('Gloves', [null], { special }), id, 0);
      assert.equal(result?.ok, false, `${id} on ${JSON.stringify(special)}`);
      if (result && !result.ok) assert.match(result.reason, /Corrupted or Sanctified/);
    }
  }
});
