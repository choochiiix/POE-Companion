import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  createEngine, createItem, parseCatalog, SeededRng, validateItem, type Item, type Rng,
} from '../poe2/engine.ts';
import { adorned, cultivate, vaalCultivationOrb } from '../poe2/cultivation.ts';
import { createUniqueInput } from '../poe2/runeforge.ts';
import { CraftSession } from '../poe2/session.ts';
import { parseRecipe, prepareRecipe, recipeFromSession } from '../poe2/recipe.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json','utf8')));
const engine = createEngine(catalog, catalog.bases.find(b => b.id === adorned.baseId)!);
const item = createUniqueInput(engine, adorned.uniqueId, 85, new SeededRng(42));
const raw = JSON.parse(readFileSync('data-sources/poe2/items/raw/mods.json','utf8'));

test('The Adorned joins one current original and all ten mutations to raw unique rows, outside natural pools', () => {
  assert.equal(item.special!.corrupted, true);
  assert.equal(adorned.pool.length,10);
  assert.equal(new Set(adorned.pool.map(m => m.id)).size,10);
  for (const row of [adorned.original, ...adorned.pool]) {
    assert.equal(raw[row.id].generation_type,'unique');
    assert.deepEqual(raw[row.id].stats,[{id:row.stat,min:row.min,max:row.max}]);
    assert.ok(!catalog.mods.some(m => m.id === row.id));
    assert.ok(!engine.byId.has(row.id));
  }
  for (const [i, m] of adorned.pool.entries()) {
    for (const edge of [0,1 - Number.EPSILON]) {
      const stream = [(i + 0.5) / 10, edge];
      const rng: Rng = { next: () => stream.shift()!, clone: () => new SeededRng(5) };
      const changed = cultivate(engine, item, rng);
      assert.ok(changed.ok);
      const result = changed.item;
      const value = edge ? m.max : m.min;
      assert.deepEqual(result.cultivation!.added, { id:m.id, value });
      assert.equal(result.special!.uniqueModifiers!.length,1);
      assert.ok(!result.special!.uniqueModifiers![0]!.includes('+-'));
      assert.equal(validateItem(engine,result),null);
      assert.ok(validateItem(engine,{ ...result, cultivation: { ...result.cultivation!,
        added: { id:m.id, value:m.max+1 },
      } }));
    }
  }
});

test('paid cultivation preserves the source item, consumes one Orb and forbids a stale second replacement', () => {
  const observed = new Set<string>();
  for (let seed = 0; seed < 500 && observed.size < 10; seed++) {
    const session = new CraftSession(engine,item,new SeededRng(seed));
    const initial = session.checkpoint();
    assert.ok(session.apply(vaalCultivationOrb).ok);
    const end = session.checkpoint();
    assert.equal(session.spentById[vaalCultivationOrb],1);
    assert.equal(session.item.cultivation?.removed.id,adorned.original.id);
    assert.equal(session.item.special!.corrupted,true);
    assert.equal(item.cultivation,undefined);
    assert.ok(!session.apply(vaalCultivationOrb).ok);
    assert.deepEqual(session.checkpoint(),end);
    assert.ok(session.undo());
    assert.deepEqual(session.checkpoint(),initial);
    assert.ok(session.redo());
    assert.deepEqual(session.checkpoint(),end);
    const recipe = recipeFromSession({engine, session, initialRarity:'unique', reference:item, seed},
      { name:'Corrupted Jewel', anyTier:false, anyTarget:false, targets:[] });
    const replay = prepareRecipe(catalog,parseRecipe(JSON.stringify(recipe)))();
    assert.equal(replay.stop,undefined);
    assert.deepEqual(replay.session.checkpoint(),end);
    observed.add(session.item.cultivation!.added.id);
    const forged: Item = { ...session.item, special: { ...session.item.special, uniqueModifiers: ['+80 to Energy Shield'] } };
    assert.ok(validateItem(engine,forged));
    assert.ok(validateItem(engine,{ ...createItem(engine.base,85), cultivation:session.item.cultivation! }));
  }
  assert.deepEqual(observed, new Set(adorned.pool.map(row=>row.id)));
});

test('cultivation refuses uncorrupted, unrelated and ordinary targets without drawing a result', () => {
  const rng = { next: () => assert.fail('unexpected roll'), clone: () => new SeededRng(1) };
  const other = engine.uniques!.find(u => u.baseId === engine.base.id && u.id !== adorned.uniqueId)!;
  for (const input of [ { ...item, special:{...item.special, corrupted:false} },
    createItem(engine.base,85,'rare'), createUniqueInput(engine,other.id,85,new SeededRng(1)) ])
    assert.ok(!cultivate(engine,input,rng).ok);
});
