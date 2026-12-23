import assert from 'node:assert/strict';
import test from 'node:test';
import { createEngine, createItem, SeededRng, type BaseRecord } from '../poe2/engine.ts';
import {
  applyBlessedOmen, applyChance, applySpecial, canApplySanctificationOmen, canApplySpecial, chanceCandidates, chancePoolForBase,
  clearHinekoraLock,
  forecastNextCurrency, specialNames, specialOmenNames, validateChanceResult,
  triggeredSpecialOmens, rollModifierText, validRolledModifier,
} from '../poe2/special.ts';
import { generatedChanceUniques } from '../poe2/special-pools.generated.ts';

function fixture(itemClass = 'Ring', rarity: 'normal' | 'magic' | 'rare' = 'rare') {
  const base: BaseRecord = {
    id: 'test', name: 'Test', baseType: 'Test', itemClass, category: 'Equipment', rarity,
    tags: [], level: 1, dropLevel: 1, requirements: {}, allowedSlots: [], baseStats: {},
    implicit: [], explicit: [], modPool: [], icon: null, source: {},
  };
  const engine = createEngine({ game: 'poe2', patch: 'test', bases: [base], mods: [] }, base);
  return { engine, item: createItem(base, 50, rarity) };
}
const id = (name: string) => [...specialNames].find(([, value]) => value === name)![0];

test('mirror accepts equipable non-unique items and produces immutable state', () => {
  const { engine, item } = fixture('Ring');
  assert.equal(canApplySpecial(engine, item, id('Mirror of Kalandra')), null);
  const result = applySpecial(engine, item, id('Mirror of Kalandra'), new SeededRng(1));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.item, item);
    assert.equal((result.secondary?.[0] as typeof item & {special?: {mirrored?: boolean}}).special?.mirrored, true);
  }
  const blocked = applySpecial(engine, result.ok ? result.secondary![0]! : item, id('Mirror of Kalandra'), new SeededRng(1));
  assert.equal(blocked.ok, false);
});

test('unmodeled chance and corruption pools are blocked with concrete reasons', () => {
  const { engine, item } = fixture('Ring', 'normal');
  assert.match(canApplySpecial(engine, item, id('Orb of Chance')) ?? '', /No evidence-verified chanceable unique candidate/);
  assert.match(canApplySpecial(engine, item, id('Orb of Chance'), ['Omen of the Ancients']) ?? '', /complete class-wide unique pool/);
  assert.match(canApplySpecial(engine, item, id('Vaal Orb')) ?? '', /outcome pool/);
});

test('Omen triggers match exact currency and Hinekora forecast clones the RNG', () => {
  assert.deepEqual(specialOmenNames, [
    'Omen of Chance', 'Omen of the Ancients', 'Omen of Corruption', 'Omen of Sanctification', 'Omen of the Blessed',
  ]);
  assert.deepEqual(triggeredSpecialOmens('Orb of Chance', ['Omen of Chance', 'Omen of Corruption']), ['Omen of Chance']);
  assert.deepEqual(triggeredSpecialOmens('Divine Orb', ['Omen of the Blessed', 'Omen of Corruption']), ['Omen of the Blessed']);
  const rng = new SeededRng(15);
  const expected = rng.clone().next();
  assert.equal(forecastNextCurrency(rng, preview => preview.next()), expected);
  assert.equal(rng.next(), expected);
});

test('Hinekora Lock clears on modification; Sanctification remains blocked without numeric rules', () => {
  const { engine, item } = fixture();
  const locked = applySpecial(engine, item, id("Hinekora's Lock"), new SeededRng(2));
  assert.equal(locked.ok, true);
  if (!locked.ok) return;
  assert.equal((locked.item as typeof item & {special?: {hinekoraLock?: boolean}}).special?.hinekoraLock, true);
  assert.equal((clearHinekoraLock(locked.item) as typeof item & {special?: {hinekoraLock?: boolean}}).special?.hinekoraLock, false);
  assert.equal(canApplySanctificationOmen(item, 'Orb of Chance', ['Omen of Sanctification']), null);
  assert.match(canApplySanctificationOmen(item, 'Divine Orb', ['Omen of Sanctification']) ?? '', /not represented/);
  const corrupted = { ...item, special: { corrupted: true } } as typeof item;
  assert.match(canApplySanctificationOmen(corrupted, 'Divine Orb', ['Omen of Sanctification']) ?? '', /current state/);
});

test('destroyed, corrupted, and mirrored state blocks every further special currency', () => {
  const { engine, item } = fixture();
  for (const special of [{ destroyed: true }, { corrupted: true }, { mirrored: true }]) {
    const blockedItem = { ...item, special } as typeof item;
    assert.ok(canApplySpecial(engine, blockedItem, id("Hinekora's Lock")));
    assert.ok(canApplySpecial(engine, blockedItem, id('Mirror of Kalandra')));
  }
});

test('Chance uses exact-base curated uniques and records a real unique identity or destruction', () => {
  const { item } = fixture('Body Armour', 'normal');
  const baseItem = { ...item, base: { ...item.base, id: 'Metadata/Items/Armours/BodyArmours/FourBodyStr1' } };
  const candidates = chancePoolForBase(baseItem.base);
  assert.equal(candidates.length, 1);
  assert.ok(candidates[0]!.modifiers.some(line => line.includes('maximum Life')));
  const spoofedCandidate = { ...candidates[0]!, baseId: 'wrong', modifiers: ['+999 to Life'] };
  assert.equal(chanceCandidates(baseItem, [spoofedCandidate])[0]!.modifiers.some(line => line.includes('maximum Life')), true);
  const upgraded = applyChance(baseItem, new SeededRng(0), candidates, true);
  assert.equal(upgraded.ok, true);
  if (upgraded.ok) assert.equal((upgraded.item as typeof item & {special?: {uniqueId?: string}}).special?.uniqueId, 'unique:0');
  const applied = applySpecial(
    { patch: 'test', base: baseItem.base, mods: [], byId: new Map(), requiredItemLevelById: new Map(), familyById: new Map() },
    baseItem, id('Orb of Chance'), new SeededRng(0), [], candidates,
  );
  assert.equal(applied.ok, true);
  if (applied.ok) assert.equal(applied.item.rarity, 'unique');
  const destroyed = applyChance(baseItem, new SeededRng(1), candidates, false);
  assert.equal(destroyed.ok, true);
  if (destroyed.ok) assert.equal((destroyed.item as typeof item & {special?: {destroyed?: boolean}}).special?.destroyed, true);
});

test('generated chance pools contain only complete, individually verified exact-base groups', () => {
  const { engine, item } = fixture('Body Armour', 'normal');
  const brambleBase = { ...item.base, id: 'Metadata/Items/Armours/BodyArmours/FourBodyStr1' };
  const blackbraidBase = { ...item.base, id: 'Metadata/Items/Armours/BodyArmours/FourBodyStr2' };
  assert.equal(chancePoolForBase(brambleBase).map(unique => unique.name).join(','), 'Bramblejack');
  assert.equal(chancePoolForBase(blackbraidBase).map(unique => unique.name).join(','), 'Blackbraid');
  const pool = (name: string) => generatedChanceUniques.find(row => row.name === name);
  assert.ok(pool("Kaom's Heart")?.modifiers.includes('+1500 to maximum Life'));
  assert.ok(pool("Bramblejack")?.modifiers.includes('+(60-100) to maximum Life'));
  assert.ok(pool("Bramblejack")?.modifiers.includes('Cannot Evade Enemy Attacks'));
  assert.deepEqual(pool("Prism Guardian")?.modifiers.filter(m => m.includes('Raise Shield')), []);
  assert.deepEqual(pool("The Brass Dome")?.modifiers.filter(m => m.includes('Presence')), []);
  assert.ok(pool("The Searing Touch")?.modifiers.every(text => !text.startsWith('Grants Skill:')));
  for (const name of ["Sunsplinter", "Ryslatha's Coil", "Silks of Veneration"])
    assert.equal(pool(name), undefined, name);
  assert.deepEqual(generatedChanceUniques.filter(u => u.baseId === pool('Original Sin')!.baseId)
    .map(u => u.name).sort(), ['Blackflame', "Ming's Heart", 'Original Sin']);
  for (const name of ['Veilpiercer', 'Perfidy', 'Temporalis', 'Duality', 'Collapsing Horizon'])
    assert.equal(pool(name), undefined, name);
  const result = applySpecial(engine, { ...item, base: brambleBase }, id('Orb of Chance'), new SeededRng(0), [], chancePoolForBase(brambleBase));
  assert.equal(result.ok, true);
  if (result.ok) {
    const rolls = (result.item.special as {uniqueModifiers: readonly string[]}).uniqueModifiers;
    assert.ok(rolls.some(line => line.includes('maximum Life')));
    assert.equal(rolls.some(line => /\(\d+\s*[–-]\s*\d+\)/.test(line)), false);
    assert.equal(validateChanceResult(result.item), null);
    const spoofed = { ...result.item, special: { ...result.item.special, uniqueModifiers: ['+(999) to maximum Life'] } };
    assert.match(validateChanceResult(spoofed) ?? '', /does not match canonical/);
    const wrongBase = { ...result.item, base: { ...result.item.base, id: 'wrong-base' } };
    assert.match(validateChanceResult(wrongBase) ?? '', /does not match this base/);
  }
});

test('Omen of Chance protects a failed roll without forcing a Unique or refunding currency', () => {
  const { engine, item } = fixture('Body Armour', 'normal');
  const base = { ...item.base, id: 'Metadata/Items/Armours/BodyArmours/FourBodyStr1' };
  const target = { ...item, base };
  const result = applySpecial(engine, target, id('Orb of Chance'), new SeededRng(1), ['Omen of Chance'], chancePoolForBase(base));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.item.rarity, 'normal');
    assert.equal(result.item.special?.chanceOutcome, 'protected-failure');
    assert.equal(result.item.special?.destroyed, undefined);
    assert.equal(validateChanceResult(result.item), null);
  }
});

test('Omen of the Blessed rerolls only variable implicits on Divine Orb', () => {
  const { engine, item } = fixture('Ring');
  const base = {
    ...item.base,
    implicit: [{ id: 'implicit-range', text: '+(1-5) to maximum Life', stats: [{ id: 'life', min: 1, max: 5 }] }],
  };
  const target = { ...item, base, modifiers: [{ id: 'explicit', values: { life: 20 } }] };
  const result = applyBlessedOmen(target, 'Divine Orb', new SeededRng(9), ['Omen of the Blessed']);
  assert.ok(!('error' in result));
  if (!('error' in result)) {
    assert.deepEqual(result.modifiers, target.modifiers);
    assert.ok(result.implicitRolls?.[0]?.values.life && result.implicitRolls[0]!.values.life! >= 1 && result.implicitRolls[0]!.values.life! <= 5);
  }
});

test('Orb of Extraction destroys equipment and returns unbound socketed Augments', () => {
  const { engine, item } = fixture('Ring');
  const populated = {
    ...item,
    sockets: [
      { id: 'free', name: 'Free', effects: [], icon: null },
      { id: 'bound', name: 'Bound', effects: [], icon: null, socketBound: true },
    ],
  } as typeof item;
  const result = applySpecial(engine, populated, id('Orb of Extraction'), new SeededRng(7));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal((result.item as typeof item & {special?: {destroyed?: boolean}}).special?.destroyed, true);
    assert.deepEqual(result.secondaryAugments?.map(augment => augment.id), ['free']);
  }
});








test('modifier templates roll decimal, signed and reversed bounds without accepting excess precision', () => {
  const rng = (value: number) => ({ next: () => value, clone: () => new SeededRng(0) });
  const template = '(0.06-0.1) times, (6-3.1) Life, (-0.5-0.05) Mana and -(10-5)%';
  const first = '0.06 times, 3.1 Life, -0.5 Mana and -5%';
  const last = '0.1 times, 6 Life, 0.05 Mana and -10%';
  assert.equal(rollModifierText(template, rng(0)), first);
  assert.equal(rollModifierText(template, rng(1 - Number.EPSILON)), last);
  for (const line of [first, last, rollModifierText(template, new SeededRng(987))])
    assert.ok(validRolledModifier(template, line));
  for (const line of [template, first + '\n', first.replace('3.1', '3.11'),
    last.replace('0.05', '0.06'), last.replace('0.1', '0.101'), last.replace('-10%', '-4%')])
    assert.equal(validRolledModifier(template, line), false);
});


test('multi-result pools cannot be narrowed and Ventor rolls never show a double sign', () => {
  const { item } = fixture('Ring', 'normal');
  const unique = generatedChanceUniques.find(row => row.name === "Ventor's Gamble")!;
  const goldRing = { ...item, base: { ...item.base, id: unique.baseId } };
  assert.equal(chancePoolForBase(goldRing.base).length, 3);
  const rng = { next: () => { throw Error('Rejected choice consumed randomness.'); }, clone: () => new SeededRng(0) };
  assert.equal(applyChance(goldRing, rng, [unique]).ok, false);
  const low = { ...rng, next: () => 0 };
  const high = { ...rng, next: () => 1 - Number.EPSILON };
  const line = '+(-40-40)% to Cold Resistance, (-25-25)% reduced Rarity of Items found';
  const min = '-40% to Cold Resistance, 25% increased Rarity of Items found';
  const max = '+40% to Cold Resistance, 25% reduced Rarity of Items found';
  assert.equal(rollModifierText(line, low), min);
  assert.equal(rollModifierText(line, high), max);
  assert.ok(validRolledModifier(line, min));
  assert.ok(validRolledModifier(line, max));
  for (const bad of ['+' + min, max.replace('+40', '40'), min.replace('-40', '-41'), min.replace('25%', '-25%')])
    assert.equal(validRolledModifier(line, bad), false);
});
