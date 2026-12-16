import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptPoe2Build, parsePoe2StatLine } from './calculations-adapter.ts';

const characterData = {
  game: 'poe2',
  classes: [{
    name: 'Warrior',
    ascendancies: [],
    baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 },
  }],
};

test('PoE2 character resources use the pinned level gains and class attributes', () => {
  const input = adaptPoe2Build({ className: 'Warrior', level: 10 }, { characters: characterData });
  assert.equal(input.pools.life, 160);
  assert.equal(input.pools.mana, 84);
});

test('explicit resource totals override character progression estimates', () => {
  const input = adaptPoe2Build({
    className: 'Warrior', level: 10, baseStats: { life: 777, mana: 555 },
  }, { characters: characterData });
  assert.equal(input.pools.life, 777);
  assert.equal(input.pools.mana, 555);
});

test('PoE2 stat lines respect resource, elemental and conditional scopes', () => {
  const stats = (line: string) => parsePoe2StatLine(line, 'fixture').map(row => row.stat);
  assert.deepEqual(stats('+20 to maximum Energy Shield'), ['energyShield']);
  assert.deepEqual(stats('+12% to all Elemental Resistances'),
    ['fireResistance', 'coldResistance', 'lightningResistance']);
  assert.deepEqual(stats('10% increased Attack and Cast Speed'), ['attackSpeed', 'castSpeed']);
  assert.deepEqual(stats('15% increased Critical Hit Chance'), ['critChance']);
  for (const line of ['20% increased Life Recovery Rate', '10% increased Mana Cost',
    '45% more Spell Damage while moving', '10% increased Fire Damage taken']) {
    assert.deepEqual(stats(line), []);
  }
});
