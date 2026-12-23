import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEngine, eligibleMods, modifierGroups, modifierLevel, parseCatalog,
  previewSocket, validateItem, type Item } from '../poe2/engine.ts';
import { validateDesign } from '../poe2/manual-item.ts';
import { startWorkshop } from '../poe2/session.ts';
import { inspectPool } from '../poe2/pool-inspection.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
for (const [baseName, suffix, tag, count] of [
  ['Rough Greaves', 'Time', 'chronomancy', 17],
  ['Rusted Cuirass', 'Soul', 'soul', 11],
  ['Rusted Greathelm', 'Berserker', 'berserking', 30],
  ['Stocky Mitts', 'Marksman', 'marksman', 28],
  ['Stocky Mitts', 'Decay', 'decay', 23],
  ['Basket Trap', 'Destruction', 'destruction', 7],
] as const) {
  test(suffix + ' rolls are gated by the exact bound Rune, item level and conflicts', () => {
    const base = catalog.bases.find(b => b.name === baseName)!;
    const engine = createEngine(catalog, base);
    const id = 'Metadata/Items/SoulCores/RuneWarping' + suffix + 'Influence';
    const influenced = (item: Item) => eligibleMods(engine, { ...item, rarity: 'rare' })
      .filter(m => m.mod.sourceRecord.influenceTag === tag);
    const clean = startWorkshop(engine, 85, 1);
    assert.equal(clean.apply('artificer').ok, true);
    assert.equal(influenced(clean.item).length, 0);
    assert.ok(!engine.mods.some(m => m.sourceRecord.influenceTag));
    clean.socket(id, 0);
    assert.equal(clean.spentById[id], 1);
    const pool = influenced(clean.item);
    assert.equal(pool.length, count);
    const tier = pool.find(m => modifierLevel(engine, m.mod) > 1)!.mod;
    const below = { ...clean.item, itemLevel: modifierLevel(engine, tier) - 1 };
    assert.ok(!influenced(below).some(m => m.mod.id === tier.id));
    assert.ok(influenced({ ...below, itemLevel: below.itemLevel + 1 }).some(m => m.mod.id === tier.id));
    const view = inspectPool(engine, clean.item, 'alchemy', []);
    assert.ok(view.rows.some(m => m.mod.id === tier.id && !m.blocked && m.source.includes('Warping Rune')));
    assert.equal(clean.undo(), true);
    assert.equal(influenced(clean.item).length, 0);
    assert.equal(clean.redo(), true);
    assert.equal(influenced(clean.item).length, count);
    assert.equal(previewSocket(engine, clean.item, 'Metadata/Items/SoulCores/RuneAccuracy', 0).ok, false);
    for (let seed = 1; seed <= 100; seed++) {
      const run = startWorkshop(engine, 85, seed);
      assert.ok(run.apply('artificer').ok);
      run.socket(id, 0);
      assert.ok(run.apply('alchemy').ok);
      const row = run.item.modifiers.find(m => engine.byId.get(m.id)?.sourceRecord.influenceTag === tag);
      if (!row) continue;
      assert.equal(validateItem(engine, run.item), null);
      const groups = modifierGroups(engine, engine.byId.get(row.id)!);
      assert.ok(!eligibleMods(engine, run.item).some(m => modifierGroups(engine, m.mod).some(g => groups.includes(g))));
      assert.match(validateItem(engine, { ...run.item, sockets: [null] }) ?? '', /cannot roll/);
      if (base.allowedSlots.length) {
        const copy = validateDesign(engine, { baseId: base.id, rarity: 'rare', itemLevel: 85,
          implicitRolls: [...run.item.implicitRolls ?? []], modifiers: [...run.item.modifiers],
          sockets: [{ id, socketBound: true }], quality: 0, qualityType: '' });
        assert.deepEqual(copy.modifiers, run.item.modifiers);
      }
      const outcome = run.item;
      assert.ok(run.undo());
      assert.ok(run.apply('alchemy').ok);
      assert.deepEqual(run.item, outcome);
      return;
    }
    assert.fail('The influence did not reach a paid Alchemy result.');
  });
}
