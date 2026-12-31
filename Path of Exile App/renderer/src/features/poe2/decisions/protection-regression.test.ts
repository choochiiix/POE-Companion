import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createDraft, structuredSnapshot } from '../item-editor/item-bridge.ts';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { compareAllWithProtection, compareItem, compareItemWithProtection } from './compare.ts';
import { decisionPlanContextIsStale } from './plan-model.ts';

const read = (name: string) => JSON.parse(readFileSync(new URL('../../../../public/poe2/' + name + '.json', import.meta.url), 'utf8'));
const items = read('items/items');
const catalog = parseCatalog(items);
const itemData = { catalog, uniques: items.uniques, augments: read('augments/index').entries };
const data = { items, tree: read('tree/tree'), characters: read('character/classes'), skills: read('skills/data') };
const fixture = JSON.parse(readFileSync(new URL('../intelligence/doctor-supported-fixture.json', import.meta.url), 'utf8'));
const goals = { life: 2500 };
const encounter = { penalty: -30, enemy: 0 };

function rareAmulet() {
  const originalBase = fixture.equipment.amulet.baseId;
  const base = catalog.bases.find(row => row.id === originalBase);
  assert.ok(base, 'Yoke base must resolve in the installed catalog');
  const draft = createDraft(itemData, base.id, 82);
  return structuredSnapshot(itemData, { ...draft, modifiers: [
    { id: 'IncreasedLife8', values: { base_maximum_life: 120 } },
    { id: 'Strength7', values: { additional_strength: 28 } },
    { id: 'ColdResist6', values: { 'base_cold_damage_resistance_%': 31 } },
  ] }).item;
}

function interactionBuild(combined: boolean) {
  const build = structuredClone(fixture);
  const unique = (id: string, variantId: string, name: string) => ({
    itemId: id, baseId: items.uniques.find((row: { id: string }) => row.id === id)?.baseId,
    baseType: catalog.bases.find(row => row.id === items.uniques.find((uniqueRow: { id: string }) => uniqueRow.id === id)?.baseId)?.baseType,
    itemClass: items.uniques.find((row: { id: string }) => row.id === id)?.itemClass,
    rarity: 'Unique', variantId, name,
    requirements: items.uniques.find((row: { id: string }) => row.id === id)?.requirements,
    itemLevel: 82, level: 1, explicit: [],
    implicit: catalog.bases.find(row => row.id === items.uniques.find((uniqueRow: { id: string }) => uniqueRow.id === id)?.baseId)?.implicit ?? [],
    modifiers: [], tags: [],
    baseStats: catalog.bases.find(row => row.id === items.uniques.find((uniqueRow: { id: string }) => uniqueRow.id === id)?.baseId)?.baseStats ?? {},
  });
  build.equipment.amulet = unique('unique:270', 'variant-2', 'Yoke of Suffering');
  if (combined) build.weaponSets[1] = {
    ...build.weaponSets[1],
    'main-hand': unique('unique:345', 'variant-2', 'Voltaxic Rift'),
    'off-hand': unique('unique:254', 'variant-2', 'Beyond Reach'),
  };
  return build;
}

test('protection-aware item decisions retain requirements and distinguish Yoke-only from combined setup', () => {
  const item = rareAmulet();
  const yokeOnly = interactionBuild(false);
  const baselineSnapshot = JSON.stringify(yokeOnly);
  const raw = compareItem(yokeOnly, item, 'amulet', data, encounter, goals);
  assert.equal(compareItemWithProtection(yokeOnly, item, 'amulet', data, encounter, goals, false).status, raw.status);
  const protectedResult = compareItemWithProtection(yokeOnly, item, 'amulet', data, encounter, goals, true);
  assert.equal(raw.status, 'unknown');
  assert.equal(protectedResult.status, 'miss');
  assert.equal(protectedResult.blocker, 'requirements');
  assert.match(protectedResult.reasons.join(' '), /Yoke of Suffering.*removed/);
  assert.equal(JSON.stringify(yokeOnly), baselineSnapshot, 'Preview changed the saved build');

  const combined = interactionBuild(true);
  const combinedRaw = compareItem(combined, item, 'amulet', data, encounter, goals);
  const combinedProtected = compareItemWithProtection(combined, item, 'amulet', data, encounter, goals, true);
  assert.equal(combinedRaw.status, 'miss', combinedRaw.reasons.join(' | '));
  assert.equal(combinedProtected.status, 'miss');
  assert.equal(combinedProtected.blocker, 'requirements');
  assert.match(combinedProtected.reasons.join(' '), /requirement|requirement|requirements/i);
  assert.match(combinedRaw.reasons.join(' '), /Life/);
  assert.match(combinedProtected.reasons.join(' '), /Yoke of Suffering.*removed/);
  assert.equal(compareItemWithProtection(combined, item, 'amulet', data, encounter, goals, false).status, combinedRaw.status);
});

test('shared multi-slot decision applies interaction protection while retaining requirement errors', () => {
  const build = interactionBuild(true);
  const rows = compareAllWithProtection(build, rareAmulet(), data, encounter, goals, true);
  const amulet = rows.find(row => row.slot === 'amulet');
  assert.ok(amulet);
  assert.equal(amulet.status, 'miss', amulet.reasons.join(' | '));
  assert.equal(amulet.blocker, 'requirements');
  assert.match(amulet.reasons.join(' '), /Yoke of Suffering.*removed/);

  const malformed = compareItemWithProtection(build,
    { ...rareAmulet(), requirements: {} }, 'amulet', data, encounter, goals, true);
  assert.equal(malformed.status, 'unknown');
});

test('item plans become stale when the protected interaction preference changes', () => {
  const plan = { buildId: 'x', name: 'plan', slot: 'amulet', item: {}, goals, rolls: {}, baseId: 'a',
    itemLevel: 82, snapshot: 's', set: 1, encounter, protectInteractions: true } as const;
  const build = { level: 100 };
  const baseline = JSON.stringify(build);
  assert.equal(decisionPlanContextIsStale(plan, baseline, build, encounter, goals, true), false);
  assert.equal(decisionPlanContextIsStale(plan, baseline, build, encounter, goals, false), true);
  assert.equal(decisionPlanContextIsStale({ ...plan, protectInteractions: undefined }, baseline,
    build, encounter, goals, false), false);
});
