import assert from 'node:assert/strict';
import test from 'node:test';
import { workshopItemTotals } from './workshop-totals.ts';

const roll = (id, min, max = min) => ({ stats: [{ id, min, max }] });

test('elemental sum counts each element and total includes chaos once', () => {
  const totals = workshopItemTotals({
    modifiers: [roll('base_fire_damage_resistance_%', 42), roll('base_chaos_damage_resistance_%', 24),
      roll('base_resist_all_elements_%', 7), roll('base_maximum_fire_damage_resistance_%', 2)],
    sockets: [null, { effects: ['+14% to Cold Resistance', '-5% to all Elemental Resistances'] }],
  });
  assert.deepEqual([totals.fire, totals.cold, totals.lightning, totals.chaos], [44, 16, 2, 24]);
  assert.deepEqual([totals.elemental, totals.total], [62, 86]);
});

test('only direct rolled bonuses contribute, including local flat ES and socket effects', () => {
  const totals = workshopItemTotals({
    modifiers: [roll('base_maximum_life', 30), roll('base_maximum_life', 1, 10),
      roll('additional_strength', 12), roll('additional_all_attributes', 6), roll('local_energy_shield', 38),
      roll('local_energy_shield_+%', 40), roll('base_maximum_mana', 16)],
    sockets: [{ effects: ['+10 to maximum Life', '+15 to maximum Energy Shield',
      '+1 to maximum Life per 8 Armour on Equipped Helmet', 'Minions have +20% to Chaos Resistance'] }],
  });
  assert.deepEqual([totals.life, totals.mana, totals.energyShield, totals.total], [40, 16, 53, 0]);
  assert.deepEqual([totals.strength, totals.dexterity, totals.intelligence], [18, 6, 6]);
});
