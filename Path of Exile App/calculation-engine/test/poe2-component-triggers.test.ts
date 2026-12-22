import assert from 'node:assert/strict';
import test from 'node:test';
import { componentFixture, componentRun as run } from './poe2-component-fixture.ts';
import { resolveComponent } from '../poe2/components/triggers.ts';

test('matching trigger children share a burst ceiling within the chosen variant', () => {
  assert.deepEqual(
    run(
      'SupportFanTheFlamesPlayer',
      'support_fan_the_flames_trigger_explosion_on_hit_vs_ignited_enemies',
      [7, 2],
    ),
    [3, 0, 100],
  );
  assert.deepEqual(
    run('SupportCloudOfVipersPlayer', 'poison_clouds_trigger_cloud_of_vipers', [3, 4, 2]),
    [9, 7],
  );
  const { source } = componentFixture(
    'SupportFanTheFlamesPlayer',
    'support_fan_the_flames_trigger_explosion_on_hit_vs_ignited_enemies',
  );
  assert.equal(resolveComponent({ ...source, values: [0] }), undefined);
  assert.equal(resolveComponent({ ...source, gemId: 'missing' }), undefined);
});

test('a cooldown delays the next qualifying hit without creating a hit at recharge', () => {
  assert.deepEqual(
    run('SupportHaemocrystalsPlayer', 'trigger_haemocrystals_on_hit_vs_bleeding_enemy', [7, 250]),
    [4, 3],
  );
  assert.deepEqual(
    run('SupportHaemocrystalsPlayer', 'trigger_haemocrystals_on_hit_vs_bleeding_enemy', [7, 249]),
    [3, 4],
  );
  assert.deepEqual(
    run('SupportPoisonSporesPlayer', 'trigger_poison_spore_pustule', [7, 250]),
    [2, 5],
  );
  assert.equal(run('SupportPoisonSporesPlayer', 'trigger_poison_spore_pustule', [1, 0]), 'invalid');
});

test('trigger level controls Ward costs and Shocked Ground radius independently of support level', () => {
  assert.deepEqual(
    run('SupportConcussiveRunesPlayer', 'support_trigger_pummel_on_heavy_stun', [1, 3, 15]),
    [7, 2, 1],
  );
  assert.deepEqual(
    run('SupportConcussiveRunesPlayer', 'support_trigger_pummel_on_heavy_stun', [40, 2, 116]),
    [117, 0, 116],
  );
  assert.equal(
    run('SupportConcussiveRunesPlayer', 'support_trigger_pummel_on_heavy_stun', [41, 2, 500]),
    'invalid',
  );
  assert.deepEqual(
    run(
      'SupportChargedMarkPlayer',
      'support_trigger_shocked_ground_on_mark_activate',
      [1, 1.4, 5999],
    ),
    [1.4, 1],
  );
  assert.deepEqual(
    run(
      'SupportChargedMarkPlayer',
      'support_trigger_shocked_ground_on_mark_activate',
      [1, 1.4, 6000],
    ),
    [1.4, 0],
  );
});

test('event-limited deliveries check caps, lifetime, fuse, radius and an actual shield transition', () => {
  assert.deepEqual(
    run(
      'SupportSkitteringStonePlayer',
      'support_hatching_elementals_triggered_on_shatter',
      [4, 7, 20000],
    ),
    [1, 0],
  );
  assert.deepEqual(
    run(
      'SupportSkitteringStonePlayerTwo',
      'support_hatching_elementals_triggered_on_shatter',
      [4, 7, 19999],
    ),
    [4, 4],
  );
  assert.deepEqual(
    run(
      'SupportFrozenSpitePlayer',
      'trigger_ballistic_ice_chunks_on_killing_frozen_enemy',
      [2, 1499],
    ),
    [6, 0],
  );
  assert.deepEqual(
    run(
      'SupportFrozenSpitePlayer',
      'trigger_ballistic_ice_chunks_on_killing_frozen_enemy',
      [2, 1500],
    ),
    [6, 6],
  );
  assert.deepEqual(
    run('SupportEonyrsThunderPlayer', 'support_electrocute_lineage_triggers_explosion', [2000, 2]),
    [300, 0],
  );
  assert.deepEqual(
    run('SupportKnockbackWavePlayer', 'support_knockback_wave_on_stunned', [3, 2.1, 0]),
    [0],
  );
  assert.deepEqual(
    run('SupportFrozenVortexPlayer', 'trigger_frozen_vortex_on_shattering_enemy', [200, 3200]),
    [60, 180],
  );
  assert.deepEqual(
    run(
      'SupportSoulbreakerPlayer',
      'triggers_soulbreaker_on_breaking_enemy_energy_shield',
      [0, 20],
    ),
    [0, 0],
  );
  assert.deepEqual(
    run(
      'SupportSoulbreakerPlayer',
      'triggers_soulbreaker_on_breaking_enemy_energy_shield',
      [20, 20],
    ),
    [0, 1],
  );
});
