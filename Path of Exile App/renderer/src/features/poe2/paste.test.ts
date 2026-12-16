import assert from 'node:assert/strict';
import test from 'node:test';
import { parseItem } from './interop/paste.ts';
import type { ItemCatalogData, ItemRecord } from './items-types.ts';

const base = {
  id: 'test/wand', name: 'Ashen Wand', baseType: 'Ashen Wand', itemClass: 'Wand', category: 'Wand',
  rarity: 'Normal', family: 'wand', baseId: 'test/wand', variants: [], tags: [], level: 1,
  dropLevel: 1, requirements: { level: 1, strength: 0, dexterity: 0, intelligence: 0 },
  baseStats: {}, implicit: [], explicit: [], modifiers: [], properties: [], modPool: [], modPoolGroups: [],
  allowedSlots: ['weapon'], icon: null, source: { dataset: 'test', recordId: 'test/wand' }, search: 'ashen wand',
} as ItemRecord;
const catalog = { bases: [base], uniques: [] } as unknown as ItemCatalogData;

test('clipboard paste uses an exact base and preserves unmodeled lines as unresolved', () => {
  const parsed = parseItem('Rarity: Rare\nTest Wand\nAshen Wand\n--------\nItem Level: 10\n+10 to Strength\nLocal damage roll', catalog);
  assert.equal(parsed.instance.baseId, 'test/wand');
  assert.equal(parsed.instance.itemLevel, 10);
  assert.equal(parsed.instance.explicit.length, 1);
  assert.deepEqual(parsed.unknown, ['Local damage roll']);
  assert.equal(parsed.instance.clipboardText?.includes('Local damage roll'), true);
});

test('clipboard paste rejects wrong separators, ambiguous bases and oversized input', () => {
  assert.throws(() => parseItem('Rarity: Normal\nAshen Wand', catalog));
  assert.throws(() => parseItem('Rarity: Normal\nAshen Wand\nAshen Wand\n-----\n', catalog));
  assert.throws(() => parseItem('x'.repeat(16001), catalog));
  assert.throws(() => parseItem('Rarity: Unique\nAshen Wand\nAshen Wand\n-----\n', catalog));
});
