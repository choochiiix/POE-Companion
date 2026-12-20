import assert from 'node:assert/strict';
import test from 'node:test';
import { mapAddedDamageStats } from '../poe2/added-damage-mapping.ts';

test('maps complete global, spell and attack endpoints independently', () => {
  const result = mapAddedDamageStats([
    { id: 'spell_minimum_added_fire_damage', value: 4 },
    { id: 'spell_maximum_added_fire_damage', value: 9 },
    { id: 'attack_minimum_added_cold_damage', value: 2 },
    { id: 'attack_maximum_added_cold_damage', value: 5 },
    { id: 'global_minimum_added_chaos_damage', value: 3 },
    { id: 'global_maximum_added_chaos_damage', value: 6 },
  ], 'item');
  assert.deepEqual(result.consumed, [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(result.modifiers.map(m => [m.stat, m.skillKind, m.damageRange]), [
    ['fireDamage', 'spell', { min: 4, max: 9 }],
    ['coldDamage', 'attack', { min: 2, max: 5 }],
    ['chaosDamage', undefined, { min: 3, max: 6 }],
  ]);
});

test('incomplete, conditional and ambiguous pairs remain unresolved', () => {
  const result = mapAddedDamageStats([
    { id: 'spell_minimum_added_fire_damage', value: 4 },
    { id: 'spell_minimum_added_fire_damage', value: 5 },
    { id: 'spell_maximum_added_fire_damage', value: 9 },
    { id: 'attack_minimum_added_cold_damage_per_power_charge', value: 1 },
    { id: 'global_minimum_added_chaos_damage', value: 7 },
    { id: 'global_maximum_added_chaos_damage', value: 6 },
  ], 'item');
  assert.deepEqual(result, { modifiers: [], consumed: [] });
});
