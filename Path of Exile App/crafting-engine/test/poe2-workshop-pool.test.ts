import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  affixCapacity, createEngine, createItem, eligibleMods, parseCatalog, rollModifier, SeededRng,
  validateItem, withWorkshopTargets, type Engine, type Item,
} from '../poe2/engine.ts';
import { inspectPool } from '../poe2/pool-inspection.ts';
import { CraftSession, startWorkshop } from '../poe2/session.ts';
import { previewWorkshop, reforge, workshopBranches } from '../poe2/workshop.ts';
import { targetOmenNames } from '../poe2/targets.ts';

const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const catalog = withWorkshopTargets(parseCatalog(read('renderer/public/poe2/items/items.json')),
  read('renderer/public/poe2/crafting/targets.json'));
const engine = (key: string) => createEngine(catalog,
  catalog.bases.find(b => b.name === key) ?? catalog.bases.find(b => b.itemClass === key && b.modPool.length > 0)
  ?? catalog.bases.find(b => b.itemClass === key)!);
const contains = (rows: readonly {id: string}[], id: string) => rows.some(row => row.id === id);

function withRows(e: Engine, options: readonly string[]) {
  const rng = new SeededRng(55);
  return { ...createItem(e.base, 85, 'rare'),
    modifiers: options.map(id => rollModifier(e.byId.get(id)!, rng)) };
}

test('affix tiers count down from the highest level in each full base family', () => {
  const e = engine('Rawhide Belt');
  const { rows } = inspectPool(e, startWorkshop(e, 64, 42).item, 'transmutation', []);
  const tier = (id: string) => rows.find(row => row.mod.id === id)?.tier;
  assert.equal(tier('FireResist8'), 'T1');
  assert.equal(tier('Strength5'), 'T5');
  assert.equal(tier('BeltFlaskLifeRecoveryRate1'), 'T6');
  assert.equal(tier('IncreasedLife1'), 'T10');
  assert.equal(tier('IncreasedLife9'), 'T2');
  assert.equal(tier('IncreasedLife10'), 'T1');
});

test('a preview uses the staged rarity, keeps the live action independent and explains held conflicts', () => {
  const e = engine('Rawhide Belt');
  const s = startWorkshop(e, 64, 42);
  const point = s.checkpoint();
  const normal = inspectPool(e, s.item, 'transmutation', []);
  assert.equal(normal.rows.filter(row => !row.blocked).length, 111);
  assert.ok(normal.rows.find(row => row.mod.id === 'IncreasedLife10')?.blocked?.includes('65'));
  assert.deepEqual(point, s.checkpoint());
  assert.ok(s.apply('transmutation').ok);
  const held = s.item.modifiers[0]!;
  const allowed = inspectPool(e, s.item, 'regal', ['Omen of Sinistral Coronation']);
  assert.ok(allowed.rows.filter(row => !row.blocked).every(row => row.mod.affixType === 'prefix'));
  assert.ok(allowed.rows.find(row => row.mod.id === held.id)?.blocked);
  assert.ok(s.undo());
  assert.deepEqual(inspectPool(e, s.item, 'transmutation', []), normal);
  assert.ok(s.redo());
  assert.ok(inspectPool(e, s.item, 'regal', []).rows.some(row => !row.blocked && row.mod.affixType === 'suffix'));
});

test('all 142 sourced Alloy class pairs have a paid path and stay out of natural pools', () => {
  const rules: { id: string; effects: Record<string, { classes: string[] }> }[] =
    read('data-sources/poe2/items/alloy-targets.json').alloys;
  let checked = 0;
  for (const rule of rules) {
    const legal = new Set(Object.values(rule.effects).flatMap(row => row.classes));
    for (const [modId, target] of Object.entries(rule.effects)) {
      for (const cls of target.classes) {
        const e = engine(cls);
        assert.ok(!contains(e.mods, modId));
        const natural = eligibleMods(e, createItem(e.base, 85, 'rare'))[0]!.mod;
        const s = new CraftSession(e, withRows(e, [natural.id]), new SeededRng(++checked));
        const point = s.checkpoint();
        const view = inspectPool(e, s.item, rule.id, []);
        assert.deepEqual(view.rows.filter(row => !row.blocked).map(row => row.mod.id), [modId],
          [cls, modId, view.notice].join(' '));
        assert.ok(s.apply(rule.id).ok);
        assert.equal(validateItem(e, s.item), null);
        assert.equal(s.item.craftedId, modId);
        assert.equal(s.item.modifiers[0]?.sourceId, rule.id);
        assert.equal(s.spentById[rule.id], 1);
        const after = s.checkpoint();
        assert.ok(s.undo());
        assert.deepEqual(s.checkpoint(), point);
        assert.ok(s.redo());
        assert.deepEqual(s.checkpoint(), after);
      }
    }
    for (const cls of new Set(catalog.bases.map(b => b.itemClass))) {
      if (legal.has(cls)) continue;
      const e = engine(cls);
      if (!e.mods.length || !affixCapacity(e.base, 'rare')) {
        assert.ok(previewWorkshop(e, createItem(e.base, 85), rule.id).reason, cls);
        continue;
      }
      const mod = eligibleMods(e, createItem(e.base, 85, 'rare'))[0]?.mod;
      if (mod) assert.ok(previewWorkshop(e, withRows(e, [mod.id]), rule.id).reason, cls);
    }
  }
  assert.equal(checked, 142);
});

test('replacement previews expose exactly the compatible result for each removal without predicting the RNG', () => {
  for (const [base, key] of [['Broadsword', 'Perfect Essence of Haste'],
    ['Rusted Cuirass', 'Essence of Hysteria'], ['Iron Ring', 'Runic Alloy'],
    ['Rawhide Belt', 'chaos']] as const) {
    const e = engine(base);
    const s = startWorkshop(e, 85, 42, 'rare');
    const before = s.item;
    const checkpoint = s.checkpoint();
    const paths = workshopBranches(e, before, key);
    assert.ok(paths.length > 1);
    for (const [index, path] of paths.entries()) {
      const preview = inspectPool(e, before, key, [], index);
      const active = preview.rows.filter(r => !r.blocked);
      assert.deepEqual(active.map(r => r.mod.id).sort(), path.mods.map(m => m.id).sort());
      assert.ok(active.length);
    }
    assert.deepEqual(s.checkpoint(), checkpoint);
    assert.ok(s.apply(key).ok);
    const loss = before.modifiers.find(r => !s.item.modifiers.includes(r))!;
    const gain = s.item.modifiers.find(r => !before.modifiers.includes(r))!;
    assert.ok(paths.some(p => p.removed === loss && contains(p.mods, gain.id)), key);
  }
});

test('Flux blocked by a duplicated resistance or a target tier above item level cannot mutate the item', () => {
  const e = engine('Iron Ring');
  for (const [input, key] of [[withRows(e, ['FireResist4','ColdResist2']), 'Chilling Flux'],
    [{ ...withRows(e, ['FireResist1']), itemLevel: 1 }, 'Void Flux']] as const) {
    const s = new CraftSession(e, input, new SeededRng(10));
    const checkpoint = s.checkpoint();
    assert.ok(!s.apply(key).ok);
    assert.deepEqual(s.checkpoint(), checkpoint);
  }
  const accepted = withRows(e, ['FireResist1','LightningResist2']);
  const rows = workshopBranches(e, accepted, 'Chilling Flux');
  assert.deepEqual(rows.map(row => row.mods[0]!.id), ['ColdResist1','ColdResist2']);
});

test('inspect every legal mark before committing, then show only the selected bench pool', () => {
  for (const [base, key] of [['Rawhide Belt', 'Scarlet Hide'], ['Staff','Bloodvial of Komaki'],
    ['Wand', 'Bloodvial of Komaki'], ['Wand', 'Crimson Iron']] as const) {
    const e = engine(base);
    const s = startWorkshop(e, 85, 42, 'rare');
    const options = workshopBranches(e, s.item, key);
    assert.ok(options.length && options.every(p => p.manual && p.mods.length), base + ' / ' + key);
    const { removed, mods } = options.at(-1)!;
    assert.ok(s.apply(key, removed!.id).ok);
    const fixed = inspectPool(e, s.item, key, []);
    assert.equal(fixed.branches.length, 1);
    assert.deepEqual(fixed.branches[0]!.mods, mods);
    if (key.includes('Bloodvial')) assert.ok(fixed.rows.filter(r => !r.blocked).every(r => r.source === 'Bloodforged'));
    assert.ok(s.apply(reforge).ok);
    assert.ok(contains(mods, s.item.fracturedId!));
  }
});

test('Vaal views split the enchantment group and all 14 possible one-to-three losses on four modifiers', () => {
  const e = engine('Rawhide Belt');
  const s = startWorkshop(e, 85, 42, 'rare');
  const point = s.checkpoint();
  const view = inspectPool(e, s.item, 'Vaal Orb', []);
  assert.equal(view.branches.length, 15);
  const enchanted = view.rows.filter(row => !row.blocked);
  assert.ok(enchanted.length > 0 && enchanted.every(r => r.source === 'Corruption' && !e.byId.has(r.mod.id)));
  const held = s.item.modifiers[0]!;
  const protectedItem: Item = { ...s.item, fracturedId: held.id };
  const branches = workshopBranches(e, protectedItem, 'Vaal Orb').filter(b => b.staged);
  assert.equal(branches.length, 7);
  assert.ok(branches.every(b => b.staged!.modifiers.includes(held)));
  assert.deepEqual(point, s.checkpoint());
});

test('Waystone Omen preview and execution use the same first draw after all losses', () => {
  const e = engine('Waystone (Tier 1)');
  for (const name of targetOmenNames) {
    const s = startWorkshop(e, 85, 42, 'rare');
    s.toggleOmen(name);
    const preview = inspectPool(e, s.item, 'chaos', s.activeOmens);
    assert.equal(preview.branches[0]?.staged?.modifiers.length, 0);
    assert.ok(s.apply('chaos').ok);
    assert.ok(contains(preview.branches[0]!.mods, s.item.modifiers[0]!.id));
    assert.equal(s.item.modifiers.length, 4);
    assert.equal(s.activeOmens.length, 0);
  }
});
