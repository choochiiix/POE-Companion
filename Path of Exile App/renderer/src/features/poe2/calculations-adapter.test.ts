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

test('weapon-local damage rolls affect only the weapon profile and are not global player damage', () => {
  const input = adaptPoe2Build({
    weaponSets: { '1': { 'main-hand': {
      weapon: { physicalDamageMin: 10, physicalDamageMax: 20, attackTimeMs: 1000, baseCritChance: 5 },
      explicit: ['Adds 5 to 10 Physical Damage', '20% increased Physical Damage'],
    } } },
    poe2Skills: [{ id: 'strike', selected: true, kind: 'attack', baseTime: 1,
      calculation: { damageEffectiveness: 1, damage: {}, kind: 'attack' } }],
  });
  const weapon = input.sources.find(source => source.id === 'weapon-set-1:main-hand');
  assert.ok(weapon);
  assert.equal(weapon.modifiers.some(modifier => modifier.stat === 'physicalDamage'), true);
  assert.deepEqual(input.skill?.weaponDamage?.physical, { min: 18, max: 36 });
  assert.equal(input.sources.flatMap(source => source.modifiers)
    .some(modifier => modifier.stat === 'damage' || modifier.stat === 'physicalDamage' && modifier.kind === 'INC'), false);
});
