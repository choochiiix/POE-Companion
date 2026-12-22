import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateEquation, type ComponentSource } from '../poe2/components/rule.ts';
import { resolveComponent } from '../poe2/components/ailment.ts';

function source(overrides: Partial<ComponentSource> = {}): ComponentSource {
  return {
    gemId: 'example',
    gemType: 'active',
    definitionId: 'example',
    setId: 'ExamplePlayer',
    types: ['Spell'],
    level: 20,
    quality: 20,
    section: 'static',
    index: 0,
    ids: ['active_skill_bleeding_effect_+%_final'],
    text: 'test',
    raw: [50],
    values: [50],
    base: {},
    ...overrides,
  };
}

test('resolves more ailment magnitude as its own subtotal multiplier', () => {
  const rule = resolveComponent(source());
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100]), [150]);
  assert.equal(rule.scope, 'Magnitude of Bleeding inflicted by this skill');
});

test('resolves increased damage taken only for the sourced bleeding condition', () => {
  const rule = resolveComponent(
    source({
      ids: ['support_physical_damage_taken_while_bleeding_+%'],
      raw: [15],
      values: [15],
      gemType: 'support',
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [200, 10]), [25, 250]);
});

test('adds Sunder physical damage taken to the increased taken pool', () => {
  const rule = resolveComponent(
    source({
      ids: ['sunder_armor_break_extra_magnitude'],
      raw: [25],
      values: [25],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100, 10]), [35, 135]);
});

test('applies damaging Ailment quality modifiers as more, including per Stage', () => {
  const earthquake = resolveComponent(
    source({
      ids: ['gem_quality_earthquake_damaging_ailment_effect_+%_final'],
      raw: [20],
      values: [20],
    }),
  );
  assert.ok(earthquake);
  assert.deepEqual(evaluateEquation(earthquake, [100]), [120]);

  const flameblast = resolveComponent(
    source({
      ids: ['gem_quality_flameblast_damaging_ailment_effect_per_stage_+%_final'],
      raw: [5],
      values: [5],
    }),
  );
  assert.ok(flameblast);
  assert.deepEqual(evaluateEquation(flameblast, [100, 4]), [120]);
});

test('keeps aura and Mark Armour Break modifiers in their increased pools', () => {
  const stun = resolveComponent(
    source({
      ids: ['mounted_charge_banner_hit_damage_stun_multiplier_+%'],
      raw: [50],
      values: [50],
    }),
  );
  assert.ok(stun);
  assert.deepEqual(evaluateEquation(stun, [100, 20]), [70, 170]);

  const threshold = resolveComponent(
    source({
      ids: ['mounted_charge_banner_stun_threshold_+%'],
      raw: [50],
      values: [50],
    }),
  );
  assert.ok(threshold);
  assert.deepEqual(evaluateEquation(threshold, [1000, 20]), [70, 1700]);

  const armourBreak = resolveComponent(
    source({
      ids: ['marked_enemy_armour_break_taken_+%'],
      raw: [30],
      values: [30],
      gemType: 'support',
    }),
  );
  assert.ok(armourBreak);
  assert.deepEqual(evaluateEquation(armourBreak, [100, 20]), [50, 150]);
});

test('applies Arohongui Bloodmoon Freeze buildup increased per each maximum Stage', () => {
  const rule = resolveComponent(
    source({
      ids: ['arohongui_blood_moon_hit_damage_freeze_multiplier_+%_while_at_maximum_stages'],
      raw: [50],
      values: [50],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100, 20]), [520, 620]);
});

test('charge based Bleeding rule validates counts and applies its ten charge cap', () => {
  const rule = resolveComponent(
    source({
      ids: ['support_concoct_bleed_effect_+%_final_per_life_flask_charge_consumed'],
      raw: [3],
      values: [3],
      gemType: 'support',
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100, 8]), [124]);
  assert.deepEqual(evaluateEquation(rule, [100, 20]), [130]);
  assert.equal(evaluateEquation(rule, [100, 1.5]), undefined);
});

test('resolves the combined Bleeding and Stun source to separate eligible subtotals', () => {
  const rule = resolveComponent(
    source({
      ids: [
        'active_skill_bleeding_effect_+%_final',
        'active_skill_hit_damage_stun_multiplier_+%_final',
      ],
      raw: [20, 40],
      values: [20, 40],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100, 50]), [120, 70]);
});

test('resolves compound Living Bomb fire damage and ailment threshold values', () => {
  const rule = resolveComponent(
    source({
      ids: [
        'active_skill_fire_damage_+%_final',
        'living_bomb_damage_threshold_%_of_ailment_threshold',
      ],
      raw: [25, 100],
      values: [25, 100],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [200, 500]), [250, 500]);
});

test('derives Ruptured Bleeding from an eligible Physical hit', () => {
  const rule = resolveComponent(
    source({
      ids: ['apply_ruptured_bleeding_as_%_of_physical_damage_dealt'],
      raw: [200],
      values: [200],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [300]), [600]);
});

test('derives Wither chance from Chaos damage as a fraction of enemy Ailment Threshold', () => {
  const rule = resolveComponent(
    source({
      ids: [
        'withered_on_hit_chance_%_for_every_100%_target_ailment_threshold_dealt_as_chaos_damage',
      ],
      raw: [175],
      values: [175],
      gemType: 'support',
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [57, 10000]), [0.9975]);
  assert.equal(evaluateEquation(rule, [57, 0]), undefined);
});

test('uses Lockdown distance interpolation for Pin buildup', () => {
  const rule = resolveComponent(
    source({
      ids: ['support_lockdown_distance_based_pin_damage_+%_final'],
      raw: [120],
      values: [120],
      gemType: 'support',
    }),
  );
  assert.ok(rule);
  assert.ok(Math.abs((evaluateEquation(rule, [100, 2])?.[0] ?? 0) - 220) < 1e-9);
  assert.ok(Math.abs((evaluateEquation(rule, [100, 7])?.[0] ?? 0) - 160) < 1e-9);
  assert.deepEqual(evaluateEquation(rule, [100, 12]), [100]);
});

test('applies Heat-gated Ignite magnitude only when the exact Heat cost is available', () => {
  const rule = resolveComponent(
    source({
      ids: ['consume_X_heat_on_skill_use', 'ignite_effect_+%_final_if_heat_is_consumed'],
      raw: [5, 100],
      values: [5, 100],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100, 4]), [100]);
  assert.deepEqual(evaluateEquation(rule, [100, 5]), [200]);
});

test('compounds Elemental Exposure per pulse to its sourced cap', () => {
  const rule = resolveComponent(
    source({
      ids: [
        'active_skill_all_elemental_exposure_magnitude',
        'active_skill_all_elemental_exposure_compounding_magnitude',
        'active_skill_all_elemental_exposure_compounding_magnitude_cap',
      ],
      raw: [30, 2, 50],
      values: [30, 2, 50],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [0]), [30]);
  assert.deepEqual(evaluateEquation(rule, [10]), [50]);
  assert.deepEqual(evaluateEquation(rule, [100]), [50]);
});

test('uses both the chance and radius from the paired nearby Shock source', () => {
  const rule = resolveComponent(
    source({
      ids: [
        'support_%_chance_to_shock_nearby_enemy_on_shock',
        'shock_nearby_enemy_base_area_of_effect_radius',
      ],
      raw: [50, 25],
      values: [50, 2.5],
      gemType: 'support',
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [4, 3]), [6, 2.5]);
});

test('converts a sourced Exposure duration from milliseconds to seconds', () => {
  const rule = resolveComponent(
    source({
      ids: ['inflict_exposure_for_x_ms_on_ignite'],
      raw: [8000],
      values: [8000],
      gemType: 'support',
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [0]), [8]);
  assert.deepEqual(evaluateEquation(rule, [8]), [0]);
});

test('caps Plague storage at the sourced percentage of enemy maximum Life', () => {
  const rule = resolveComponent(
    source({
      ids: [
        'support_bursting_plague_store_%_poison_applied_magnitude_towards_burst',
        'support_bursting_plague_max_value_%_of_max_life',
      ],
      raw: [100, 20],
      values: [100, 20],
      gemType: 'support',
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [300, 1000]), [200]);
  assert.deepEqual(evaluateEquation(rule, [100, 1000]), [100]);
});

test('enforces the Shocking Rift nearby-enemy gate and records consumed Shocks', () => {
  const rule = resolveComponent(
    source({
      ids: [
        'try_consuming_shock_or_electrocute_to_trigger_shocking_rift_in_radius_on_hit',
        'consume_shock_or_electrocute_of_X_enemies_to_trigger_shocking_rift',
      ],
      raw: [40, 3],
      values: [40, 3],
      gemType: 'support',
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [2]), [0, 0, 4]);
  assert.deepEqual(evaluateEquation(rule, [3]), [1, 3, 4]);
});

test('requires the Freezing Mark identity flag before applying its Freeze multiplier', () => {
  const paired = source({
    ids: [
      'freezing_mark_hit_damage_freeze_multiplier_+%_final',
      'quality_display_freezing_mark_is_gem',
    ],
    raw: [45, 1],
    values: [45, 1],
  });
  const rule = resolveComponent(paired);
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100]), [145]);
  assert.equal(resolveComponent({ ...paired, values: [45, 0] }), undefined);
});

test('checks source-specific enemy-level gates', () => {
  const rule = resolveComponent(
    source({
      ids: ['frost_bomb_exposure_does_not_apply_to_enemies_of_level_higher_than_X'],
      raw: [78],
      values: [78],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [78]), [1]);
  assert.deepEqual(evaluateEquation(rule, [79]), [0]);
});

test('computes remaining capacity under the sourced Frost Bomb limit', () => {
  const rule = resolveComponent(
    source({
      ids: ['base_maximum_number_of_frost_bombs'],
      raw: [3],
      values: [3],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [1]), [2]);
  assert.deepEqual(evaluateEquation(rule, [4]), [0]);
});

test('calculates Glory from Monster Power and eligible Ignite events', () => {
  const rule = resolveComponent(
    source({
      ids: ['active_skill_generates_mp_%_glory_per_ignite'],
      raw: [100],
      values: [100],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [3]), [3]);
});

test('calculates Impale stacks from the sourced per-hit count', () => {
  const rule = resolveComponent(
    source({
      ids: ['inflict_impale_X_times_on_hit'],
      raw: [3],
      values: [3],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [4]), [12]);
});

test('accounts for both Life Flask consumption and per-charge Bleeding effect', () => {
  const rule = resolveComponent(
    source({
      ids: [
        'support_concoct_bleed_effect_+%_final_per_life_flask_charge_consumed',
        'consume_%_of_maximum_life_flask_charges_on_skill_use',
      ],
      raw: [3, 30],
      values: [3, 30],
      gemType: 'support',
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100, 3, 10]), [109]);
  assert.equal(evaluateEquation(rule, [100, 2, 10]), undefined);
});

test('computes expected Endurance Charges from per-Power Heavy Stun chance', () => {
  const rule = resolveComponent(
    source({
      ids: ['surpassing_chance_x%_to_gain_endurance_charge_per_monster_power_on_heavy_stun'],
      raw: [15],
      values: [15],
      gemType: 'support',
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [2, 3]), [0.9]);
});

test('adds eligible Cold hit damage to the Bleeding magnitude basis only for the exact flag', () => {
  const rule = resolveComponent(
    source({
      ids: ['cold_damage_can_inflict_bleeding'],
      raw: [1],
      values: [1],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100, 50]), [150]);
});

test('unsupported IDs, combined source rows and non-finite values stay unresolved', () => {
  assert.equal(resolveComponent(source({ ids: ['unknown'], raw: [50], values: [50] })), undefined);
  assert.equal(
    resolveComponent(source({ ids: ['active_skill_bleeding_effect_+%_final', 'other'] })),
    undefined,
  );
  assert.equal(resolveComponent(source({ raw: [Infinity], values: [Infinity] })), undefined);
});

test('does not resolve an unrecognized stat even when its gem category is valid', () => {
  assert.equal(resolveComponent(source({ gemType: 'spirit', ids: ['unknown'] })), undefined);
});

test('counts guaranteed ailments and multi-element Exposure applications from eligible Hits', () => {
  const bleed = resolveComponent(source({ ids: ['global_bleed_on_hit'], raw: [1], values: [1] }));
  const exposure = resolveComponent(
    source({ ids: ['inflict_all_exposure_on_hit'], raw: [1], values: [1] }),
  );
  assert.ok(bleed && exposure);
  assert.deepEqual(evaluateEquation(bleed, [5]), [5]);
  assert.deepEqual(evaluateEquation(exposure, [5]), [15]);
  assert.equal(evaluateEquation(bleed, [-1]), undefined);
  assert.equal(
    resolveComponent(source({ ids: ['global_bleed_on_hit'], raw: [0], values: [0] })),
    undefined,
  );
});

test('derives Ice Fragment triggers from sourced Crystal Life loss interval', () => {
  const rule = resolveComponent(
    source({
      ids: ['support_frozen_fragments_create_ice_fragment_every_X_life_lost'],
      raw: [7807],
      values: [7807],
      gemType: 'support',
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [20000]), [2]);
  assert.deepEqual(evaluateEquation(rule, [7806]), [0]);
  assert.equal(evaluateEquation(rule, [-1]), undefined);
});

test('computes Arohongui Blood Moon Bleeding chance per Stage, capped at 100%', () => {
  const rule = resolveComponent(
    source({
      ids: ['arohongui_blood_moon_bleed_chance_%_per_stage'],
      raw: [10],
      values: [10],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [15, 3]), [45]);
  assert.deepEqual(evaluateEquation(rule, [90, 2]), [100]);
});

test('uses only eligible stunned events for the sourced Heavy-Stun trigger chance', () => {
  const rule = resolveComponent(
    source({ ids: ['trigger_on_heavy_stun_%'], raw: [100], values: [100] }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [3]), [3]);
  assert.equal(evaluateEquation(rule, [2.5]), undefined);
});

test('derives Electrocution buildup from eligible Lightning hit damage and target threshold', () => {
  const rule = resolveComponent(
    source({
      ids: ['base_lightning_damage_can_electrocute'],
      raw: [1],
      values: [1],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [250, 1000]), [25]);
  assert.equal(evaluateEquation(rule, [250, 0]), undefined);
});

test('evaluates paired Minion death healing only from both sourced values', () => {
  const rule = resolveComponent(
    source({
      ids: [
        'minion_on_death_heal_nearby_minions_for_%_of_life_and_remove_ailments',
        'minion_on_death_heal_radius',
      ],
      raw: [25, 30],
      values: [25, 30],
      gemType: 'support',
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [3, 1200]), [900, 3, 3]);
  assert.equal(
    resolveComponent(
      source({
        ids: [
          'minion_on_death_heal_nearby_minions_for_%_of_life_and_remove_ailments',
          'minion_on_death_heal_radius',
        ],
        raw: [25],
        values: [25],
        gemType: 'support',
      }),
    ),
    undefined,
  );
});

test('counts all five Elemental Ailment types for per-type damage effects', () => {
  const swarm = resolveComponent(
    source({
      ids: ['minion_damage_+%_final_per_different_elemental_ailment_on_target'],
      raw: [48],
      values: [48],
      gemType: 'active',
    }),
  );
  assert.ok(swarm);
  assert.deepEqual(evaluateEquation(swarm, [100, 5]), [340]);
  assert.equal(evaluateEquation(swarm, [100, 6]), undefined);

  const bell = resolveComponent(
    source({
      ids: ['tempest_bell_physical_damage_%_as_elemental_per_ailment'],
      raw: [30],
      values: [30],
      gemType: 'active',
    }),
  );
  assert.ok(bell);
  assert.deepEqual(evaluateEquation(bell, [100, 5]), [150]);
  assert.equal(evaluateEquation(bell, [100, 6]), undefined);
});

import { componentFixture, componentRun } from './poe2-component-fixture.ts';
test('pinned Herald of Blood uses accumulated Blood Loss and combines verified quality', () => {
  const id = 'skill_herald_bleeding_enemies_explode_for_%_blood_loss_as_unscalable_physical_damage';
  const baseKey = id + '|quality_display_herald_of_blood_is_gem';
  assert.deepEqual(componentRun('HeraldOfBloodExplosionPlayer', baseKey, [1000], 1, 0, 'static'), [150]);
  const src = componentFixture('HeraldOfBloodPlayer', id, 1, 20, 'quality').source;
  const rule = resolveComponent(src); assert.ok(rule);
  assert.equal(rule.formula, 'Accumulated Blood Loss x quality increment / 100; the base percentage is unavailable.');
  assert.deepEqual(evaluateEquation(rule, [1000]), [40]);
  const withBase = resolveComponent({ ...src, base: { [id]: 15 } }); assert.ok(withBase);
  assert.equal(withBase.formula, 'Accumulated Blood Loss x (verified base percentage + quality increment) / 100.');
  assert.deepEqual(evaluateEquation(withBase, [1000]), [190]);
  const isolated = resolveComponent({ ...src, base: {} }); assert.ok(isolated);
  assert.deepEqual(evaluateEquation(isolated, [1000]), [40]);
});

test('pinned quality is evaluated through the component registry', () => {
  assert.deepEqual(componentRun('HeraldOfBloodPlayer', 'skill_herald_bleeding_enemies_explode_for_%_blood_loss_as_unscalable_physical_damage', [1000], 1, 20, 'quality'), [40]);
});
