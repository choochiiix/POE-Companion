import test from 'node:test';
import assert from 'node:assert/strict';
import { itemProperties, itemRequirements, percentRoll } from './item-card-model.ts';

test('Golden Blade properties are grouped and formatted in item display units', () => {
  const stats = { attack_time: 909, critical_strike_chance: 500, physical_damage_min: 3, physical_damage_max: 28 };
  assert.deepEqual(itemProperties(stats), [
    { label: 'Physical Damage', value: '3–28' },
    { label: 'Critical Hit Chance', value: '5.00%' },
    { label: 'Attacks per Second', value: '1.10' },
  ]);
  assert.equal(stats.attack_time, 909);
  assert.equal(itemRequirements({ level: 1, strength: 0, dexterity: 0, intelligence: 0 }), 'Level 1');
});

test('missing stats and zero requirements stay out of the card', () => {
  assert.deepEqual(itemProperties({ attack_time: 0, physical_damage_min: 7, armour: null }), []);
  assert.equal(itemRequirements({ level: 0, strength: 0 }), '');
  assert.equal(itemRequirements({ level: 5, dexterity: 12 }), 'Level 5, 12 Dex');
  assert.deepEqual(itemProperties({ armour: 25, movement_speed: -400 }), [
    { label: 'Armour', value: '25' }, { label: 'Movement Speed', value: '-4%' },
  ]);
});

test('only translate a unique percentage range with matching permyriad endpoints', () => {
  const stat = { id: 'local_life_leech_from_physical_damage_permyriad', min: 700, max: 790 };
  assert.equal(percentRoll('Leeches (7-7.9)%', [stat], 740), 'Leeches 7.4%');
  assert.equal(percentRoll('Leeches (7-8)%', [stat], 740), undefined);
  assert.equal(percentRoll('Leeches (7-7.9)%', [stat, stat], 740), undefined);
  assert.equal(percentRoll('Leeches (7-7.9)%', [{ ...stat, id: 'unverified' }], 740), undefined);
});
