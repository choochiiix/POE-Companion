import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { contextualItemStat, globalItemStat } from '../poe2/item-stat-mapping.ts';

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

test('pinned item and jewel records resolve with their actual units and scope', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/items/items.json', import.meta.url), 'utf8')) as {
    mods: { id: string; domain: string; stats: { id: string; min: number; max: number }[] }[];
  };
  const examples = [
    ['Strength1', 'additional_strength', 5, 8, 'strength', 'BASE'],
    ['IncreasedLife1', 'base_maximum_life', 10, 19, 'life', 'BASE'],
    ['IncreasedMana1', 'base_maximum_mana', 10, 14, 'mana', 'BASE'],
    ['IncreasedSpirit1', 'base_spirit_from_equipment', 30, 33, 'spirit', 'BASE'],
    ['MaximumFireResist1', 'base_maximum_fire_damage_resistance_%', 1, 1, 'fireMaximumResistance', 'BASE'],
    ['IncreasedEvasionRating1', 'base_evasion_rating', 8, 17, 'evasion', 'BASE'],
    ['IncreasedEnergyShield1', 'base_maximum_energy_shield', 8, 14, 'energyShield', 'BASE'],
    ['JewelArmour', 'physical_damage_reduction_rating_+%', 12, 18, 'armour', 'INC'],
    ['JewelAccuracy', 'accuracy_rating_+%', 6, 9, 'accuracy', 'INC'],
    ['JewelAttackDamage', 'attack_damage_+%', 8, 12, 'attackDamage', 'INC'],
    ['JewelSpellDamage', 'spell_damage_+%', 8, 12, 'spellDamage', 'INC'],
    ['JewelAttackSpeed', 'attack_speed_+%', 2, 4, 'attackSpeed', 'INC'],
    ['IncreasedCastSpeed1', 'base_cast_speed_+%', 9, 12, 'castSpeed', 'INC'],
    ['SpellCriticalStrikeMultiplier1', 'base_spell_critical_strike_multiplier_+', 10, 14, 'critMultiplier', 'INC'],
  ] as const;
  for (const [recordId, id, min, max, stat, kind] of examples) {
    const record = catalog.mods.find(row => row.id === recordId);
    assert.ok(record, recordId);
    assert.deepEqual(record.stats.find(row => row.id === id), { id, min, max });
    const mapping = globalItemStat(id);
    assert.deepEqual(mapping?.stats, [stat]);
    assert.equal(mapping?.kind, kind);
  }
  for (const [recordId, id, scope] of [
    ['JewelMeleeDamage', 'melee_damage_+%', { delivery: 'melee' }],
    ['JewelProjectileDamage', 'projectile_damage_+%', { delivery: 'projectile' }],
    ['JewelBowDamage', 'bow_damage_+%', { weapon: 'bow' }],
    ['JewelBowAccuracyRating', 'bow_accuracy_rating_+%', { weapon: 'bow' }],
  ] as const) {
    const record = catalog.mods.find(row => row.id === recordId);
    assert.equal(record?.domain, 'misc');
    assert.ok(record?.stats.some(row => row.id === id));
    assert.deepEqual(contextualItemStat(id)?.scope, scope);
    assert.equal(globalItemStat(id), undefined);
  }
});
