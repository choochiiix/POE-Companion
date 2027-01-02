import { requirementMessages, requirementSummary } from './requirements.ts';
import { offhandIssue, replacementPatch } from '../decisions/compare.ts';
import { equipmentPatch, getEquippedItem } from '../character-model.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gearBoardRows, gearIcon, resistanceMeters } from './model.ts';
import { distinguishingRolls, inspectionLines, modifierDiff, modifierLines, modifierTable } from './swap-model.ts';
import type { Poe2ItemRecord } from '../character-model.ts';

const steel: Poe2ItemRecord = { id: 'steel', name: 'Steel Helm', rarity: 'Normal', icon: '/poe2/items/art/steel.webp',
  allowedSlots: ['helmet'] };
const sword: Poe2ItemRecord = { id: 'sword', baseId: 'sword', name: 'Sword', rarity: 'Normal',
  icon: '/poe2/items/art/sword.webp', allowedSlots: ['main-hand', 'off-hand'] };
const catalog = [steel, sword];

test('partial PoB inspection displays source rolls in order without technical annotations', () => {
  const item = { implicit: [{ text: '+2 to Strength' }], explicit: [], pobReference: {
    implicit: ['{range:0.5}+2 to Strength'],
    explicit: ['Prefix: None', '{crafted}Adds 4 to 8 Fire Damage', 'A future effect', 'A future effect'],
  } };
  assert.deepEqual(inspectionLines(item), [
    { band: 'Implicit', text: '+2 to Strength' },
    { band: 'Explicit', text: 'Adds 4 to 8 Fire Damage' },
    { band: 'Explicit', text: 'A future effect' },
    { band: 'Explicit', text: 'A future effect' },
  ]);
  assert.deepEqual(inspectionLines({ explicit: ['+5 to Life'] }), [{ band: 'Explicit', text: '+5 to Life' }]);
});

test('socket effects remain visible on both sides of a swap', () => {
  const gloves = { name: 'Stocky Mitts' };
  const socketed = { ...gloves, sockets: [{ name: 'Glacial Rune', effects: ['+14% to Cold Resistance'] }] };
  const line = { band: 'Socket', label: 'Glacial Rune\n+14% to Cold Resistance' };
  assert.deepEqual(modifierTable([gloves], socketed), [{ ...line, before: [undefined], after: 'Present' }]);
  assert.deepEqual(modifierTable([socketed], gloves), [{ ...line, before: ['Present'], after: undefined }]);
});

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

test('swap diffs keep matching sockets by occurrence and identify the source of equal effects', () => {
  const effect = '+14% to Cold Resistance';
  const rune = { name: 'Glacial Rune', effects: [effect] };
  const before = { sockets: [rune, null, rune], explicit: [effect] };
  const after = { sockets: [{ name: 'Another rune', effects: [effect] }, rune], explicit: [effect] };
  const socket = { band: 'Socket', text: 'Glacial Rune\n' + effect };
  const explicit = { band: 'Explicit', text: effect };
  assert.deepEqual(modifierDiff(before, after), {
    removed: [socket],
    added: [{ band: 'Socket', text: 'Another rune\n' + effect }],
    unchanged: [explicit, socket],
  });
  assert.deepEqual(modifierLines(before), [explicit], 'the inspector already displays sockets separately');
});

test('empty sockets add no modifiers and partial socket evidence stays readable', () => {
  const item = { sockets: [null, {}, false, { name: 'Recorded rune' },
    { effects: [null, ' ', 'Unresolved · original line'] }] };
  assert.deepEqual(modifierDiff(null, item).added, [
    { band: 'Socket', text: 'Recorded rune' },
    { band: 'Socket', text: 'Unknown augment\nUnresolved · original line' },
  ]);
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
  assert.equal(requirementSummary(check), 'Level short by 3.');
  assert.equal(requirementSummary({ ...check, deficits: {} }), 'Requirements could not be verified.');
  assert.equal(requirementSummary({ ...check, status: 'met' }), undefined);
});

test('modifier columns preserve units, source bands, unknown text and ambiguous duplicate rolls', () => {
  const before = { implicit: ['+8 to Life'], explicit: ['+35% to Cold Resistance', '+8 to Strength',
    '+10 to Strength', '+8 to Strength', '+4 to Fire Resistance', 'A conditional effect'] };
  const after = { implicit: ['Adds 1 to 4 Physical Damage to Attacks'], explicit: [
    '+31% to Cold Resistance', '+9 to Strength', '+8 to Strength', '+9 to Life',
    '+4% to Fire Resistance', 'A conditional effect',
  ] };
  const rows = modifierTable([before], after);
  assert.deepEqual(rows.map(r => [r.label, r.before[0], r.after]), [
    ['Physical Damage to Attacks', undefined, '1–4'],
    ['Cold Resistance', '+35%', '+31%'],
    ['Strength', undefined, '+9'],
    ['Strength', '+8', '+8'],
    ['Life', undefined, '+9'],
    ['Fire Resistance', undefined, '+4%'],
    ['A conditional effect', 'Present', 'Present'],
    ['Life', '+8', undefined],
    ['Strength', '+10', undefined],
    ['Strength', '+8', undefined],
    ['Fire Resistance', '+4', undefined],
  ]);
  assert.equal(rows[0].band, 'Implicit');
  assert.equal(modifierTable([null], after).length, after.implicit.length + after.explicit.length);
});

test('scaling, base rolls and added damage retain their values and sources in the comparison', () => {
  const rarity = 'increased Rarity of Items found';
  const equipped = { implicit: ['8% ' + rarity], explicit: [
    '12% ' + rarity, '5.5% increased maximum Mana', 'Adds 2 to 5 Physical Damage',
  ] };
  const incoming = { implicit: ['13% ' + rarity], explicit: [
    '7% increased maximum Mana', '19% ' + rarity, '+208 to maximum Mana',
    '15% reduced Attribute Requirements', 'Adds 3 to 6 Physical Damage',
    'Adds 3 to 6 Physical Damage to Spells', 'Adds 6 to 3 Cold Damage',
    '10% more Damage while above 50% Life', '12% reduced maximum Mana',
  ] };
  const rows = modifierTable([equipped], incoming);
  assert.deepEqual(rows.map(row => [row.band, row.label, row.before[0], row.after]), [
    ['Implicit', rarity, '8%', '13%'],
    ['Explicit', 'increased maximum Mana', '5.5%', '7%'],
    ['Explicit', rarity, '12%', '19%'],
    ['Explicit', 'maximum Mana', undefined, '+208'],
    ['Explicit', 'reduced Attribute Requirements', undefined, '15%'],
    ['Explicit', 'Physical Damage', '2–5', '3–6'],
    ['Explicit', 'Physical Damage to Spells', undefined, '3–6'],
    ['Explicit', 'Adds 6 to 3 Cold Damage', undefined, 'Present'],
    ['Explicit', '10% more Damage while above 50% Life', undefined, 'Present'],
    ['Explicit', 'reduced maximum Mana', undefined, '12%'],
  ]);
});

test('modifier table keeps both rings and empty destinations in slot order', () => {
  const ring1 = { explicit: ['+30 to Strength', '+35% to Fire Resistance', '+35% to Lightning Resistance'] };
  const ring2 = { explicit: ['+30 to Strength', '+35% to Cold Resistance'] };
  const candidate = { explicit: ['+28 to Strength', '+31% to Cold Resistance'] };
  const rows = modifierTable([ring1, ring2, null], candidate);
  assert.deepEqual(rows.map(row => [row.label, ...row.before, row.after]), [
    ['Strength', '+30', '+30', undefined, '+28'],
    ['Cold Resistance', undefined, '+35%', undefined, '+31%'],
    ['Fire Resistance', '+35%', undefined, undefined, undefined],
    ['Lightning Resistance', '+35%', undefined, undefined, undefined],
  ]);
});

test('later duplicate rolls retain exact matches across slots before aligning changed values', () => {
  const strength = (...rolls: number[]) => ({ explicit: rolls.map(n => '+' + n + ' to Strength') });
  const rows = modifierTable([strength(10), null, strength(11, 10)], strength(9));
  assert.deepEqual(rows.map(row => [...row.before, row.after]), [
    [undefined, undefined, undefined, '+9'],
    ['+10', undefined, '+10', undefined],
    [undefined, undefined, '+11', undefined],
  ]);
  const pair = modifierTable([strength(10, 8)], strength(8, 9));
  assert.deepEqual(pair.map(row => [row.before[0], row.after]), [['+8', '+8'], ['+10', '+9']]);
});

test('equipped labels distinguish same-named rings by their differing rolls alone', () => {
  const first = { name: 'Iron Ring', explicit: ['+110 to maximum Life', '+35% to Fire Resistance', '+35% to Lightning Resistance'] };
  const second = { name: 'Iron Ring', explicit: ['+110 to maximum Life', '+35% to Cold Resistance'] };
  assert.deepEqual(distinguishingRolls([first, second, null]), [
    [{ label: 'Fire Resistance', value: '+35%' }, { label: 'Lightning Resistance', value: '+35%' }],
    [{ label: 'Cold Resistance', value: '+35%' }],
    [],
  ]);
  assert.deepEqual(distinguishingRolls([first, first]), [[], []]);
  assert.deepEqual(distinguishingRolls([first, { ...second, name: 'Storm Loop' }]), [[], []]);
});

test('hints compare only namesakes and skip values shared by any of three rings', () => {
  const ring = (roll: string) => ({ baseType: 'Iron Ring', explicit: ['+8 to Life', roll] });
  const first = ring('+30% to Cold Resistance');
  const second = ring('+31% to Cold Resistance');
  const other = { name: 'Storm Loop', explicit: ['+5 to Life'] };
  assert.deepEqual(distinguishingRolls([first, other, first]), [[], [], []]);
  const cold = (value: string) => [{ label: 'Cold Resistance', value }];
  assert.deepEqual(distinguishingRolls([first, other, second]), [cold('+30%'), [], cold('+31%')]);
  assert.deepEqual(distinguishingRolls([first, second, first]), [[], cold('+31%'), []]);
  assert.deepEqual(distinguishingRolls([null, first, null]), [[], [], []]);
});

test('hints ignore repeated, reformatted and band-only differences while retaining source rows', () => {
  const first = { name: 'Iron Ring', implicit: ['+8 to Strength'], explicit: [
    '+8 to Strength', '+3.50% to Cold Resistance', '-2 to Life',
  ] };
  const second = { name: 'Iron Ring', explicit: ['+8 to Strength', '+3.5% to Cold Resistance', '+2 to Life'] };
  assert.deepEqual(distinguishingRolls([first, second]), [
    [{ label: 'Life', value: '-2' }], [{ label: 'Life', value: '+2' }],
  ]);
  assert.equal(modifierTable([first, second]).filter(row => row.label === 'Strength').length, 2);
});

test('compact hints skip ambiguous or missing evidence and leave long lines in the table', () => {
  const long = 'maximum Life while a nearby enemy is on low Life';
  const first = { name: 'Iron Ring', explicit: ['+9 to Strength', '+10 to Strength',
    '+18 to ' + long, '+5 to #', '+3 to Life'] };
  const second = { name: 'Iron Ring', explicit: ['+11 to Strength', '+6 to #', '+4 to Life'] };
  assert.deepEqual(distinguishingRolls([first, second]), [
    [{ label: 'Life', value: '+3' }], [{ label: 'Life', value: '+4' }],
  ]);
  assert.deepEqual(distinguishingRolls([first, { name: 'Iron Ring' }]), [[], []]);
  assert.deepEqual(distinguishingRolls([first, { name: 'Iron Ring', explicit: ['+? to Life'] }]), [[], []]);
  const rows = modifierTable([first, null]);
  assert.equal(rows.find(row => row.label === long)?.before[0], '+18');
  assert.equal(rows.find(row => row.label === '+5 to #')?.before[0], 'Present');
});

test('an unresolved roll cannot make a known one unique, but other values can still distinguish', () => {
  const first = { name: 'Iron Ring', explicit: [
    '+5% to Cold Resistance', 'Adds 1 to 4 Fire Damage to Attacks', '+9 to Life',
  ] };
  const second = { name: 'Iron Ring', explicit: [
    '+(4-8)% to Cold Resistance', 'Adds 4 to 1 Fire Damage to Attacks', '+10 to Life',
  ] };
  assert.deepEqual(distinguishingRolls([first, null, second]), [
    [{ label: 'Life', value: '+9' }], [], [{ label: 'Life', value: '+10' }],
  ]);
  assert.equal(modifierTable([second])[1].label, second.explicit[1]);
});

test('a roll retained only as unresolved clipboard text is not unique to the other ring', () => {
  const damage = 'Adds 1 to 3 Physical Damage to Attacks';
  const exact = { name: 'Iron Ring', implicit: [damage], explicit: ['+9 to Life'] };
  const pasted = { name: 'Iron Ring', explicit: ['+9 to Life'], unresolvedLines: [damage] };
  assert.deepEqual(distinguishingRolls([exact, pasted]), [[], []]);
  assert.deepEqual(distinguishingRolls([pasted, null, exact]), [[], [], []]);
  assert.deepEqual(modifierTable([exact, pasted]).map(row => row.before), [
    ['1–3', undefined], ['+9', '+9'],
  ]);
});

test('unknown clipboard lines withhold hints only for the incomplete namesake group', () => {
  const first = { name: 'Iron Ring', explicit: ['+9 to Life'] };
  const next = { baseType: 'Iron Ring', explicit: ['+10 to Life'], unresolvedLines: [] };
  const incomplete = { ...first, explicit: ['+11 to Life'], unresolvedLines: ['Unknown modifier'] };
  assert.deepEqual(distinguishingRolls([first, incomplete, next]), [[], [], []]);
  assert.deepEqual(distinguishingRolls([first, { ...incomplete, name: 'Storm Loop' }, next]), [
    [{ label: 'Life', value: '+9' }], [], [{ label: 'Life', value: '+10' }],
  ]);
});

test('resistance meters share a zero and handle overcap, shortfall and missing evidence', () => {
  const [above, below, negative, missing, absent, invalid] = resistanceMeters([
    { effective: 75, uncapped: 105, maximum: 75 },
    { effective: 71, uncapped: 71, maximum: 75 },
    { effective: -15, uncapped: -15, maximum: 80 },
    { effective: null, uncapped: 150, maximum: 75 },
    undefined,
    { effective: 10, uncapped: NaN, maximum: 75 },
  ]);
  assert.equal(above?.zero, '12.5%');
  assert.equal(above?.cap, '75%');
  assert.equal(above?.margin, 30);
  assert.equal(above?.total.width, '87.5%');
  assert.deepEqual(above?.effective, { left: '12.5%', width: '62.5%' });
  assert.equal(below?.margin, -4);
  assert.deepEqual(below?.effective, below?.total);
  assert.deepEqual(negative?.effective, { left: '0%', width: '12.5%' });
  assert.equal(negative?.margin, -95);
  assert.deepEqual([missing, absent, invalid], [undefined, undefined, undefined]);
});
