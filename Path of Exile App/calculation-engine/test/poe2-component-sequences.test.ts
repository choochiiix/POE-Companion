import test from 'node:test';
import assert from 'node:assert/strict';
import { componentRun as run, componentFixture } from './poe2-component-fixture.ts';
import { resolveComponent } from '../poe2/components/sequences.ts';

test('dual-wield damage keeps the selected sign and both hits separate', () => {
  const key =
    'display_skill_hits_with_both_weapons_when_dual_wielding|active_skill_damage_+%_final_while_dual_wielding';
  assert.deepEqual(run('SkewerPlayer', key, [50, 100]), [65, 130]);
  assert.deepEqual(run('ViperStrikePlayer', key, [50, 100]), [35, 70]);
  assert.deepEqual(run('VipersBitePlayer', key, [50, 100]), [32.5, 65]);
  const { source } = componentFixture('SkewerPlayer', key);
  assert.equal(resolveComponent({ ...source, values: [0, 30] }), undefined);
  assert.equal(resolveComponent({ ...source, ids: source.ids.slice().reverse() }), undefined);
});

test('the first and third attacks are positions, not a count of thirteen hits', () => {
  assert.deepEqual(
    run('ShadowAssaultPlayer', 'display_attack_X_hits_with_both_weapons_while_dual_wielding', [1]),
    [1, 2, 0],
  );
  assert.deepEqual(
    run('ShadowAssaultPlayer', 'display_attack_X_hits_with_both_weapons_while_dual_wielding', [3]),
    [2, 4, 1],
  );
  assert.deepEqual(
    run('HaemorrhagePlayer', 'display_attack_X_hits_with_both_weapons_while_dual_wielding', [3]),
    [1, 2, 2],
  );
  assert.deepEqual(
    run('PerforatePlayer', 'display_attack_X_hits_with_both_weapons_while_dual_wielding', [1]),
    [0, 0, 1],
  );
  assert.equal(
    run('PerforatePlayer', 'display_attack_X_hits_with_both_weapons_while_dual_wielding', [4]),
    'invalid',
  );
});

test('projectile distribution and two-hand costs use separate quantities', () => {
  assert.deepEqual(
    run('PestilentVolleyPlayer', 'display_projectiles_distributed_when_dual_wielding', [2, 3]),
    [8, 5],
  );
  assert.equal(
    run('PestilentVolleyPlayer', 'display_projectiles_distributed_when_dual_wielding', [2, 9]),
    'invalid',
  );
  assert.deepEqual(
    run('MoltenBlastPlayer', 'active_skill_attack_speed_+%_final_while_dual_wielding', [2, 3]),
    [1.7, 6],
  );
  assert.deepEqual(
    run(
      'CyclonePlayer',
      'display_skill_hits_with_both_weapons_when_dual_wielding|active_skill_attack_speed_+%_final_while_dual_wielding|attack_speed_modifiers_apply_to_over_time_cost',
      [4, 10, 1.5],
    ),
    [2.6, 5.2, 15],
  );
  assert.deepEqual(
    run(
      'PerfectStrikePlayer',
      'display_skill_hits_with_both_weapons_when_dual_wielding|active_skill_damage_+%_final_while_dual_wielding|attack_speed_modifiers_apply_to_over_time_cost',
      [50, 100, 20, 1.5],
    ),
    [35, 70, 30],
  );
  assert.deepEqual(run('SupportSalvoPlayer', 'random_projectile_direction', [1, 6700]), [6, 7]);
});

test('specific description modes are scoped by stat set and reject false friends', () => {
  const { source } = componentFixture(
    'WyvernRendEmpoweredPlayer',
    'skill_specific_stat_description_mode',
  );
  assert.deepEqual(run('WyvernRendEmpoweredPlayer', 'skill_specific_stat_description_mode', [40]), [
    100,
  ]);
  assert.deepEqual(run('VirtuousBarrierPlayer', 'skill_specific_stat_description_mode', [3, 2]), [
    10,
  ]);
  assert.deepEqual(
    run('ConvalescenceActivePlayer', 'skill_specific_stat_description_mode', [4, 2]),
    [19],
  );
  assert.deepEqual(
    run('HeraldOfChayulaExplosionPlayer', 'skill_specific_stat_description_mode', [50]),
    [50],
  );
  assert.equal(resolveComponent({ ...source, setId: 'UnlistedPlayer' }), undefined);
  assert.equal(resolveComponent({ ...source, values: [30] }), undefined);
  assert.equal(resolveComponent({ ...source, setId: 'ConvalescenceActivePlayer' }), undefined);
});

test('High Mana doubles both the spell cost and damage bonus at 65 percent', () => {
  assert.deepEqual(
    run('PyromanticPactPlayer', 'skill_specific_stat_description_mode', [649, 1000, 200]),
    [48, 80],
  );
  assert.deepEqual(
    run('PyromanticPactPlayer', 'skill_specific_stat_description_mode', [650, 1000, 200]),
    [96, 160],
  );
  assert.equal(
    run('PyromanticPactPlayer', 'skill_specific_stat_description_mode', [1010, 1000, 200]),
    'invalid',
  );
});

test('overlapping secondary hits, range, duration and charge thresholds stay separate', () => {
  assert.deepEqual(
    run('ExplosiveShotIgnitedExplosionPlayer', 'skill_specific_stat_description_mode', [4, 50]),
    [50, 3],
  );
  assert.deepEqual(run('SnipersMarkPlayer', 'skill_specific_stat_description_mode', [1, 2, 3]), [
    14,
  ]);
  assert.deepEqual(
    run('FrostflameNovaColdHitPlayer', 'skill_specific_stat_description_mode', [1500, 0]),
    [3],
  );
  assert.deepEqual(
    run('FrostflameNovaColdHitPlayer', 'skill_specific_stat_description_mode', [1500, 500]),
    [2],
  );
  assert.deepEqual(
    run('ThrashingVinesPlayer', 'skill_specific_stat_description_mode', [25, 1000]),
    [400, 2],
  );
  assert.deepEqual(
    run('RainOfArrowsPlayer', 'skill_specific_stat_description_mode', [60, 1000]),
    [50, 20],
  );
  assert.deepEqual(
    run('WeaponmasterTriggeredBladePillarPlayer', 'skill_specific_stat_description_mode', [12.49]),
    [4],
  );
  assert.deepEqual(
    run('WeaponmasterTriggeredBladePillarPlayer', 'skill_specific_stat_description_mode', [20]),
    [5],
  );
  assert.deepEqual(
    run('RighteousDescentPlayer', 'skill_specific_stat_description_mode', [3.1, 3, 2]),
    [1, 1],
  );
  assert.deepEqual(
    run('RighteousDescentPlayer', 'skill_specific_stat_description_mode', [4, 5, 2]),
    [2, 0],
  );
});

test('Plague Bearer uses its exact level cap and gain with and without quality', () => {
  assert.deepEqual(
    run(
      'PlagueBearerPlayer',
      'plague_bearer_gains_%_of_damage_from_inflicted_poisons|plague_bearer_maximum_stored_poison_damage',
      [400, 20],
      1,
    ),
    [24, 44],
  );
  assert.deepEqual(
    run(
      'PlagueBearerPlayer',
      'plague_bearer_gains_%_of_damage_from_inflicted_poisons',
      [400, 20],
      1,
    ),
    [32, 52],
  );
  assert.deepEqual(
    run(
      'PlagueBearerPlayer',
      'plague_bearer_gains_%_of_damage_from_inflicted_poisons',
      [800, 20],
      1,
    ),
    [45, 65],
  );
  assert.deepEqual(
    run(
      'ToxicGrowthBurstPlayer',
      'toxic_pustule_poison_damage_taken_for_max_damage_and_area_bonus',
      [8, 1],
      1,
    ),
    [1, 0],
  );
  assert.deepEqual(
    run(
      'ToxicDomainPustulePlayer',
      'toxic_pustule_poison_damage_taken_for_max_damage_and_area_bonus',
      [40, 10],
      1,
    ),
    [0, 1],
  );
});

test('Bloodmoon selects the larger remaining Bleed and blocks the conflicting level 30 row', () => {
  assert.deepEqual(
    run(
      'TriggeredBloodMoonCrystalPlayer',
      'triggered_blood_moon_crystals_physical_damage_equal_to_x_permilliage_of_remaining_bleed_damage',
      [500, 1000],
      29,
    ),
    [99],
  );
  assert.equal(
    resolveComponent(
      componentFixture(
        'TriggeredBloodMoonCrystalPlayer',
        'triggered_blood_moon_crystals_physical_damage_equal_to_x_permilliage_of_remaining_bleed_damage',
        30,
      ).source,
    ),
    undefined,
  );
  assert.deepEqual(
    run(
      'TriggeredBloodMoonCrystalPlayer',
      'triggered_blood_moon_crystals_physical_damage_equal_to_x_permilliage_of_remaining_bleed_damage',
      [1000, 500],
      31,
    ),
    [101],
  );
});
