import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import test from 'node:test';
import { filterItems, initialItemFilters, makeItemInstance } from './items-model.ts';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const catalogPath = path.join(appRoot, 'renderer/public/poe2/items/items.json');
const catalogBytes = await readFile(catalogPath);
const catalog = JSON.parse(catalogBytes);

test('item catalog covers the pinned released gear scope and linked modifier pools', () => {
  assert.equal(catalog.game, 'poe2');
  assert.equal(catalog.patch, '1.0.0.2.8');
  assert.equal(catalog.bases.length, catalog.counts.bases);
  assert.equal(catalog.uniques.length, catalog.counts.uniques);
  assert.equal(catalog.mods.length, catalog.counts.mods);
  assert.ok(catalog.bases.length > 1_000);
  assert.ok(catalog.uniques.length > 400);

  const modIds = new Set(catalog.mods.map(mod => mod.id));
  assert.equal(modIds.size, catalog.mods.length);
  for (const base of catalog.bases) {
    assert.equal(new Set(base.modPool).size, base.modPool.length, `${base.id} has duplicate pool mods`);
    assert.ok(base.modPool.every(id => modIds.has(id)), `${base.id} has an unresolved modifier`);
    assert.ok(base.modPoolLinks.every(link => base.modPool.includes(link.id)), `${base.id} has a dangling eligibility link`);
    assert.ok(base.modPoolLinks.every(link => Number.isFinite(link.requiredItemLevel) && link.requiredItemLevel >= 0));
  }
  assert.ok(catalog.report.artwork.missing > 0);
  assert.equal(catalog.report.artwork.missing, catalog.report.artwork.missingIds.length);
});

test('unique variants normalize multi-variant lines and keep readable text', () => {
  const blackbraid = catalog.uniques.find(item => item.name === 'Blackbraid');
  assert.ok(blackbraid);
  assert.deepEqual(blackbraid.variants.map(variant => variant.label), ['Pre 0.1.1', 'Pre 0.3.0', 'Current']);
  assert.ok(blackbraid.variants.every(variant => variant.explicit.every(line => !/\{(?:variant|tags):/.test(line.text))));
  assert.ok(blackbraid.variants[1].explicit.some(line => line.text.includes('+10% to all Elemental Resistances')));
});

test('unique item filter and equip instance retain the selected variant', () => {
  const blackbraid = catalog.uniques.find(item => item.name === 'Blackbraid');
  const current = blackbraid.variants.find(variant => variant.label === 'Current');
  const result = filterItems([blackbraid], {
    mode: 'unique', search: 'elemental resistances', category: '', itemClass: '', rarity: 'Unique',
    tag: '', attribute: '', maxLevel: '',
  });
  assert.equal(result.length, 1);
  const instance = makeItemInstance(blackbraid, current);
  assert.equal(instance.variant, 'Current');
  assert.ok(instance.explicit.some(line => line.text.includes('all Elemental Resistances')));
});

test('base slot eligibility follows one-hand and two-hand source classes', () => {
  const oneHanded = catalog.bases.find(item => item.itemClass === 'One Hand Sword');
  const twoHanded = catalog.bases.find(item => item.itemClass === 'Two Hand Sword');
  assert.deepEqual(oneHanded.allowedSlots, ['main-hand', 'off-hand']);
  assert.deepEqual(twoHanded.allowedSlots, ['main-hand']);
});

test('item provenance matches the generated catalog digest', async () => {
  const provenancePath = path.join(appRoot, 'data-sources/poe2/items/provenance.json');
  const provenance = JSON.parse(await readFile(provenancePath, 'utf8'));
  const output = provenance.outputs.find(item => item.path === 'renderer/public/poe2/items/items.json');
  assert.ok(output);
  assert.equal(output.bytes, catalogBytes.length);
  assert.equal(output.sha256, createHash('sha256').update(catalogBytes).digest('hex'));
  assert.ok(provenance.inputs.some(input => input.path === 'raw/base_items.json'));
  assert.ok(provenance.inputs.some(input => input.path === 'pob2-provenance.json'));
});

test('weapon glyph filters handle linked weapons and unlinked unique bases', () => {
  for (const [category, expected, excluded] of [['One-handed', 'Wand', 'Bow'], ['Two-handed', 'Bow', 'Wand']]) {
    const result = filterItems(catalog.uniques, { ...initialItemFilters, category });
    assert.equal(result.filter(row => row.category === expected).length,
      catalog.uniques.filter(row => row.category === expected).length);
    assert.ok(result.every(row => row.category !== excluded));
  }
});
