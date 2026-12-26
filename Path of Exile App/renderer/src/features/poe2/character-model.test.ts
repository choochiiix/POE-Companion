import assert from 'node:assert/strict';
import test from 'node:test';
import {
  characterIdentityChanges,
  availableEquipmentSlots,
  characterPortrait,
  equipmentPatch,
  getEquippedItem,
  itemEligibleForSlot,
  normalizeCharacterIdentity,
  type Poe2CharacterClass,
  type Poe2ItemRecord,
} from './character-model.ts';

const classes: Poe2CharacterClass[] = [
  { name: 'Warrior', treeIndex: 0, ascendancies: [{ id: 'Warrior1', name: 'Titan' }] },
  { name: 'Witch', treeIndex: 1, ascendancies: [{ id: 'Witch1', name: 'Infernalist' }] },
];

test('portraits use the correct tree cells for skipped slots and the wider Witch sheet', () => {
  const ranger = { name: 'Ranger', treeIndex: 2, portraitUrl: '/poe2/tree/assets/background-ranger.webp',
    ascendancies: [{ id: 'Ranger3', name: 'Pathfinder' }] };
  assert.equal(characterPortrait(ranger, 'Pathfinder')?.position, '100% 100%');
  assert.equal(characterPortrait(ranger, 'Witchhunter')?.position, '0% 0%');
  const witch = { ...classes[1]!, portraitUrl: '/poe2/tree/assets/background-witch.webp',
    ascendancies: [{ id: 'Witch3', name: 'Lich' }, { id: 'Witch3b', name: 'Abyssal Lich' }] };
  assert.equal(characterPortrait(witch, '')?.size, '300% 200%');
  assert.equal(characterPortrait(witch, 'Lich')?.position, '0% 100%');
  assert.equal(characterPortrait(witch, 'Abyssal Lich')?.position, '50% 100%');
  assert.equal(characterPortrait(undefined, ''), null);
});

test('character identity rejects unavailable classes and ascendancies and clamps progression', () => {
  assert.deepEqual(normalizeCharacterIdentity({
    className: 'Marauder',
    ascendancy: 'Titan',
    level: 101,
    weaponSet: 3,
  }, classes), {
    className: 'Warrior',
    ascendancy: '',
    level: 100,
    weaponSet: 3,
  });
  assert.deepEqual(normalizeCharacterIdentity({
    className: 'Witch',
    ascendancy: 'Infernalist',
    level: 0,
    weaponSet: 9,
  }, classes), {
    className: 'Witch',
    ascendancy: 'Infernalist',
    level: 1,
    weaponSet: 1,
  });
});

test('character identity patch only writes when the validated slice differs', () => {
  const identity = { className: 'Witch', ascendancy: '', level: 88, weaponSet: 2 as const };
  assert.deepEqual(characterIdentityChanges({
    className: 'Witch', ascendancy: '', level: 88, weaponSet: 2,
  }, identity), null);
  assert.deepEqual(characterIdentityChanges({ className: 'Unknown' }, identity), identity);
});

test('equipment patches preserve other slots, weapon sets, and unrelated build values', () => {
  const helmet: Poe2ItemRecord = { id: 'helmet-a', allowedSlots: ['helmet'] };
  const dagger: Poe2ItemRecord = { id: 'dagger-a', allowedSlots: ['main-hand'] };
  const build = {
    notes: 'keep',
    equipment: { boots: { itemId: 'boots-a' } },
    weaponSets: { '1': { 'off-hand': { itemId: 'shield-a' } }, '2': { 'main-hand': { itemId: 'staff-a' } } },
  };

  assert.deepEqual(equipmentPatch(build, 'helmet', 1, helmet), {
    equipment: { boots: { itemId: 'boots-a' }, helmet: { id: 'helmet-a', itemId: 'helmet-a', baseId: 'helmet-a', allowedSlots: ['helmet'] } },
  });
  assert.deepEqual(equipmentPatch(build, 'main-hand', 1, dagger), {
    weaponSets: {
      '1': { 'off-hand': { itemId: 'shield-a' }, 'main-hand': { id: 'dagger-a', itemId: 'dagger-a', baseId: 'dagger-a', allowedSlots: ['main-hand'] } },
      '2': { 'main-hand': { itemId: 'staff-a' } },
    },
  });
  assert.deepEqual(equipmentPatch(build, 'off-hand', 2, null), {
    weaponSets: {
      '1': { 'off-hand': { itemId: 'shield-a' } },
      '2': { 'main-hand': { itemId: 'staff-a' }, 'off-hand': null },
    },
  });
  assert.equal(build.notes, 'keep');
});

test('canonical equipment keeps the foreign item association and inert PoB metadata', () => {
  const pobReference = { raw: 'source item', socketLayout: [{ kind: 'S', occupant: 'Rune' }] };
  const item: Poe2ItemRecord = {
    id: 'rare-ring', name: 'Ash Loop', baseType: 'Ruby Ring', itemClass: 'Ring', rarity: 'Rare',
    requirements: {}, implicit: [], explicit: [], modifiers: [], tags: [], properties: [], allowedSlots: ['ring-one'],
    pobItemId: '42', pobReference, quality: 0, itemLevel: 70,
  };
  const patched = equipmentPatch({}, 'ring-one', 1, item).equipment as Record<string, Poe2ItemRecord>;
  assert.equal(patched['ring-one'].pobItemId, '42');
  assert.deepEqual(patched['ring-one'].pobReference, pobReference);
  assert.equal(patched['ring-one'].quality, 0);
  assert.equal(patched['ring-one'].itemLevel, 70);
});

test('equipped items are read from the requested set and eligibility is source-derived', () => {
  const build = {
    equipment: { helmet: { itemId: 'helm' } },
    weaponSets: {
      '1': { 'main-hand': { itemId: 'spear-1' } },
      '2': { 'main-hand': { itemId: 'crossbow-2' } },
    },
  };
  assert.equal(getEquippedItem(build, 'helmet', 1)?.itemId, 'helm');
  assert.equal(getEquippedItem(build, 'main-hand', 1)?.itemId, 'spear-1');
  assert.equal(getEquippedItem(build, 'main-hand', 2)?.itemId, 'crossbow-2');
  assert.equal(itemEligibleForSlot({ allowedSlots: ['main-hand'] }, 'off-hand'), false);
  assert.equal(itemEligibleForSlot({ allowedSlots: ['main-hand', 'off-hand'] }, 'off-hand'), true);
  assert.equal(itemEligibleForSlot({ allowedSlots: ['ring-one', 'ring-two'] }, 'ring-three'), true);
});

test('the third ring is available only from the allocated Ritualist grant and saved gear remains addressable', () => {
  const ordinary = { className: 'Huntress', ascendancy: 'Ritualist', tree: { allocatedNodeIds: [] } };
  const ritualist = { ...ordinary, tree: { allocatedNodeIds: ['34785'] } };
  assert.equal(availableEquipmentSlots(ordinary).includes('ring-three'), false);
  assert.equal(availableEquipmentSlots({ ...ritualist, ascendancy: 'Witchhunter' }).includes('ring-three'), false);
  assert.equal(availableEquipmentSlots({ ...ritualist, className: 'Warrior' }).includes('ring-three'), false);
  assert.equal(availableEquipmentSlots(ritualist).includes('ring-three'), true);
  const item: Poe2ItemRecord = { itemId: 'ring-c', allowedSlots: ['ring-one', 'ring-two'] };
  const saved = { ...ordinary, ...equipmentPatch(ordinary, 'ring-three', 1, item) };
  assert.equal(getEquippedItem(saved, 'ring-three', 1)?.itemId, 'ring-c');
  assert.equal(availableEquipmentSlots(saved).includes('ring-three'), false);
  const reallocated = { ...saved, tree: { allocatedNodeIds: ['34785'] } };
  assert.equal(getEquippedItem(reallocated, 'ring-three', 1)?.itemId, 'ring-c');
  assert.equal(availableEquipmentSlots(reallocated).includes('ring-three'), true);
});
