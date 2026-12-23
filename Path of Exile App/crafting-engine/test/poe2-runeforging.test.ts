import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEngine, createItem, parseCatalog, SeededRng, validateItem, type Item } from '../poe2/engine.ts';
import { CraftSession, startWorkshop } from '../poe2/session.ts';
import { prepareRecipe, recipeFromSession } from '../poe2/recipe.ts';
import { availableRecipes, createUniqueInput, runeforgeRecipes } from '../poe2/runeforge.ts';
import { orbName } from '../poe2/workshop.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
const byId = new Map(catalog.bases.map(b => [b.id, b]));
const engine = (id: string) => createEngine(catalog, byId.get(id)!);
const settings = { name: 'Forge', targets: [], anyTier: false, anyTarget: false };
const data = JSON.parse(readFileSync('data-sources/poe2/items/runeforging-table.json', 'utf8'));

test('Every resolved Runeforging row spends the named inputs with exact quantities and changes the base or creates the unique', () => {
  const made = new Map<string, Item>();
  const seen = new Set<string>();
  const amounts = new Set<string>();
  const rows = new Set(data.records.map((r: { from: string; unique: string; to: string; costs: [string,number][] }) =>
    JSON.stringify([r.from, r.unique, r.to, r.costs])));
  for (const r of runeforgeRecipes) {
    assert.ok(!seen.has(r.id));
    seen.add(r.id);
    const e = engine(r.from || r.to);
    const rng = new SeededRng(77);
    const u = e.uniques?.find(x => x.id === r.uniqueId);
    const input = r.from && r.uniqueId ? made.get(r.from + r.uniqueId) ??
      createUniqueInput(e, r.uniqueId, 100, rng) : createItem(e.base, 100);
    const session = new CraftSession(e, input, rng);
    const first = session.item;
    const costs = Object.fromEntries(r.costs);
    const material = r.costs.at(-1)![0];
    const name = r.from ? byId.get(r.to)!.name : u!.name;
    assert.ok(rows.has(JSON.stringify([r.from ? e.base.name : undefined, r.from ? u?.name : undefined,
      name, r.costs.map(([id,n]) => [orbName(id), n])])), r.id);
    assert.ok(!session.apply(material, 'forged-input').ok);
    assert.equal(session.step, 0);
    assert.deepEqual(session.spentById, {});
    const result = session.apply(material, r.id);
    assert.ok(result.ok, r.id + ' ' + (result.ok ? '' : result.reason));
    const output = result.secondary?.[0] ?? result.item;
    assert.equal(output.base.id, r.to);
    assert.equal(output.special?.uniqueId ?? '', r.uniqueId);
    if (r.from) {
      assert.notEqual(output.base.id, first.base.id);
      assert.equal(session.engine.base.id, output.base.id);
      assert.deepEqual(output.special?.uniqueModifiers, first.special?.uniqueModifiers);
    } else {
      assert.deepEqual(session.item, first);
      assert.ok(result.secondary?.length === 1 && output.special?.uniqueModifiers?.length);
    }
    assert.equal(validateItem(engine(output.base.id), output), null);
    assert.deepEqual(session.spentById, costs);
    for (const [id] of r.costs) amounts.add(id);
    assert.ok(session.undo());
    assert.equal(session.engine.base.id, first.base.id);
    assert.deepEqual(session.spentById, {});
    assert.ok(session.redo());
    assert.deepEqual(session.spentById, costs);
    assert.deepEqual(session.fork().item, session.item);
    made.set(r.to + r.uniqueId, output);
  }
  assert.equal(amounts.size, 11);
  assert.equal(seen.size, data.records.length - 6 - 2);
  assert.equal(runeforgeRecipes.filter(row => row.uniqueId &&
    catalog.bases.some(b => b.id === row.from && b.itemClass === 'Focus')).length, 8);
});

test('Rare base conversion preserves raw rolls and branch identity through the next craft and recipe replay', () => {
  const e = createEngine(catalog, catalog.bases.find(b => b.name === 'Rusted Cuirass')!);
  const s = startWorkshop(e, 85, 77, 'rare');
  const r = runeforgeRecipes.find(row => !row.uniqueId && row.from === e.base.id)!;
  const before = s.item;
  assert.deepEqual(availableRecipes(s.item, r.costs[0]![0]), [r]);
  assert.equal(s.apply("Armourer's Scrap").ok, true);
  assert.equal(s.apply('artificer').ok, true);
  assert.ok(s.apply(r.costs[0]![0], r.id).ok);
  assert.equal(s.item.base.name, 'Runeforged Rusted Cuirass');
  assert.equal(s.item.quality, 1);
  assert.equal(s.item.sockets.length, 1);
  assert.deepEqual(s.item.modifiers, before.modifiers);
  assert.equal(s.apply(r.costs[0]![0], r.id).ok, false);
  assert.ok(s.apply('exalted').ok);
  const recipe = recipeFromSession({ session: s, engine: s.engine, seed: 77, initialRarity: 'rare' }, settings);
  const replay = prepareRecipe(catalog, recipe)();
  assert.equal(replay.stop, undefined);
  assert.deepEqual(replay.session.item, s.item);
  assert.deepEqual(replay.session.spentById, recipe.summarySpend);
  assert.equal(s.fork(1).engine.base.id, e.base.id);
});

test('Unique copies use their own base and pinned text, never an arbitrary caller payload', () => {
  const u = catalog.uniques!.find(x => x.name === 'Quill Rain')!;
  const e = engine(u.baseId);
  const input = createUniqueInput(e, u.id, 100, new SeededRng(99));
  assert.ok(validateItem(e, { ...input, special: { ...input.special, uniqueModifiers: ['+100000 Life'] } }));
  const r = runeforgeRecipes.find(x => x.from === e.base.id && x.uniqueId === u.id)!;
  const s = new CraftSession(e, input, new SeededRng(44));
  assert.ok(!s.apply('exalted').ok);
  assert.ok(s.apply(r.costs[0]![0], r.id).ok);
  assert.ok(validateItem(s.engine, { ...s.item, special: { ...s.item.special, uniqueRecipe: 'spoof' } }));
  const recipe = recipeFromSession({ session: s, engine: e, seed: 44, initialRarity: 'unique', reference: input }, settings);
  assert.deepEqual(prepareRecipe(catalog, recipe)().session.item, s.item);
  assert.deepEqual(recipe.summarySpend, s.spentById);
});
