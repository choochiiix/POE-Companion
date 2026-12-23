import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine, createItem, parseCatalog, previewSocket, validateItem, type Item } from '../poe2/engine.ts';
import { conversionDefinitions, previewRuneConversion } from '../poe2/augment-conversion.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
const wand = catalog.bases.find(row => row.itemClass === 'Wand')!;
const engine = createEngine(catalog, wand);
const rune = 'Metadata/Items/SoulCores/RuneConvertLightning';
const chaosRune = 'Metadata/Items/SoulCores/RuneConvertChaos';
const withSocket = (item: Item): Item => ({ ...item, sockets: Object.freeze([null]) });
const fireMod = 'SpellDamageGainedAsFire1';
const coldMod = 'SpellDamageGainedAsCold1';
const lightMod = 'SpellDamageGainedAsLightning1';
const fireStat = 'non_skill_base_all_damage_%_to_gain_as_fire';
const coldStat = 'non_skill_base_all_damage_%_to_gain_as_cold';
const lightStat = 'non_skill_base_all_damage_%_to_gain_as_lightning';
const chaosStat = 'non_skill_base_all_damage_%_to_gain_as_chaos';

test('generated Converted Chaos records are restricted to bases with original source tiers', () => {
  const defs = conversionDefinitions(wand);
  assert.deepEqual(defs.map(mod => mod.id), Array.from({ length: 6 }, (_, index) =>
    `ConvertedSpellDamageGainedAsChaos${index + 1}`));
  assert.ok(defs.every(mod => !engine.mods.includes(mod) && !wand.modPool.includes(mod.id)));
  assert.ok(defs.every(mod => engine.byId.has(mod.id)));
  const twoHandBase = catalog.bases.find(row => row.modPool.includes('SpellDamageGainedAsFireTwoHand1'))!;
  const twoHandDefs = conversionDefinitions(twoHandBase);
  assert.ok(twoHandDefs.some(mod => mod.id === 'ConvertedSpellDamageGainedAsChaosTwoHand1'));
  assert.ok(twoHandDefs.every(mod => mod.id.includes('TwoHand')));
});

test('same-range equivalents preserve the exact roll, provenance, and socket-bound Rune', () => {
  const item = withSocket({ ...createItem(wand, 85, 'rare'), modifiers: [{ id: fireMod,
    values: { [fireStat]: 14 } }] } as Item);
  const result = previewRuneConversion(engine, item, rune, 0);
  assert.ok(result.ok, result.ok ? '' : result.reason);
  assert.equal(item.modifiers[0]?.id, fireMod);
  assert.equal(result.item.modifiers[0]?.id, lightMod);
  assert.equal(result.item.modifiers[0]?.values[lightStat], 14);
  assert.equal(result.item.modifiers[0]?.origin, 'converted');
  assert.equal(result.item.modifiers[0]?.sourceId, rune);
  assert.equal(result.item.modifiers[0]?.convertedFrom?.id, fireMod);
  assert.equal(result.item.sockets[0]?.id, rune);
  assert.equal(result.item.sockets[0]?.socketBound, true);
  assert.equal(validateItem(engine, result.item), null);
});

test('the 87-row equivalency tier witnesses map all six one-hand Chaos output IDs', () => {
  for (let tier = 1; tier <= 6; tier++) {
    const sourceId = `SpellDamageGainedAsFire${tier}`;
    const targetId = `ConvertedSpellDamageGainedAsChaos${tier}`;
    const source = engine.byId.get(sourceId)!;
    const value = source.stats[0]!.min!;
    const item = withSocket({ ...createItem(wand, 85, 'rare'), modifiers: [{ id: sourceId,
      values: { [source.stats[0]!.id]: value } }] } as Item);
    const result = previewRuneConversion(engine, item, chaosRune, 0);
    assert.ok(result.ok, result.ok ? '' : `tier ${tier}: ${result.reason}`);
    assert.equal(result.item.modifiers[0]?.id, targetId);
    assert.equal(result.item.modifiers[0]?.values[chaosStat], value);
    assert.equal(validateItem(engine, result.item), null);
  }
  const twoHandBase = catalog.bases.find(row => row.modPool.includes('SpellDamageGainedAsFireTwoHand1'))!;
  const twoHandEngine = createEngine(catalog, twoHandBase);
  for (let tier = 1; tier <= 6; tier++) {
    const sourceId = `SpellDamageGainedAsFireTwoHand${tier}`;
    const targetId = `ConvertedSpellDamageGainedAsChaosTwoHand${tier}`;
    const source = twoHandEngine.byId.get(sourceId)!;
    const value = source.stats[0]!.min!;
    const item = withSocket({ ...createItem(twoHandBase, 85, 'rare'), modifiers: [{ id: sourceId,
      values: { [source.stats[0]!.id]: value } }] } as Item);
    const result = previewRuneConversion(twoHandEngine, item, chaosRune, 0);
    assert.ok(result.ok, result.ok ? '' : `two-hand tier ${tier}: ${result.reason}`);
    assert.equal(result.item.modifiers[0]?.id, targetId);
    assert.equal(result.item.modifiers[0]?.values[chaosStat], value);
  }
});

test('all supported same-tier equal-range spell directions convert', () => {
  const cases = [
    ['Metadata/Items/SoulCores/RuneConvertCold', fireMod, coldMod, fireStat, coldStat],
    ['Metadata/Items/SoulCores/RuneConvertCold', lightMod, coldMod, lightStat, coldStat],
    ['Metadata/Items/SoulCores/RuneConvertFire', coldMod, fireMod, coldStat, fireStat],
    ['Metadata/Items/SoulCores/RuneConvertFire', lightMod, fireMod, lightStat, fireStat],
    [rune, fireMod, lightMod, fireStat, lightStat],
    [rune, coldMod, lightMod, coldStat, lightStat],
    [chaosRune, fireMod, 'ConvertedSpellDamageGainedAsChaos1', fireStat, chaosStat],
    [chaosRune, coldMod, 'ConvertedSpellDamageGainedAsChaos1', coldStat, chaosStat],
    [chaosRune, lightMod, 'ConvertedSpellDamageGainedAsChaos1', lightStat, chaosStat],
  ] as const;
  for (const [id, sourceId, targetId, sourceStat, targetStat] of cases) {
    const item = withSocket({ ...createItem(wand, 85, 'rare'), modifiers: [{ id: sourceId,
      values: { [sourceStat]: 14 } }] } as Item);
    const result = previewRuneConversion(engine, item, id, 0);
    assert.ok(result.ok, result.ok ? '' : result.reason);
    assert.equal(result.item.modifiers[0]?.id, targetId);
    assert.equal(result.item.modifiers[0]?.values[targetStat], 14);
    assert.equal(validateItem(engine, result.item), null);
  }
});

test('Divine rerolls keep valid converted provenance and nested or mismatched history is rejected', () => {
  const item = withSocket({ ...createItem(wand, 85, 'rare'), modifiers: [{ id: fireMod,
    values: { [fireStat]: 14 } }] } as Item);
  const result = previewRuneConversion(engine, item, rune, 0);
  assert.ok(result.ok, result.ok ? '' : result.reason);
  const rerolled = { ...result.item, modifiers: [{ ...result.item.modifiers[0]!, values: { [lightStat]: 15 } }] };
  assert.equal(validateItem(engine, rerolled), null);
  const nested = { ...rerolled, modifiers: [{ ...rerolled.modifiers[0]!, convertedFrom: {
    ...rerolled.modifiers[0]!.convertedFrom!, origin: 'converted' as const,
  } }] };
  assert.match(validateItem(engine, nested) ?? '', /natural source roll/);
  const wrongSource = { ...rerolled, modifiers: [{ ...rerolled.modifiers[0]!, sourceId: chaosRune }] };
  assert.match(validateItem(engine, wrongSource) ?? '', /matching socket-bound Aldur Rune/);
});

test('fractured, absent, unsupported, colliding, and special-origin modifiers do not silently socket', () => {
  const fractured = withSocket({ ...createItem(wand, 85, 'rare'), modifiers: [{ id: fireMod,
    values: { [fireStat]: 14 } }], fracturedId: fireMod } as Item);
  const protectedResult = previewRuneConversion(engine, fractured, rune, 0);
  assert.equal(protectedResult.ok, false);
  if (!protectedResult.ok) assert.match(protectedResult.reason, /All 1 eligible elemental modifier.*fractured/);

  const empty = withSocket(createItem(wand, 85, 'rare'));
  const noTarget = previewRuneConversion(engine, empty, rune, 0);
  assert.equal(noTarget.ok, false);
  if (!noTarget.ok) assert.match(noTarget.reason, /no eligible elemental modifier/);

  const special = withSocket({ ...createItem(wand, 85, 'rare'), modifiers: [{ id: fireMod,
    values: { [fireStat]: 14 }, origin: 'natural', sourceId: 'Metadata/Items/CurrencyItems/Annullment' }] } as Item);
  const specialInput = { ...special, modifiers: [{ ...special.modifiers[0]!, origin: 'essence' as const }] };
  assert.equal(previewRuneConversion(engine, specialInput, rune, 0).ok, false);

  const mace = catalog.bases.find(row => row.name === 'Wooden Club')!;
  const maceEngine = createEngine(catalog, mace);
  const flatFire = maceEngine.byId.get('LocalAddedFireDamage1')!;
  const flat = withSocket({ ...createItem(mace, 85, 'rare'), modifiers: [{ id: flatFire.id,
    values: Object.fromEntries(flatFire.stats.map(stat => [stat.id, stat.min])) }] } as Item);
  const changedRange = previewRuneConversion(maceEngine, flat, chaosRune, 0);
  assert.equal(changedRange.ok, false);
  if (!changedRange.ok) assert.match(changedRange.reason, /different stat ranges/);

  const bow = catalog.bases.find(row => row.itemClass === 'Bow')!;
  const bowEngine = createEngine(catalog, bow);
  const multiElement = withSocket({ ...createItem(bow, 85, 'rare'), modifiers: [{ id: 'WeaponElementalDamage1',
    values: { 'elemental_damage_with_attack_skills_+%': 25 } }] } as Item);
  assert.equal(previewRuneConversion(bowEngine, multiElement, rune, 0).ok, false);

  const collision = withSocket({ ...createItem(wand, 85, 'rare'), modifiers: [
    { id: fireMod, values: { [fireStat]: 14 } },
    { id: coldMod, values: { [coldStat]: 14 } },
  ] } as Item);
  assert.equal(previewRuneConversion(engine, collision, rune, 0).ok, false);
});

test('wrong identity, non-Rare, occupied/out-of-range socket, and non-weapon controls fail', () => {
  assert.equal(previewRuneConversion(engine, withSocket(createItem(wand, 85, 'rare')), 'fake-rune', 0).ok, false);
  assert.equal(previewRuneConversion(engine, withSocket(createItem(wand, 85, 'normal')), rune, 0).ok, false);
  assert.equal(previewRuneConversion(engine, withSocket(createItem(wand, 85, 'rare')), rune, 1).ok, false);
  const occupied = withSocket(createItem(wand, 85, 'rare')) as Item;
  assert.equal(previewRuneConversion(engine, { ...occupied, sockets: [{ id: 'bad' } as never] }, rune, 0).ok, false);
  const belt = catalog.bases.find(row => row.name === 'Rawhide Belt')!;
  assert.equal(previewRuneConversion(createEngine(catalog, belt), withSocket(createItem(belt, 85, 'rare')), rune, 0).ok, false);
});

test('integrated previewSocket commits the converted result once', () => {
  const item = withSocket({ ...createItem(wand, 85, 'rare'), modifiers: [{ id: fireMod,
    values: { [fireStat]: 14 } }] } as Item);
  const result = previewSocket(engine, item, chaosRune, 0);
  assert.ok(result.ok, result.ok ? '' : result.reason);
  assert.equal(result.item.modifiers[0]?.id, 'ConvertedSpellDamageGainedAsChaos1');
  assert.equal(result.item.sockets[0]?.id, chaosRune);
});
