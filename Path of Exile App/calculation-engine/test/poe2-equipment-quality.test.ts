import assert from 'node:assert/strict';
import test from 'node:test';
import { resolvePoe2Item } from '../poe2/equipment.ts';

test('ordinary quality scales physical damage and defences after local increases', () => {
  const item = resolvePoe2Item({
    sourceId: 'item', slot: 'main-hand', quality: 20,
    baseStats: { physicalDamageMin: 10, physicalDamageMax: 20, fireDamageMin: 3,
      fireDamageMax: 5, armour: 100, evasion: 50, energyShield: 20, ward: 10, spirit: 30 },
    modifiers: [
      { id: 'phys', stat: 'physicalDamage', kind: 'INC', value: 50, scope: 'local' },
      { id: 'armour', stat: 'armour', kind: 'INC', value: 50, scope: 'local' },
    ],
  });
  assert.deepEqual(item.damage.physical, { min: 18, max: 36 });
  assert.deepEqual(item.damage.fire, { min: 3, max: 5 });
  assert.deepEqual(item.properties, { armour: 180, evasion: 60, energyShield: 24, ward: 12, spirit: 30 });
});

test('rolled item properties do not receive quality twice', () => {
  const item = resolvePoe2Item({ sourceId: 'item', slot: 'main-hand', quality: 20,
    alreadyRolled: true, baseStats: { armour: 120, physicalDamageMin: 12, physicalDamageMax: 24 } });
  assert.equal(item.properties.armour, 120);
  assert.deepEqual(item.damage.physical, { min: 12, max: 24 });
  assert.throws(() => resolvePoe2Item({ sourceId: 'item', slot: 'main-hand', quality: NaN }), RangeError);
});
