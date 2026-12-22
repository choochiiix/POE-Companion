import test from 'node:test';
import assert from 'node:assert/strict';
import { componentRun as run } from './poe2-component-fixture.ts';

test('Power Siphon has a partial roll below the guaranteed threshold and one extra Charge at most', () => {
  const chance = 'chance_to_gain_1_more_charge_%';
  assert.deepEqual(run('PowerSiphonPlayer', chance, [100], 2, 0, 'level'), [4]);
  assert.deepEqual(run('PowerSiphonPlayer', chance, [100], 23, 20, 'quality'), [98]);
  assert.deepEqual(run('PowerSiphonPlayer', chance, [100], 24, 20, 'quality'), [100]);
  assert.deepEqual(run('PowerSiphonPlayer', chance, [100], 26, 0, 'level'), [100]);
  assert.deepEqual(run('PowerSiphonPlayer', chance, [100], 40, 20, 'quality'), [100]);
});

test('additional Mana costs use ten-thousandths and combine level and quality before scaling', () => {
  const suffix = '_max_mana_permyriad_to_add_to_non_channelled_spell_mana_cost';
  assert.deepEqual(run('ArchmagePlayer', 'archmage' + suffix, [1000], 1), [8, 80]);
  assert.deepEqual(
    run('PyromanticPactPlayer', 'pyromantic_pact' + suffix, [1000], 1, 0, 'level'),
    [8, 80],
  );
  assert.deepEqual(
    run('PyromanticPactPlayer', 'pyromantic_pact' + suffix, [1000], 1, 10, 'quality'),
    [7.5, 75],
  );
  assert.deepEqual(
    run('PyromanticPactPlayer', 'pyromantic_pact' + suffix, [1000], 20, 20, 'quality'),
    [5.1, 51],
  );
  const ward = run(
    'ExplosiveTransmutationPhysicalPlayer',
    'base_ward_cost_efficiency_+%',
    [115, 0],
    1,
    10,
  );
  assert.ok(Array.isArray(ward) && Math.abs(ward[0] - 100) < 1e-10);
});

test('scaling depends on the exact source unit even for similar stat suffixes', () => {
  const remnant = 'sanguine_revelry_remnant_restore_%_permyriad_of_max_life_per_5_current_rage';
  assert.deepEqual(run('SanguineRevelryPlayer', remnant, [1000, 4]), [0]);
  assert.deepEqual(run('SanguineRevelryPlayer', remnant, [1000, 10]), [20]);
  assert.deepEqual(run('SanguineRevelryPlayer', remnant, [1000, 10], 40), [40]);
  assert.deepEqual(
    run(
      'OilBarrageOilPlayer',
      'skill_main_hand_total_attack_fire_damage_permyriad_to_add_as_unscalable_damage_to_oil_ground_ignite',
      [148],
    ),
    [148],
  );
  assert.deepEqual(
    run(
      'SupportVoltPlayer',
      'support_static_charge_%_damage_gained_as_lightning_per_10_charge',
      [200, 3],
    ),
    [6],
  );
  assert.deepEqual(
    run('IronWardNovaPlayer', 'warding_steel_area_of_effect_+%_final_per_charge_%', [10, 100]),
    [30],
  );
  assert.equal(
    run('IronWardNovaPlayer', 'warding_steel_area_of_effect_+%_final_per_charge_%', [10, 101]),
    'invalid',
  );
});

test('a smaller Combo requirement is an adjustment to the selected base', () => {
  const combo = 'active_skill_required_number_of_combo_stacks';
  assert.deepEqual(run('MantraOfDestructionPlayer', combo, [7], 1, 10), [8, 1, 0]);
  assert.deepEqual(run('MantraOfDestructionPlayer', combo, [7], 1, 20), [7, 0, 1]);
  assert.deepEqual(run('TempestBellPlayer', combo, [3]), [4, 1, 0]);
});

test('default hit penetration cannot push positive resistance negative or raise negative resistance', () => {
  assert.deepEqual(run('StormblastBoltsPlayer', 'base_reduce_enemy_lightning_resistance_%', [50]), [
    30,
  ]);
  assert.deepEqual(run('WaveOfFrostPlayer', 'base_reduce_enemy_cold_resistance_%', [15]), [0]);
  assert.deepEqual(run('WaveOfFrostPlayer', 'base_reduce_enemy_cold_resistance_%', [-15]), [-15]);
});

test('separate more factors and shared increased pools remain distinct', () => {
  assert.deepEqual(
    run('SupportDarkTorturePlayer', 'skill_count_as_consuming_darkness_amount_+%_final', [100]),
    [70],
  );
  assert.deepEqual(
    run(
      'OverwhelmingPresencePlayer',
      'skill_overwhelming_pressure_aura_enemy_ailment_threshold_+%_final',
      [100],
    ),
    [85],
  );
  assert.deepEqual(run('ToxicDomainPlayer', 'toxic_domain_mana_cost_+%', [100, 20]), [45, 145]);
  assert.deepEqual(
    run('SummonWaterDjinnPlayer', 'water_djinn_mana_wave_mana_regeneration_rate_+%', [100, 20]),
    [30, 130],
  );
  assert.deepEqual(run('WitherPlayer', 'chaos_damage_taken_+%', [100, 20]), [26, 126]);
  assert.deepEqual(
    run('SupportFirstBloodPlayer', 'bleed_chance_+%_vs_full_life_enemy', [65, 10]),
    [110, 100],
  );
});

test('signed quality modifies the selected level before applying a single multiplier or threshold', () => {
  const cost = 'active_skill_minion_mana_cost_+%_final';
  assert.deepEqual(run('DemonMagusPlayer', cost, [100], 1, 20, 'static'), [50]);
  assert.deepEqual(run('DemonMagusPlayer', cost, [100], 1, 20, 'alternate-quality'), [40]);
  const repeats = 'empower_barrage_damage_-%_final_with_repeated_projectiles';
  assert.deepEqual(run('BarragePlayer', repeats, [100], 1, 1, 'quality'), [50]);
  assert.deepEqual(run('BarragePlayer', repeats, [100], 1, 20, 'quality'), [55]);
  assert.deepEqual(
    run('HolyflameLinkPlayer', 'flame_link_minions_take_damage_+%_final', [100], 1, 20, 'quality'),
    [70],
  );
  assert.deepEqual(
    run('RunicReprievePlayer', 'rune_ward_block_%_damage_taken', [100], 1, 20, 'alternate-quality'),
    [23],
  );
  const cull = 'skill_attrition_culling_strike_at_x_or_more_stacks';
  assert.deepEqual(run('AttritionPlayer', cull, [34.99], 1, 20, 'quality'), [0]);
  assert.deepEqual(run('AttritionPlayer', cull, [35], 1, 20, 'quality'), [1]);
  assert.deepEqual(run('AttritionPlayer', cull, [35], 1, 10, 'quality'), [0]);
  assert.deepEqual(
    run(
      'LivingBombPlayer',
      'active_skill_fire_damage_+%_final|living_bomb_damage_threshold_%_of_ailment_threshold',
      [120, 500],
      1,
      20,
      'alternate-quality',
    ),
    [180, 2000],
  );
});

test('a rounded zero bonus preserves the selected clip and actor limits use the total', () => {
  const bolts = 'base_number_of_crossbow_bolts';
  assert.deepEqual(run('GalvanicRoundsAmmoPlayer', bolts, [24], 1, 1, 'quality'), [3, 4]);
  assert.deepEqual(run('GalvanicRoundsAmmoPlayer', bolts, [24], 1, 20, 'quality'), [2, 10]);
  assert.deepEqual(
    run('RaiseZombiePlayer', 'base_number_of_zombies_allowed', [50], 1, 20, 'alternate-quality'),
    [14],
  );
  assert.deepEqual(
    run('CorpseBeetlesPlayer', 'maximum_corpse_beetles_allowed', [50], 1, 20, 'quality'),
    [8],
  );
  assert.deepEqual(
    run('DetonatingArrowPlayer', 'detonating_arrow_max_number_of_stages', [9], 1, 20, 'quality'),
    [5],
  );
});

test('only the cold part of Siphon Elements scales per Power and Wing Blast can surpass 100%', () => {
  const key = [
    'infusion_remnants_%_chance_to_spawn_cold_infusion_on_freezing_an_enemy',
    'infusion_remnants_%_chance_to_spawn_fire_infusion_on_igniting_an_enemy',
    'infusion_remnants_%_chance_to_spawn_lightning_infusion_on_shocking_an_enemy',
  ].join('|');
  assert.deepEqual(
    run('SiphonElementsPlayer', key, [100, 100, 100, 10], 1, 20, 'quality'),
    [70, 7, 7],
  );
  assert.deepEqual(
    run('SiphonElementsPlayer', key, [100, 100, 100, 20], 1, 20, 'quality'),
    [100, 7, 7],
  );
  assert.deepEqual(
    run(
      'WingBlastPlayer',
      'wing_blast_chance_to_gain_power_charge_on_stun_%',
      [1, 10],
      1,
      20,
      'quality',
    ),
    [2],
  );
});

test('Surrounded removes a Mana shortfall as a use restriction without assuming a free cast', () => {
  const flag = 'skills_are_usable_without_mana_cost_while_surrounded';
  for (const set of ['SupportDesperationPlayer', 'SupportDefyPlayerTwo']) {
    assert.deepEqual(run(set, flag, [50, 20]), [30, 1]);
    assert.deepEqual(run(set, flag, [50, 50]), [0, 0]);
    assert.deepEqual(run(set, flag, [50, 65]), [0, 0]);
    assert.equal(run(set, flag, [50, -1]), 'invalid');
  }
});
