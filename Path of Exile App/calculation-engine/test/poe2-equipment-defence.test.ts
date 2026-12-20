import assert from 'node:assert/strict';
import test from 'node:test';
import { resolvePoe2Item } from '../poe2/equipment.ts';

test('structured flat and hybrid defence rolls precede quality and preserve separate affixes', () => {
  const item = resolvePoe2Item({ sourceId: 'body', slot: 'body', quality: 20,
    baseStats: { armour: 100, evasion: 80, energyShield: 20 }, explicit: [
      { id: 'flat', text: '', stats: [{ id: 'local_base_physical_damage_reduction_rating', value: 20 },
        { id: 'local_base_evasion_rating', value: 10 }, { id: 'local_energy_shield', value: 5 }] },
      { id: 'hybrid', text: '', stats: [{ id: 'local_armour_and_evasion_and_energy_shield_+%', value: 25 }] },
      { id: 'single', text: '', stats: [{ id: 'local_physical_damage_reduction_rating_+%', value: 25 }] },
    ] });
  assert.deepEqual(item.properties, { armour: 216, evasion: 135, energyShield: 38 });
  assert.deepEqual(item.diagnostics, []);
  const rolled = resolvePoe2Item({ sourceId: 'body', slot: 'body', quality: 20, alreadyRolled: true,
    baseStats: item.properties, explicit: [{ text: '', stats: [{ id: 'local_armour_+%', value: 50 }] }] });
  assert.deepEqual(rolled.properties, item.properties);
});

test('local sceptre Spirit scales intrinsic capacity while global Spirit remains separate', () => {
  const item = resolvePoe2Item({ sourceId: 'sceptre', slot: 'off-hand', weaponSet: 2,
    quality: 20, baseStats: { spirit: 100 }, explicit: [
      { text: '', stats: [{ id: 'local_spirit_+%', value: 15 }] },
      { text: '', stats: [{ id: 'spirit_+%', value: 5 }, { id: 'base_spirit', value: 10 }] },
    ] });
  assert.equal(item.properties.spirit, 115);
  assert.deepEqual(item.modifiers.filter(m => m.scope === 'global').map(m => [m.stat, m.kind, m.value]),
    [['spirit', 'INC', 5], ['spirit', 'BASE', 10]]);
  assert.equal(resolvePoe2Item({ sourceId: 'zero', slot: 'body', baseStats: { spirit: 0 } }).properties.spirit, 0);
  assert.equal(resolvePoe2Item({ sourceId: 'unknown', slot: 'body' }).properties.spirit, undefined);
});
