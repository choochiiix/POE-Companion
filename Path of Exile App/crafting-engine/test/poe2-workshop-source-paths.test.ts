import { grantNames, uniqueGrants } from '../poe2/grants.generated.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEngine, parseCatalog, validateItem } from '../poe2/engine.ts';
import { startWorkshop } from '../poe2/session.ts';
import { emotionCurrencies, findInstillRecipe } from '../poe2/distillation.ts';
import { parseRecipe, prepareRecipe, recipeFromSession } from '../poe2/recipe.ts';
import { actionIdentity, instill, previewWorkshop } from '../poe2/workshop.ts';
import { generatedChanceUniques } from '../poe2/special-pools.generated.ts';

const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const catalog = parseCatalog(read('renderer/public/poe2/items/items.json'));

test('all 959 ordered tree recipes consume exact IDs including repeated ingredients', () => {
  const e = createEngine(catalog, catalog.bases.find(b => b.itemClass === 'Amulet')!);
  const tree = read('data-sources/poe2/tree/source-1.0.0/data.json');
  const names = new Map(emotionCurrencies.map(c => [c.name.replaceAll(' ', ''), c.id]));
  const used = new Set<string>();
  const seen = new Set<string>();
  const belt = createEngine(catalog, catalog.bases.find(b => b.name === 'Rawhide Belt')!);
  const other = startWorkshop(belt, 85, 42);
  const nodes: { id: string; name: string; recipe?: string[]; isNotable?: boolean }[] =
    Object.values(tree.nodes);
  for (const node of nodes) {
    if (node.recipe?.length !== 3 || (!node.isNotable && node.id !== 'DeliriumAnoint_ZarokhsGift_')) continue;
    const selection = node.recipe.map(n => names.get(n)!) as [string, string, string];
    selection.forEach(id => used.add(id));
    const key = selection.join('/');
    assert.ok(!seen.has(key));
    seen.add(key);
    assert.equal(findInstillRecipe(selection)?.id, String(node.id));
    const session = startWorkshop(e, 85, 42);
    const before = session.checkpoint();
    assert.ok(session.apply(instill, selection).ok, node.name);
    const after = session.checkpoint();
    const installed = session.item.instilledNotable!;
    assert.equal(installed.id, String(node.id));
    assert.equal(installed.name, node.name);
    assert.deepEqual(installed.emotions, selection);
    assert.ok(validateItem(belt, { ...other.item, instilledNotable: installed }));
    assert.ok(validateItem(e, { ...session.item, instilledNotable: {
      ...installed, emotions: node.recipe as [string,string,string],
    } }));
    assert.deepEqual(session.history[0]!.costs, selection);
    assert.equal(Object.values(session.spentById).reduce((sum, n) => sum + n, 0), 3);
    for (const id of selection) assert.equal(session.spentById[id], selection.filter(token => token === id).length);
    assert.ok(!session.apply(instill, selection).ok);
    assert.deepEqual(session.checkpoint(), after);
    assert.ok(session.undo());
    assert.deepEqual(session.checkpoint(), before);
    assert.ok(session.redo());
    assert.deepEqual(session.checkpoint(), after);
  }
  assert.equal(seen.size, 959);
  assert.equal(used.size, 13);
});

test('every supported Chance base yields a validated named Unique, destruction and a paid protected failure', () => {
  const id = actionIdentity('Orb of Chance')!;
  const omen = actionIdentity('Omen of Chance')!;
  const audit = read('docs/POE2-WORKSHOP-CHANCE-AUDIT.json');
  const guide: { uniqueId: string; implementableExactPool: boolean }[] = audit.guideListedCandidates;
  const inventory: { uniqueId: string; baseId: string; baseReleaseState: string;
    currentModifierTextComplete: boolean; unresolvedBaseSiblings: string[]; acquisition: { type: string; url?: string } }[] =
    audit.pinnedUniqueInventoryByRecord;
  const expected = inventory.filter(u => u.acquisition.type === 'ordinary' && !u.unresolvedBaseSiblings.length && u.baseReleaseState === 'released' &&
    inventory.filter(other => other.baseId === u.baseId).every(other =>
      other.acquisition.type === 'restricted' ||
      (other.acquisition.type === 'ordinary' && other.currentModifierTextComplete)));
  assert.deepEqual(new Set(generatedChanceUniques.map(row => row.id)), new Set(expected.map(u => u.uniqueId)));
  for (const row of guide.filter(g => g.implementableExactPool))
    assert.ok(generatedChanceUniques.some(u => u.id === row.uniqueId));
  const pools = new Map(generatedChanceUniques.map(u => [u.baseId,
    generatedChanceUniques.filter(candidate => candidate.baseId === u.baseId)]));
  for (const [baseId, pool] of pools) {
    const e = createEngine(catalog, catalog.bases.find(b => b.id === baseId)!);
    for (const record of pool) {
      const template = e.uniques!.find(u => u.id === record.id)!;
      assert.deepEqual(template.modifiers, record.modifiers, record.name);
      assert.equal(record.itemClass, e.base.itemClass);
    }
    const observed = new Set<string>();
    for (let seed = 0; seed < 256 && observed.size < pool.length + 2; seed++) {
      const s = startWorkshop(e, 85, seed);
      const before = s.checkpoint();
      const result = s.apply(id);
      assert.ok(result.ok, baseId);
      assert.equal(validateItem(e, s.item), null);
      assert.equal(s.spentById[id], 1);
      const outcome = s.item.special!.chanceOutcome!;
      if (outcome === 'unique') {
        const record = pool.find(u => u.id === s.item.special?.uniqueId)!;
        const template = e.uniques!.find(u => u.id === record.id)!;
        observed.add(record.id);
        assert.equal(s.item.special?.uniqueId, record.id);
        assert.equal(s.item.sockets.length, template.sockets);
        assert.deepEqual(s.item.implicitRolls, before.item.implicitRolls);
      } else {
        observed.add(outcome);
        assert.equal(s.item.special?.destroyed, true);
        assert.ok(s.undo());
        assert.deepEqual(s.checkpoint(), before);
        s.toggleOmen(omen);
        assert.ok(s.apply(id).ok);
        assert.deepEqual(s.spentById, { [id]: 1, [omen]: 1 });
        assert.equal(s.item.special?.chanceOutcome, 'protected-failure');
        assert.ok(!s.item.special?.destroyed);
        observed.add('protected-failure');
      }
    }
    assert.deepEqual(observed, new Set([...pool.map(u => u.id), 'destroyed', 'protected-failure']), baseId);
  }
});

test('unique inputs keep current patch lines, alternate axes and source-only grants separate', () => {
  const lookup = (name: string) => catalog.uniques!.find(row => row.name === name)!;
  const equipment = read('renderer/public/poe2/items/items.json');
  for (const unique of equipment.uniques) {
    if (unique.variantId) assert.deepEqual(unique.explicit,
      unique.variants.find((v: { id: string }) => v.id === unique.variantId)?.explicit, unique.name);
  }
  assert.equal(lookup('Wulfsbane').modifiers.some(t => t.includes('Permanently')), false);
  assert.ok(lookup('Wulfsbane').modifiers.includes('Intimidate Enemies on Block for 8 seconds'));
  assert.equal(lookup('Morior Invictus').modifiers.filter(t => t.includes('per Socket filled')).length, 3);
  assert.equal(lookup('Sunsplinter').modifiers.filter(t => t.includes('Resistance')).length, 3);
  assert.equal(lookup('Sunsplinter').modifiers.filter(t => t.includes('Skills')).length, 3);
  assert.equal(lookup("Serle's Grit").sockets, 3);
  assert.ok(!lookup("Serle's Grit").modifiers.includes('Has 3 Sockets'));
  const grit = lookup("Serle's Grit");
  assert.deepEqual(uniqueGrants[grit.id]?.map(id => grantNames[id]), ['Runic Tempering']);
  assert.ok(!grit.referenceImplicits && !grit.modifiers.some(text => text.includes('Runic Tempering')));
  assert.ok(!lookup('The Brass Dome').referenceImplicits);
  for (const template of catalog.uniques!) for (const text of template.modifiers)
    assert.doesNotMatch(text, /^(?:Selected |Has Alt |Version: |Implicits: )|[{}]/, template.name);
});


test('Ancients covers all eight Focus outcomes on all ordinary bases without a failure branch', () => {
  const orb = actionIdentity('Orb of Chance')!;
  const omen = actionIdentity('Omen of the Ancients')!;
  const pool = generatedChanceUniques.filter(row => row.itemClass === 'Focus');
  const bases = catalog.bases.filter(b => b.itemClass === 'Focus' && !b.tags.includes('runeforged'));
  assert.equal(pool.length, 8);
  assert.equal(bases.length, 23);
  for (const base of bases) {
    const engine = createEngine(catalog, base);
    const ilvl = Math.max(base.dropLevel ?? 1, 75);
    const outcomes = new Set<string>();
    for (let seed = 0; seed < 160 && outcomes.size < 8; seed++) {
      const session = startWorkshop(engine, ilvl, seed);
      session.toggleOmen(omen);
      const original = session.checkpoint();
      const preview = previewWorkshop(engine, session.item, orb, session.activeOmens);
      assert.equal(preview.reason, null);
      assert.doesNotMatch(preview.risk!, /fail|destroy/i);
      assert.match(preview.assumption!, /uniformly/);
      assert.ok(session.apply(orb).ok);
      const result = session.item;
      const id = result.special!.uniqueId!;
      assert.equal(result.special?.ancientsBaseId, base.id);
      assert.equal(session.engine.base.id, pool.find(u => u.id === id)!.baseId);
      assert.equal(result.base.id, session.engine.base.id);
      assert.equal(result.itemLevel, ilvl);
      assert.equal(result.rarity, 'unique');
      assert.equal(validateItem(session.engine, result), null);
      assert.deepEqual(session.spentById, { [orb]: 1, [omen]: 1 });
      assert.deepEqual(session.activeOmens, []);
      outcomes.add(id);
      const recipe = recipeFromSession({ engine, session, seed, initialRarity: 'normal' },
        { name: 'Ancients', targets: [], anyTier: false, anyTarget: false });
      const replay = prepareRecipe(catalog, parseRecipe(JSON.stringify(recipe)))();
      assert.equal(replay.stop, undefined);
      assert.deepEqual(replay.session.checkpoint(), session.checkpoint());
      assert.ok(session.undo());
      assert.equal(session.engine.base.id, base.id);
      assert.deepEqual(session.checkpoint(), original);
      assert.ok(session.redo());
      assert.deepEqual(session.item, result);
      const fake = { ...result, special: { ...result.special, ancientsBaseId: 'fake' } };
      assert.match(validateItem(session.engine, fake)!, /Ancients/);
    }
    assert.deepEqual(outcomes, new Set(pool.map(row => row.id)), base.name);
  }
});

test('Ancients rejects unsupported pools, low levels, modified items and double protection', () => {
  const omen = 'Omen of the Ancients';
  const orb = 'Orb of Chance';
  for (const [name, level] of [['Rawhide Belt', 85], ['Twig Focus', 74], ['Runeforged Twig Focus', 85]] as const) {
    const engine = createEngine(catalog, catalog.bases.find(b => b.name === name)!);
    const session = startWorkshop(engine, level, 123);
    const snapshot = session.checkpoint();
    assert.throws(() => session.toggleOmen(omen));
    assert.ok(previewWorkshop(engine, session.item, orb, [omen]).reason);
    assert.deepEqual(session.checkpoint(), snapshot);
  }
  const engine = createEngine(catalog, catalog.bases.find(b => b.name === 'Plumed Focus')!);
  const session = startWorkshop(engine, 75, 231);
  assert.ok(previewWorkshop(engine, session.item, orb).reason);
  assert.equal(previewWorkshop(engine, session.item, orb, [omen, 'Omen of Chance']).code, 'incompatible-omen');
  assert.ok(session.apply("Artificer's Orb").ok);
  assert.throws(() => session.toggleOmen(omen), /Socket/);
});


test('tiered belt slots follow the current implicit cap and resist legacy or forged overrides', () => {
  const mods = read('data-sources/poe2/items/raw/mods.json');
  const engine = createEngine(catalog, catalog.bases.find(b => b.name === 'Rawhide Belt')!);
  for (const level of [1, 29, 30, 59, 60, 85, 100]) {
    const allowed = level < 30 ? 1 : 2;
    const seen = new Set<number>();
    for (let seed = 0; seed < 12; seed++) {
      const session = startWorkshop(engine, level, seed, 'rare');
      const item = session.item;
      const roll = item.implicitRolls!.at(-1)!;
      assert.equal(roll.id, 'BeltImplicitCharmSlots' + allowed);
      assert.deepEqual(mods[roll.id].stats, [{ id: 'local_charm_slots', min: 1, max: allowed }]);
      seen.add(roll.values.local_charm_slots!);
      const implicitRolls = [...item.implicitRolls!.slice(0, -1), { ...roll, values: { local_charm_slots: 3 } }];
      assert.match(validateItem(engine, { ...item, implicitRolls })!, /Implicit/);
      session.toggleOmen('Omen of the Blessed');
      assert.ok(session.apply('Divine Orb').ok);
      assert.deepEqual(session.item.modifiers, item.modifiers);
      assert.ok(session.item.implicitRolls!.at(-1)!.values.local_charm_slots! <= allowed);
      assert.ok(session.undo());
      assert.deepEqual(session.item, item);
    }
    assert.deepEqual(seen, new Set(allowed === 1 ? [1] : [1, 2]));
  }
  const heavy = createEngine(catalog, catalog.bases.find(b => b.name === 'Heavy Belt')!);
  const session = startWorkshop(heavy, 85, 0);
  const legacy = { ...session.item, implicitRolls: session.item.implicitRolls!.slice(0, -1) };
  assert.match(previewWorkshop(heavy, legacy, 'Orb of Chance').reason!, /older belt/);
  assert.ok(session.apply('Orb of Chance').ok);
  assert.equal(session.item.special?.uniqueId, 'unique:189');
  assert.ok(!session.item.special?.uniqueModifiers!.some(line => line.includes('Charm Slot')));
  assert.equal(session.item.implicitRolls!.at(-1)!.values.local_charm_slots, 2);
});
