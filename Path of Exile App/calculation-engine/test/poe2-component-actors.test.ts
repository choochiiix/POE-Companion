import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveComponent } from '../poe2/components/actors.ts';
import { evaluateEquation, type ComponentSource } from '../poe2/components/rule.ts';

import { componentRun as run } from './poe2-component-fixture.ts';

function source(
  id: string,
  value: number,
  overrides: Partial<ComponentSource> = {},
): ComponentSource {
  return {
    gemId: 'sample_actor_skill',
    gemType: 'active',
    definitionId: 'sample',
    setId: 'SamplePlayer',
    types: ['CreatesMinion'],
    level: 1,
    quality: 0,
    section: 'level',
    index: 0,
    ids: [id],
    text: '',
    raw: [value],
    values: [value],
    base: {},
    ...overrides,
  };
}

test('actor more damage is conditional and applies a separate multiplicative factor', () => {
  const rule = resolveComponent(source('active_skill_minion_damage_+%_final', 25));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [80]), [100]);
  assert.equal(resolveComponent(source('active_skill_minion_damage_+%_final', -101)), undefined);
  assert.equal(
    resolveComponent(source('active_skill_minion_damage_+%_final', 25, { ids: ['unknown'] })),
    undefined,
  );
});

test('actor cap limits a requested simultaneous population', () => {
  const rule = resolveComponent(source('base_number_of_totems_allowed', 4));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [7]), [4]);
  assert.deepEqual(evaluateEquation(rule, [2]), [2]);
  assert.equal(evaluateEquation(rule, [-1]), undefined);
  assert.equal(resolveComponent(source('base_number_of_totems_allowed', 2.5)), undefined);
});

test('trigger chance reports expected count and rejects an invalid probability', () => {
  const rule = resolveComponent(source('trigger_toad_spawn_chance_%', 35));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [20]), [7]);
  assert.equal(resolveComponent(source('trigger_toad_spawn_chance_%', 101)), undefined);
});

test('damage threshold reports crossings and remaining progress', () => {
  const rule = resolveComponent(source('cast_on_damage_taken_threshold', 17));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [53]), [3, 2]);
  assert.equal(resolveComponent(source('cast_on_damage_taken_threshold', 0)), undefined);
});

test('minion life coefficient converts per-mille to base fire damage', () => {
  const rule = resolveComponent(
    source('bunkerbuster_minion_permillage_max_life_as_fire_damage', 83),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [1200]), [99.6]);
});

test('paired Shielding Cry values cap counted enemy Power before granting Guard', () => {
  const rule = resolveComponent(
    source('shielding_cry_grant_X_guard_per_5_mp', 2, {
      ids: ['shielding_cry_grant_X_guard_per_5_mp', 'shielding_cry_grant_X_guard_per_5_mp_mp_cap'],
      raw: [2, 20],
      values: [2, 20],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [23]), [8]);
  assert.deepEqual(evaluateEquation(rule, [4]), [0]);
});

test('Wolf Mark caps increased damage taken by nearby enemy count', () => {
  const rule = resolveComponent(
    source('skill_wolf_mark_damage_taken_+%_per_nearby_enemy', 3, {
      ids: [
        'skill_wolf_mark_damage_taken_+%_per_nearby_enemy',
        'skill_wolf_mark_damage_taken_+%_cap',
      ],
      raw: [3, 45],
      values: [3, 45],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [20]), [45]);
  assert.deepEqual(evaluateEquation(rule, [4]), [12]);
});

test('energy gain on hit converts centiEnergy and counts qualifying hits', () => {
  const rule = resolveComponent(source('cast_on_damage_taken_gain_X_centienergy_when_hit', 3000));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [2]), [60]);
});

test('negative damage-taken modifier remains a less-damage multiplier', () => {
  const rule = resolveComponent(
    source('support_minion_defensive_stance_minion_damage_taken_+%_final', -35),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100]), [65]);
});

test('per-Power actor damage scales by the explicit qualifying Power count', () => {
  const rule = resolveComponent(
    source('skill_riptide_explosion_damage_+%_final_per_target_monster_power', 3),
  );
  assert.ok(rule);
  assert.ok(Math.abs(evaluateEquation(rule, [4, 100])![0]! - 112) < 1e-9);
});

test('Surpassing Chance converts each 100 percent into a guaranteed proc plus remainder chance', () => {
  const rule = resolveComponent(source('trap_rearm_surpassing_%_chance', 215));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [4]), [8, 0.6, 8.6]);
  assert.equal(resolveComponent(source('trap_rearm_surpassing_%_chance', -1)), undefined);
});

test('ordinary extra Remnant rolls stop at one even when the raw chance exceeds 100%', () => {
  const rule = resolveComponent(source('chance_%_to_create_additional_remnant', 156));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [10]), [100, 10]);
  const low = resolveComponent(source('chance_%_to_create_additional_remnant', 56));
  assert.ok(low);
  assert.deepEqual(evaluateEquation(low, [10]), [56, 5.6]);
});

test('Grim Feast caps stored Minion Life at the live value', () => {
  const rule = resolveComponent(source('grim_remnant_max_health_stored', 2526581));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [3000000]), [2526581]);
});

test('Hollow Shell quality adds to its level based Guard percentage', () => {
  const rule = resolveComponent(
    source('skill_hollow_shell_spent_ward_%_to_grant_as_guard', 5, {
      section: 'quality',
      base: { 'skill_hollow_shell_spent_ward_%_to_grant_as_guard': 70 },
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100]), [75]);
});

test('Wardbound quality adds to its base cast allowance whether base comes from source or input', () => {
  const sourced = resolveComponent(
    source('wardbound_minion_maximum_number_of_casts', 2, {
      section: 'quality',
      base: { wardbound_minion_maximum_number_of_casts: 6 },
    }),
  );
  assert.ok(sourced);
  assert.deepEqual(evaluateEquation(sourced, [3]), [5]);
  const supplied = resolveComponent(
    source('wardbound_minion_maximum_number_of_casts', 2, { section: 'quality' }),
  );
  assert.ok(supplied);
  assert.deepEqual(evaluateEquation(supplied, [6, 3]), [5]);
});

test('actor resistance modifiers add percentage points without changing increased stats', () => {
  const resistance = resolveComponent(source('minion_elemental_resistance_%', 30));
  assert.ok(resistance);
  assert.deepEqual(evaluateEquation(resistance, [50]), [80]);
  const maximum = resolveComponent(source('totem_maximum_all_elemental_resistances_%', 10));
  assert.ok(maximum);
  assert.deepEqual(evaluateEquation(maximum, [75]), [85]);
});

test('Greatwood tracking stat is a 4 metre radius, not a count cap', () => {
  const rule = resolveComponent(
    source('support_greatwood_number_of_active_totems_in_base_radius_to_track', 40),
  );
  assert.ok(rule);
  assert.match(rule.formula, /4 metres/);
  assert.deepEqual(evaluateEquation(rule, [3.9, 3]), [3]);
  assert.deepEqual(evaluateEquation(rule, [4.1, 3]), [0]);
});

test('mine and Remnant radii convert source decimetres to metres for threshold checks', () => {
  const mine = resolveComponent(source('breach_hand_mine_trigger_radius', 15));
  assert.ok(mine);
  assert.deepEqual(evaluateEquation(mine, [1.5]), [1]);
  assert.deepEqual(evaluateEquation(mine, [1.6]), [0]);
  const remnant = resolveComponent(source('rip_support_life_remnant_creation_radius', 15));
  assert.ok(remnant);
  assert.deepEqual(evaluateEquation(remnant, [1.5]), [1]);
  assert.deepEqual(evaluateEquation(remnant, [1.6]), [0]);
});

test('Invocation storage stops at its cap while Cast on Death loses all Energy', () => {
  const cap = resolveComponent(source('generic_ongoing_trigger_maximum_energy', 100));
  assert.ok(cap);
  assert.deepEqual(evaluateEquation(cap, [90, 25]), [100, 15]);
  const energy = 'generic_ongoing_trigger_maximum_energy';
  const trigger = 'generic_ongoing_trigger_triggers_at_maximum_energy';
  assert.deepEqual(
    run('MetaElementalInvocationPlayer', energy, [499, 10], 1, 20, 'static'),
    [500, 9],
  );
  assert.deepEqual(
    run('MetaElementalInvocationPlayer', energy, [499, 110], 1, 20, 'quality'),
    [600, 9],
  );
  assert.deepEqual(run('MetaCastOnDeathPlayer', energy + '|' + trigger, [90, 250]), [1, 0]);
  for (const set of [
    'MetaCastOnCritPlayer',
    'MetaCastFireSpellOnHitPlayer',
    'MetaCastLightningSpellOnHitPlayer',
  ]) {
    assert.deepEqual(run(set, trigger, [100, 90, 9, 2]), [0, 99]);
    assert.deepEqual(run(set, trigger, [100, 90, 10, 2]), [2, 0]);
    assert.deepEqual(run(set, trigger, [100, 90, 220, 2]), [2, 0]);
    assert.equal(run(set, trigger, [100, 100, 1, 2]), 'invalid');
    assert.equal(run(set, trigger, [100, 90, 20, 0]), 'invalid');
  }
  const death = resolveComponent(source('cast_on_death_gain_X_centienergy_on_death', 100));
  assert.ok(death);
  assert.deepEqual(evaluateEquation(death, [99, 100]), [1, 0]);
});

test('conditional actor effects require qualifying events and return calculated counts', () => {
  const summons = resolveComponent(
    source('mantra_of_illusions_bonus_illusions_when_consuming_power_charge', 2),
  );
  assert.ok(summons);
  assert.deepEqual(evaluateEquation(summons, [3]), [6]);
  const weakness = resolveComponent(
    source('apply_X_stacks_of_critical_weakness_on_hit_vs_enemies_on_full_life', 5),
  );
  assert.ok(weakness);
  assert.deepEqual(evaluateEquation(weakness, [3]), [15]);
  const eligibility = resolveComponent(source('sacrificial_lamb_minion_always_detonatable', 1));
  assert.ok(eligibility);
  assert.deepEqual(evaluateEquation(eligibility, [3]), [3]);
});

test('conditional energy and Command effects use event counts and explicit thresholds', () => {
  const beast = resolveComponent(source('wild_beast_maximum_energy', 10));
  assert.ok(beast);
  assert.deepEqual(evaluateEquation(beast, [8, 5]), [2, 10, 0]);
  const target = resolveComponent(source('command_minion_target_ally_below_x_life', 35));
  assert.ok(target);
  assert.deepEqual(evaluateEquation(target, [30]), [1]);
  assert.deepEqual(evaluateEquation(target, [36]), [0]);
  const duration = resolveComponent(source('gain_unholy_might_for_X_ms_on_command', 12000));
  assert.ok(duration);
  assert.deepEqual(evaluateEquation(duration, [3]), [36]);
});

test('per-use summon and banner counts do not get interpreted as caps', () => {
  const comet = resolveComponent(source('verisium_comet_number_of_minions_to_create', 3));
  assert.ok(comet);
  assert.deepEqual(evaluateEquation(comet, [2]), [6]);
  const banner = resolveComponent(source('base_cultural_banner_initial_spawned_object_count', 4));
  assert.ok(banner);
  assert.deepEqual(evaluateEquation(banner, [3]), [12]);
});

test('paired source radius stats retain their decimetre conversion', () => {
  const deatheater = resolveComponent(
    source('support_deatheater_consume_up_to_X_corpses_on_entering_stealth', 3, {
      ids: [
        'support_deatheater_consume_up_to_X_corpses_on_entering_stealth',
        'support_deatheater_corpse_search_radius',
      ],
      values: [3, 50],
      raw: [3, 50],
    }),
  );
  assert.ok(deatheater);
  assert.match(deatheater.formula, /5 metres/);
  assert.deepEqual(evaluateEquation(deatheater, [8]), [3]);
  const familiar = resolveComponent(
    source('infernal_familiar_minion_burns_for_%_max_life', 20, {
      ids: [
        'infernal_familiar_minion_burns_for_%_max_life',
        'infernal_familiar_minion_burn_radius',
      ],
      values: [20, 25],
      raw: [20, 25],
    }),
  );
  assert.ok(familiar);
  assert.match(familiar.formula, /2.5 metres/);
  assert.deepEqual(evaluateEquation(familiar, [1000, 2]), [200, 2]);
  const moonbeam = resolveComponent(
    source('wolf_lunar_blessing_beam_attack_extra_beams_to_trigger', 3, {
      ids: [
        'wolf_lunar_blessing_beam_attack_extra_beams_to_trigger',
        'active_skill_base_secondary_area_of_effect_radius',
      ],
      values: [3, 15],
      raw: [3, 15],
    }),
  );
  assert.ok(moonbeam);
  assert.match(moonbeam.formula, /1.5 metres/);
  assert.deepEqual(evaluateEquation(moonbeam, [5]), [3]);
});

test('wolf pack size is a per-use summon count, not an actor cap', () => {
  const rule = resolveComponent(source('skill_wolf_pack_size', 3));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [2]), [6]);
});

test('Dodge Roll distance uses the source decimetre unit', () => {
  const rule = resolveComponent(source('cast_on_dodge_dodge_roll_distance_granted_+', 250));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [4]), [29]);
});

test('more-stat scopes and output units match traps, Guard, movement and minion spell costs', () => {
  const trap = resolveComponent(source('support_trap_damage_+%_final', 15, { gemType: 'support' }));
  assert.ok(trap);
  assert.match(trap.scope, /Supported Skills deal Trap damage/);
  assert.deepEqual(evaluateEquation(trap, [100]), [115]);
  assert.equal(trap.outputs[0], 'Modified subtotal (Trap damage)');

  const guard = resolveComponent(source('fortifying_cry_guard_gained_+%_final', 40));
  assert.ok(guard);
  assert.match(guard.scope, /Fortifying Cry grants Guard/);
  assert.equal(guard.outputs[0], 'Modified subtotal (Guard gained)');

  const movement = resolveComponent(source('active_skill_minion_movement_velocity_+%_final', -80));
  assert.ok(movement);
  assert.match(movement.scope, /Minions created by the selected skill move/);
  assert.deepEqual(evaluateEquation(movement, [10]), [2]);

  // The static term is -50%. The -500 entry belongs to the separate
  // quality column, which normalization turns into -10% at quality 20.
  const mana = resolveComponent(source('active_skill_minion_mana_cost_+%_final', -50));
  assert.ok(mana);
  assert.match(mana.scope, /Spells cast by the selected Minion/);
  assert.deepEqual(evaluateEquation(mana, [100]), [50]);
  assert.equal(resolveComponent(source('active_skill_minion_mana_cost_+%_final', -500)), undefined);
});

test('minion reduced damage-taken modifier joins the additive pool, not a more multiplier', () => {
  const alt = resolveComponent(
    source('minion_damage_taken_+%', -20, { section: 'alternate-quality' }),
  );
  assert.ok(alt);
  assert.deepEqual(evaluateEquation(alt, [100, 0]), [80]);
  const extreme = resolveComponent(source('minion_damage_taken_+%', -1000));
  assert.ok(extreme);
  assert.deepEqual(evaluateEquation(extreme, [100, 0]), [0]);
});

test('rarity-specific charge gains and Dodge Roll Energy use the pinned values and units', () => {
  const rarityIds = [
    'skill_grant_X_frenzy_charges_against_normal_and_magic_monsters',
    'skill_grant_X_frenzy_charges_against_rare_monsters',
    'skill_grant_X_frenzy_charges_against_unique_monsters',
  ];
  const charges = resolveComponent(
    source(rarityIds[0]!, 1, {
      ids: rarityIds,
      values: [1, 2, 3],
      raw: [1, 2, 3],
    }),
  );
  assert.ok(charges);
  assert.deepEqual(evaluateEquation(charges, [0]), [1]);
  assert.deepEqual(evaluateEquation(charges, [1]), [2]);
  assert.deepEqual(evaluateEquation(charges, [2]), [3]);
  assert.equal(evaluateEquation(charges, [3]), undefined);

  const dodge = resolveComponent(
    source('cast_on_dodge_roll_gain_X_centienergy_per_unit_travelled_while_dodge_rolling', 200),
  );
  assert.ok(dodge);
  assert.deepEqual(evaluateEquation(dodge, [2.5]), [5]);
});

import { componentFixture } from './poe2-component-fixture.ts';
test('pinned corpse explosion combines per-mille quality and marks an unknown base', () => {
  const id = 'corpse_explosion_monster_life_permillage_physical';
  for (const [q, expected] of [[0, 66], [20, 86]]) {
    const src = componentFixture('DetonateLivingExplodePlayer', id, 1, q, 'quality').source;
    const rule = resolveComponent(src); assert.ok(rule); assert.deepEqual(evaluateEquation(rule, [1000]), [expected]);
    const isolated = resolveComponent({ ...src, base: {} }); assert.ok(isolated);
    assert.deepEqual(evaluateEquation(isolated, [1000]), [q === 20 ? 20 : 0]);
  }
});

test('pinned quality is evaluated through the component registry', () => {
  assert.deepEqual(run('DetonateLivingExplodePlayer', 'corpse_explosion_monster_life_permillage_physical', [1000], 1, 20, 'quality'), [86]);
});
