import assert from 'node:assert/strict';
import test from 'node:test';
import { socketAugment } from '../poe2/engine.ts';
import {
  CURRENCIES,
  CraftSession,
  SeededRng,
  canApply,
  createEngine,
  createItem,
  eligibleMods,
  maxSocketCount,
  openAffixCount,
  parseCatalog,
  type Catalog,
  type Item,
} from '../poe2/index.ts';

function fixture(): Catalog {
  return parseCatalog({
    game: 'poe2',
    patch: 'test',
    bases: [{
      id: 'base', name: 'Iron Greatsword', baseType: 'Iron Greatsword', itemClass: 'Two Hand Sword',
      category: 'Weapon', rarity: 'normal', tags: ['weapon', 'sword', 'two_hand_weapon'],
      level: 1, dropLevel: 1, requirements: { level: 1, strength: 3 }, allowedSlots: ['main-hand'],
      baseStats: {}, implicit: [], explicit: [], modPool: ['p1', 'p2', 'p3', 's1', 's2', 's3', 'low', 'wrong-tag', 'wrong-domain'],
      modPoolLinks: [
        ...['p1', 'p2'].map((id) => ({ id, requiredItemLevel: 1, affixType: 'prefix', family: 'shared-physical' })),
        ...['p3', 's1', 's2', 's3', 'wrong-tag', 'wrong-domain'].map((id) => ({ id, requiredItemLevel: 1, family: id })),
        { id: 'low', requiredItemLevel: 10, family: 'high-level' },
      ],
      icon: null, source: {},
    }],
    mods: [
      { id: 'p1', name: 'Physical Damage', text: 'Adds physical damage', domain: 'item', affixType: 'prefix', groups: [], tags: [], requiredLevel: 1, spawnWeights: [{ tag: 'weapon', weight: 1 }], levelRange: { min: 1, max: 1 }, tier: '1', stats: [{ id: 'physical_damage', min: 1, max: 3 }], sourceRecord: {} },
      { id: 'p2', name: 'Added Physical', text: 'Adds physical damage', domain: 'item', affixType: 'prefix', groups: [], tags: [], requiredLevel: 1, spawnWeights: [{ tag: 'weapon', weight: 1 }], levelRange: { min: 1, max: 1 }, tier: '2', stats: [], sourceRecord: {} },
      { id: 'p3', name: 'Attack Speed', text: 'Increased attack speed', domain: 'item', affixType: 'prefix', groups: ['attack_speed'], tags: [], requiredLevel: 1, spawnWeights: [{ tag: 'weapon', weight: 1 }], levelRange: { min: 1, max: 1 }, tier: '1', stats: [], sourceRecord: {} },
      { id: 's1', name: 'Accuracy', text: 'Accuracy rating', domain: 'item', affixType: 'suffix', groups: ['accuracy'], tags: [], requiredLevel: 1, spawnWeights: [{ tag: 'weapon', weight: 1 }], levelRange: { min: 1, max: 1 }, tier: '1', stats: [], sourceRecord: {} },
      { id: 's2', name: 'Critical Chance', text: 'Critical chance', domain: 'item', affixType: 'suffix', groups: ['critical'], tags: [], requiredLevel: 1, spawnWeights: [{ tag: 'weapon', weight: 1 }], levelRange: { min: 1, max: 1 }, tier: '1', stats: [], sourceRecord: {} },
      { id: 's3', name: 'Mana', text: 'Mana', domain: 'item', affixType: 'suffix', groups: ['mana'], tags: [], requiredLevel: 1, spawnWeights: [{ tag: 'weapon', weight: 1 }], levelRange: { min: 1, max: 1 }, tier: '1', stats: [], sourceRecord: {} },
      { id: 'low', name: 'High tier', text: 'Unavailable', domain: 'item', affixType: 'suffix', groups: ['low'], tags: [], requiredLevel: 1, spawnWeights: [{ tag: 'weapon', weight: 1 }], levelRange: { min: 1, max: 10 }, tier: '1', stats: [], sourceRecord: {} },
      { id: 'wrong-tag', name: 'Wrong tag', text: 'Unavailable', domain: 'item', affixType: 'suffix', groups: ['wrong_tag'], tags: [], requiredLevel: 1, spawnWeights: [{ tag: 'armour', weight: 1 }], levelRange: { min: 1, max: 1 }, tier: '1', stats: [], sourceRecord: {} },
      { id: 'wrong-domain', name: 'Wrong domain', text: 'Unavailable', domain: 'character', affixType: 'suffix', groups: ['wrong_domain'], tags: [], requiredLevel: 1, spawnWeights: [{ tag: 'weapon', weight: 1 }], levelRange: { min: 1, max: 1 }, tier: '1', stats: [], sourceRecord: {} },
    ],
  });
}

test('PoE2 catalog boundary rejects broken references and duplicate identities', () => {
  const raw = fixture();
  assert.equal(raw.patch, 'test');
  assert.throws(() => parseCatalog({ ...raw, bases: [{ ...raw.bases[0], modPool: ['missing'], modPoolLinks: [] }] }), /references missing modifier/);
  assert.throws(() => parseCatalog({ ...raw, bases: [{ ...raw.bases[0], modPoolLinks: [...raw.bases[0]!.modPoolLinks!, raw.bases[0]!.modPoolLinks![0]!] }] }), /duplicate modifier link/);
  assert.throws(() => parseCatalog({ ...raw, game: 'poe1' }), /Expected a PoE2/);
});

test('eligible affixes respect item level, item tags, domain, affix capacity and modifier groups', () => {
  const catalog = fixture();
  const base = catalog.bases[0]!;
  const engine = createEngine(catalog, base);
  const normal = createItem(base, 5);
  assert.deepEqual(eligibleMods(engine, normal), []);
  assert.equal(canApply(engine, normal, 'transmutation').ok, true);

  const session = new CraftSession(engine, normal, new SeededRng(1));
  assert.equal(session.apply('transmutation').ok, true);
  assert.equal(session.item.rarity, 'magic');
  assert.equal(openAffixCount(engine, session.item), 1);
  const withPhysical = { ...session.item, modifiers: [{ id: 'p1', values: {} }] };
  assert.equal(eligibleMods(engine, withPhysical).some(({ mod }) => mod.id === 'p2'), false);
  assert.equal(eligibleMods(engine, session.item).some(({ mod }) => ['low', 'wrong-tag', 'wrong-domain'].includes(mod.id)), false);
  assert.equal(canApply(engine, session.item, 'augmentation').ok, true);
  assert.equal(canApply(engine, session.item, 'regal').ok, true);
});

test('currency operations obey rarity and affix limits and rejected operations do not mutate sessions', () => {
  const catalog = fixture();
  const base = catalog.bases[0]!;
  const engine = createEngine(catalog, base);
  const session = new CraftSession(engine, createItem(base, 5), new SeededRng(8));
  assert.equal(session.apply('augmentation').ok, false);
  assert.equal(session.history.length, 0);
  assert.equal(session.item.rarity, 'normal');

  assert.equal(session.apply('transmutation').ok, true);
  assert.equal(session.apply('augmentation').ok, true);
  assert.equal(openAffixCount(engine, session.item), 0);
  assert.match((canApply(engine, session.item, 'augmentation') as { reason: string }).reason, /no open affix slot/);
  assert.equal(session.apply('regal').ok, true);
  assert.equal(session.item.rarity, 'rare');
  assert.equal(session.item.modifiers.length, 3);
  assert.equal(canApply(engine, session.item, 'exalted').ok, true);
  assert.equal(session.apply('exalted').ok, true);
  assert.equal(session.item.modifiers.length, 4);
  assert.equal(new Set(CURRENCIES.map(row => row.id)).size, 19);
});

test('undo restores the exact item and seeded random stream for deterministic replay', () => {
  const catalog = fixture();
  const base = catalog.bases[0]!;
  const engine = createEngine(catalog, base);
  const session = new CraftSession(engine, createItem(base, 5), new SeededRng(314));
  session.apply('transmutation');
  session.apply('augmentation');
  const expected = session.item;
  assert.equal(session.undo(), true);
  assert.equal(session.undo(), true);
  assert.equal(session.item.rarity, 'normal');
  session.apply('transmutation');
  session.apply('augmentation');
  assert.deepEqual(session.item, expected);
  assert.equal(session.undo(), true);
  assert.equal(session.undo(), true);
  assert.equal(session.undo(), false);
});

test('Alchemy, Chaos, Annulment and Divine apply only their supported item transformations', () => {
  const catalog = fixture();
  const base = catalog.bases[0]!;
  const engine = createEngine(catalog, base);
  const session = new CraftSession(engine, createItem(base, 5), new SeededRng(99));
  assert.equal(canApply(engine, session.item, 'alchemy').ok, true);
  assert.equal(session.apply('alchemy').ok, true);
  assert.equal(session.item.rarity, 'rare');
  assert.equal(session.item.modifiers.length, 4);
  assert.equal(session.apply('chaos').ok, true);
  assert.equal(session.item.modifiers.length, 4);
  assert.equal(session.apply('annulment').ok, true);
  assert.equal(session.item.modifiers.length, 3);

  const rolled = { ...createItem(base, 5, 'rare'), modifiers: [{ id: 'p1', values: { physical_damage: 1 } }] };
  const divine = new CraftSession(engine, rolled, new SeededRng(22));
  assert.equal(canApply(engine, divine.item, 'divine').ok, true);
  assert.equal(divine.apply('divine').ok, true);
  assert.ok(divine.item.modifiers[0]!.values.physical_damage! >= 1);
  assert.ok(divine.item.modifiers[0]!.values.physical_damage! <= 3);
});

test('augment socket caps follow equipment class and socket-bound augments cannot be replaced', () => {
  const catalog = fixture();
  const base = catalog.bases[0]!;
  const engine = createEngine(catalog, base);
  const item: Item = createItem(base, 5);
  assert.equal(maxSocketCount(item), 2);
  const session = new CraftSession(engine, item, new SeededRng(1));
  session.apply('artificer');
  const forged = { id: 'bound', name: 'Bound Augment', effects: [], icon: null, socketBound: true };
  assert.throws(() => session.socket(forged, 0), /unknown|canonical|pinned|available/i);
  const rune = { ...forged, id: 'Metadata/Items/SoulCores/RuneFire' };
  session.socket(rune, 0);
  const actual = session.item.sockets[0]!;
  assert.notEqual(actual.name, forged.name);
  assert.ok(actual.effects.length);
  const locked = { ...session.item, sockets: [{ ...actual, socketBound: true }] };
  assert.throws(() => socketAugment(locked, rune, 0), /socket-bound/);
  session.apply('artificer');
  assert.equal(session.item.sockets.length, 2);
  assert.equal(canApply(engine, session.item, 'artificer').ok, false);
});

test('augment socket caps exclude jewellery and unsupported weapons and distinguish one/two hand slots', () => {
  const catalog = fixture();
  const base = catalog.bases[0]!;
  const item = createItem(base, 5);
  const withBase = (overrides: Partial<typeof base>) => ({ ...item, base: { ...base, ...overrides } });
  assert.equal(maxSocketCount(withBase({ itemClass: 'One Hand Sword', allowedSlots: ['main-hand'], tags: ['weapon'] })), 1);
  assert.equal(maxSocketCount(withBase({ itemClass: 'Bow', allowedSlots: ['main-hand'], tags: ['weapon', 'two_hand_weapon'] })), 2);
  assert.equal(maxSocketCount(withBase({ itemClass: 'Body Armour', category: 'Armour', allowedSlots: ['body-armour'], tags: ['armour'] })), 2);
  assert.equal(maxSocketCount(withBase({ itemClass: 'Helmet', category: 'Armour', allowedSlots: ['helmet'], tags: ['armour'] })), 1);
  assert.equal(maxSocketCount(withBase({ itemClass: 'Ring', allowedSlots: ['ring-one'], tags: ['ring'] })), 0);
  assert.equal(maxSocketCount(withBase({ itemClass: 'FishingRod', allowedSlots: ['main-hand'], tags: ['weapon'] })), 0);
  assert.equal(maxSocketCount(withBase({ itemClass: 'Focus', allowedSlots: ['off-hand'], tags: ['focus'] })), 1);
  assert.equal(maxSocketCount(withBase({ itemClass: 'Sceptre', allowedSlots: ['main-hand'], tags: ['weapon'] })), 1);
  assert.equal(maxSocketCount(withBase({ itemClass: 'TrapTool', allowedSlots: ['main-hand'], tags: ['twohand'] })), 2);
});
