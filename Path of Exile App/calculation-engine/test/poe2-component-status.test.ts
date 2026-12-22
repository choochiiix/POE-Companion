import test from 'node:test';
import assert from 'node:assert/strict';
import { componentRun as run } from './poe2-component-fixture.ts';

test('Self Sacrifice uses the selected level and quality together', () => {
  assert.deepEqual(
    run(
      'SelfSacrificePlayer',
      'self_sacrifice_recover_%_of_sacrificed_life_as_energy_shield',
      [200],
      1,
      20,
    ),
    [330, 660, 165],
  );
  assert.deepEqual(
    run(
      'SelfSacrificePlayer',
      'self_sacrifice_recover_%_of_sacrificed_life_as_energy_shield',
      [200],
      30,
      0,
    ),
    [445, 890, 222.5],
  );
  assert.deepEqual(
    run(
      'SelfSacrificePlayer',
      'self_sacrifice_recover_%_of_sacrificed_life_as_energy_shield',
      [200],
      30,
      13,
    ),
    [464, 928, 232],
  );
});

test('only a fully grown Pustule can receive maximum damage', () => {
  assert.deepEqual(
    run(
      'ToxicDomainPustulePlayer',
      'toxic_pustule_max_burst_damage_+%_final_from_stored_poison',
      [100, 50],
    ),
    [400],
  );
  assert.equal(
    run(
      'ToxicDomainPustulePlayer',
      'toxic_pustule_max_burst_damage_+%_final_from_stored_poison',
      [100, 49],
    ),
    'invalid',
  );
  assert.equal(
    run(
      'TriggeredPoisonSporesPustulePlayer',
      'toxic_pustule_max_burst_damage_+%_final_from_stored_poison',
      [100, 50],
    ),
    'invalid',
  );
  assert.deepEqual(
    run(
      'TriggeredPoisonSporesPustulePlayer',
      'toxic_pustule_max_burst_damage_+%_final_from_stored_poison',
      [100, 85],
    ),
    [400],
  );
});

test('rarity changes Exposure effect and the inclusive mark threshold', () => {
  assert.deepEqual(
    run(
      'CandlemakersIncineratePlayer',
      'incinerate_applies_%_exposure_if_consumed_fire_infusion',
      [15, 0],
    ),
    [30, -15],
  );
  assert.deepEqual(
    run(
      'CandlemakersIncineratePlayer',
      'incinerate_applies_%_exposure_if_consumed_fire_infusion',
      [15, 2],
    ),
    [21, -6],
  );
  assert.deepEqual(
    run('AssassinsMarkPlayer', 'active_skill_show_assassins_mark_crush_range', [3, 69]),
    [70, 1, 0],
  );
  assert.deepEqual(
    run('AssassinsMarkPlayer', 'active_skill_show_assassins_mark_crush_range', [3, 70]),
    [70, 0, 1],
  );
  assert.deepEqual(
    run('FreezingMarkPlayer', 'active_skill_show_freeze_range_from_freezing_mark', [0, 40]),
    [40, 0, 1],
  );
  assert.equal(
    run('FreezingMarkPlayer', 'active_skill_show_freeze_range_from_freezing_mark', [4, 40]),
    'invalid',
  );
  assert.equal(
    run('FreezingMarkPlayer', 'active_skill_show_freeze_range_from_freezing_mark', [2, 100]),
    'invalid',
  );
});

test('Impale creation, extraction, exclusions and corpse removal have separate state', () => {
  assert.deepEqual(
    run(
      'SupportCrystallineShardsPlayer',
      'ice_crystal_explosion_cold_damage_can_impale',
      [100, 200],
    ),
    [90, 60],
  );
  assert.deepEqual(
    run('EtherealKnivesStealthPlayer', 'impales_are_spectral', [90, 2]),
    [90, 54, 162],
  );
  assert.deepEqual(
    run('EternalScreamsPlayer', 'spells_can_extract_impale', [120, 2, 90]),
    [210, 1],
  );
  assert.equal(run('EternalScreamsPlayer', 'spells_can_extract_impale', [120, 0, 90]), 'invalid');
  assert.deepEqual(
    run('BladeVortexStormPlayer', 'cannot_impale|cannot_extract_impale', [2, 120, 90]),
    [2, 120, 90],
  );
  assert.equal(
    run('BladeVortexStormPlayer', 'cannot_impale|cannot_extract_impale', [0, 120, 90]),
    'invalid',
  );
  assert.deepEqual(
    run('BladeVortexPlayer', 'blade_vortex_remove_up_to_X_impale_stacks_from_corpses', [5, 2]),
    [3, 2],
  );
  assert.deepEqual(
    run('BladeVortexPlayer', 'blade_vortex_remove_up_to_X_impale_stacks_from_corpses', [1, 2]),
    [1, 0],
  );
});

test('Ignites replace previous instances and each locked target suppresses an opportunity', () => {
  assert.deepEqual(run('IncineratePlayer', 'active_skill_compounding_ignites', [40, 0]), [40, 0]);
  assert.deepEqual(
    run('WyvernFlameBreathPlayer', 'active_skill_compounding_ignites', [40, 2]),
    [120, 1],
  );
  assert.deepEqual(
    run('ChargedflameReservationPlayer', 'dummy_display_blueflame_chargedflame_trigger', [5, 2]),
    [3],
  );
  assert.deepEqual(
    run('FrostfireReservationPlayer', 'dummy_display_blueflame_frostflame_trigger', [5, 5]),
    [0],
  );
  assert.equal(
    run('FrostfireReservationPlayer', 'dummy_display_blueflame_frostflame_trigger', [5, 6]),
    'invalid',
  );
});

test('separate targets produce separate explosions but only the first Frozen target triggers', () => {
  assert.deepEqual(
    run(
      'ExplosiveShotExplosionPlayer',
      'explosive_shot_do_secondary_explode_on_hitting_ignited_enemy',
      [4, 1],
    ),
    [3],
  );
  assert.deepEqual(
    run(
      'WolfShredFinalPlayer',
      'frozen_claws_hits_trigger_ballistic_ice_chunks_vs_frozen_enemies',
      [3],
    ),
    [1, 2],
  );
  assert.deepEqual(
    run(
      'WolfShredFinalPlayer',
      'frozen_claws_hits_trigger_ballistic_ice_chunks_vs_frozen_enemies',
      [0],
    ),
    [0, 0],
  );
  assert.deepEqual(
    run(
      'SnipePlayer',
      'channelled_skill_does_not_break_stealth_until_channelling_ends',
      [900, 450],
    ),
    [450, 450],
  );
  assert.deepEqual(
    run(
      'SnipePlayer',
      'channelled_skill_does_not_break_stealth_until_channelling_ends',
      [100, 450],
    ),
    [100, 0],
  );
});

test('Necrotic Poison does not occupy a regular slot and one gas cloud is allowed', () => {
  assert.deepEqual(
    run('CobraLashPlayer', 'poisons_you_inflict_can_stack_infintely', [3, 2]),
    [3, 9],
  );
  assert.deepEqual(
    run('AcidicConcoctionPlayer', 'poisons_you_inflict_can_stack_infintely', [1, 2, 3, 1]),
    [6, 7, 1],
  );
  assert.equal(
    run('AcidicConcoctionPlayer', 'poisons_you_inflict_can_stack_infintely', [1, 2, 3, 2]),
    'invalid',
  );
});

test('Dazzle consumes once, Discharge routes matching elements, Wither may roll over', () => {
  assert.deepEqual(
    run('SupportDazzlePlayer', 'consume_enemy_daze_to_always_hit', [4, 75]),
    [1, 3.25],
  );
  assert.deepEqual(
    run(
      'SupportElementalDischargePlayer',
      'consume_ignite_freeze_shock_on_hit_to_trigger_elemental_discharge',
      [1, 0, 1, 80, 90, 100],
    ),
    [2, 1, 180],
  );
  assert.deepEqual(
    run(
      'SupportElementalDischargePlayer',
      'consume_ignite_freeze_shock_on_hit_to_trigger_elemental_discharge',
      [0, 0, 0, 80, 90, 100],
    ),
    [0, 0, 0],
  );
  assert.deepEqual(
    run('SupportWitheringTouchPlayer', 'wither_on_hit_chance_rollovercapped', [215]),
    [2, 15, 2.15],
  );
  assert.deepEqual(
    run('SupportWitheringTouchPlayer', 'wither_on_hit_chance_rollovercapped', [100]),
    [1, 0, 1],
  );
});
