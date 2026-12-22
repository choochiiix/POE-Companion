import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveComponent } from '../poe2/components/trajectories.ts';
import { evaluateEquation, type ComponentSource } from '../poe2/components/rule.ts';

function source(
  ids: string[],
  values: number[],
  overrides: Partial<ComponentSource> = {},
): ComponentSource {
  return {
    gemId: 'sample_projectile',
    gemType: 'active',
    definitionId: 'sample',
    setId: 'SamplePlayer',
    types: ['Projectile'],
    level: 1,
    quality: 0,
    section: 'level',
    index: 0,
    ids,
    text: '',
    raw: values,
    values,
    base: {},
    ...overrides,
  };
}

test('projectile count and conditional chain damage use the selected source value', () => {
  const countRule = resolveComponent(
    source(
      ['base_number_of_projectiles', 'quality_display_base_number_of_projectiles_is_gem'],
      [3, 1],
    ),
  );
  assert.ok(countRule);
  assert.deepEqual(evaluateEquation(countRule, [3]), [9]);
  const damageRule = resolveComponent(
    source(['active_skill_projectile_damage_+%_final_for_each_remaining_chain'], [12]),
  );
  assert.ok(damageRule);
  assert.deepEqual(evaluateEquation(damageRule, [100, 2]), [124]);
  assert.equal(evaluateEquation(damageRule, [100, -1]), undefined);
});

test('stationary grenade bonus is capped and validates duration and damage', () => {
  const rule = resolveComponent(
    source(
      [
        'grenade_hit_damage_+%_final_per_500_ms_stopped_up_to_cap',
        'grenade_hit_damage_+%_final_per_500_ms_stopped_cap',
      ],
      [10, 40],
    ),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [1.5, 100]), [30, 130]);
  assert.deepEqual(evaluateEquation(rule, [5, 100]), [40, 140]);
  assert.equal(evaluateEquation(rule, [-1, 100]), undefined);
});

test('crossbow reload modifier and source dispatch reject unknown and impossible values', () => {
  const rule = resolveComponent(source(['active_skill_reload_speed_+%_final'], [50]));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [10]), [15]);
  assert.equal(resolveComponent(source(['active_skill_reload_speed_+%_final'], [-101])), undefined);
  assert.equal(resolveComponent(source(['unknown'], [50])), undefined);
  assert.equal(resolveComponent(source(['base_number_of_projectiles'], [1.2])), undefined);
});

test('compound projectile and crossbow rows require their exact positive display flags', () => {
  const arrows = resolveComponent(
    source(
      [
        'base_number_of_projectiles',
        'skill_can_fire_arrows',
        'quality_display_base_number_of_projectiles_is_gem',
      ],
      [8, 1, 1],
    ),
  );
  assert.ok(arrows);
  assert.deepEqual(evaluateEquation(arrows, [2]), [16]);
  assert.equal(
    resolveComponent(
      source(
        [
          'base_number_of_projectiles',
          'skill_can_fire_arrows',
          'quality_display_base_number_of_projectiles_is_gem',
        ],
        [8, 0, 1],
      ),
    ),
    undefined,
  );
  const bolts = resolveComponent(
    source(
      ['base_number_of_crossbow_bolts', 'quality_display_base_number_of_crossbow_bolts_is_gem'],
      [10, 1],
      { setId: 'GalvanicRoundsAmmoPlayer' },
    ),
  );
  assert.ok(bolts);
  assert.deepEqual(evaluateEquation(bolts, [25]), [3, 5]);
});

test('source-specific projectile radius and target damage retain their units', () => {
  const radius = resolveComponent(
    source(['pestilent_volley_explosion_radius_+_if_target_poisoned'], [6], {
      setId: 'PestilentVolleyGasDegenPlayer',
      section: 'alternate-quality',
    }),
  );
  assert.ok(radius);
  assert.deepEqual(evaluateEquation(radius, [0.6]), [1.2]);
  assert.equal(
    resolveComponent(
      source(['pestilent_volley_explosion_radius_+_if_target_poisoned'], [30], {
        setId: 'OtherPlayer',
      }),
    ),
    undefined,
  );
  const damage = resolveComponent(
    source(['electrocuting_arrow_damage_taken_+%'], [100], { setId: 'ElectrocutingArrowPlayer' }),
  );
  assert.ok(damage);
  assert.deepEqual(evaluateEquation(damage, [100, 0]), [100, 200]);
});

test('set-specific counts distinguish crossbow storage and clip from alternate projectile counts', () => {
  const cap = resolveComponent(
    source(
      ['base_number_of_crossbow_bolts', 'quality_display_base_number_of_crossbow_bolts_is_gem'],
      [32, 1],
      { setId: 'HailstormRoundsAmmoPlayer' },
    ),
  );
  assert.ok(cap);
  assert.deepEqual(evaluateEquation(cap, [10]), [3, 2]);
  const clip = resolveComponent(
    source(
      ['base_number_of_crossbow_bolts', 'quality_display_base_number_of_crossbow_bolts_is_gem'],
      [10, 1],
      { setId: 'GalvanicRoundsAmmoPlayer' },
    ),
  );
  assert.ok(clip);
  assert.deepEqual(evaluateEquation(clip, [25]), [3, 5]);
  const alt = resolveComponent(
    source(['base_number_of_projectiles'], [4], {
      setId: 'IncendiaryShotPlayer',
      section: 'alternate-quality',
    }),
  );
  assert.ok(alt);
  assert.deepEqual(evaluateEquation(alt, [2]), [8]);
});

test('projectile collision distance and inverse flight time require valid inputs', () => {
  const distance = resolveComponent(
    source(['enemies_within_x_units_avoid_your_projectiles'], [60], {
      gemType: 'support',
      setId: 'SupportProjectileAccelerationPlayerTwo',
    }),
  );
  assert.ok(distance);
  assert.deepEqual(evaluateEquation(distance, [10, 2]), [1, 3]);
  const inverse = resolveComponent(
    source(['shield_throw_projectile_speed_modifiers_apply_inversely_to_flight_time'], [1]),
  );
  assert.ok(inverse);
  assert.deepEqual(evaluateEquation(inverse, [2, 100]), [1]);
  assert.equal(evaluateEquation(inverse, [2, -100]), undefined);
});

test('live crossbow reload count scales damage per bolt, and explicit caps clamp counts', () => {
  const fresh = resolveComponent(
    source(['support_damage_+%_final_per_crossbow_bolt_reloaded_in_past_4_seconds'], [2], {
      gemType: 'support',
      setId: 'SupportFreshClipPlayerTwo',
    }),
  );
  assert.ok(fresh);
  assert.deepEqual(evaluateEquation(fresh, [100, 4]), [108]);
  const cap = resolveComponent(
    source(['blazing_cluster_maximum_number_of_projectiles_allowed'], [16], {
      setId: 'EmberFusilladePlayer',
    }),
  );
  assert.ok(cap);
  assert.deepEqual(evaluateEquation(cap, [20]), [16]);
  assert.deepEqual(evaluateEquation(cap, [12]), [12]);
  const extraClip = resolveComponent(
    source(['base_number_of_crossbow_bolts'], [31], {
      setId: 'ArmourPiercingBoltsAmmoPlayer',
    }),
  );
  assert.ok(extraClip);
  assert.deepEqual(evaluateEquation(extraClip, [10, 100]), [41, 3]);
  const extraStorage = resolveComponent(
    source(['base_number_of_crossbow_bolts'], [5], {
      setId: 'HailstormRoundsAmmoPlayer',
      section: 'quality',
    }),
  );
  assert.ok(extraStorage);
  assert.deepEqual(evaluateEquation(extraStorage, [32, 10]), [37, 3]);
});

test('surpassing chance handles guaranteed and fractional remnant spawns', () => {
  const rule = resolveComponent(
    source(
      ['surpassing_chance_%_to_gain_x_scrap_part_remnants_on_grenade_or_trap_detonation'],
      [105],
    ),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [4]), [4, 4.2]);
  assert.equal(evaluateEquation(rule, [-1]), undefined);
});

test('chain and block scenarios clamp against targets and distance', () => {
  const chain = resolveComponent(source(['number_of_chains'], [3]));
  assert.ok(chain);
  assert.deepEqual(evaluateEquation(chain, [2, 4]), [4]);
  assert.deepEqual(evaluateEquation(chain, [2, 1]), [1]);
  const block = resolveComponent(
    source(
      [
        'base_maximum_active_block_distance_for_non_projectiles',
        'base_maximum_active_block_distance_for_projectiles',
      ],
      [10, 15],
    ),
  );
  assert.ok(block);
  assert.deepEqual(evaluateEquation(block, [1, 2]), [1, 0]);
});
import { componentFixture, componentRun } from './poe2-component-fixture.ts';

test('pinned child quality uses matching bases without counting projectile input twice', () => {
  const cluster='base_number_of_projectiles|base_skill_detonation_time';
  assert.deepEqual(componentRun('ClusterTrapBombletPlayer',cluster,[15],1,20,'alternate-quality'),[18,3.5]);
  const parent=componentFixture('ClusterTrapPlayer',cluster,1,20,'alternate-quality');
  assert.match(resolveComponent(parent.source)!.outputs[1]!,/increment/i);
  const vine='poison_vine_arrow_vine_stored_poison_damage_+%_final';
  assert.deepEqual(componentRun('VineArrowFlowerPlayer',vine+'|display_statset_hide_usage_stats',[100],1,0,'level'),[50]);
  assert.deepEqual(componentRun('VineArrowFlowerPlayer',vine,[100],1,0,'quality'),[50]);
  assert.deepEqual(componentRun('VineArrowFlowerPlayer',vine,[100],1,20,'quality'),[60]);
  assert.match(resolveComponent(componentFixture('VineArrowPlayer',vine,1,20,'quality').source)!.outputs[0]!,/Additional/);
  const cap='explosive_concoction_number_of_secondary_projectiles';
  for(const [enemies,expected] of [[0,0],[3,3],[5,5],[7,6]]) {
    assert.deepEqual(componentRun('ExplosiveConcoctionSecondPlayer',cap,[enemies!],1,20,'quality'),[expected]);
    assert.deepEqual(componentRun('ExplosiveConcoctionSecondPlayer',cap,[enemies!],1,0,'static'),[Math.min(enemies!,4)]);
    assert.deepEqual(componentRun('ExplosiveConcoctionSecondPlayer',cap,[enemies!],1,0,'quality'),[Math.min(enemies!,4)]);
  }
  const parentCap=resolveComponent(componentFixture('ExplosiveConcoctionPlayer',cap,1,20,'quality').source)!;
  assert.match(parentCap.outputs[0]!,/entered base cap/i);assert.equal(evaluateEquation(parentCap,[]),undefined);assert.equal(evaluateEquation(parentCap,[4]),undefined);assert.deepEqual(evaluateEquation(parentCap,[4,5]),[5]);assert.deepEqual(evaluateEquation(parentCap,[4,7]),[6]);
});
