import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEngine, createItem, parseCatalog, SeededRng } from '../../../../../crafting-engine/poe2/engine.ts';
import { applyEssence } from '../../../../../crafting-engine/poe2/essences.ts';
import { modifierDiff } from '../gear-board/swap-model.ts';
import { craftedSnapshot, createDraft, minimumRoll, structuredSnapshot } from '../item-editor/item-bridge.ts';
import type { ItemCatalogData } from '../items-types.ts';
import { referenceSnapshot, reviewEntry } from '../paste-inbox/model.ts';
import { exactVaultItem, resolveClipboard } from './exact.ts';
import { incomingAffixes } from './incoming-affixes.ts';

const items: ItemCatalogData = JSON.parse(readFileSync(
  new URL('../../../../public/poe2/items/items.json', import.meta.url), 'utf8',
));
const catalog = parseCatalog(items);
const data = { catalog, uniques: items.uniques, augments: [] };
const base = catalog.bases.find(row => row.name === 'Iron Ring')!;

test('socket-only Vault gloves show the Glacial Rune and its full effect in the card and diff', () => {
  const gloves = catalog.bases.find(row => row.name === 'Stocky Mitts')!;
  const draft = createDraft(data, gloves.id, 82);
  const empty = structuredSnapshot(data, draft);
  const filled = structuredSnapshot(data, {
    ...draft, sockets: [{ id: 'Metadata/Items/SoulCores/RuneCold' }],
  });
  const item = exactVaultItem(filled, data, items);
  assert.ok(item);
  const original = structuredClone(item);
  const socket = { band: 'Socket', text: 'Glacial Rune\n+14% to Cold Resistance' };
  assert.deepEqual(incomingAffixes(empty.item, catalog), []);
  assert.deepEqual(incomingAffixes(item, catalog), [socket]);
  assert.deepEqual(modifierDiff(empty.item, item), { added: [socket], removed: [], unchanged: [] });
  assert.deepEqual(item, original);
});

test('socket evidence follows the original bands and never borrows a tier or repeats fallback rolls', () => {
  const item = {
    baseId: base.id,
    implicit: ['Original implicit'],
    explicit: [{ id: 'IncreasedLife8', text: '+120 to maximum Life' }],
    modifiers: ['Original implicit', '+120 to maximum Life'],
    sockets: [null, { name: 'Augment', effects: ['+7 to maximum Life', '  Other line  '] }],
  };
  assert.deepEqual(incomingAffixes(item, catalog), [
    { band: 'Implicit', text: 'Original implicit' },
    { band: 'Explicit', text: '+120 to maximum Life', affixType: 'prefix', poolRank: 1 },
    { band: 'Socket', text: 'Augment\n+7 to maximum Life\n  Other line  ' },
  ]);
  assert.deepEqual(incomingAffixes({ modifiers: ['Original roll'], sockets: item.sockets }, undefined), [
    { band: 'Explicit', text: 'Original roll' },
    { band: 'Socket', text: 'Augment\n+7 to maximum Life\n  Other line  ' },
  ]);
});

test('Winter Reach shows P1, S2 and S3 as estimates and leaves the implicit unranked', () => {
  const raw = ['Item Class: Rings', 'Rarity: Rare', 'Winter Reach', 'Iron Ring', '--------',
    'Item Level: 82', '--------', 'Adds 1 to 4 Physical Damage to Attacks (implicit)', '--------',
    '+120 to maximum Life', '+28 to Strength', '+31% to Cold Resistance'].join('\r\n');
  const review = reviewEntry({ id: 'paste', raw }, items);
  const snapshot = resolveClipboard(review, data);
  assert.ok(snapshot);
  const reference = referenceSnapshot(review);
  const saved = exactVaultItem(reference, data, items);
  assert.ok(saved);
  assert.deepEqual(incomingAffixes(saved, catalog), incomingAffixes(snapshot.item, catalog));
  assert.ok(incomingAffixes(reference.item, catalog).every(row => !row.affixType));
  assert.deepEqual(incomingAffixes(snapshot.item, catalog), [
    { band: 'Implicit', text: 'Adds 1 to 4 Physical Damage to Attacks' },
    { band: 'Explicit', text: '+120 to maximum Life', affixType: 'prefix', poolRank: 1 },
    { band: 'Explicit', text: '+28 to Strength', affixType: 'suffix', poolRank: 2 },
    { band: 'Explicit', text: '+31% to Cold Resistance', affixType: 'suffix', poolRank: 3 },
  ]);
});

test('a multiline suffix stays together and keeps its rank even below the top roll level', () => {
  const draft = createDraft(data, base.id, 15);
  const mod = catalog.mods.find(row => row.id === 'LightRadiusAndManaRegeneration2')!;
  const snapshot = structuredSnapshot(data, { ...draft, modifiers: [minimumRoll(mod)] });
  assert.deepEqual(incomingAffixes(snapshot.item, catalog).slice(1), [{
    band: 'Explicit', text: '10% increased Light Radius\n13% increased Mana Regeneration Rate',
    affixType: 'suffix', poolRank: 2,
  }]);
});

test('only a published catalog tier supplies tier, including zero', () => {
  const id = 'IncreasedLife8';
  const text = '+120 to maximum Life';
  const item = { baseId: base.id, explicit: [{ id, text, tier: '7' }] };
  const published = { ...catalog, mods: catalog.mods.map(mod => mod.id === id ? { ...mod, tier: '0' } : mod) };
  assert.deepEqual(incomingAffixes(item, published), [
    { band: 'Explicit', text, affixType: 'prefix', tier: 0 },
  ]);
  assert.deepEqual(incomingAffixes(item, catalog), [
    { band: 'Explicit', text, affixType: 'prefix', poolRank: 1 },
  ]);
});

test('ambiguous lines preserve order, duplicates and original text without guessed labels', () => {
  const text = '+28 to Strength';
  const item = {
    baseId: base.id, implicit: 'First\r\n  Second  ',
    explicit: [text, { text, affixType: 'suffix', tier: 0 }, { text, id: 'unresolved' },
      { text, id: 'Strength7', affixType: 'prefix' }, { text, id: 'Strength7', origin: 'essence' }],
  };
  assert.deepEqual(incomingAffixes(item, catalog), [
    { band: 'Implicit', text: 'First' }, { band: 'Implicit', text: '  Second  ' },
    ...item.explicit.map(() => ({ band: 'Explicit', text })),
  ]);
  const known = { baseId: base.id, explicit: [{ text, id: 'Strength7' }] };
  const plain = [{ band: 'Explicit', text }];
  assert.deepEqual(incomingAffixes(known, undefined), plain);
  assert.deepEqual(incomingAffixes({ ...known, itemClass: 'Bow' }, catalog), plain);
  assert.deepEqual(incomingAffixes({ ...known, baseId: 'missing' }, catalog), plain);
  assert.deepEqual(incomingAffixes({ ...known, rarity: 'Unique' }, catalog), plain);
});

test('a real Workshop Essence retains its text but cannot borrow a natural suffix rank', () => {
  const engine = createEngine(catalog, base);
  const magic = { ...createItem(base, 82, 'magic'), implicitRolls: base.implicit.map(minimumRoll),
    modifiers: [minimumRoll(engine.byId.get('IncreasedLife8')!)] };
  const result = applyEssence(engine, magic, 'Greater Essence of Thawing', new SeededRng(13));
  assert.ok(result.ok);
  const snapshot = craftedSnapshot(data, result.item);
  const item = exactVaultItem(snapshot, data, items);
  assert.ok(item);
  const before = structuredClone(item);
  assert.deepEqual(incomingAffixes(item, catalog).slice(1), [
    { band: 'Explicit', text: '+120 to maximum Life', affixType: 'prefix', poolRank: 1 },
    { band: 'Explicit', text: '+31% to Cold Resistance' },
  ]);
  assert.deepEqual(item, before);
});

test('catalyst scaling keeps the raw tier but stale text or an invalid roll cannot borrow it', () => {
  const life = catalog.mods.find(row => row.id === 'IncreasedLife8')!;
  const { item } = structuredSnapshot(data, { ...createDraft(data, base.id, 82),
    quality: 20, qualityType: 'Flesh Catalyst', modifiers: [minimumRoll(life)] });
  assert.deepEqual(incomingAffixes(item, catalog).at(-1), {
    band: 'Explicit', text: '+144 to maximum Life', affixType: 'prefix', poolRank: 1,
  });
  const [line] = item.explicit as Record<string, unknown>[];
  const stale = { ...item, explicit: [{ ...line, text: '+120 to maximum Life' }] };
  assert.deepEqual(incomingAffixes(stale, catalog).at(-1), { band: 'Explicit', text: '+120 to maximum Life' });
  const invalid = { ...item, rawExplicitRolls: [{ id: life.id, values: { base_maximum_life: 110 } }] };
  assert.deepEqual(incomingAffixes(invalid, catalog).at(-1), { band: 'Explicit', text: '+144 to maximum Life' });
});

test('stale identifiers, special sources and unsupported lines retain their exact evidence', () => {
  const known = { id: 'IncreasedLife8', text: '+120 to maximum Life' };
  const explicit = [{ ...known, crafted: true }, { ...known, sourceId: 'unknown' },
    { ...known, stats: [{ id: 'base_maximum_life', min: 129, max: 129 }] },
    { ...known, origin: 'converted' }, { ...known, text: '+28 to Strength' },
    { ...known, text: '+119 to maximum Life' }, { ...known, text: 'Unresolved · IncreasedLife8' },
    { ...known, text: known.text + '\n+28 to Strength' }];
  assert.deepEqual(incomingAffixes({ baseId: base.id, explicit }, catalog),
    explicit.map(({ text }) => ({ band: 'Explicit', text })));
  for (const stale of [{ itemLevel: 53 }, { baseType: 'Ruby Ring' }, { rarity: 'Normal' }, { pending: true }]) {
    assert.deepEqual(incomingAffixes({ baseId: base.id, explicit: [known], ...stale }, catalog),
      [{ band: 'Explicit', text: known.text }]);
  }
});

test('tied modifier levels share an estimated rank only within their own catalog', () => {
  const tied = { ...base, modPoolLinks: base.modPoolLinks!.map(link =>
    link.id === 'IncreasedLife7' ? { ...link, requiredItemLevel: 54 } : link) };
  const other = { ...catalog, bases: [tied] };
  const explicit = [
    { id: 'IncreasedLife8', text: '+120 to maximum Life' },
    { id: 'IncreasedLife7', text: '+100 to maximum Life' },
  ];
  const item = { baseId: base.id, explicit };
  assert.deepEqual(incomingAffixes(item, other), explicit.map(({ text }) => ({
    band: 'Explicit', text, affixType: 'prefix', poolRank: 1,
  })));
  assert.deepEqual(incomingAffixes(item, catalog).map(row => row.poolRank), [1, 2]);
});
