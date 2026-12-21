import assert from 'node:assert/strict';
import test from 'node:test';
import { resolvePoe2Item } from '../poe2/equipment.ts';

test('local weapon speed, critical and accuracy resolve before global modifiers', () => {
  const input = {
    sourceId: 'weapon', slot: 'main-hand', weaponSet: 2,
    baseStats: { attackTimeMs: 1000, baseCritChancePercent: 5, accuracy: 100 },
    explicit: [{ id: 'local', text: '', stats: [
      { id: 'local_attack_speed_+%', value: 20 },
      { id: 'local_critical_strike_chance_+%', value: 50 },
      { id: 'local_accuracy_rating', value: 20 },
      { id: 'local_accuracy_rating_+%', value: 25 },
      { id: 'spirit_+%', value: 10 },
    ] }],
  };
  const item = resolvePoe2Item(input);
  assert.equal(item.attackTimeSeconds, 1 / 1.2);
  assert.equal(item.criticalChancePercent, 7.5);
  assert.equal(item.accuracy, 150);
  assert.equal(item.weaponSet, 2);
  assert.deepEqual(item.diagnostics, []);
  const rolled = resolvePoe2Item({ ...input, alreadyRolled: true });
  assert.equal(rolled.attackTimeSeconds, 1);
  assert.equal(rolled.criticalChancePercent, 5);
  assert.equal(rolled.accuracy, 100);
});

test('rolled weapon damage does not apply local flat damage twice', () => {
  const item = resolvePoe2Item({ sourceId: 'weapon', slot: 'main-hand', alreadyRolled: true,
    baseStats: { physicalDamageMin: 12, physicalDamageMax: 24 },
    modifiers: [{ id: 'flat', stat: 'physicalDamage', kind: 'BASE', value: 4, scope: 'local' }] });
  assert.deepEqual(item.damage.physical, { min: 12, max: 24 });
});

test('local base critical chance uses hundredths of a percentage point before increases', () => {
  const item = resolvePoe2Item({ sourceId: 'weapon', slot: 'main-hand',
    baseStats: { baseCritChancePercent: 5 }, explicit: [{ text: '', stats: [
      { id: 'local_critical_strike_chance', value: 125 },
      { id: 'local_critical_strike_chance_+%', value: 20 },
    ] }] });
  assert.equal(item.criticalChancePercent, 7.5);
  assert.deepEqual(item.diagnostics, []);
});

test('global added damage stays separate from local weapon damage', () => {
  const item = resolvePoe2Item({ sourceId: 'ring', slot: 'ring', explicit: [{ id: 'roll', text: '', stats: [
    { id: 'attack_minimum_added_fire_damage', value: 3 },
    { id: 'attack_maximum_added_fire_damage', value: 7 },
  ] }] });
  assert.deepEqual(item.damage, {});
  assert.deepEqual(item.modifiers[0]?.damageRange, { min: 3, max: 7 });
  assert.equal(item.modifiers[0]?.skillKind, 'attack');
  assert.deepEqual(item.diagnostics, []);
});
