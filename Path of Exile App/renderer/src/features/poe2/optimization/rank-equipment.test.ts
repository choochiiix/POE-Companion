import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { createDraft, minimumRoll, structuredSnapshot } from '../item-editor/item-bridge.ts';
import { rankEquipmentLife, MAX_RING_CANDIDATES, type RingCandidate, type RingRank } from './rank-equipment.ts';
import { makeItemInstance } from '../items-model.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL('../../../../public/poe2/' + path, import.meta.url), 'utf8'));
const build = JSON.parse(readFileSync(new URL('../intelligence/doctor-supported-fixture.json', import.meta.url), 'utf8'));
delete build.equipment['ring-one'];
const items = read('items/items.json');
const data = { tree: read('tree/tree.json'), skills: read('skills/data.json'), items,
  characters: read('character/classes.json') };
const itemData = { catalog: parseCatalog(items), uniques: items.uniques, augments: read('augments/index.json').entries };
const base = itemData.catalog.bases.find(row => row.name === 'Iron Ring')!;
const draft = createDraft(itemData, base.id, 82);
const lifeMod = minimumRoll(itemData.catalog.mods.find(row => row.id === 'IncreasedLife1')!);
const item = structuredSnapshot(itemData, { ...draft, modifiers: [lifeMod] }).item;
const catalyst = structuredSnapshot(itemData, { ...draft, modifiers: [lifeMod], quality: 20, qualityType: 'Flesh Catalyst' }).item;
const candidate = (id: string, value = item): RingCandidate => ({ id, slot: 'ring-one', item: value });

// The saved Doctor fixture has a ring in slot one. Removing it gives the
// 2891 Life baseline; retaining it yields 3068 and the replacement loses 166.
test('catalog-backed replacement ranks independently and preserves inputs', () => {
  const before = structuredClone({ build, item, catalyst });
  const result = rankEquipmentLife(build, data, [candidate('a'), candidate('b'), candidate('catalyst', catalyst)], { penalty: 0, enemy: 0 });
  assert.deepEqual(result.slice(0, 2), [
    { id: 'a', index: 0, status: 'ranked', rank: 1, life: 2902, delta: 11 },
    { id: 'b', index: 1, status: 'ranked', rank: 2, life: 2902, delta: 11 },
  ]);
  assert.equal(result[2].status, 'denied');
  if (result[2].status === 'denied') assert.match(result[2].reasons.join(' '), /Alternate item quality|equipment legality/i);
  assert.deepEqual({ build, item, catalyst }, before);
});

test('the unchanged Doctor fixture retains its original ring', () => {
  const original = JSON.parse(readFileSync(new URL('../intelligence/doctor-supported-fixture.json', import.meta.url), 'utf8'));
  assert.deepEqual(rankEquipmentLife(original, data, [candidate('replacement')], { penalty: 0, enemy: 0 }),
    [{ id: 'replacement', index: 0, status: 'ranked', rank: 1, life: 2902, delta: -166 }]);
});
test('sorts by Life, independent of input order and with stable ties', () => {
  const stronger = structuredSnapshot(itemData, { ...draft, modifiers: [{ ...lifeMod, values: { base_maximum_life: 19 } }] }).item;
  const result = rankEquipmentLife(build, data, [candidate('low'), candidate('high', stronger), candidate('tie')]);
  assert.deepEqual(result.map(row => row.id), ['high', 'low', 'tie']);
  assert.deepEqual(result.map(row => row.status === 'ranked' ? row.rank : null), [1, 2, 3]);
});

function assertDenied(row: RingRank, reason: RegExp) {
  assert.equal(row.status, 'denied');
  assert.match(row.reasons.join(' '), reason);
  assert.ok(!('rank' in row) && !('life' in row) && !('delta' in row));
}

test('a ring without Life ranks at zero delta only with verified baseline context', () => {
  const plain = structuredSnapshot(itemData, { ...draft, rarity: 'normal' }).item;
  const replacement = candidate('plain', plain);
  assert.deepEqual(rankEquipmentLife(build, data, [replacement]),
    [{ id: 'plain', index: 0, status: 'ranked', rank: 1, life: 2891, delta: 0 }]);
  const noTree = structuredClone(build); delete noTree.tree;
  const noCampaign = structuredClone(build); delete noCampaign.calculation.campaignRewards;
  assertDenied(rankEquipmentLife(noTree, data, [replacement])[0], /passive/i);
  assertDenied(rankEquipmentLife(noCampaign, data, [replacement])[0], /campaign|reward/i);
});

test('denies illegal, nonfinite and unresolved inputs without rank or delta', () => {
  const unresolved = structuredClone(item);
  (unresolved.explicit as unknown[]).push({ id: 'unknown', text: 'Unrecognized conditional effect while testing', stats: [] });
  const rows = rankEquipmentLife(build, data, [candidate('slot', { ...item, allowedSlots: ['helmet'] }),
    candidate('nonfinite', { ...item, quality: Infinity }), candidate('unknown', unresolved),
    candidate('illegal', { ...item, requirements: { level: 999 } })]);
  assertDenied(rows[0], /slot/i);
  assertDenied(rows[1], /nonfinite/i);
  assertDenied(rows[2], /Unrecognized conditional effect/i);
  assertDenied(rows[3], /equipment|requirement/i);
  assertDenied(rankEquipmentLife({ ...build, level: NaN }, data, [candidate('x')])[0], /nonfinite/i);
  assertDenied(rankEquipmentLife(build, data, [candidate('x')], { penalty: Infinity })[0], /nonfinite/i);
});

test('denies identity-less replacements and spoofed catalog slots', () => {
  const helmet = items.bases.find((row: { allowedSlots?: string[] }) => row.allowedSlots?.includes('helmet'));
  assert.ok(helmet);
  const spoofed = { ...helmet, itemId: helmet.id, baseId: helmet.id, allowedSlots: ['ring-one'] };
  const rows = rankEquipmentLife(build, data, [candidate('identity-less', { allowedSlots: ['ring-one'] }),
    candidate('spoofed-helmet', spoofed), candidate('unknown-base', { ...item, baseId: 'unknown' })]);
  for (const row of rows) {
    assert.equal(row.status, 'denied');
    assert.ok(!('rank' in row) && !('delta' in row));
    if (row.status === 'denied') assert.match(row.reasons.join(' '), /identity|catalog|slot/i);
  }
});
test('checks structured item class and pinned Unique identity and base pairing', () => {
  const helmetBase = itemData.catalog.bases.find(row => row.allowedSlots.includes('helmet'))!;
  const helmet = structuredSnapshot(itemData, createDraft(itemData, helmetBase.id, 82)).item;
  const fakeHelmet = { ...helmet, baseId: base.id, allowedSlots: ['ring-one'] };
  const unique = items.uniques.find((row: { baseId: string }) => row.baseId === base.id);
  assert.ok(unique);
  const genuine = { ...makeItemInstance(unique), allowedSlots: unique.allowedSlots };
  const invented = { ...genuine, itemId: 'unique:invented' };
  const otherRing = itemData.catalog.bases.find(row => row.id !== base.id && row.allowedSlots.includes('ring-one'))!;
  const wrongBase = { ...genuine, baseId: otherRing.id };
  const crafted = { ...item, itemId: 'arbitrary-crafted-instance' };
  const rows = rankEquipmentLife(build, data, [candidate('helmet', fakeHelmet), candidate('invented', invented),
    candidate('wrong-base', wrongBase), candidate('crafted', crafted), candidate('genuine', genuine)]);
  const byId = (id: string) => rows.find(row => row.id === id)!;
  for (const id of ['helmet', 'invented', 'wrong-base']) {
    const row = byId(id);
    assert.equal(row.status, 'denied');
    assert.ok(!('rank' in row) && !('delta' in row));
    if (row.status === 'denied') assert.match(row.reasons.join(' '), /class|unique|catalog/i);
  }
  assert.equal(byId('crafted').status, 'ranked');
  // Genuine pinned identity passes these new checks; unresolved unique modifiers
  // can still be rejected by the independent canonical evaluator.
  const genuineRow = byId('genuine');
  if (genuineRow.status === 'denied') {
    assert.ok(genuineRow.reasons.length);
    assert.doesNotMatch(genuineRow.reasons.join(' '), /Unique identity|item class/i);
  }
});
test('rejects over the documented cap rather than truncating', () => {
  assert.throws(() => rankEquipmentLife(build, data, Array.from({ length: MAX_RING_CANDIDATES + 1 }, (_, i) => candidate(String(i)))), RangeError);
  const atCap = Array.from({ length: MAX_RING_CANDIDATES }, (_, i) => candidate(String(i), { ...item, allowedSlots: [] }));
  assert.equal(rankEquipmentLife(build, data, atCap).length, MAX_RING_CANDIDATES);
  assert.deepEqual(rankEquipmentLife(build, data, []), []);
});
