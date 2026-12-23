import assert from 'node:assert/strict';
import test from 'node:test';
import { createEngine, createItem, SeededRng, type BaseRecord, type Catalog, type ModRecord } from '../poe2/engine.ts';
import { applyEssence, canApplyEssence, essenceNames, isValidEssenceRoll } from '../poe2/essences.ts';

function fixture(itemClass: string, ids: string[]) {
  const base: BaseRecord = {
    id: 'base', name: 'Test base', baseType: 'Test base', itemClass, category: 'Equipment',
    rarity: 'normal', tags: ['test'], level: 1, dropLevel: 1, requirements: {}, allowedSlots: [],
    baseStats: {}, implicit: [], explicit: [], modPool: ids, icon: null, source: {},
  };
  const mods: ModRecord[] = ids.map((id) => ({
    id, name: id, text: id, domain: 'item', affixType: 'prefix', groups: [id],
    tags: [], requiredLevel: 1, spawnWeights: [{ tag: 'test', weight: 1 }],
    levelRange: null, tier: null, stats: [{ id: 'value', min: 1, max: 3 }], sourceRecord: {},
  }));
  const catalog: Catalog = { game: 'poe2', patch: 'test', bases: [base], mods };
  return { base, engine: createEngine(catalog, base) };
}

test('essences upgrade magic items with the class-specific guaranteed modifier', () => {
  const { base, engine } = fixture('Body Armour', ['IncreasedLife3', 'Other']);
  const item = createItem(base, 50, 'magic');
  const name = 'Lesser Essence of the Body';
  assert.ok(essenceNames.includes(name));
  assert.equal(canApplyEssence(engine, item, name), null);
  const result = applyEssence(engine, item, name, new SeededRng(42));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.item.rarity, 'rare');
  assert.equal(result.item.modifiers[0]?.id, 'IncreasedLife3');
  assert.equal(isValidEssenceRoll(engine, result.item, 'IncreasedLife3'), true);
  assert.equal(isValidEssenceRoll(engine, { ...result.item,
    modifiers: [{ ...result.item.modifiers[0]!, sourceId: 'Metadata/Items/Currency/CurrencyEssenceMana' }],
  }, 'IncreasedLife3'), false);
  assert.equal(item.modifiers.length, 0);
  assert.deepEqual(applyEssence(engine, item, name, new SeededRng(42)), result);
  assert.ok(canApplyEssence(engine, { ...item, rarity: 'normal' }, name));
  assert.ok(canApplyEssence(engine, item, 'Unknown Essence'));
});

test('perfect essences respect fractured and crafted modifiers', () => {
  const { base, engine } = fixture('Wand', ['GlobalSpellGemsLevelWeaponPrefix3', 'Fractured', 'Other']);
  const item = {
    ...createItem(base, 80, 'rare'), fracturedId: 'Fractured',
    modifiers: [{ id: 'Fractured', values: { value: 1 } }, { id: 'Other', values: { value: 1 } }],
  };
  const result = applyEssence(engine, item, 'Perfect Essence of Sorcery', new SeededRng(1));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.item.modifiers.map((mod) => mod.id), ['Fractured', 'EssenceSpellSkillLevel1HPrefix1']);
  assert.ok(canApplyEssence(engine, { ...item, craftedId: 'Other' }, 'Perfect Essence of Sorcery'));
  assert.ok(canApplyEssence(engine, { ...item, modifiers: [item.modifiers[0]!] }, 'Perfect Essence of Sorcery'));
});

test('essences reject unsupported classes and conflicting modifiers without changing the item', () => {
  const { base, engine } = fixture('Ring', ['IncreasedLife3', 'IncreasedLife2']);
  const item = { ...createItem(base, 50, 'magic'), modifiers: [{ id: 'IncreasedLife2', values: {} }] };
  assert.ok(canApplyEssence(engine, item, 'Lesser Essence of the Body'));
  assert.equal(applyEssence(engine, item, 'Lesser Essence of the Body', new SeededRng(2)).ok, false);
  assert.equal(item.modifiers.length, 1);
});
