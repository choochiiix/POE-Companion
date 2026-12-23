import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CURRENCIES, SeededRng, canApply, createEngine, createItem,
  eligibleModsForCurrency, minimumLevel, parseCatalog,
} from '../poe2/engine.ts';
import { CraftSession } from '../poe2/session.ts';
import type { Currency } from '../poe2/engine.ts';

function fixture(itemClass = 'Sword') {
  const rows = [
    ['p1', 'physical', 'prefix', 1], ['p2', 'physical', 'prefix', 40],
    ['p3', 'physical', 'prefix', 80], ['s1', 'resistance', 'suffix', 1],
    ['s2', 'resistance', 'suffix', 25], ['s3', 'resistance', 'suffix', 40],
    ['s4', 'resistance', 'suffix', 75], ['p4', 'speed', 'prefix', 20],
  ] as const;
  const base = {
    id: 'base', name: 'Base', baseType: 'Base', itemClass, category: 'Equipment',
    tags: ['equipment'], allowedSlots: [], level: 1, dropLevel: 1, requirements: {},
    baseStats: {}, implicit: [], explicit: [], icon: null, source: {},
    modPool: rows.map(([id]) => id),
    modPoolLinks: rows.map(([id, family, affixType, requiredItemLevel]) =>
      ({ id, family, affixType, requiredItemLevel })),
  };
  const mods = rows.map(([id, family, affixType]) => ({
    id, name: family, text: family, domain: 'item', affixType, groups: [family],
    tags: [], requiredLevel: 1, spawnWeights: [{ tag: 'equipment', weight: 1 }],
    levelRange: null, tier: null, stats: [{ id: family, min: 1, max: 9 }], sourceRecord: {},
  }));
  const catalog = parseCatalog({ game: 'poe2', patch: 'test', bases: [base], mods });
  const parsedBase = catalog.bases[0]!;
  return { engine: createEngine(catalog, parsedBase), base: parsedBase };
}

test('enhanced currency floors and highest available family tier respect item level', () => {
  const { engine, base } = fixture();
  const normal = createItem(base, 50);
  const ids = (currency: Currency) => eligibleModsForCurrency(engine, { ...normal, rarity: 'magic' }, currency)
    .map(({ mod }) => mod.id);
  assert.equal(CURRENCIES.length, 19);
  assert.equal(minimumLevel('greater-transmutation'), 44);
  assert.equal(minimumLevel('perfect-augmentation'), 70);
  assert.equal(minimumLevel('greater-regal'), 35);
  assert.equal(minimumLevel('perfect-chaos'), 50);
  assert.deepEqual(ids('greater-transmutation'), ['p2', 's3', 'p4']);
  assert.deepEqual(ids('perfect-transmutation'), ['p2', 's3', 'p4']);
  const high = { ...createItem(base, 90), rarity: 'magic' as const };
  assert.deepEqual(eligibleModsForCurrency(engine, high, 'perfect-transmutation').map(({ mod }) => mod.id),
    ['p3', 's4', 'p4']);
});

test('tiered orbs share rarity rules and undo restores item, spend and random stream', () => {
  const { engine, base } = fixture();
  const session = new CraftSession(engine, createItem(base, 90), new SeededRng(31));
  assert.equal(canApply(engine, session.item, 'perfect-exalted').ok, false);
  assert.equal(session.apply('perfect-transmutation').ok, true);
  assert.ok(['p3', 's4', 'p4'].includes(session.item.modifiers[0]!.id));
  assert.equal(session.apply('greater-augmentation').ok, true);
  assert.equal(session.apply('perfect-regal').ok, true);
  const expected = session.item;
  assert.equal(session.undo(), true);
  assert.equal(session.undo(), true);
  assert.equal(session.undo(), true);
  assert.deepEqual(session.spent, {});
  session.apply('perfect-transmutation');
  session.apply('greater-augmentation');
  session.apply('perfect-regal');
  assert.deepEqual(session.item, expected);
});

test('fractured modifiers cannot be removed or divined and jewels have four slots', () => {
  const { engine, base } = fixture('Jewel');
  const item = {
    ...createItem(base, 90, 'rare'),
    modifiers: [{ id: 'p3', values: { physical: 2 } }],
    fracturedId: 'p3',
  };
  assert.equal(canApply(engine, item, 'chaos').ok, false);
  assert.equal(canApply(engine, item, 'perfect-chaos').ok, false);
  assert.equal(canApply(engine, item, 'annulment').ok, false);
  assert.equal(canApply(engine, item, 'divine').ok, false);
  const session = new CraftSession(engine, {
    ...item, modifiers: [...item.modifiers, { id: 's4', values: { resistance: 4 } }],
  }, new SeededRng(5));
  assert.equal(session.apply('divine').ok, true);
  assert.deepEqual(session.item.modifiers[0], item.modifiers[0]);
  assert.equal(session.apply('annulment').ok, true);
  assert.deepEqual(session.item.modifiers, item.modifiers);
  assert.equal(canApply(engine, {
    ...item, modifiers: [{ id: 'p3', values: {} }, { id: 'p4', values: {} }],
  }, 'exalted').ok, false, 'a forged roll cannot bypass validation');
  const filled = { ...item, modifiers: [...item.modifiers, { id: 'p4', values: { speed: 2 } }] };
  assert.equal(canApply(engine, filled, 'exalted').ok, true);
  assert.equal(eligibleModsForCurrency(engine, filled, 'exalted').some(({ mod }) => mod.affixType === 'prefix'), false);
});

test('enhanced chaos replaces one unlocked modifier using its own floor', () => {
  const { engine, base } = fixture();
  const original = {
    ...createItem(base, 90, 'rare'),
    modifiers: [{ id: 'p3', values: { physical: 3 } }, { id: 's1', values: { resistance: 4 } }],
    fracturedId: 'p3',
  };
  const session = new CraftSession(engine, original, new SeededRng(7));
  assert.equal(session.apply('perfect-chaos').ok, true);
  assert.equal(session.item.modifiers.length, 2);
  assert.deepEqual(session.item.modifiers[0], original.modifiers[0]);
  assert.ok(['s4', 'p4'].includes(session.item.modifiers[1]!.id));
  const expected = session.item;
  assert.equal(session.undo(), true);
  assert.equal(session.apply('perfect-chaos').ok, true);
  assert.deepEqual(session.item, expected);
});
