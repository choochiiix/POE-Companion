import assert from 'node:assert/strict';
import test from 'node:test';
import type { Item } from '../poe2/engine.ts';
import { meets } from '../poe2/objective.ts';

const item = (mods: Item['modifiers'], fracturedId?: string): Item => ({
  base: { id: 'test', name: 'Test', itemClass: 'Ring', tags: [], baseType:'Ring', category:'Ring', rarity:'Normal',
    level:1, dropLevel:1, requirements:{}, allowedSlots:['ring-one'], baseStats:{}, implicit:[],
    explicit:[], modPool:[], icon:null, source:{} },
  itemLevel: 80, rarity: 'rare', modifiers: mods, sockets: [],
  ...(fracturedId ? { fracturedId } : {}),
});

test('objective requires every group but accepts any target in a group', () => {
  const crafted = item([{ id: 'life', values: { life: 40 } }, { id: 'cold', values: { cold: 30 } }]);
  assert.equal(meets(crafted, [[{ statId: 'life', minimum: 35 }, { statId: 'life', minimum: 40 }], [{ statId: 'cold', minimum: 25 }]]), true);
  assert.equal(meets(crafted, [[{ statId: 'life', minimum: 35 }], [{ statId: 'cold', minimum: 35 }]]), false);
});

test('objective accepts a higher rolled tier and enforces an optional modifier ID', () => {
  const crafted = item([{ id: 'life-high', values: { life: 55 } }]);
  assert.equal(meets(crafted, [[{ statId: 'life', minimum: 50, modId: 'life-high' }]]), true);
  assert.equal(meets(crafted, [[{ statId: 'life', minimum: 50, modId: 'life-low' }]]), false);
});

test('objective preserves fracture identity and exact values', () => {
  const original = item([{ id: 'fractured-life', values: { life: 30, extra: 2 } }], 'fractured-life');
  assert.equal(meets(original, [], original), true);
  assert.equal(meets(item([{ id: 'fractured-life', values: { life: 31, extra: 2 } }], 'fractured-life'), [], original), false);
  assert.equal(meets(item([{ id: 'fractured-life', values: { life: 30, extra: 2 } }]), [], original), false);
  assert.equal(meets(item([{ id: 'fractured-life', values: { life: 30, extra: 2 } }], 'other'), [], original), false);
});
