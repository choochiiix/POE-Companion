import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { affixCount, affixLimit, createEngine, createItem, eligibleMods, parseCatalog, previewSocket,
  rollModifier, SeededRng, validRoll, validateItem, withWorkshopTargets } from '../poe2/engine.ts';
import { CraftSession, startWorkshop } from '../poe2/session.ts';
import { extraCraftRune, extraSuffixRune, isCrafted } from '../poe2/limits.ts';
import { createUniqueInput } from '../poe2/runeforge.ts';
import { prepareRecipe, recipeFromSession } from '../poe2/recipe.ts';
import { simulateRecipe } from '../poe2/recipe-simulation.ts';
import { destabiliser, soulCores } from '../poe2/cores.ts';

const read = (name: string) => JSON.parse(readFileSync('renderer/public/poe2/' + name, 'utf8'));
const catalog = withWorkshopTargets(parseCatalog(read('items/items.json')), read('crafting/targets.json'));
const engine = (name: string) => createEngine(catalog, catalog.bases.find(b => b.name === name)!);
const settings = { name: 'Special results', targets: [], anyTarget: false, anyTier: false };

test('All six repeated Waystone dummy links accept exact rolls without accepting omitted or forged values', () => {
  const e = engine('Waystone (Tier 1)');
  const s = startWorkshop(e, 85, 42);
  assert.ok(s.apply('alchemy').ok);
  assert.equal(s.item.modifiers.length, 4);
  const repeated = catalog.mods.filter(m => new Set(m.stats.map(s => s.id)).size !== m.stats.length);
  assert.equal(repeated.length, 6);
  for (const m of repeated) {
    const row = rollModifier(m, new SeededRng(9));
    assert.ok(validRoll(m, row));
    assert.equal(row.values.dummy_stat_display_nothing, 0);
    for (const values of [{...row.values, extra: 0}, {...row.values, dummy_stat_display_nothing: 1}, {}])
      assert.equal(validRoll(m, { ...row, values }), false);
  }
});

test('Serle adds exactly one suffix and reserves that slot through the Well and history', () => {
  const e = engine('Rusted Cuirass');
  const s = startWorkshop(e, 85, 0, 'rare');
  assert.ok(s.apply('artificer').ok);
  s.socket(extraSuffixRune, 0);
  assert.equal(affixLimit(s.item, 'prefix'), 3);
  assert.equal(affixLimit(s.item, 'suffix'), 4);
  for (let i=0; i<2; i++) assert.ok(s.apply('exalted').ok);
  assert.ok(eligibleMods(e, s.item).every(r => r.mod.affixType === 'suffix'));
  const branch = s.fork();
  assert.ok(branch.apply('Preserved Rib').ok);
  assert.equal(branch.item.pending!.lockedSide, 'suffix');
  assert.equal(branch.item.modifiers.length, 6);
  assert.ok(branch.apply('well:reveal').ok);
  assert.ok(branch.apply('well:choose', branch.item.pending!.options[1]!.id).ok);
  assert.equal(branch.item.modifiers.length, 7);
  assert.ok(s.apply('exalted').ok);
  assert.equal(affixCount(e, s.item, 'suffix'), 4);
  assert.equal(s.item.modifiers.length, 7);
  assert.ok(!s.apply('exalted').ok);
  assert.ok(validateItem(e, { ...s.item, sockets: [null] }));
  assert.throws(() => s.socket('Metadata/Items/SoulCores/RuneCold', 0), /socket-bound/);
  assert.ok(s.undo() && s.redo());
  assert.equal(s.item.modifiers.length, 7);
});

test('Astrid permits a second craft, retains exact origins on replacement and reconciles the surviving roll', () => {
  const e = engine('Broadsword');
  const s = startWorkshop(e, 85, 0, 'rare');
  assert.ok(s.apply('artificer').ok);
  s.socket(extraCraftRune, 0);
  assert.ok(s.apply('Perfect Essence of Haste').ok);
  s.toggleOmen('Omen of Sinistral Crystallisation');
  assert.ok(s.apply('Celestial Alloy').ok);
  const ids = s.item.modifiers.filter(isCrafted).map(x => x.id);
  assert.deepEqual(ids, ['EssenceOnslaughtonKill1', 'AlloyAccuracyCritChanceHybrid1']);
  assert.ok(validateItem(e, { ...s.item, sockets: [null] }));
  assert.ok(!s.apply('Perfect Essence of Battle').ok);
  s.socket('Metadata/Items/SoulCores/RuneCold', 0);
  assert.deepEqual(s.item.retainedCrafts, ids);
  assert.equal(validateItem(e, s.item), null);
  assert.ok(!s.apply('Celestial Alloy').ok);
  assert.ok(s.apply('annulment').ok);
  assert.equal(s.item.retainedCrafts, undefined);
  assert.equal(s.item.modifiers.filter(isCrafted).length, 1);
  assert.equal(s.item.craftedId, s.item.modifiers.find(isCrafted)!.id);
  const recipe = recipeFromSession({ session:s, seed:0, engine:e, initialRarity:'rare' }, settings);
  assert.deepEqual(prepareRecipe(catalog, recipe)().session.item, s.item);
});

test('Aldur consumes an authenticated unique, returns its Rune and preserves the source on undo', () => {
  const e = engine('Rusted Cuirass');
  const id = e.uniques!.find(u => u.name === 'Bramblejack')!.id;
  const initial = createUniqueInput(e, id, 85, new SeededRng(90));
  const s = new CraftSession(e, initial, new SeededRng(73));
  assert.ok(s.apply('artificer').ok);
  const key = 'Metadata/Items/SoulCores/RuneWarpingOlrothsLegacy';
  assert.ok(!previewSocket(e, { ...s.item, special: { ...s.item.special, corrupted: true } }, key, 0).ok);
  s.socket(key, 0);
  assert.ok(s.item.special!.destroyed);
  assert.equal(s.history.at(-1)!.secondaryAugments![0]!.id, 'Metadata/Items/SoulCores/RuneOlrothsLegacyBramblejack');
  assert.equal(s.spentById[key], 1);
  const recipe = recipeFromSession({ session:s, seed:73, engine:e, initialRarity:'unique', reference:initial }, settings);
  const replay = prepareRecipe(catalog, recipe)();
  assert.equal(replay.stop, undefined);
  assert.deepEqual(replay.session.history, s.history);
  assert.ok(s.undo());
  assert.equal(s.item.special?.destroyed, undefined);
  assert.ok(s.redo());
});

test('Core Destabiliser uses only tiered unsocketed inputs, tracks all four paid branches and never changes equipment', () => {
  const e = engine('Rawhide Belt');
  const raw = JSON.parse(readFileSync('data-sources/poe2/items/raw/base_items.json','utf8'));
  const profiles = new Set<string>();
  const source = soulCores.find(r => r.coreTier === 2)!;
  for (const r of soulCores) {
    const s = startWorkshop(e, 85, 634);
    const result = s.apply(destabiliser, r.id);
    assert.equal(result.ok, !!r.coreTier);
    assert.ok(raw[r.id].tags.includes(r.coreTier ? 'soul_core_tier' + r.coreTier : 'soul_core_vaal'));
    assert.equal(s.step, Number(!!r.coreTier));
  }
  for (let seed=0; seed<80; seed++) {
    const s = startWorkshop(e, 85, seed);
    const first = s.item;
    const result = s.apply(destabiliser, source.id);
    assert.ok(result.ok);
    assert.deepEqual(s.item, first);
    assert.deepEqual(s.spentById, { [source.id]: 1, [destabiliser]: 1 });
    const outputs = result.secondaryAugments!;
    if (!outputs.length) {
      assert.equal(result.outcome,'failure');
      profiles.add('destroyed');
      const recipe = recipeFromSession({session:s, engine:e, seed, initialRarity:'normal'}, settings);
      const batch = simulateRecipe(catalog, recipe, 1);
      assert.equal(batch.failed, 1);
      assert.equal(batch.successes, 0);
      assert.equal(batch.meanSpend[destabiliser], 1);
    } else if (outputs.length === 2) {
      profiles.add('doubled');
      assert.ok(outputs.every(o => o.id === source.id));
    } else {
      const output = soulCores.find(r => r.id === outputs[0]!.id)!;
      assert.notEqual(output.id, source.id);
      if (output.coreTier === 0) profiles.add('thesis');
      else { profiles.add('same-tier'); assert.equal(output.coreTier, source.coreTier); }
    }
    assert.ok(s.undo());
    assert.deepEqual(s.spentById, {});
    assert.deepEqual(s.apply(destabiliser, source.id), result);
  }
  assert.equal(profiles.size, 4);
  const s = new CraftSession(e, createItem(e.base, 85), new SeededRng(1));
  assert.ok(!s.apply(destabiliser, 'Metadata/Items/SoulCores/RuneCold').ok);
});

test("Hinekora's Lock blocks separate Soul Core rolls so its next-currency forecast stays stable", () => {
  const e = engine('Rawhide Belt');
  const s = startWorkshop(e, 85, 5);
  assert.ok(s.apply('alchemy').ok);
  assert.ok(s.apply("Hinekora's Lock").ok);
  const locked = s.item;
  const forecast = s.forecast('Exalted Orb');
  assert.ok(forecast.ok);
  const core = soulCores.find(r => r.coreTier === 2)!;
  const result = s.apply(destabiliser, core.id);
  assert.equal(result.ok, false);
  assert.match(result.reason ?? '', /forecasted currency operation/i);
  assert.deepEqual(s.item, locked);
  assert.deepEqual(s.spentById, {
    ["Metadata/Items/Currency/CurrencyUpgradeToRare"]: 1,
    ["Metadata/Items/Currency/CurrencyHinekorasLock"]: 1,
  });
  assert.equal(s.step, 2);
  assert.equal(s.history.length, 2);
  const forecastAgain = s.forecast('Exalted Orb');
  assert.deepEqual(forecastAgain, forecast);

  const applied = s.apply('Exalted Orb');
  assert.deepEqual(applied, forecast);
  const completed = s.item;
  const history = s.history;
  const spend = s.spentById;
  assert.ok(s.undo());
  assert.deepEqual(s.item, locked);
  assert.equal(s.canRedo, true);
  assert.ok(s.redo());
  assert.deepEqual(s.item, completed);
  assert.deepEqual(s.history, history);
  assert.deepEqual(s.spentById, spend);

  const recipe = recipeFromSession({ session: s, engine: e, seed: 5, initialRarity: 'normal' }, settings);
  assert.equal(recipe.version, 2);
  assert.deepEqual(recipe.steps.map(step => step.currency), [
    "Metadata/Items/Currency/CurrencyUpgradeToRare", "Metadata/Items/Currency/CurrencyHinekorasLock",
    "Metadata/Items/Currency/CurrencyAddModToRare",
  ]);
  const replay = prepareRecipe(catalog, recipe)();
  assert.equal(replay.stop, undefined);
  assert.deepEqual(replay.session.item, completed);
  assert.deepEqual(replay.session.history, history);
  assert.deepEqual(replay.session.spentById, spend);
});
