import assert from 'node:assert/strict';
import test from 'node:test';
import { globalItemStat } from '../poe2/item-stat-mapping.ts';

test('ordinary global item stats retain operation and recipient scope', () => {
  assert.deepEqual(globalItemStat('damage_+%'), { stats: ['damage'], kind: 'INC' });
  assert.deepEqual(globalItemStat('attack_and_cast_speed_+%'), {
    stats: ['attackSpeed', 'castSpeed'], kind: 'INC',
  });
  assert.deepEqual(globalItemStat('attack_critical_strike_chance_+%'), {
    stats: ['critChance'], kind: 'INC', skillKind: 'attack',
  });
  assert.deepEqual(globalItemStat('additional_all_attributes'), {
    stats: ['strength', 'dexterity', 'intelligence'], kind: 'BASE',
  });
  assert.deepEqual(globalItemStat('base_maximum_chaos_damage_resistance_%'), {
    stats: ['chaosMaximumResistance'], kind: 'BASE',
  });
  assert.equal(globalItemStat('local_attack_speed_+%'), undefined);
  assert.equal(globalItemStat('unrecognized_condition_damage_+%'), undefined);
});

test('paired attributes and resistances preserve each component', () => {
  assert.deepEqual(globalItemStat('additional_strength_and_dexterity'), {
    stats: ['strength', 'dexterity'], kind: 'BASE',
  });
  assert.deepEqual(globalItemStat('all_attributes_+%'), {
    stats: ['strength', 'dexterity', 'intelligence'], kind: 'INC',
  });
  assert.deepEqual(globalItemStat('cold_and_lightning_damage_resistance_%'), {
    stats: ['coldResistance', 'lightningResistance'], kind: 'BASE',
  });
  assert.equal(globalItemStat('cold_damage_resistance_%_per_power_charge'), undefined);
});
