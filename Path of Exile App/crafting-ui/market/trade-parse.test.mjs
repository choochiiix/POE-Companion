import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTradeItem } from './trade-parse.mjs';

const stats = [
  { id: 'explicit.life', text: '+# to maximum Life' },
  { id: 'explicit.fire', text: '#% increased Fire Damage' },
  { id: 'implicit.armour', text: '+# to Armour' },
  { id: 'explicit.res', text: '#% to Fire Resistance' },
];
const item = (mods, rarity = 'Rare', header = 'Dread Band\nGold Ring') =>
  `Item Class: Rings\nRarity: ${rarity}\n${header}\n--------\nRequirements:\nLevel: 60\n--------\nItem Level: 80\n--------\n${mods}`;

test('reads rare and unique identities and exact numeric explicit stats', () => {
  const parsed = parseTradeItem(item('+42 to maximum Life\n12.5% increased Fire Damage\nCorrupted'), stats);
  assert.deepEqual(parsed, {
    base: 'Gold Ring',
    name: '',
    rarity: 'rare',
    mods: [
      { id: 'explicit.life', text: '+# to maximum Life', min: 42 },
      { id: 'explicit.fire', text: '#% increased Fire Damage', min: 12.5 },
    ],
    unknown: [],
  });
  const unique = parseTradeItem(item('-10% to Fire Resistance', 'Unique', 'Example\nGold Ring'), stats);
  assert.equal(unique.name, 'Example');
  assert.equal(unique.base, 'Gold Ring');
  assert.equal(unique.rarity, 'unique');
  assert.equal(unique.mods[0].min, -10);
});

test('skips properties, labelled non-explicits, and advanced implicit sections', () => {
  const parsed = parseTradeItem(
    item('{ Implicit Modifier }\n+15 to maximum Life\n{ Prefix Modifier "Healthy" }\n+25 to maximum Life\n{ Enchant Modifier }\n12% increased Fire Damage\n--------\n+10 to Armour (implicit)\n+11 to maximum Life (crafted)\nGrants Skill: Example'),
    stats,
  );
  assert.deepEqual(parsed.mods, [{ id: 'explicit.life', text: '+# to maximum Life', min: 25 }]);
  assert.deepEqual(parsed.unknown, []);
});

test('retains unsupported or ambiguous lines without guessing', () => {
  const parsed = parseTradeItem(item('+12 to maximum Life\n+2 to Armour\nAdds 2 to 8 Damage\nSomething unfamiliar'), [
    ...stats,
    { id: 'explicit.other', text: '+# to maximum Life' },
    { id: 'explicit.range', text: 'Adds # to # Damage' },
  ]);
  assert.deepEqual(parsed.mods, []);
  assert.deepEqual(parsed.unknown, ['+12 to maximum Life', '+2 to Armour', 'Adds 2 to 8 Damage', 'Something unfamiliar']);
});

test('matches literal punctuation and handles line endings and malformed input', () => {
  const parsed = parseTradeItem(item('5% (local)\n5% local', 'Normal', 'Gold Ring').replace(/\n/g, '\r\n'), [
    { id: 'explicit.local', text: '#% (local)' },
  ]);
  assert.equal(parsed.base, 'Gold Ring');
  assert.equal(parsed.mods.length, 1);
  assert.deepEqual(parsed.unknown, ['5% local']);
  assert.deepEqual(parseTradeItem('unrecognized', stats), {
    base: '', name: '', rarity: '', mods: [], unknown: [],
  });
  assert.deepEqual(parseTradeItem('Rarity: Rare\nName\nBase\n--------\n+42 to maximum Life', stats).mods, []);
});

test('matches trade catalogue numeric placeholders even with overlapping non-explicit stats', () => {
  const parsed = parseTradeItem(item('+95 to maximum Life'), [
    { id: 'explicit.stat_3299347043', text: '# to maximum Life' },
    { id: 'fractured.stat_3299347043', text: '# to maximum Life' },
    { id: 'implicit.stat_3299347043', text: '# to maximum Life' },
  ]);
  assert.deepEqual(parsed.mods, [
    { id: 'explicit.stat_3299347043', text: '# to maximum Life', min: 95 },
  ]);
});
