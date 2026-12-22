import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveComponent } from '../poe2/components/timing.ts';
import { evaluateEquation, type ComponentSource } from '../poe2/components/rule.ts';

function source(ids: string[], values: number[]): ComponentSource {
  return {
    gemId: 'example',
    gemType: 'active',
    definitionId: 'Example',
    setId: 'Player',
    types: [],
    level: 1,
    quality: 0,
    section: 'static',
    index: 0,
    ids,
    text: 'While active',
    raw: values,
    values,
    base: {},
  };
}

function run(
  ids: string,
  values: number[],
  inputs: number[],
  fields: Partial<ComponentSource> = {},
) {
  const rule = resolveComponent({ ...source(ids.split('|'), values), ...fields });
  assert.ok(rule, ids);
  return evaluateEquation(rule, inputs);
}

test('millisecond intervals have no event at the origin and require a positive period', () => {
  assert.deepEqual(run('blood_boil_application_interval_ms', [2000], [1999]), [2, 0.5, 0, 1]);
  assert.deepEqual(run('blood_boil_application_interval_ms', [2000], [4000]), [2, 0.5, 2, 2000]);
  for (const n of [0, -1, Infinity])
    assert.equal(resolveComponent(source(['blood_boil_application_interval_ms'], [n])), undefined);
});

test('minute rates use unrounded internal values and whole count inputs', () => {
  assert.deepEqual(run('base_fire_damage_to_deal_per_minute', [258], [2]), [4.3, 8.6]);
  assert.deepEqual(run('demon_form_life_loss_per_minute_per_stack', [48], [2, 3]), [2.4, 4.8]);
  assert.equal(run('demon_form_life_loss_per_minute_per_stack', [48], [2, 1.5]), undefined);
  assert.deepEqual(
    run(
      'skill_base_life_loss_%_per_minute_per_rage_while_not_losing_rage_to_apply',
      [6],
      [1000, 4, 30],
    ),
    [30, 120],
  );
  assert.deepEqual(
    run(
      'recover_%_life_and_mana_per_minute_for_supported_offering_lifetime',
      [300],
      [1000, 600, 3, 10],
    ),
    [150, 90],
  );
});

test('already-scaled percentages do not incur a further division by ten', () => {
  assert.deepEqual(run('base_poison_duration_+%', [25], [4, 0]), [25, 5]);
  assert.deepEqual(run('warcry_speed_+%', [20], [2, 0]), [20, 2.4]);
  assert.deepEqual(run('warcry_speed_+%', [20], [2, 30]), [50, 3]);
  assert.equal(run('base_poison_duration_+%', [-101], [4, 0]), undefined);
  assert.equal(resolveComponent(source(['invented_duration_ms'], [1000])), undefined);
  assert.equal(
    resolveComponent(
      source(
        ['blood_boil_application_interval_ms', 'base_fire_damage_to_deal_per_minute'],
        [1000, 60],
      ),
    ),
    undefined,
  );
  assert.equal(
    resolveComponent(source(['blood_boil_application_interval_ms', 'unknown'], [1000])),
    undefined,
  );
});

test('timing scopes keep recovery rates, combo falloff, enemy regeneration and parry duration distinct', () => {
  const recoup = resolveComponent(source(['base_skill_buff_recoup_speed_%_to_apply'], [20]))!;
  assert.match(recoup.scope, /Recoup effects/);
  assert.deepEqual(evaluateEquation(recoup, [10, 5]), [25, 12.5]);
  assert.match(recoup.inputs[0]!.label, /recovery\/s/);

  const combo = resolveComponent(source(['combo_falloff_speed_+%'], [-60]))!;
  assert.match(combo.scope, /Combo loss rate/);
  assert.deepEqual(evaluateEquation(combo, [2, 10]), [-50, 1]);

  const regeneration = resolveComponent(
    source(
      ['skill_enemies_affected_by_non_ailment_damage_over_time_life_regeneration_rate_+%'],
      [-100],
    ),
  )!;
  assert.match(regeneration.scope, /Life regeneration rate of enemies/);
  assert.deepEqual(evaluateEquation(regeneration, [20, 15]), [-85, 3]);

  const parry = resolveComponent(source(['parry_duration_ms_+'], [200]))!;
  assert.equal(parry.operation, 'flat-duration');
  assert.deepEqual(evaluateEquation(parry, [1000]), [1200]);
});

test('duration tuples check the marker, expire at the boundary and use the selected base', () => {
  const pair = 'base_skill_effect_duration|quality_display_base_skill_effect_duration_is_gem';
  assert.deepEqual(run(pair, [6000, 1], [5999]), [6, 1, 1]);
  assert.deepEqual(run(pair, [6000, 1], [6000]), [6, 0, 0]);
  assert.equal(resolveComponent(source(pair.split('|'), [6000, 2])), undefined);
  assert.deepEqual(
    run('skill_withering_presence_frequency_ms', [-500], [2600], {
      section: 'alternate-quality',
      base: { skill_withering_presence_frequency_ms: 1800 },
    }),
    [1.3, 1000 / 1300, 2, 1300],
  );
});

test('Soul Offering duration uses its pinned duration quality marker only on that exact set', () => {
  const ids = [
    'base_skill_effect_duration',
    'quality_display_active_skill_base_area_of_effect_radius_is_gem',
  ];
  const pinned = {
    ...source(ids, [6000, 1]),
    setId: 'SoulOfferingPlayer',
    text: 'Spike duration is 6 seconds',
  };
  assert.deepEqual(evaluateEquation(resolveComponent(pinned)!, [5999]), [6, 1, 1]);
  assert.deepEqual(evaluateEquation(resolveComponent(pinned)!, [6000]), [6, 0, 0]);
  assert.equal(resolveComponent({ ...pinned, setId: 'OtherPlayer' }), undefined);
  assert.equal(resolveComponent({ ...pinned, values: [6000, 0], raw: [6000, 0] }), undefined);

  const quality = resolveComponent({
    ...source(['base_skill_effect_duration'], [50000]),
    setId: 'SoulOfferingPlayer',
    section: 'quality',
    base: { base_skill_effect_duration: 6000 },
  });
  assert.deepEqual(evaluateEquation(quality!, [0]), [56, 56000, 1]);
});

test('pinned Soul Offering static duration marker is consistent at every skill level', () => {
  const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const gem = data.gems.find(
    (row: { id: string }) => row.id === 'Metadata/Items/Gem/SkillGemSoulOffering',
  );
  const definition = gem.skillDefinitions.find((row: { id: string }) => row.id === 'soul_offering');
  const set = definition.statSets.find((row: { id: string }) => row.id === 'SoulOfferingPlayer');
  const marker = 'quality_display_active_skill_base_area_of_effect_radius_is_gem';
  const line = set.staticLines.find(
    (row: { sourceIds: string[] }) =>
      row.sourceIds.join('|') === `base_skill_effect_duration|${marker}`,
  );
  assert.ok(line);
  assert.equal(line.valuesById.base_skill_effect_duration, 6000);
  assert.equal(line.valuesById[marker], 1);
  assert.equal(set.levels.length, 40);
  for (const level of set.levels) {
    const rule = resolveComponent({
      ...source(line.sourceIds, [6000, 1]),
      setId: set.id,
      level: level.level,
      text: line.text,
    });
    assert.deepEqual(evaluateEquation(rule!, [0]), [6, 6000, 1], `level ${level.level}`);
  }
});

test('Life sacrifice duration and recovery preserve percentages and milliseconds', () => {
  assert.deepEqual(run('blood_sacrament_duration_ms_+_per_100_life_sacrificed', [1000], [250]), [
    2.5,
  ]);
  assert.equal(
    run('blood_sacrament_duration_ms_+_per_100_life_sacrificed', [1000], [Infinity]),
    undefined,
  );
  assert.deepEqual(
    run(
      'self_sacrifice_recover_%_of_sacrificed_life_as_energy_shield|self_sacrifice_energy_shield_recovery_duration_ms',
      [300, 4000],
      [120],
    ),
    [360, 90],
  );
  assert.deepEqual(
    run(
      'feast_of_flesh_recover_X_life_per_corpse_consumed|feast_of_flesh_recover_X_mana_per_corpse_consumed|feast_of_flesh_recovery_duration',
      [21, 21, 3000],
      [2],
    ),
    [42, 42, 14, 14],
  );
});

test('compound stacks use both the interval and the cap', () => {
  const pair =
    'base_active_skill_buff_stack_gain_frequency_ms|maximum_number_of_arctic_armour_stationary_stacks';
  assert.deepEqual(run(pair, [1250, 3], [3749]), [1.25, 0.8, 2, 3750]);
  assert.deepEqual(run(pair, [1250, 3], [7000]), [1.25, 0.8, 3, 3750]);
  assert.equal(resolveComponent(source(pair.split('|'), [0, 3])), undefined);
});

test('Attrition uses two seconds per point and the selected cap', () => {
  const pair =
    'skill_attrition_hit_damage_+%_final_vs_rare_or_unique_enemy_per_second_ever_in_presence_up_to_max|skill_attrition_presence_max_seconds';
  assert.deepEqual(run(pair, [1, 40], [100, 1.99]), [0, 100]);
  assert.deepEqual(run(pair, [1, 40], [100, 41]), [20, 120]);
  assert.deepEqual(run(pair, [1, 40], [100, 100]), [40, 140]);
});

test('Eclipse sums changing rates after grace including a partial interval', () => {
  const tuple =
    'eclipse_base_darkness_drain_per_minute|eclipse_darkness_drain_+%|eclipse_duration_until_darkness_drain_starts_ms|eclipse_darkness_drain_update_delay_ms';
  assert.deepEqual(run(tuple, [552, 100, 3000, 1000], [2999]), [1, 0, 0]);
  assert.deepEqual(run(tuple, [552, 100, 3000, 1000], [3000]), [0, 9.2, 0]);
  const [grace, current, spent] = run(tuple, [552, 100, 3000, 1000], [5500])!;
  assert.equal(grace, 0);
  assert.equal(current, 27.6);
  assert.ok(Math.abs(spent! - 41.4) < 1e-10);
  assert.deepEqual(
    run(
      'eclipse_base_darkness_drain_per_minute|eclipse_duration_until_darkness_drain_starts_ms',
      [120, 2000],
      [6000],
      {
        base: {
          eclipse_base_darkness_drain_per_minute: 552,
          'eclipse_darkness_drain_+%': 100,
          eclipse_duration_until_darkness_drain_starts_ms: 3000,
          eclipse_darkness_drain_update_delay_ms: 1000,
        },
      },
    ),
    [0, 22.4, 11.2],
  );
});

test('walking calamity, area growth and channel damage have distinct accumulation pools', () => {
  assert.deepEqual(
    run(
      'walking_calamity_meteor_frequency_+%_per_enemy_in_walking_calamity_radius|walking_calamity_meteor_frequency_+%_cap',
      [50, 200],
      [2, 1, 25],
    ),
    [0, 2.5],
  );
  assert.deepEqual(
    run(
      'walking_calamity_meteor_frequency_+%_per_enemy_in_walking_calamity_radius|walking_calamity_meteor_frequency_+%_cap',
      [50, 200],
      [2, 8, 25],
    ),
    [200, 6.5],
  );
  assert.deepEqual(
    run(
      'skill_area_of_effect_+%_per_second_of_storm_current_lifetime_up_to_cap|skill_area_of_effect_+%_from_storm_current_lifetime_cap',
      [10, 100],
      [4, 2500, 50],
    ),
    [20, 6.8],
  );
  assert.deepEqual(
    run(
      'support_chanelling_damage_+%_final_per_second_channelling|support_channelling_damage_cap',
      [10, 40],
      [200, 9000],
    ),
    [40, 280],
  );
});

test('a conditional gain expires and a timed multiplier leaves the original damage intact', () => {
  assert.deepEqual(
    run(
      'support_blazing_crits_gain_%_fire_damage_with_attacks_on_critical_hit|support_blazing_crits_base_duration_ms',
      [15, 5000],
      [200, 4999],
    ),
    [1, 30],
  );
  assert.deepEqual(
    run(
      'support_blazing_crits_gain_%_fire_damage_with_attacks_on_critical_hit|support_blazing_crits_base_duration_ms',
      [15, 5000],
      [200, 5000],
    ),
    [0, 0],
  );
  assert.deepEqual(
    run(
      'support_stunning_magic_grant_spell_damage_+%_final_buff_on_heavy_stunning|support_stunning_magic_buff_duration_ms',
      [15, 8000],
      [200, 8000],
    ),
    [0, 200],
  );
  assert.deepEqual(
    run(
      'support_healing_runes_maximum_ward_spent_per_pulse_%|support_healing_runes_healing_pulse_interval_ms|support_healing_runes_healing_per_ward_spent_%',
      [10, 5000, 200],
      [1000, 170, 15000],
    ),
    [3, 170, 340],
  );
  assert.equal(
    run(
      'support_healing_runes_maximum_ward_spent_per_pulse_%|support_healing_runes_healing_pulse_interval_ms|support_healing_runes_healing_per_ward_spent_%',
      [10, 5000, 200],
      [1000, 1001, 15000],
    ),
    undefined,
  );
});

test('jolt stacks persist for one more duration and cap at six', () => {
  const pair =
    'targets_electrocuted_by_you_gain_1_jolt_per_second|jolt_lightning_damage_taken_+%_per_stack';
  assert.deepEqual(run(pair, [1, 5], [8500, 16999, 100, 0]), [6, 30, 130]);
  assert.deepEqual(run(pair, [1, 5], [8500, 17000, 100, 0]), [0, 0, 100]);
});

test('paired exposure requires both time and range and lockout needs all uses', () => {
  const pair = 'flamewalker_ignite_proliferation_radius|active_skill_ignite_proliferation_delay_ms';
  assert.deepEqual(run(pair, [20, 500], [2, 500]), [1]);
  assert.deepEqual(run(pair, [20, 500], [2.1, 500]), [0]);
  assert.deepEqual(run(pair, [20, 500], [1, 499]), [0]);
  assert.deepEqual(
    run(
      'support_measured_speed_maximum_stacks|support_measured_speed_disabled_ms',
      [6, 10000],
      [5, 0],
    ),
    [0],
  );
  assert.deepEqual(
    run(
      'support_measured_speed_maximum_stacks|support_measured_speed_disabled_ms',
      [6, 10000],
      [6, 9000],
    ),
    [1000],
  );
});

import { componentFixture, componentRun } from './poe2-component-fixture.ts';
test('pinned Sacrifice and Blood Boil combine quality with their base once', () => {
  const sacrifice = 'harvester_minion_resummon_speed_+%_final';
  for (const [q, expected] of [[0, 41], [20, 46]]) {
    const rule = resolveComponent(componentFixture('SacrificePlayer', sacrifice, 1, q, 'quality').source); assert.ok(rule);
    assert.ok(Math.abs(evaluateEquation(rule, [100])![0]! - expected!) < 1e-10);
  }
  const boil = 'blood_boil_phys_damage_per_minute_%_corrupted_blood';
  for (const [q, rate] of [[0, 1], [20, 2]]) {
    const rule = resolveComponent(componentFixture('BloodBoilPlayer', boil, 1, q, 'quality').source); assert.ok(rule);
    for (const seconds of [0, 0.5, 1, 10]) assert.deepEqual(evaluateEquation(rule, [600, seconds, 1]), [rate, rate! * Math.min(seconds, 1)]);
  }
});

test('pinned quality is evaluated through the component registry', () => {
  assert.ok(Math.abs(Number(componentRun('SacrificePlayer', 'harvester_minion_resummon_speed_+%_final', [100], 1, 20, 'quality')?.[0]) - 46) < 1e-10);
  assert.deepEqual(componentRun('BloodBoilPlayer', 'blood_boil_phys_damage_per_minute_%_corrupted_blood', [600, 10, 1], 1, 20, 'quality'), [2, 2]);
});
