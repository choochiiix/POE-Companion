import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyTarget, applyWaystoneOmen, canApplyTarget, getWorkshopTargetKind, targetCapacity, targetNames, waystoneOmenStatIds, waystoneReason } from '../poe2/targets.ts';
import { applyQuality, canApplyQuality } from '../poe2/quality.ts';
import { createEngine, createItem, eligibleModsForCurrency, SeededRng, type BaseRecord, type Engine, type Item } from '../poe2/engine.ts';

const sourceItems = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/items/items.json', import.meta.url), 'utf8')) as {
  bases: BaseRecord[]; mods: Engine['mods'];
};
const targets = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/crafting/targets.json', import.meta.url), 'utf8')) as {
  bases: BaseRecord[];
};

const base = (itemClass: string): BaseRecord => ({
  id: itemClass.includes('Gem') ? `Metadata/Items/Gems/${itemClass.replaceAll(' ', '')}` : itemClass,
  name: itemClass, baseType: itemClass, itemClass, category: itemClass,
  rarity: 'Normal', tags: [], level: 1, dropLevel: 1, requirements: {}, allowedSlots: [],
  baseStats: {}, implicit: [], explicit: [], modPool: [], icon: null, source: {},
});
const item = (itemClass: string, rarity: Item['rarity'] = 'normal', supportSockets?: number): Item => ({
  base: base(itemClass), itemLevel: 1, rarity, modifiers: [], sockets: [],
  ...(supportSockets === undefined ? {} : { supportSockets }),
} as Item);
const engine = {} as Engine;

test('target kinds keep flasks, charms, gems, and Waystones distinct', () => {
  assert.equal(getWorkshopTargetKind({ base: base('LifeFlask') }), 'flask');
  assert.equal(getWorkshopTargetKind({ base: base('UtilityFlask') }), 'charm');
  assert.equal(getWorkshopTargetKind({ base: base('Active Skill Gem') }), 'gem');
  assert.equal(getWorkshopTargetKind({ base: base('Waystone') }), 'waystone');
});

test('flasks have only magic affix capacity; gems use support sockets', () => {
  assert.deepEqual(targetCapacity(base('LifeFlask'), 'magic'), { prefix: 1, suffix: 1 });
  assert.deepEqual(targetCapacity(base('LifeFlask'), 'rare'), { prefix: 0, suffix: 0 });
  assert.deepEqual(targetCapacity(base('Active Skill Gem'), 'normal'), { prefix: 0, suffix: 0 });
  assert.deepEqual(targetCapacity(base('Map'), 'rare'), { prefix: 3, suffix: 3 });
  assert.deepEqual(targetCapacity(base('Map'), 'unique'), { prefix: 0, suffix: 0 });
});

test('real tablet bases have ordinary magic pools; logbooks stay outside affix crafting', () => {
  const tablet = targets.bases.find(row => row.itemClass === 'TowerAugmentation')!;
  const logbook = targets.bases.find(row => row.itemClass === 'ExpeditionLogbook')!;
  assert.ok(tablet.tags.includes('tower_augment'));
  assert.ok(tablet.modPool.length > 0);
  assert.ok(sourceItems.mods.some(mod => tablet.modPool.includes(mod.id) && mod.domain === 'tablet'));
  assert.deepEqual(targetCapacity(tablet, 'normal'), { prefix: 0, suffix: 0 });
  assert.deepEqual(targetCapacity(tablet, 'magic'), { prefix: 1, suffix: 1 });
  // The Atlas passive state that enables rare tablets is not represented by Item.
  assert.deepEqual(targetCapacity(tablet, 'rare'), { prefix: 0, suffix: 0 });
  assert.equal(logbook.modPool.length, 0);
  assert.deepEqual(targetCapacity(logbook, 'magic'), { prefix: 0, suffix: 0 });
});

test('Jeweller tiers set support sockets, reject non-gems and already-sufficient gems', () => {
  const lesser = 'Metadata/Items/Currency/CurrencyAddSkillGemSocket3';
  assert.equal(targetNames.get(lesser), "Lesser Jeweller's Orb");
  assert.equal(canApplyTarget(engine, item('LifeFlask'), lesser), 'Jeweller’s Orbs require skill gems or recorded item-granted skills.');
  assert.equal(canApplyTarget(engine, item('Active Skill Gem'), lesser), null);
  const applied = applyTarget(engine, item('Active Skill Gem'), lesser, new SeededRng(1));
  assert.equal(applied.ok, true);
  if (applied.ok) assert.equal((applied.item as Item & { supportSockets: number }).supportSockets, 3);
  assert.match(canApplyTarget(engine, item('Active Skill Gem', 'normal', 3), lesser) ?? '', /already has/);
});

test('Thaumaturgic Flux sets a Kalguuran gem to its target level and never downgrades', () => {
  const id = 'Metadata/Items/Currency/CurrencySetKalguuranSkillGemLevel20';
  assert.equal(targetNames.get(id), 'Thaumaturgic Flux (Level 20)');
  const kalguuranBase: BaseRecord = { ...base('Active Skill Gem'), tags: ['runeforged'] };
  const kalguuran: Item = { ...item('Active Skill Gem'), base: kalguuranBase, skillGemLevel: 3 };
  assert.equal(canApplyTarget(engine, kalguuran, id), null);
  const upgraded = applyTarget(engine, kalguuran, id, new SeededRng(6));
  assert.equal(upgraded.ok, true);
  if (upgraded.ok) assert.equal(upgraded.item.skillGemLevel, 20);
  assert.match(canApplyTarget(engine, { ...kalguuran, skillGemLevel: 20 }, id) ?? '', /already level/);
  assert.match(canApplyTarget(engine, item('Active Skill Gem'), id) ?? '', /Kalguuran/);
  assert.match(canApplyTarget(engine, kalguuran, 'Metadata/Items/Currency/CurrencySetKalguuranSkillGemLevel21') ?? '', /not supported/);
});

test("Gemcutter's Prisms add five quality up to the 20% cap", () => {
  const gem = item('Active Skill Gem');
  assert.equal(canApplyQuality(engine, gem, "Gemcutter's Prism"), null);
  const first = applyQuality(engine, gem, "Gemcutter's Prism", new SeededRng(2));
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.item.quality, 5);
  const fourth = applyQuality(engine, { ...first.item, quality: 15 }, "Gemcutter's Prism", new SeededRng(3));
  assert.equal(fourth.ok, true);
  if (!fourth.ok) return;
  assert.equal(fourth.item.quality, 20);
  assert.match(canApplyQuality(engine, fourth.item, "Gemcutter's Prism") ?? '', /maximum quality/);
});

test('all four Waystone Chaos Omens filter exact pinned stat IDs from real Map pools', () => {
  const mapBase = targets.bases.find(row => row.id === 'Metadata/Items/Maps/MapKeyTier1')!;
  const catalog = { game: 'poe2' as const, patch: '1.0.0.2.8', bases: [...sourceItems.bases, ...targets.bases], mods: sourceItems.mods };
  for (const [omen, forbiddenIds] of waystoneOmenStatIds) {
    const e = createEngine(catalog, mapBase);
    const banned = e.mods.find(mod => mapBase.modPool.includes(mod.id) && mod.stats.some(stat => forbiddenIds.has(stat.id)));
    assert.ok(banned, `${omen} resolves to pinned map stat`);
    assert.equal(banned!.domain, 'area');
    const starting = e.mods.find(mod => mapBase.modPool.includes(mod.id) && mod.id !== banned!.id &&
      mod.affixType !== banned!.affixType);
    assert.ok(starting, `${omen} has a second natural affix`);
    const initial = createItem(mapBase, 85, 'rare');
    const rareMap: Item = { ...initial, modifiers: [{ id: banned!.id, values: {} }, { id: starting!.id, values: {} }] };
    const ordinaryPool = eligibleModsForCurrency(e, { ...rareMap, modifiers: [] }, 'chaos');
    assert.ok(ordinaryPool.some(entry => entry.mod.id === banned!.id), `${omen} stat is actually in the source pool`);
    const filteredPool = ordinaryPool.filter(entry => !entry.mod.stats.some(stat => forbiddenIds.has(stat.id)));
    assert.ok(filteredPool.length > 0, `${omen} leaves legal alternatives`);
    assert.ok(filteredPool.every(entry => !entry.mod.stats.some(stat => forbiddenIds.has(stat.id))), `${omen} removes every matching stat record`);
    assert.equal(waystoneReason(e, rareMap, [omen]), null, omen);
    const result = applyWaystoneOmen(e, rareMap, 'chaos', new SeededRng(100 + waystoneOmenStatIds.size), [omen]);
    assert.equal(result.ok, true, omen);
    if (result.ok) {
      assert.equal(result.item.modifiers.length, rareMap.modifiers.length, omen);
      const outputIds = result.item.modifiers.map(row => row.id);
      assert.ok(outputIds.every(id => {
        const mod = e.byId.get(id);
        return !!mod && !mod.stats.some(stat => forbiddenIds.has(stat.id));
      }), omen);
    }
    assert.equal(waystoneReason(e, item('LifeFlask'), [omen]), 'This Omen only applies to Waystones.');
    assert.equal(applyWaystoneOmen(e, rareMap, 'exalted', new SeededRng(1), [omen]).ok, false);
  }
});
