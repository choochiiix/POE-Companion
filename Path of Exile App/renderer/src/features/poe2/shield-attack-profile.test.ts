import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolveShieldPhysicalDamage, shieldDamageRule } from './shield-attack-profile.ts';

test('shield damage uses complete local defence intervals', () => {
  const source = JSON.parse(readFileSync('data-sources/poe2/skills/raw/skills.json', 'utf8'));
  const set = source.ResonatingShieldPlayer.stat_sets[0];
  const stats = set.static.stats;
  const min = stats.find((stat: { id: string }) => stat.id === 'off_hand_minimum_added_physical_damage_per_15_shield_armour');
  const max = stats.find((stat: { id: string }) => stat.id === 'off_hand_maximum_added_physical_damage_per_15_shield_armour');
  assert.ok(min && max);
  const rule = shieldDamageRule([min.id, max.id], { min: min.value, max: max.value })!;
  assert.deepEqual(rule, { defence: 'armour', divisor: 15, perInterval: { min: 5, max: 7 } });
  assert.deepEqual(resolveShieldPhysicalDamage({ min: 4, max: 6 }, rule, { armour: 44 }), { min: 14, max: 20 });
  assert.deepEqual(resolveShieldPhysicalDamage({ min: 4, max: 6 }, rule, { armour: 45 }), { min: 19, max: 27 });
  assert.equal(resolveShieldPhysicalDamage({ min: 4, max: 6 }, rule, { evasion: 100 }), undefined);
});

test('hybrid shield sums armour and evasion before division', () => {
  const ids = ['off_hand_minimum_added_physical_damage_per_15_shield_armour_and_evasion_rating',
    'off_hand_maximum_added_physical_damage_per_15_shield_armour_and_evasion_rating'];
  const rule = shieldDamageRule(ids, { min: 3, max: 5 })!;
  assert.deepEqual(resolveShieldPhysicalDamage({ min: 3, max: 5 }, rule, { armour: 8, evasion: 7 }),
    { min: 6, max: 10 });
  assert.equal(resolveShieldPhysicalDamage({ min: 3, max: 5 }, rule, { armour: 8 }), undefined);
  assert.equal(shieldDamageRule([ids[0]!, ids[0]!], { min: 3, max: 5 }), undefined);
});
