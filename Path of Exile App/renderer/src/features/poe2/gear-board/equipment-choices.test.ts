import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine, parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { startWorkshop } from '../../../../../crafting-engine/poe2/session.ts';
import { tierLabel } from '../../../../../crafting-engine/poe2/pool-inspection.ts';
import { createDraft, designPreview, structuredSnapshot } from '../item-editor/item-bridge.ts';
import { presetRoll } from '../item-editor/draft-lab-model.ts';
import { type Poe2CharacterData, equipmentPatch, getEquippedItem } from '../character-model.ts';
import { validateBuild } from '../platform.ts';
import type { ItemCatalogData } from '../items-types.ts';
import { availableFamilies, editableDesign, rollPreset, rollTiers, updateValue } from './custom-equipment.ts';
import { choiceItem, effectLines, equipmentTypes, filterChoices, levelGroups, sourceRows } from './equipment-choices.ts';
import { workshopCopy } from './workshop-equipment.ts';

const catalog: ItemCatalogData = JSON.parse(readFileSync(
  new URL('../../../../public/poe2/items/items.json', import.meta.url), 'utf8'));
const data = { catalog: parseCatalog(catalog), sourceCatalog: catalog, augments: [] };
const shield = catalog.bases.find(base => base.name === 'Splintered Tower Shield')!;
const choices = sourceRows('off-hand', catalog.bases, catalog.uniques, [], [], false);

test('empty main hands surface each class starter and keep Heist records searchable after weapons', () => {
  const characters: Poe2CharacterData = JSON.parse(readFileSync(
    new URL('../../../../public/poe2/character/classes.json', import.meta.url), 'utf8'));
  const standard = sourceRows('main-hand', catalog.bases, [], [], [], false).Bases;
  assert.equal(standard.length, catalog.bases.filter(row => row.allowedSlots.includes('main-hand')).length);
  assert.equal(standard[0].starterClass, undefined);
  assert.equal(standard[0].base?.dropLevel, 1);
  const firstHeist = standard.findIndex(row => row.base?.itemClass.startsWith('HeistEquipment'));
  assert.ok(firstHeist > 0 && standard.slice(firstHeist).every(row => row.base?.itemClass.startsWith('HeistEquipment')));
  assert.ok(filterChoices(standard, 'Heist Test Weapon', '').length);
  for (const character of characters.classes) {
    const choices = sourceRows('main-hand', catalog.bases, [], [], [], false, character).Bases;
    assert.equal(choices[0].starterClass, character.name);
    assert.equal(choices.filter(row => row.starterClass).length, 1);
    assert.equal(choices.length, standard.length);
  }
});

test('level bands keep original order and use the next distinct requirement within these results', () => {
  const sample = [11, 3, 6, 0, 6, 2].map((level, i) => ({ id: String(i), name: 'Weapon', detail: '', level }));
  const groups = levelGroups(sample, 3);
  assert.equal(groups.all, sample);
  assert.deepEqual(groups.current.map(item => item.level), [3, 0, 2]);
  assert.equal(groups.nextLevel, 6);
  assert.deepEqual(groups.next.map(item => item.id), ['2', '4']);
  assert.equal(levelGroups(sample, 11).nextLevel, undefined);
  assert.deepEqual(levelGroups([], 1).next, []);
});

test('equipment type counts follow a search and the next threshold within each type', () => {
  const main = sourceRows('main-hand', catalog.bases, catalog.uniques, [], [], false);
  for (const source of [main.Bases, main.Uniques]) {
    const matches = filterChoices(source, 'bow', '');
    const types = equipmentTypes(matches, 1);
    assert.equal(types[0].levels.all, matches);
    assert.ok(types.some(type => type.name === 'Bow'));
    for (const { name, levels } of types.slice(1)) {
      const selected = filterChoices(source, 'bow', name);
      assert.deepEqual(levels.all, selected);
      assert.deepEqual(levels.next, levelGroups(selected, 1).next);
    }
  }
});

test('off hand lists every allowed normal base, prioritizes shields or quivers and searches beyond the first page', () => {
  const allowed = catalog.bases.filter(row => row.allowedSlots.includes('off-hand'));
  assert.equal(choices.Bases.length, allowed.length);
  assert.ok(choices.Bases.every(row => row.record?.rarity === 'Normal'));
  assert.equal(choices.Bases[0].base?.id, shield.id);
  const bow = sourceRows('off-hand', catalog.bases, catalog.uniques, [], [], true);
  assert.equal(bow.Bases[0].base?.itemClass, 'Quiver');
  assert.ok(filterChoices(choices.Bases, 'blade', 'One Hand Sword', 1).some(row => row.name === 'Golden Blade'));
  const last = [...choices.Bases].reverse().find(row => row.level > 1)!;
  assert.ok(choices.Bases.indexOf(last) > 80);
  assert.ok(filterChoices(choices.Bases, last.name, '').some(row => row.id === last.id));
  assert.ok(!filterChoices(choices.Bases, last.name, '', 1).some(row => row.id === last.id));
  const rings = sourceRows('ring-three', catalog.bases, catalog.uniques, [], [], false);
  assert.ok(rings.Bases.find(row => row.name === 'Iron Ring'));
  assert.ok(rings.Uniques.find(row => row.name === 'Blackheart'));
});

test('unique imports join on exact base, preserve variants and hide the duplicate display implicit', () => {
  const row = filterChoices(choices.Uniques, 'Dionadair', '', undefined, shield.id)[0];
  assert.equal(row.record?.itemClass, 'Shield');
  assert.equal(row.base?.itemClass, 'TowerShield');
  const variant = row.record!.variants[0];
  const item = choiceItem(row, variant.id)!;
  assert.equal(item.variantId, variant.id);
  assert.equal(item.itemId, row.id);
  assert.deepEqual(item.explicit, variant.explicit);
  assert.ok(!('modPool' in item));
  const lines = effectLines(item);
  assert.deepEqual(lines.implicit, ['Grants Skill: Raise Shield']);
  assert.ok(!lines.explicit.some(text => /Implicits:|Raise Shield/.test(text)));
  assert.ok(choices.Uniques.filter(row => !row.base).every(row => row.reason));
});

test('exact custom rolls respect family conflicts, item levels, affix capacity and instance boundaries', () => {
  const draft = createDraft(data, shield.id, 100);
  const start = designPreview(data, draft);
  const family = availableFamilies(start.engine, start.item, 'prefix', 'maximum life')[0];
  const top = family.tiers[0];
  assert.equal(tierLabel(start.engine, top), 'T1');
  const added = { ...draft, modifiers: [presetRoll(top, 'midpoint')] };
  const { item, engine } = designPreview(data, added);
  assert.equal(availableFamilies(engine, item, 'prefix', 'maximum life').length, 0);
  const tiers = rollTiers(engine, item, top);
  assert.equal(tiers.length, family.tiers.length);
  assert.throws(() => designPreview(data, { ...added, itemLevel: 1 }));
  const low = designPreview(data, { ...draft, itemLevel: 1 });
  const lowFamily = availableFamilies(low.engine, low.item, 'prefix', 'maximum life')[0];
  assert.notEqual(tierLabel(low.engine, lowFamily.tiers[0]), 'T1');
  const stat = top.stats[0];
  assert.throws(() => designPreview(data, updateValue(added, 'modifiers', 0, stat.id, stat.max! + 1)));
  const exact = updateValue(added, 'modifiers', 0, stat.id, stat.max! - 1);
  const result = designPreview(data, exact);
  assert.deepEqual(result.instance, structuredSnapshot(data, exact).item);
  const build = validateBuild({ weaponSet: 2, ...equipmentPatch({}, 'off-hand', 2, result.instance) });
  assert.equal(getEquippedItem(build, 'main-hand', 2), null);
  assert.equal(getEquippedItem(build, 'off-hand', 1), null);
  assert.deepEqual(getEquippedItem(build, 'off-hand', 2)?.rawExplicitRolls, exact.modifiers);
  const resumed = editableDesign(data, getEquippedItem(build, 'off-hand', 2));
  assert.ok(resumed);
  assert.deepEqual(designPreview(data, resumed).instance, result.instance);
  assert.equal(editableDesign(data, { ...result.instance, pending: true }), undefined);
  const max = rollPreset(exact, engine, item, 'maximum');
  assert.equal(max.modifiers[0].values[stat.id], stat.max);
  assert.equal(exact.modifiers[0].values[stat.id], stat.max! - 1);
  const magic = designPreview(data, { ...exact, rarity: 'magic' });
  assert.equal(availableFamilies(magic.engine, magic.item, 'prefix').length, 0);
  assert.ok(availableFamilies(magic.engine, magic.item, 'suffix').length);
});

test('Workshop handoffs keep exact rolls and explain pending items without offering them for equip', () => {
  const base = data.catalog.bases.find(row => row.name === 'Rawhide Belt')!;
  const engine = createEngine(data.catalog, base);
  const session = startWorkshop(engine, 85, 42, 'rare');
  const source = { id: 's0', engine, revision: 1, step: session.step, label: 'Belt', item: session.item };
  const ready = workshopCopy(source);
  assert.deepEqual(ready.item?.rawExplicitRolls, session.item.modifiers.map(({ id, values }) => ({ id, values })));
  const result = session.apply('Preserved Collarbone');
  assert.ok(result.ok);
  const pending = workshopCopy({ ...source, item: session.item, step: session.step });
  assert.match(pending.reason!, /pending Abyss/);
  assert.equal(pending.item, undefined);
  assert.equal(sourceRows('off-hand', catalog.bases, catalog.uniques, [ready], [], false).Workshop.length, 0);
  assert.equal(sourceRows('belt', catalog.bases, catalog.uniques, [ready], [], false).Workshop.length, 1);
});
