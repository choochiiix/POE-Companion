import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { createDraft, structuredSnapshot } from '../item-editor/item-bridge.ts';
import { resistanceRollThreshold } from './roll-threshold.ts';

const read = (name: string) => JSON.parse(readFileSync(new URL('../../../../public/poe2/' + name + '.json', import.meta.url), 'utf8'));
const items = read('items/items');
const catalog = parseCatalog(items);
const itemData = { catalog, uniques: items.uniques, augments: read('augments/index').entries };
const data = { items, tree: read('tree/tree'), characters: read('character/classes'), skills: read('skills/data') };
const seed = JSON.parse(readFileSync(new URL('../intelligence/doctor-supported-fixture.json', import.meta.url), 'utf8'));
const encounter = { penalty: -30, enemy: 0 };
const goals = { life: 3069, fire: 75, cold: 75, lightning: 75 };

function item(cold: number) {
  const base = catalog.bases.find(row => row.name === 'Iron Ring')!;
  const draft = createDraft(itemData, base.id, 82);
  return structuredSnapshot(itemData, { ...draft, modifiers: [
    { id: 'IncreasedLife8', values: { base_maximum_life: 120 } },
    { id: 'Strength7', values: { additional_strength: 28 } },
    { id: 'ColdResist6', values: { 'base_cold_damage_resistance_%': cold } },
  ] }).item;
}

test('Cold threshold enumerates the real 31–35 tier and fully evaluates the candidate and adjacent miss', () => {
  const base = catalog.bases.find(row => row.name === 'Iron Ring')!;
  const current = { ...seed, equipment: { ...seed.equipment,
    'ring-two': structuredSnapshot(itemData, { ...createDraft(itemData, base.id, 82), modifiers: [
      { id: 'IncreasedLife7', values: { base_maximum_life: 110 } },
      { id: 'Strength7', values: { additional_strength: 30 } },
      { id: 'ColdResist6', values: { 'base_cold_damage_resistance_%': 35 } },
    ] }).item,
  } };
  const result = resistanceRollThreshold(current, item(31), 'ring-two', 'cold', data, encounter, goals, true);
  assert.ok(result);
  assert.equal(result.minimum, 31);
  assert.equal(result.maximum, 35);
  assert.equal(result.threshold, 35);
  assert.deepEqual(result.trials.map(row => row.status), ['miss', 'miss', 'miss', 'miss', 'met']);
  assert.equal(result.adjacentFail?.checks.find(row => row.key === 'cold')?.value, 74);
  assert.equal(result.atThreshold?.checks.find(row => row.key === 'cold')?.value, 75);
  assert.equal(result.atThreshold?.checks.find(row => row.key === 'life')?.value, 3074);
  assert.equal(result.capNote, 'Effective cold reaches its 75% maximum. More Cold from other sources can raise the uncapped total without raising effective resistance.');
  assert.equal(result.nonMonotone, false);
});

test('threshold is withheld when there is more than one candidate modifier for the same resistance', () => {
  const multiple = item(31) as Record<string, unknown>;
  multiple.rawExplicitRolls = [
    { id: 'ColdResist6', values: { 'base_cold_damage_resistance_%': 31 } },
    { id: 'ColdResist5', values: { 'base_cold_damage_resistance_%': 30 } },
  ];
  assert.equal(resistanceRollThreshold(seed, multiple, 'ring-two', 'cold', data, encounter, goals, true), undefined);
});
