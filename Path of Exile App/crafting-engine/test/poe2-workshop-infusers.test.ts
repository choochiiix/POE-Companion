import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createEngine, createItem, parseCatalog, type Item, type Rng } from '../poe2/engine.ts';
import { applyInfuser, canApplyInfuser, infuserNames, validateInfusedQuality, type InfusionState } from '../poe2/infusers.ts';

const catalog = parseCatalog(JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')));
const base = (name: string) => catalog.bases.find(row => row.name === name)!;
const baseClass = (itemClass: string) => catalog.bases.find(row => row.itemClass.toLowerCase() === itemClass.toLowerCase())!;
class SequenceRng implements Rng {
  private index = 0;
  private readonly values: readonly number[];
  constructor(values: readonly number[]) { this.values = values; }
  next(): number { return this.values[this.index++] ?? 0.1; }
  clone(): SequenceRng { return new SequenceRng(this.values.slice(this.index)); }
}
const stateOf = (item: Item) => (item as Item & { infusion?: InfusionState }).infusion;

test('all four infusers retain full raw metadata IDs and names', () => {
  assert.deepEqual([...infuserNames], [
    ['Metadata/Items/Currency/CurrencyIncursionWeaponOrArmourQualityHigh', "Vaal Armourer's Infuser"],
    ['Metadata/Items/Currency/CurrencyIncursionMartialWeaponQuality', "Vaal Blacksmith's Infuser"],
    ['Metadata/Items/Currency/CurrencyIncursionCasterWeaponQuality', "Vaal Arcanist's Infuser"],
    ['Metadata/Items/Currency/CurrencyIncursionJewelleryQuality', 'Vaal Catalysing Infuser'],
  ]);
});

test('each infuser is limited to its evidenced item classes and maximum quality', () => {
  const cases = [
    ['Vaal Armourer\'s Infuser', baseClass('helmet'), 'Armourer\'s Scrap'],
    ['Vaal Blacksmith\'s Infuser', baseClass('bow'), 'Blacksmith\'s Whetstone'],
    ['Vaal Arcanist\'s Infuser', baseClass('wand'), 'Arcanist\'s Etcher'],
    ['Vaal Catalysing Infuser', base('Iron Ring'), 'Flesh Catalyst'],
  ] as const;
  for (const [name, itemBase, qualityType] of cases) {
    const currencyId = [...infuserNames].find(([, label]) => label === name)![0];
    const engine = createEngine(catalog, itemBase);
    const item = { ...createItem(itemBase, 85, 'rare'), quality: 20, qualityType };
    assert.equal(canApplyInfuser(engine, item, currencyId), null, name);
    assert.match(canApplyInfuser(engine, { ...item, quality: 19 }, currencyId) ?? '', /maximum quality/);
    const wrong = itemBase.itemClass.toLowerCase() === 'ring' ? baseClass('helmet') : baseClass('ring');
    const wrongEngine = createEngine(catalog, wrong);
    assert.match(canApplyInfuser(wrongEngine, { ...createItem(wrong, 85, 'rare'), quality: 20, qualityType }, currencyId) ?? '', /item class/);
  }
});

test('quality and tag-only corruption are recorded; quality type remains unchanged', () => {
  const itemBase = base('Wrapped Quarterstaff');
  const engine = createEngine(catalog, itemBase);
  const currencyId = 'Metadata/Items/Currency/CurrencyIncursionMartialWeaponQuality';
  const item = { ...createItem(itemBase, 85, 'rare'), quality: 20, qualityType: "Blacksmith's Whetstone" };
  const result = applyInfuser(engine, item, currencyId, new SequenceRng([0.9, 0.9]));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.item.quality, 22);
  assert.equal(result.item.qualityType, item.qualityType);
  assert.equal(Boolean(result.item.special?.corrupted), false);
  assert.equal(stateOf(result.item)?.oddsModel, 'uniform-legal-sample');
  assert.equal(validateInfusedQuality(result.item, engine), null);
  const corrupted = applyInfuser(engine, result.item, currencyId, new SequenceRng([0.1, 0.1]));
  assert.equal(corrupted.ok, true);
  if (!corrupted.ok) return;
  assert.equal(corrupted.item.quality, 23);
  assert.equal(corrupted.item.special?.corrupted, true);
  assert.equal(stateOf(corrupted.item)?.corrupted, true);
  assert.equal(validateInfusedQuality(corrupted.item, engine), null);
  assert.match(canApplyInfuser(engine, corrupted.item, currencyId) ?? '', /already Corrupted/);
});

test('infusers can repeat up to the cap plus ten and clamp a final +2 to the boundary', () => {
  const itemBase = base('Wrapped Quarterstaff');
  const engine = createEngine(catalog, itemBase);
  const currencyId = 'Metadata/Items/Currency/CurrencyIncursionMartialWeaponQuality';
  const item = { ...createItem(itemBase, 85, 'rare'), quality: 29, qualityType: "Blacksmith's Whetstone" };
  const result = applyInfuser(engine, item, currencyId, new SequenceRng([0.9, 0.9]));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.item.quality, 30);
  assert.equal(validateInfusedQuality(result.item, engine), null);
  assert.match(canApplyInfuser(engine, result.item, currencyId) ?? '', /maximum quality/);
});

test('infusion validation rejects fabricated quality, corruption, source, and cap states', () => {
  const itemBase = base('Wrapped Quarterstaff');
  const engine = createEngine(catalog, itemBase);
  const currencyId = 'Metadata/Items/Currency/CurrencyIncursionMartialWeaponQuality';
  const item = { ...createItem(itemBase, 85, 'rare'), quality: 20, qualityType: "Blacksmith's Whetstone" };
  const result = applyInfuser(engine, item, currencyId, new SequenceRng([0.1, 0.9]));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.match(validateInfusedQuality({ ...result.item, quality: 29 }, engine) ?? '', /does not match/);
  assert.match(validateInfusedQuality({ ...result.item, qualityType: 'Flesh Catalyst' }, engine) ?? '', /quality type/);
  assert.match(validateInfusedQuality({ ...result.item, special: { corrupted: true } }, engine) ?? '', /missing its corruption state/);
  assert.equal(validateInfusedQuality({ ...result.item, special: { corrupted: true }, corruption: {
    outcome: 'unchanged', enchantments: [],
  } }, engine), null, 'later corruption may follow a clean Infuser outcome');
  const infusedCorrupt = applyInfuser(engine, item, currencyId, new SequenceRng([0.1, 0.1]));
  assert.equal(infusedCorrupt.ok, true);
  if (infusedCorrupt.ok) {
    const { special: _special, ...withoutSpecial } = infusedCorrupt.item;
    assert.match(validateInfusedQuality(withoutSpecial, engine) ?? '', /corruption state/);
  }
  const forged = { ...result.item, infusion: { ...stateOf(result.item)!, maximumQuality: 80 } } as Item;
  assert.match(validateInfusedQuality(forged, engine) ?? '', /maximum quality/);
  assert.match(validateInfusedQuality(forged) ?? '', /maximum quality/);
});

test('special max-quality equipment uses its actual cap and ten point Infuser ceiling', () => {
  const itemBase = base('Breach Ring');
  const engine = createEngine(catalog, itemBase);
  const currencyId = 'Metadata/Items/Currency/CurrencyIncursionJewelleryQuality';
  const item = { ...createItem(itemBase, 85, 'rare'), quality: 40, qualityType: 'Flesh Catalyst' };
  assert.equal(canApplyInfuser(engine, item, currencyId), null);
  const result = applyInfuser(engine, item, currencyId, new SequenceRng([0.9, 0.9]));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.item.quality, 42);
  assert.equal(validateInfusedQuality(result.item, engine), null);
});
