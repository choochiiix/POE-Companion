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
