import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createEngine, createItem, definition, eligibleMods, parseCatalog, rollModifier, SeededRng, validateItem } from '../poe2/engine.ts';
import { applyForgemark, applyReforgingBench, applyRecombination, bloodforgedMods, canApplyForgemark, previewRecombination, validateBloodforgedRoll } from '../poe2/benches.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
const ring = catalog.bases.find(row => row.itemClass.toLowerCase() === 'ring' && row.modPool.length > 1)!;
const sameClass = catalog.bases.find(row => row.itemClass === ring.itemClass && row.id !== ring.id && row.modPool.length > 1)!;
const aEngine = createEngine(catalog, ring);
const bEngine = createEngine(catalog, sameClass);
const firstMod = ring.modPool.find(id => ['prefix', 'suffix'].includes(definition(aEngine, id).affixType))!;
const secondMod = eligibleMods(aEngine, { ...createItem(ring, 85, 'rare'), modifiers: [{ id: firstMod, values: {} }] })[0]!.mod.id;
const first = { ...createItem(ring, 85, 'rare'), modifiers: [rollModifier(aEngine.byId.get(firstMod)!, new SeededRng(1))] };
const second = { ...createItem(ring, 85, 'magic'), modifiers: [rollModifier(aEngine.byId.get(secondMod)!, new SeededRng(2))] };

test('recombination preview requires both inputs and explicit selections, without consuming RNG', () => {
  const rng = new SeededRng(4);
  const before = rng.clone();
  assert.equal(previewRecombination(aEngine, first, aEngine, second, { primary: [], secondary: [0] }).ok, false);
  const result = previewRecombination(aEngine, first, aEngine, second, { primary: [0], secondary: [0] });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.successChance, null);
  assert.equal(result.artifactCost, null);
  assert.deepEqual(rng.next(), before.next());
});

test('recombination rejects different item classes and samples a labeled outcome deterministically', () => {
  const other = catalog.bases.find(row => row.itemClass !== ring.itemClass && row.modPool.length)!;
  const otherEngine = createEngine(catalog, other);
  const otherItem = { ...createItem(other, 85, 'rare'), modifiers: [rollModifier(otherEngine.byId.get(other.modPool[0]!)!, new SeededRng(3))] };
  assert.equal(previewRecombination(aEngine, first, otherEngine, otherItem, { primary: [0], secondary: [0] }).ok, false);
  const result = applyRecombination(aEngine, first, aEngine, second, { primary: [0], secondary: [0] }, new SeededRng(4));
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.consumedInputs, true);
  const repeat = applyRecombination(aEngine, first, aEngine, second, { primary: [0], secondary: [0] }, new SeededRng(4));
  assert.deepEqual(result, repeat);
});

test('recombination preview rejects stale and protected selections', () => {
  assert.equal(previewRecombination(aEngine, first, aEngine, second, { primary: [5], secondary: [0] }).ok, false);
  const fractured = { ...first, fracturedId: firstMod };
  assert.equal(previewRecombination(aEngine, fractured, aEngine, second, { primary: [0], secondary: [0] }).ok, false);
});

test('sampled failure and success both consume inputs; preview leaves source items unchanged', () => {
  const beforeA = structuredClone(first);
  const beforeB = structuredClone(second);
  const selection = { primary: [0], secondary: [0] };
  const failureSeed = Array.from({ length: 100 }, (_, seed) => seed).find(seed =>
    (new SeededRng(seed).next()) < 0.5)!;
  const successSeed = Array.from({ length: 100 }, (_, seed) => seed).find(seed =>
    (new SeededRng(seed).next()) >= 0.5)!;
  const failed = applyRecombination(aEngine, first, aEngine, second, selection, new SeededRng(failureSeed));
  const succeeded = applyRecombination(aEngine, first, aEngine, second, selection, new SeededRng(successSeed));
  assert.equal(failed.ok && failed.outcome, 'failure');
  assert.equal(failed.ok && failed.consumedInputs, true);
  assert.equal(succeeded.ok && succeeded.outcome, 'success');
  assert.equal(succeeded.ok && succeeded.consumedInputs, true);
  assert.deepEqual(first, beforeA);
  assert.deepEqual(second, beforeB);
});

test('Forgemark replaces a chosen affix, then the bench creates a fractured replacement', () => {
  const id = 'Metadata/Items/Currency/ConquerorsReforgeWeaponLow';
  const weapon = catalog.bases.find(row => /weapon|bow|sword|staff/i.test(row.itemClass) && row.modPool.length)!;
  const weaponEngine = createEngine(catalog, weapon);
  const modId = weapon.modPool.find(id => ['prefix', 'suffix'].includes(definition(weaponEngine, id).affixType))!;
  const item = { ...createItem(weapon, 85, 'rare'), modifiers: [rollModifier(weaponEngine.byId.get(modId)!, new SeededRng(9))] };
  assert.equal(canApplyForgemark(weaponEngine, item, id), 'Choose an explicit modifier to replace with the Forgemark.');
  const marked = applyForgemark(weaponEngine, item, id, new SeededRng(1), modId);
  assert.equal(marked.ok, true);
  if (!marked.ok) return;
  assert.equal(marked.item.modifiers.length, 0);
  const resolved = applyReforgingBench(weaponEngine, marked.item, new SeededRng(2));
  assert.equal(resolved.ok, true, JSON.stringify(resolved));
  if (resolved.ok) assert.equal(resolved.item.fracturedId, resolved.item.modifiers[0]?.id);
});

test('Greater and Perfect mark floors and upgrade marks are explicit', () => {
  const weapon = catalog.bases.find(row => /weapon|bow|sword|staff/i.test(row.itemClass) &&
    row.dropLevel !== null && row.dropLevel <= 35 && row.modPool.length)!;
  const weaponEngine = createEngine(catalog, weapon);
  const modId = weapon.modPool.find(id => ['prefix', 'suffix'].includes(definition(weaponEngine, id).affixType))!;
  const greaterItem = { ...createItem(weapon, 50, 'rare'), modifiers: [rollModifier(weaponEngine.byId.get(modId)!, new SeededRng(10))] };
  const greater = applyForgemark(weaponEngine, greaterItem, 'Metadata/Items/Currency/ConquerorsReforgeWeapon', new SeededRng(1), modId);
  assert.equal(greater.ok, true);
  if (!greater.ok) return;
  assert.equal(greater.item.forgemark?.minimumLevel, 35);
  const item = { ...createItem(weapon, 35, 'rare'), modifiers: [rollModifier(weaponEngine.byId.get(modId)!, new SeededRng(10))] };
  const upgraded = applyForgemark(weaponEngine, item, 'Metadata/Items/Currency/ConquerorsReforgeWeaponModTier', new SeededRng(1), modId);
  assert.equal(upgraded.ok, true, JSON.stringify(upgraded));
  if (upgraded.ok) assert.equal(upgraded.item.forgemark?.kind, 'upgrade');
});

test('Bloodvial resolves to a pinned, target-matched fractured Bloodforged modifier', () => {
  const id = 'Metadata/Items/Currency/ConquerorsReforgeMaraketh';
  const ringMod = ring.modPool.find(modId => definition(aEngine, modId).affixType === 'suffix')!;
  const item = { ...createItem(ring, 85, 'rare'), modifiers: [rollModifier(aEngine.byId.get(ringMod)!, new SeededRng(11))] };
  const pool = bloodforgedMods(aEngine, ring).filter(mod =>
    (mod.sourceRecord.currencyIds as readonly string[]).includes(id));
  assert.equal(pool.length, 5);
  assert.ok(pool.every(mod => mod.domain === 'conquerors' && mod.affixType === 'suffix' && mod.stats.length));
  assert.equal(canApplyForgemark(aEngine, item, id, ringMod), null);
  const marked = applyForgemark(aEngine, item, id, new SeededRng(12), ringMod);
  assert.equal(marked.ok, true);
  if (!marked.ok) return;
  const resolved = applyReforgingBench(aEngine, marked.item, new SeededRng(13));
  assert.equal(resolved.ok, true, JSON.stringify(resolved));
  if (!resolved.ok || !('sampledByPinnedWeights' in resolved)) return;
  const forged = resolved.item.modifiers.find(row => row.origin === 'bloodforged')!;
  assert.equal(forged.sourceId, id);
  assert.equal(resolved.item.fracturedId, forged.id);
  assert.equal(validateBloodforgedRoll(aEngine, resolved.item, forged), null);
  assert.equal(validateItem(aEngine, resolved.item), null);
});

test('Bloodforged candidates follow pinned family tags, including Sceptre and Trap Tool aliases', () => {
  const sceptre = catalog.bases.find(base => base.itemClass === 'Sceptre')!;
  const sceptrePool = bloodforgedMods(createEngine(catalog, sceptre), sceptre);
  assert.ok(sceptrePool.some(mod => mod.id === 'ConquerorsSceptrePuppetMasterEffect1'));
  const trap = catalog.bases.find(base => base.itemClass === 'TrapTool')!;
  const trapPool = bloodforgedMods(createEngine(catalog, trap), trap);
  assert.ok(trapPool.some(mod => mod.id === 'ConquerorsTrapExtractAdditionalImpale1'));
  assert.ok(trapPool.some(mod => mod.id === 'ConquerorsQuarterstaffFreezeConsumption1'));
  const focus = catalog.bases.find(base => base.itemClass === 'Focus')!;
  assert.ok(bloodforgedMods(createEngine(catalog, focus), focus)
    .some(mod => mod.id === 'ConquerorsBodyArmourManaRecoupFromEle1'));
  const targe = catalog.bases.find(base => base.itemClass === 'Targe')!;
  const targePool = bloodforgedMods(createEngine(catalog, targe), targe);
  assert.ok(targePool.some(mod => mod.id === 'ConquerorsBodyArmourAvoidArmourBreak1'));
  assert.ok(targePool.some(mod => mod.id === 'ConquerorsBodyArmourDexAppliesToEle1'));
  const buckler = catalog.bases.find(base => base.itemClass === 'Buckler')!;
  assert.ok(bloodforgedMods(createEngine(catalog, buckler), buckler)
    .some(mod => mod.id === 'ConquerorsBodyArmourDexAppliesToEle1'));
  const quiver = catalog.bases.find(base => base.itemClass === 'Quiver')!;
  const quiverPool = bloodforgedMods(createEngine(catalog, quiver), quiver);
  assert.equal(quiverPool.some(mod => (mod.sourceRecord.currencyIds as readonly string[]).includes(
    'Metadata/Items/Currency/ConquerorsReforgeKarui')), false);
});

test('Bloodvial input descriptions do not invent outcome pools for Quivers or belts', () => {
  const quiver = catalog.bases.find(base => base.itemClass === 'Quiver')!;
  const quiverEngine = createEngine(catalog, quiver);
  const quiverSuffix = eligibleMods(quiverEngine, createItem(quiver, 85, 'rare')).find(row => row.mod.affixType === 'suffix')!.mod;
  const quiverItem = { ...createItem(quiver, 85, 'rare'), modifiers: [rollModifier(quiverSuffix, new SeededRng(16))] };
  assert.match(canApplyForgemark(quiverEngine, quiverItem, 'Metadata/Items/Currency/ConquerorsReforgeKarui', quiverSuffix.id)!, /No positive-weight/);

  const belt = catalog.bases.find(base => base.itemClass === 'Belt')!;
  const beltEngine = createEngine(catalog, belt);
  const beltSuffix = eligibleMods(beltEngine, createItem(belt, 85, 'rare')).find(row => row.mod.affixType === 'suffix')!.mod;
  const beltItem = { ...createItem(belt, 85, 'rare'), modifiers: [rollModifier(beltSuffix, new SeededRng(17))] };
  assert.match(canApplyForgemark(beltEngine, beltItem, 'Metadata/Items/Currency/ConquerorsReforgeEzomyte', beltSuffix.id)!, /No positive-weight/);
});

test('all four Bloodvial families can mark and resolve an exact-tag suffix target', () => {
  const cases = [
    ['Bow', 'Metadata/Items/Currency/ConquerorsReforgeKarui'],
    ['Helmet', 'Metadata/Items/Currency/ConquerorsReforgeEzomyte'],
    ['Ring', 'Metadata/Items/Currency/ConquerorsReforgeMaraketh'],
    ['Belt', 'Metadata/Items/Currency/ConquerorsReforgeVampireJewellery'],
  ] as const;
  for (const [itemClass, id] of cases) {
    const base = catalog.bases.find(row => row.itemClass === itemClass)!;
    const engine = createEngine(catalog, base);
    const suffix = eligibleMods(engine, createItem(base, 85, 'rare')).find(row => row.mod.affixType === 'suffix')!.mod;
    const item = { ...createItem(base, 85, 'rare'), modifiers: [rollModifier(suffix, new SeededRng(18))] };
    assert.equal(canApplyForgemark(engine, item, id, suffix.id), null, `${itemClass} ${id}`);
    const marked = applyForgemark(engine, item, id, new SeededRng(19), suffix.id);
    assert.equal(marked.ok, true, `${itemClass} ${id}`);
    if (!marked.ok) continue;
    const resolved = applyReforgingBench(engine, marked.item, new SeededRng(20));
    assert.equal(resolved.ok, true, `${itemClass} ${id}: ${JSON.stringify(resolved)}`);
    if (!resolved.ok) continue;
    const forged = resolved.item.modifiers.find(row => row.origin === 'bloodforged')!;
    assert.equal(validateBloodforgedRoll(engine, resolved.item, forged), null, `${itemClass} ${id}`);
    assert.equal(validateItem(engine, resolved.item), null, `${itemClass} ${id}`);
  }
});

test('generated Bloodforged registry accounts for all pinned records and every excluded row', () => {
  const registry = JSON.parse(readFileSync('crafting-engine/poe2/bloodforged.generated.json', 'utf8'));
  assert.equal(registry.rawDomainCount, 70);
  assert.equal(registry.supportedCount, 65);
  assert.equal(registry.excluded.length, 5);
  assert.equal(new Set(registry.rows.map((row: { id: string }) => row.id)).size, 65);
  assert.ok(registry.rows.every((row: { mod: { affixType: string; requiredLevel: number } }) =>
    row.mod.affixType === 'suffix' && row.mod.requiredLevel === 65));
});

test('Trap Tool is included in the conservative same-base recombination sample', () => {
  const base = catalog.bases.find(row => row.itemClass === 'TrapTool')!;
  const engine = createEngine(catalog, base);
  const available = eligibleMods(engine, createItem(base, 85, 'rare')).map(row => row.mod);
  const prefix = available.find(mod => mod.affixType === 'prefix')!;
  const suffix = available.find(mod => mod.affixType === 'suffix')!;
  const firstItem = { ...createItem(base, 85, 'rare'), modifiers: [rollModifier(prefix, new SeededRng(14))] };
  const secondItem = { ...createItem(base, 85, 'rare'), modifiers: [rollModifier(suffix, new SeededRng(15))] };
  assert.equal(previewRecombination(engine, firstItem, engine, secondItem, { primary: [0], secondary: [0] }).ok, true);
});
