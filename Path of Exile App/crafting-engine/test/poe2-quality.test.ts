import assert from 'node:assert/strict';
import test from 'node:test';
import { createEngine, createItem, SeededRng, type BaseRecord } from '../poe2/engine.ts';
import {
  applyQuality, canApplyQuality, qualityBaseMultiplier, qualityMultiplier,
  qualityNames, scaleQualityValues,
} from '../poe2/quality.ts';

function fixture(itemClass: string, name = itemClass) {
  const base: BaseRecord = {
    id: itemClass.includes('Gem') ? `Metadata/Items/Gems/${name.replaceAll(' ', '')}` : name,
    name, baseType: name, itemClass, category: 'Equipment', rarity: 'normal',
    tags: [], level: 1, dropLevel: 1, requirements: {}, allowedSlots: [], baseStats: {},
    implicit: [], explicit: [], modPool: [], icon: null, source: {},
  };
  const engine = createEngine({ game: 'poe2', patch: 'test', bases: [base], mods: [] }, base);
  return { engine, item: createItem(base, 50) };
}

test('equipment quality currency is class-specific', () => {
  assert.equal(qualityNames.length, 31);
  assert.equal(new Set(qualityNames).size, qualityNames.length);
  for (const [cls, currency] of [
    ['One Hand Mace', "Blacksmith's Whetstone"], ['Warstaff', "Blacksmith's Whetstone"],
    ['Sceptre', "Arcanist's Etcher"], ['Wand', "Arcanist's Etcher"],
    ['Body Armour', "Armourer's Scrap"], ['TowerShield', "Armourer's Scrap"],
    ['Ring', 'Flesh Catalyst'], ['Amulet', 'Xoph\'s Catalyst'], ['Jewel', 'Refined Flesh Catalyst'],
  ]) {
    const { engine, item } = fixture(cls!);
    assert.equal(canApplyQuality(engine, item, currency!), null, cls);
  }
  for (const [cls, currency] of [
    ['Belt', 'Flesh Catalyst'], ['Quiver', "Blacksmith's Whetstone"],
    ['Jewel', 'Flesh Catalyst'], ['Ring', 'Refined Flesh Catalyst'],
    ['Wand', "Blacksmith's Whetstone"], ['Ring', 'Unknown'],
  ]) {
    const { engine, item } = fixture(cls!);
    assert.ok(canApplyQuality(engine, item, currency!), cls);
  }
  const flask = fixture('LifeFlask');
  assert.equal(canApplyQuality(flask.engine, flask.item, "Glassblower's Bauble"), null);
  const charm = fixture('UtilityFlask');
  assert.ok(canApplyQuality(charm.engine, charm.item, "Glassblower's Bauble"));
  const gem = fixture('Active Skill Gem');
  assert.equal(canApplyQuality(gem.engine, gem.item, "Gemcutter's Prism"), null);
  const support = fixture('Support Gem');
  assert.ok(canApplyQuality(support.engine, support.item, "Gemcutter's Prism"));
  const prism = applyQuality(gem.engine, gem.item, "Gemcutter's Prism", new SeededRng(3));
  assert.ok(prism.ok);
  if (prism.ok) assert.equal(prism.item.quality, 5);
});

test('quality caps, catalyst replacement, and exceptional ring caps preserve original rolls', () => {
  const { engine, item } = fixture('Ring', 'Breach Ring');
  const rng = new SeededRng(4);
  const original = { ...item, quality: 39, qualityType: 'Flesh Catalyst' };
  const result = applyQuality(engine, original, 'Flesh Catalyst', rng);
  assert.ok(result.ok);
  assert.equal(result.item.quality, 40);
  assert.equal(original.quality, 39);
  assert.equal(applyQuality(engine, result.item, 'Flesh Catalyst', rng).ok, false);
  const changed = applyQuality(engine, result.item, "Xoph's Catalyst", rng);
  assert.ok(changed.ok);
  assert.equal(changed.item.quality, 1);
  assert.equal(changed.item.qualityType, "Xoph's Catalyst");
  assert.equal(rng.next(), new SeededRng(4).next());
  const refined = fixture('Ring', 'Refined Breach Ring');
  assert.equal(canApplyQuality(refined.engine, {
    ...refined.item, quality: 44, qualityType: 'Flesh Catalyst',
  }, 'Flesh Catalyst'), null);
  const regular = fixture('Amulet');
  assert.ok(canApplyQuality(regular.engine, {
    ...regular.item, quality: 20, qualityType: 'Flesh Catalyst',
  }, 'Flesh Catalyst'));
});

test('catalyst scales matching modifier values while weapon and armour quality scale base stats', () => {
  const { item } = fixture('Ring');
  const fire = { ...item, quality: 20, qualityType: "Xoph's Catalyst" };
  assert.equal(qualityMultiplier(fire, { tags: ['elemental', 'fire'] }), 1.2);
  assert.equal(qualityMultiplier(fire, { tags: ['cold'] }), 1);
  assert.deepEqual(scaleQualityValues(fire, { tags: ['fire'] }, { damage: 19, negative: -19 }), {
    damage: 22, negative: -22,
  });
  assert.equal(qualityBaseMultiplier(fire), 1);
  const weapon = fixture('Bow');
  assert.equal(qualityBaseMultiplier({ ...weapon.item, quality: 20 }), 1.2);
  const armour = fixture('Helmet');
  assert.equal(qualityBaseMultiplier({ ...armour.item, quality: 10 }), 1.1);
  const wand = fixture('Wand');
  assert.equal(qualityBaseMultiplier({ ...wand.item, quality: 20 }), 1);
});
