import assert from 'node:assert/strict';
import test from 'node:test';
import type { Engine, Item } from '../poe2/engine.ts';
import { effectiveModifierValues, meets } from '../poe2/objective.ts';

const emptyEngine = { byId: new Map() } as unknown as Engine;

const item = (mods: Item['modifiers'], fracturedId?: string): Item => ({
  base: { id: 'test', name: 'Test', itemClass: 'Ring', tags: [], baseType:'Ring', category:'Ring', rarity:'Normal',
    level:1, dropLevel:1, requirements:{}, allowedSlots:['ring-one'], baseStats:{}, implicit:[],
    explicit:[], modPool:[], icon:null, source:{} },
  itemLevel: 80, rarity: 'rare', modifiers: mods, sockets: [],
  ...(fracturedId ? { fracturedId } : {}),
});

test('objective requires every group but accepts any target in a group', () => {
  const crafted = item([{ id: 'life', values: { life: 40 } }, { id: 'cold', values: { cold: 30 } }]);
  assert.equal(meets(emptyEngine, crafted, [[{ statId: 'life', minimum: 35 }, { statId: 'life', minimum: 40 }], [{ statId: 'cold', minimum: 25 }]]), true);
  assert.equal(meets(emptyEngine, crafted, [[{ statId: 'life', minimum: 35 }], [{ statId: 'cold', minimum: 35 }]]), false);
});

test('objective accepts a higher rolled tier and enforces an optional modifier ID', () => {
  const crafted = item([{ id: 'life-high', values: { life: 55 } }]);
  assert.equal(meets(emptyEngine, crafted, [[{ statId: 'life', minimum: 50, modId: 'life-high' }]]), true);
  assert.equal(meets(emptyEngine, crafted, [[{ statId: 'life', minimum: 50, modId: 'life-low' }]]), false);
});

test('objective preserves fracture identity and exact values', () => {
  const original = item([{ id: 'fractured-life', values: { life: 30, extra: 2 } }], 'fractured-life');
  assert.equal(meets(emptyEngine, original, [], original), true);
  assert.equal(meets(emptyEngine, item([{ id: 'fractured-life', values: { life: 31, extra: 2 } }], 'fractured-life'), [], original), false);
  assert.equal(meets(emptyEngine, item([{ id: 'fractured-life', values: { life: 30, extra: 2 } }]), [], original), false);
  assert.equal(meets(emptyEngine, item([{ id: 'fractured-life', values: { life: 30, extra: 2 } }], 'other'), [], original), false);
});

test('effective values scale only modifiers matching the item Catalyst quality', () => {
  const crafted = { ...item([
    { id: 'life', values: { life: 40 } },
    { id: 'cold', values: { cold: 30 } },
  ]), quality: 20, qualityType: 'Flesh Catalyst' };
  const engine = { byId: new Map([
    ['life', { id: 'life', tags: ['life'] }],
    ['cold', { id: 'cold', tags: ['cold'] }],
  ]) } as unknown as Engine;
  assert.deepEqual(effectiveModifierValues(engine, crafted, 0), { life: 48 });
  assert.deepEqual(effectiveModifierValues(engine, crafted, 1), { cold: 30 });
  assert.equal(meets(engine, crafted, [[{ statId: 'life', minimum: 48 }]]), true);
  assert.equal(meets(engine, crafted, [[{ statId: 'life', minimum: 49 }]]), false);
});

test('effective values include validated explicit Sanctification scaling', () => {
  const crafted = { ...item([{ id: 'life', values: { life: 40 } }]), special: { sanctified: true },
    sanctification: { sourceId: 'Metadata/Items/Currency/OmenOnDivineSanctify' as const, oddsModel: 'uniform-legal-sample' as const,
      rolls: [{ scope: 'explicit' as const, index: 0, modifierId: 'life', values: { life: 40 }, multiplierPercent: 120 }] } };
  const engine = { byId: new Map([['life', { id: 'life', tags: ['life'] }]]) } as unknown as Engine;
  assert.deepEqual(effectiveModifierValues(engine, crafted, 0), { life: 48 });
  assert.equal(meets(engine, crafted, [[{ statId: 'life', minimum: 48 }]]), true);
});
