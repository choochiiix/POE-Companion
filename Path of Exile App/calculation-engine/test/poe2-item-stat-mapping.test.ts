import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { contextualItemStat, globalItemStat, itemStatDeferredFamily } from '../poe2/item-stat-mapping.ts';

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

test('bow skill damage is scoped to the skill tag, separately from bow weapon damage', () => {
  assert.deepEqual(contextualItemStat('damage_+%_with_bow_skills'), {
    stats: ['damage'], kind: 'INC', scope: { skillTag: 'bow' },
  });
  assert.deepEqual(contextualItemStat('bow_damage_+%'), {
    stats: ['damage'], kind: 'INC', scope: { weapon: 'bow' },
  });
  assert.equal(globalItemStat('damage_+%_with_bow_skills'), undefined);
  assert.equal(contextualItemStat('projectile_damage_+%_if_youve_dealt_melee_hit_recently'), undefined);
});

test('projectile attack damage requires both projectile delivery and an attack', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/items/items.json', import.meta.url), 'utf8')) as {
    mods: { stats?: { id: string }[] }[];
  };
  assert.ok(catalog.mods.some(mod => mod.stats?.some(stat => stat.id === 'projectile_attack_damage_+%')));
  assert.deepEqual(contextualItemStat('projectile_attack_damage_+%'), {
    stats: ['damage'], kind: 'INC', scope: { delivery: 'projectile' }, skillKind: 'attack',
  });
  assert.equal(globalItemStat('projectile_attack_damage_+%'), undefined);
});

test('pinned Herald and triggered spell jewel effects require their respective skill scopes', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/items/items.json', import.meta.url), 'utf8')) as {
    mods: { id: string; stats: { id: string }[] }[];
  };
  for (const [id, statId, stat, skillTag] of [
    ['JewelHeraldDamage', 'damage_+%_with_herald_skills', 'damage', 'herald'],
    ['JewelTriggeredSpellDamage', 'triggered_spell_spell_damage_+%', 'spellDamage', 'triggeredSpell'],
  ] as const) {
    assert.ok(catalog.mods.find(mod => mod.id === id)?.stats.some(row => row.id === statId));
    assert.deepEqual(contextualItemStat(statId), { stats: [stat], kind: 'INC', scope: { skillTag } });
    assert.equal(itemStatDeferredFamily(statId), undefined);
    assert.equal(globalItemStat(statId), undefined);
  }
});

test('deferred source IDs retain their specific dependencies and reject unknown siblings', () => {
  for (const type of ['fire', 'cold', 'lightning']) {
    assert.deepEqual(itemStatDeferredFamily(`non_skill_base_all_damage_%_to_gain_as_${type}`),
      { family: 'routing', domains: ['offence'] });
  }
  assert.deepEqual(itemStatDeferredFamily('allies_in_presence_life_regeneration_rate_per_minute'),
    { family: 'other-actor', domains: ['minion'] });
  assert.deepEqual(itemStatDeferredFamily('minion_damage_+%'), { family: 'other-actor', domains: ['minion'] });
  assert.deepEqual(itemStatDeferredFamily('mana_regeneration_rate_+%'), { family: 'recovery', domains: ['recovery'] });
  assert.deepEqual(itemStatDeferredFamily('ignite_chance_+%'), { family: 'ailment', domains: ['ailment'] });
  assert.deepEqual(itemStatDeferredFamily('damage_+%_against_enemies_with_fully_broken_armour'),
    { family: 'conditional-offence', domains: ['offence'] });
  assert.equal(itemStatDeferredFamily('damage_+%_unknown_condition'), undefined);
  assert.equal(itemStatDeferredFamily('base_maximum_life'), undefined);
  assert.equal(itemStatDeferredFamily('base_additional_physical_damage_reduction_%'), undefined);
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
