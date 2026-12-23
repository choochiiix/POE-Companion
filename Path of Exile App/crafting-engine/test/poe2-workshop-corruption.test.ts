import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine, parseCatalog, SeededRng, validateItem, type Item } from '../poe2/engine.ts';
import { CraftSession, startWorkshop } from '../poe2/session.ts';
import { architect, corruptionDefinition, corruptionPool, vaal, vaalBranches } from '../poe2/corruption.ts';
import { previewWorkshop } from '../poe2/workshop.ts';
import { prepareRecipe, recipeFromSession } from '../poe2/recipe.ts';

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const catalog = parseCatalog(read('renderer/public/poe2/items/items.json'));
const engineFor = (key: string) => createEngine(catalog, catalog.bases.find(b => b.name === key || b.itemClass === key)!);
const belt = engineFor('Rawhide Belt');

test('Vaal candidates are exact positive source matches and stay outside natural pools', () => {
  const raw = read('data-sources/poe2/items/raw/mods.json');
  const rows = Object.keys(raw).filter(id => raw[id].generation_type === 'corrupted' &&
    (raw[id].domain === 'item' || id.startsWith('CorruptionJewel')));
  assert.equal(rows.length, 119);
  for (const base of catalog.bases.filter(b => !b.itemClass.startsWith('Heist'))) {
    const item: Item = { base, rarity: 'normal', itemLevel: 100, modifiers: [], sockets: [] };
    const expected = rows.filter(id => {
      const src = raw[id];
      return (src.domain === 'misc') === (base.itemClass === 'Jewel') &&
        src.spawn_weights.find((row: { tag: string }) => row.tag === 'default' || base.tags.includes(row.tag))?.weight > 0;
    });
    const pool = corruptionPool(item);
    assert.deepEqual(pool.map(mod => mod.id), expected, base.id);
    for (const mod of pool) {
      assert.deepEqual(mod.stats, raw[mod.id].stats);
      assert.ok(!base.modPool.includes(mod.id));
      if (mod.upgrade) assert.deepEqual(mod.upgrade.stats, raw[mod.upgrade.id].stats);
    }
  }
});

test('all four sacrifice categories upgrade the source enchantment and pay one removable modifier', () => {
  for (const [key, name] of [['Emerald', 'Yugul'], ['Rawhide Belt', 'Kamasa'], ['Body Armour', 'Kopec'], ['Bow', 'Yaomac']] as const) {
    const engine = engineFor(key);
    const action = name + "'s Orb of Sacrifice";
    let tested = false;
    for (let seed = 1; seed <= 80 && !tested; seed++) {
      const session = startWorkshop(engine, 100, seed, 'rare');
      assert.ok(session.apply(vaal).ok);
      const state = session.item;
      const enchant = state.corruption?.enchantments[0];
      if (!enchant || previewWorkshop(engine, state, action).reason) continue;
      tested = true;
      const before = session.spentById;
      assert.ok(!session.apply(vaal).ok);
      assert.deepEqual(before, session.spentById);
      assert.ok(session.apply(action).ok);
      assert.equal(session.item.modifiers.length, state.modifiers.length - 1);
      assert.equal(session.item.corruption!.enchantments[0]!.id, corruptionDefinition(enchant.id)?.upgrade?.id);
      assert.equal(validateItem(engine, session.item), null);
      assert.equal(session.apply(action).ok, false);
      const final = session.item;
      session.undo();
      assert.deepEqual(session.item, state);
      session.redo();
      assert.deepEqual(session.item, final);
      const saved = recipeFromSession({ engine, session, seed, initialRarity: 'rare' },
        { name: action, anyTarget: false, anyTier: false, targets: [] });
      assert.deepEqual(prepareRecipe(catalog, saved)().session.item, final);
    }
    assert.ok(tested, key);
  }
});

test('Architect outcomes include destruction and a new independent enchantment, never another use', () => {
  const start = startWorkshop(belt, 100, 3, 'rare');
  assert.ok(start.apply(vaal).ok);
  assert.equal(start.item.corruption!.enchantments.length, 1);
  const branches = new Set();
  for (let seed = 0; seed < 8; seed++) {
    const s = new CraftSession(belt, start.item, new SeededRng(seed));
    assert.ok(s.apply(architect).ok);
    const outcome = s.item;
    branches.add(outcome.special?.destroyed ? 'destroyed' : 'twice');
    if (outcome.corruption?.twice) {
      assert.equal(outcome.corruption.enchantments.length, 2);
      const [first, second] = outcome.corruption.enchantments;
      assert.notEqual(first!.id, second!.id);
      assert.ok(!corruptionDefinition(first!.id)!.groups.some(g => corruptionDefinition(second!.id)!.groups.includes(g)));
    }
    assert.equal(s.apply(architect).ok, false);
    assert.equal(s.spentById[architect], 1);
    s.undo(); assert.deepEqual(s.item, start.item);
    assert.ok(s.apply(architect).ok); assert.deepEqual(s.item, outcome);
  }
  assert.equal(branches.size, 2);
});

test('corruption controls skip blank outcomes, preserve fractures and reject impossible enchantments', () => {
  const seen = new Set();
  for (let seed = 0; seed < 30; seed++) {
    const s = startWorkshop(belt, 100, seed, 'rare');
    assert.ok(s.apply('Fracturing Orb').ok);
    const protectedRoll = s.item.modifiers.find(m => m.id === s.item.fracturedId);
    s.toggleOmen('Omen of Corruption');
    assert.ok(s.apply(vaal).ok);
    seen.add(s.item.corruption!.outcome);
    assert.deepEqual(s.item.modifiers.find(m => m.id === s.item.fracturedId), protectedRoll);
    assert.equal(s.spent['Omen of Corruption'], 1);
    assert.equal(s.apply('chaos').ok, false);
    const enchantment = s.item.corruption!.enchantments[0];
    if (enchantment) {
      for (const bad of [{ ...enchantment, values: {} }, { ...enchantment, sourceId: architect },
        { ...enchantment, id: 'CorruptionLocalIncreasedEnergyShieldPercent1' }])
        assert.ok(validateItem(belt, { ...s.item, corruption: { outcome: 'enchantment', enchantments: [bad] } }));
    }
  }
  assert.deepEqual(seen, new Set(['replaced', 'enchantment']));
});

test('jewel addition crosses one side limit only on a verified Vaal branch', () => {
  const e = engineFor('Emerald');
  const s = startWorkshop(e, 100, 2, 'rare');
  assert.ok(s.apply(vaal).ok);
  assert.equal(s.item.modifiers.length, 5);
  assert.ok(s.item.corruption?.addedId);
  assert.equal(validateItem(e, s.item), null);
  const { corruption, ...forged } = s.item;
  assert.ok(validateItem(e, forged));
  assert.ok(validateItem(e, { ...s.item, corruption: { ...corruption, addedId: 'forged' } }));
});

test('corruption can exceed the Artificer cap and sockets still accept verified augments', () => {
  const e = engineFor('Bow');
  const s = startWorkshop(e, 100, 8, 'rare');
  assert.ok(s.apply('artificer').ok);
  assert.ok(s.apply('artificer').ok);
  assert.ok(s.apply(vaal).ok);
  assert.equal(s.item.corruption!.outcome, 'socket');
  assert.equal(s.item.sockets.length, 3);
  assert.equal(s.apply('artificer').ok, false);
  s.socket('Metadata/Items/SoulCores/RuneFire', 2);
  assert.equal(s.item.sockets[2]?.name, 'Desert Rune');
  assert.equal(validateItem(e, s.item), null);
  const armour = engineFor('Helmet');
  const helmet = startWorkshop(armour, 100, 13, 'rare');
  assert.ok(helmet.apply('artificer').ok);
  helmet.socket('Metadata/Items/SoulCores/SoulCoreSpecial29', 0);
  assert.ok(!vaalBranches(armour, helmet.item).includes('unchanged'));
});

test('Insanity grants two simultaneous enchants, each independently upgradable, with verifiable source', () => {
  const orb = "Kamasa's Orb of Sacrifice";
  let complete = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const s = startWorkshop(belt, 100, seed, 'magic');
    assert.ok(s.apply('regal').ok);
    assert.ok(s.apply('Essence of Insanity').ok);
    const original = s.item;
    assert.deepEqual(vaalBranches(belt, original), ['enchantment']);
    s.toggleOmen('Omen of Corruption');
    assert.ok(!s.apply(vaal).ok);
    assert.equal(s.item, original);
    s.toggleOmen('Omen of Corruption');
    const result = s.apply(vaal);
    assert.ok(result.ok, !result.ok && result.reason || '');
    const both = s.item.corruption!.enchantments;
    assert.equal(both.length, 2);
    assert.notEqual(both[0]!.id, both[1]!.id);
    assert.ok(both.every(m => m.sourceId === vaal));
    assert.equal(s.item.corruption?.twice, undefined);
    assert.ok(!s.apply(vaal).ok);
    const corrupted = s.item;
    assert.ok(validateItem(belt,{ ...corrupted,corruption:{
      ...corrupted.corruption!, enchantments:both.slice(0,1),
    } }));
    if (!both.every(m => corruptionDefinition(m.id)?.upgrade)) continue;
    for (let i = 0; i < 2; i++) {
      assert.ok(s.apply(orb).ok);
      assert.equal(s.item.modifiers.length,1-i);
      assert.equal(s.item.corruption!.enchantments.filter(m=>m.sourceId!==vaal).length,i+1);
      assert.equal(validateItem(belt, s.item),null);
    }
    assert.equal(s.item.corruption?.sacrificedInsanity?.id,'EssenceCorruptForTwoEnchantments1');
    assert.equal(s.apply(orb).ok,false);
    const final = s.item;
    s.undo(); s.undo();
    assert.deepEqual(s.item,corrupted);
    s.redo(); s.redo();
    assert.deepEqual(s.item,final);
    complete++;
  }
  assert.ok(complete>1);
});
