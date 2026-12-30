import { requirementMessages } from './requirements.ts';
import { offhandIssue, replacementPatch } from '../decisions/compare.ts';
import { equipmentPatch, getEquippedItem } from '../character-model.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gearBoardRows, gearIcon } from './model.ts';
import { modifierDiff } from './swap-model.ts';
import type { Poe2ItemRecord } from '../character-model.ts';

const steel: Poe2ItemRecord = { id: 'steel', name: 'Steel Helm', rarity: 'Normal', icon: '/poe2/items/art/steel.webp',
  allowedSlots: ['helmet'] };
const sword: Poe2ItemRecord = { id: 'sword', baseId: 'sword', name: 'Sword', rarity: 'Normal',
  icon: '/poe2/items/art/sword.webp', allowedSlots: ['main-hand', 'off-hand'] };
const catalog = [steel, sword];

test('paper doll shows all ten canonical slots and isolates active weapon set', () => {
  const board = gearBoardRows({ className: 'Warrior', weaponSet: 2,
    equipment: { helmet: { itemId: 'design-steel', baseId: 'steel', name: 'Forged Helm' } },
    weaponSets: { 1: { 'main-hand': { itemId: 'old', name: 'Other Set Sword' } },
      2: { 'main-hand': { itemId: 'sword', name: 'Active Sword' } } } }, catalog);
  assert.equal(board.rows.length, 10);
  assert.equal(board.capacity, 10);
  assert.equal(board.occupied, 2);
  assert.equal(new Set(board.rows.map(row => row.key)).size, 10);
  assert.equal(board.set, 2);
  assert.equal(board.rows.find(row => row.key === 'main-hand')?.item?.name, 'Active Sword');
  assert.equal(board.rows.find(row => row.key === 'helmet')?.icon, steel.icon);
  assert.equal(board.rows.find(row => row.key === 'off-hand')?.item, null);
  assert.equal(board.rows.find(row => row.key === 'off-hand')?.icon, sword.icon);
  assert.equal(gearBoardRows({ className: 'Warrior', weaponSet: 3 }, catalog).set, 1);
});

test('Ritualist retains the disabled third ring after a refund without changing other outfits', () => {
  const build = { className: 'Huntress', ascendancy: 'Ritualist',
    equipment: { 'ring-three': { itemId: 'ring', name: 'Iron Ring' } } };
  const active = { ...build, tree: { allocatedNodeIds: ['34785'] } };
  const row = (value: typeof build) => gearBoardRows(value, catalog).rows.find(r => r.key === 'ring-three');
  assert.equal(gearBoardRows(active, catalog).capacity, 11);
  assert.equal(gearBoardRows(active, catalog).occupied, 1);
  assert.equal(gearBoardRows(build, catalog).capacity, 10);
  assert.equal(gearBoardRows(build, catalog).occupied, 0);
  assert.equal(row(active)?.available, true);
  assert.equal(row(build)?.available, false);
  assert.equal(row(build)?.item?.name, 'Iron Ring');
});

test('artwork uses safe local paths and resolves catalog fallback for equipped copies', () => {
  assert.equal(gearIcon({ itemId: 'steel', icon: 'https://example.com/untrusted.webp' }, 'helmet', catalog), steel.icon);
  assert.equal(gearIcon({ itemId: 'unknown', icon: 'https://example.com/untrusted.webp' }, 'helmet', catalog), undefined);
  assert.equal(gearIcon(null, 'helmet', catalog), steel.icon);
  assert.equal(gearIcon(null, 'amulet', catalog), undefined);
});

test('swap source-line diff preserves repeated modifiers and distinguishes implicit from explicit', () => {
  const before = { implicit: [{ text: '+10 Strength' }], explicit: [{ text: '+5 Life' }, { text: '+5 Life' }] };
  const after = { implicit: [{ text: '+10 Strength' }], explicit: [{ text: '+5 Life' }, { text: '+8 Life' }] };
  const diff = modifierDiff(before, after);
  assert.deepEqual(diff.removed, [{ band: 'Explicit', text: '+5 Life' }]);
  assert.deepEqual(diff.added, [{ band: 'Explicit', text: '+8 Life' }]);
  assert.deepEqual(diff.unchanged, [{ band: 'Implicit', text: '+10 Strength' }, { band: 'Explicit', text: '+5 Life' }]);
  assert.deepEqual(modifierDiff({ implicit: ['same'] }, { explicit: ['same'] }).unchanged, []);
});

test('editing one legacy hand preserves the other and an explicitly empty set stays empty', () => {
  const build = { equipment: { 'main-hand': sword, 'off-hand': sword }, weaponSets: { '2': {} } };
  assert.deepEqual(getEquippedItem(build, 'off-hand', 1), sword);
  assert.equal(getEquippedItem(build, 'off-hand', 2), null);
  const changed = { ...build, ...equipmentPatch(build, 'main-hand', 1, null) };
  assert.deepEqual(getEquippedItem(changed, 'off-hand', 1), sword);
  assert.equal(getEquippedItem(changed, 'main-hand', 1), null);
});

test('only Manifold Master unlocks Set 3, with isolated hand evidence', () => {
  const build = { className: 'Duelist', ascendancy: 'Master at Arms', weaponSet: 3,
    tree: { allocatedNodeIds: ['50042'] }, weaponSets: { 3: { 'main-hand': sword } } };
  const board = gearBoardRows(build, catalog);
  assert.equal(board.set, 3);
  assert.equal(board.rows.find(row => row.item)?.sourceId, 'weapon-set-3:main-hand');
  assert.equal(gearBoardRows({ ...build, tree: {} }, catalog).occupied, 0);
});

test('two-handed changes disclose off-hand loss and keep a bow with its quiver', () => {
  const quiver = { ...sword, itemClass: 'Quiver', name: 'Arrow Case' };
  const bow = { ...sword, itemClass: 'Bow' };
  const staff = { ...sword, itemClass: 'Quarterstaff' };
  const build = { weaponSets: { 1: { 'main-hand': bow, 'off-hand': quiver } } };
  assert.match(offhandIssue(null, quiver)!, /bow/);
  assert.match(offhandIssue(staff, sword)!, /both hands/);
  assert.equal(replacementPatch(build, 'main-hand', 1, bow).removed, undefined);
  const swap = replacementPatch(build, 'main-hand', 1, staff);
  assert.equal(swap.removed, 'Arrow Case');
  assert.equal(getEquippedItem({ ...build, ...swap.changes }, 'off-hand', 1), null);
});

test('independent off hands stay equipped when the main hand is removed', () => {
  const offHand = { ...sword, itemClass: 'One Hand Sword', name: 'Off-hand Sword' };
  const build = { weaponSets: { 1: { 'main-hand': sword, 'off-hand': offHand } } };
  assert.equal(offhandIssue(null, offHand), undefined);
  const removal = replacementPatch(build, 'main-hand', 1, { ...sword, name: 'Replacement Main Hand' });
  assert.equal(removal.removed, undefined);
  const changed = { ...build, ...equipmentPatch(build, 'main-hand', 1, null) };
  assert.equal(getEquippedItem(changed, 'main-hand', 1), null);
  assert.equal(getEquippedItem(changed, 'off-hand', 1)?.name, 'Off-hand Sword');
});

test('picker distinguishes missing reward information from a known requirement deficit', () => {
  const check = { sourceId: 'equipment:helmet', slot: 'helmet', status: 'unknown' as const,
    reasons: ['Campaign reward state could change effective strength for this requirement: act4.ngamahu.strength.'],
    deficits: { level: 3 } };
  assert.deepEqual(requirementMessages(check), [
    'Confirm Ngamahu (Act 4) in Campaign rewards to check Strength.',
    'Level short by 3.',
  ]);
  assert.deepEqual(requirementMessages({ ...check, deficits: {}, reasons: ['Unsupported source'] }),
    ['Unsupported source']);
});
