import { strict as assert } from 'node:assert';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createEngine, createItem, parseCatalog, SeededRng, validateItem, type Item } from '../poe2/engine.ts';
import { handoffReason } from '../poe2/manual-item.ts';
import { meets } from '../poe2/objective.ts';
import { parseRecipe, prepareRecipe, recipeFromSession } from '../poe2/recipe.ts';
import { startWorkshop } from '../poe2/session.ts';
import { finishSiphon, useSiphoner, vaalSiphoner } from '../poe2/siphoner.ts';
import { previewWorkshop } from '../poe2/workshop.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json','utf8')));
const engineFor = (name: string) => createEngine(catalog,catalog.bases.find(b => b.name === name)!);
const ring = engineFor('Iron Ring');
const corrupted: Item = {
  ...createItem(ring.base, 85, 'rare'), special: { corrupted: true },
  modifiers: [
    { id: 'IncreasedLife8', values: { base_maximum_life: 139 } },
    { id: 'IncreasedMana1', values: { base_maximum_mana: 12 } },
  ],
};

test('Siphoner reserves a paid kill step, then rolls exactly one tier and improves the other numbers', () => {
  assert.equal(validateItem(ring, corrupted), null);
  const stream = new SeededRng(7);
  const preview = previewWorkshop(ring, corrupted, vaalSiphoner);
  assert.equal(preview.reason, null);
  assert.deepEqual(preview.costs, [vaalSiphoner]);
  assert.match(preview.assumption!, /Kill count.*unknown/);
  const attached = useSiphoner(ring, corrupted, stream);
  assert.ok(attached.ok);
  assert.deepEqual(attached.item.modifiers, corrupted.modifiers);
  assert.equal(attached.item.siphon?.stage,'incubating');
  assert.equal(stream.next(), new SeededRng(7).next());
  assert.ok(previewWorkshop(ring, attached.item, vaalSiphoner).reason);
  assert.deepEqual(previewWorkshop(ring, attached.item, finishSiphon).costs, []);
  const target = [[{ statId: 'base_maximum_life', minimum: 152 }]];
  assert.ok(!meets(ring, attached.item, target));
  const lowest = useSiphoner(ring, attached.item, {
    next: () => 1 - Number.EPSILON, clone: () => new SeededRng(0) }, true);
  assert.ok(lowest.ok);
  assert.deepEqual(lowest.item.modifiers[1], corrupted.modifiers[1]);
  assert.equal(lowest.item.siphon!.result!.effective[0]!.values.base_maximum_life, 152);
  assert.equal(lowest.item.modifiers[0]!.values.base_maximum_life, 139);
  assert.ok(meets(ring, lowest.item, target));
  const downgrade = useSiphoner(ring, attached.item, {
    next: () => 0, clone: () => new SeededRng(0) }, true);
  assert.ok(downgrade.ok);
  assert.equal(downgrade.item.modifiers[0]!.id, 'IncreasedLife7');
  assert.deepEqual(downgrade.item.modifiers[0]!.values, { base_maximum_life: 100 });
  assert.equal(downgrade.item.siphon!.result!.effective[1]!.values.base_maximum_mana, 12);
  assert.match(handoffReason(downgrade.item)!, /Siphoned/);
  assert.ok(!useSiphoner(ring, downgrade.item, stream, true).ok);
});

test('Siphoner rejects forged progress, tier jumps, excessive magnitudes, illegal inputs and stale completions', () => {
  const live = startWorkshop(ring, 85, 0, 'rare');
  assert.ok(!live.apply(vaalSiphoner).ok);
  assert.ok(!live.apply(finishSiphon).ok);
  const belt = startWorkshop(engineFor('Rawhide Belt'), 85, 1, 'rare');
  assert.ok(belt.apply('Vaal Orb').ok);
  assert.ok(!belt.apply(vaalSiphoner).ok);
  for (const patch of [{ fracturedId: 'IncreasedLife8' }, { quality: 10, qualityType: 'Flesh Catalyst' },
    { special: { mirrored: true, corrupted: true } }])
    assert.ok(!useSiphoner(ring, { ...corrupted, ...patch }, new SeededRng(42)).ok);
  assert.ok(live.apply('Vaal Orb').ok);
  assert.ok(live.apply(vaalSiphoner).ok);
  const initial = live.checkpoint();
  for (const key of ['Vaal Siphoner', 'Exalted Orb', "Architect's Orb", 'Core Destabiliser'])
    assert.ok(!live.apply(key).ok);
  assert.deepEqual(live.checkpoint(), initial);
  assert.ok(live.apply(finishSiphon).ok);
  const result = live.item.siphon!.result!;
  const state = live.item.siphon!;
  for (const changes of [{ sourceId: 'fake' }, { count: 420 }, { stage: 'complete', result: undefined },
    { result: { ...result, original: corrupted.modifiers[0] } },
    { result: { ...result, effective: result.effective.map(row => ({ ...row, values: { extra: 8888 } })) } },
    { result: { ...result, effective: result.effective.map(row => ({ ...row,
      values: Object.fromEntries(Object.keys(row.values).map(key => [key, 888888])) })) } }])
    assert.match(validateItem(ring, { ...live.item, siphon: { ...state, ...changes } } as Item)!, /Siphoner/);
  const end = live.checkpoint();
  assert.ok(!live.apply(finishSiphon).ok);
  assert.deepEqual(live.checkpoint(), end);
});

test('repeated Siphoners replay, preserve the RNG and pay only on attachment on both jewellery classes', () => {
  for (const e of [ring, engineFor('Amber Amulet')]) {
    const session = startWorkshop(e, 85, 42, 'rare');
    assert.ok(session.apply('Vaal Orb').ok);
    const exportRun = () => {
      const recipe = recipeFromSession({ engine:e, session, seed:42, initialRarity:'rare' },
        { name:'Siphoning', anyTier:false, anyTarget:false, targets:[] });
      return prepareRecipe(catalog, parseRecipe(JSON.stringify(recipe)))();
    };
    for (let attempt = 1; attempt <= 3; attempt++) {
      const before = session.checkpoint();
      assert.ok(session.apply(vaalSiphoner).ok);
      assert.equal(exportRun().stop?.kind,'choice');
      assert.throws(() => recipeFromSession({
        engine:e, session, seed:42, initialRarity:'rare', reference:session.item,
      }, { name:'Free completion', anyTier:false, anyTarget:false, targets:[] }));
      assert.equal(session.spentById[vaalSiphoner], attempt);
      assert.ok(session.apply(finishSiphon).ok);
      assert.equal(session.spentById[vaalSiphoner], attempt);
      const after = session.checkpoint();
      assert.equal(exportRun().stop, undefined);
      assert.deepEqual(exportRun().session.checkpoint(), after);
      assert.ok(session.undo());
      const branch = session.fork();
      assert.ok(session.undo());
      assert.deepEqual(session.checkpoint(),before);
      assert.ok(branch.apply(finishSiphon).ok);
      assert.deepEqual(branch.checkpoint(),after);
      assert.ok(session.redo() && session.redo());
      assert.deepEqual(session.checkpoint(),after);
    }
  }
});
