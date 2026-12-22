import test from 'node:test';
import assert from 'node:assert/strict';
import { componentRun as run, componentFixture } from './poe2-component-fixture.ts';
import { nonCalculationReason } from '../poe2/components/restrictions.ts';
import { resolveComponent } from '../poe2/components/events.ts';

test('Cadigan rolls use a joint probability distribution at the selected level', () => {
  assert.deepEqual(
    run('CadigansMasterworkPlayer', 'ascendancy_cadigans_masterwork_chance_%_for_1_mod', [100]),
    [60, 60, 150],
  );
  assert.deepEqual(
    run('CadigansMasterworkPlayer', 'ascendancy_cadigans_masterwork_chance_%_for_2_mods', [100]),
    [30, 60],
  );
  assert.deepEqual(
    run('CadigansMasterworkPlayer', 'ascendancy_cadigans_masterwork_chance_%_for_3_mods', [100]),
    [10, 30],
  );
  const { source } = componentFixture(
    'CadigansMasterworkPlayer',
    'ascendancy_cadigans_masterwork_chance_%_for_1_mod',
  );
  assert.equal(
    resolveComponent({
      ...source,
      base: { ...source.base, 'ascendancy_cadigans_masterwork_chance_%_for_3_mods': 11 },
    }),
    undefined,
  );
});

test('faster and more rapid burns preserve damage and use different rate pools', () => {
  assert.deepEqual(
    run('IncendiaryShotConePlayer', 'active_skill_faster_burn_%_final', [10, 6]),
    [3, 30, 2, 60],
  );
  assert.deepEqual(run('SupportIgnitePlayer', 'faster_burn_%', [10, 6, 30]), [1.5, 15, 4, 60]);
});

test('Surpassing rearm rolls retain a remainder and carry counts persist between events', () => {
  assert.deepEqual(
    run('SupportRearmPlayer', 'hazard_rearm_surpassing_%_chance', [10, 190]),
    [20, 15, 21.5],
  );
  assert.deepEqual(run('ScrapCollectorPlayer', 'x_scrap_parts_become_1_ordnance', [3, 10]), [3, 1]);
  assert.deepEqual(
    run('TheStarsAnswerPlayer', 'walking_calamity_large_meteor_every', [14, 16]),
    [2, 0],
  );
  assert.equal(
    run('TheStarsAnswerPlayer', 'walking_calamity_large_meteor_every', [15, 0]),
    'invalid',
  );
});

test('direction match changes the next indication and applies one variant only', () => {
  const key = 'support_called_shots_enable_directional_buff';
  assert.deepEqual(run('SupportAlignmentPlayer', key, [1, 1, 100, 3]), [130, 3, 1]);
  assert.deepEqual(run('SupportAlignmentPlayerTwo', key, [1, 1, 100, 3]), [140, 3, 1]);
  assert.deepEqual(run('SupportAlignmentPlayerThree', key, [1, 1, 100, 3]), [100, 7, 1]);
  assert.deepEqual(run('SupportAlignmentPlayerTwo', key, [1, 3, 100, 3]), [100, 3, 0]);
  assert.equal(run('SupportAlignmentPlayer', key, [0, 0, 100, 3]), 'invalid');
});

test('a player can run out of Mana while paying minion spell costs', () => {
  assert.deepEqual(run('DemonMagusPlayer', 'parent_pays_for_me', [50, 15, 8]), [3, 5, 0]);
  assert.deepEqual(run('DemonMagusPlayer', 'parent_pays_for_me', [0, 0, 8]), [8, 0, 0]);
});

test('only eligible primed hits proceed and a false flag is rejected', () => {
  assert.deepEqual(
    run('SupportNeuralOverloadPlayer', 'active_skill_can_overload', [5, 3, 1]),
    [2, 3],
  );
  assert.equal(
    run('SupportNeuralOverloadPlayer', 'active_skill_can_overload', [5, 3, 4]),
    'invalid',
  );
  const { source } = componentFixture(
    'VoltaicMarkPlayer',
    'active_skill_show_overload_range_from_voltaic_mark',
  );
  assert.equal(resolveComponent({ ...source, values: [0] }), undefined);
});

test('fissure endpoints, ring interiors and nova offsets have different boundaries', () => {
  assert.deepEqual(
    run('SupportAhnsCitadelPlayer', 'wall_is_created_along_a_fissure_instead', [20, 23, 4, 5]),
    [5, 1],
  );
  assert.deepEqual(
    run('SupportWallFortressPlayer', 'wall_is_created_in_a_circle_instead', [5, 0, 1]),
    [5, 0],
  );
  assert.deepEqual(
    run('SupportAstralProjectionPlayer', 'nova_skills_cast_at_target_location', [-3, 4, 0, 0, 4]),
    [5, 0],
  );
  assert.deepEqual(run('SupportSkitterbotsPlayer', 'traps_have_legs', [10, 5, 4]), [2, 2]);
  assert.deepEqual(
    run(
      'SupportFlukePlayerTwo',
      'support_randomise_lower_aoe_+%_final|support_randomise_higher_aoe_+%_final',
      [60],
    ),
    [36, 90],
  );
});

test('Gigantic scales Life and damage independently while size combines with increases', () => {
  assert.deepEqual(
    run('SupportTangMazusThuriblePlayer', 'companions_are_gigantic', [150, 20, 10, 30]),
    [180, 24, 15],
  );
  assert.deepEqual(
    run('SupportHulkingMinionsPlayer', 'minions_are_gigantic', [100, 30, 20, 0]),
    [120, 36, 24],
  );
  assert.deepEqual(
    run('SupportMinionMeleeSplashPlayer', 'minion_melee_splash', [1.5, 1, 0]),
    [1.5, 1],
  );
  assert.deepEqual(
    run('SupportMinionMeleeSplashPlayer', 'minion_melee_splash', [1.5, 1, 1]),
    [1.5, 0],
  );
  assert.deepEqual(
    run('SupportMinionMeleeSplashPlayer', 'minion_melee_splash', [1.51, 1, 0]),
    [1.5, 0],
  );
});

test('positive-cost full Mana opportunities are bounded by the matching child cooldown', () => {
  assert.deepEqual(
    run(
      'SupportManaFlareTwoPlayer',
      'support_trigger_mana_flare_on_cast_if_on_full_mana_and_mana_cost',
      [200, 200, 40, 999],
    ),
    [0, 1],
  );
  assert.deepEqual(
    run(
      'SupportManaFlareTwoPlayer',
      'support_trigger_mana_flare_on_cast_if_on_full_mana_and_mana_cost',
      [200, 200, 40, 1000],
    ),
    [1, 0],
  );
  assert.deepEqual(
    run(
      'SupportManaFlareTwoPlayer',
      'support_trigger_mana_flare_on_cast_if_on_full_mana_and_mana_cost',
      [199, 200, 40, 1000],
    ),
    [0, 0],
  );
  assert.equal(
    run(
      'SupportManaFlareTwoPlayer',
      'support_trigger_mana_flare_on_cast_if_on_full_mana_and_mana_cost',
      [200, 200, 0, 1000],
    ),
    'invalid',
  );
});

test('only the bounded quality sentinel and verified visibility effect are informational', () => {
  const { source } = componentFixture(
    'BloodhoundsMarkExplosionPlayer',
    'dummy_stat_display_nothing',
  );
  for (let quality = 0; quality <= 100; quality++)
    assert.ok(nonCalculationReason({ ...source, quality }));
  assert.ok(
    nonCalculationReason(
      componentFixture('PrimalAvatarPlayer', 'skill_can_see_monster_categories').source,
    ),
  );
  assert.equal(nonCalculationReason({ ...source, text: 'Damage bonus' }), undefined);
  assert.equal(nonCalculationReason({ ...source, raw: [2] }), undefined);
  assert.equal(nonCalculationReason({ ...source, values: [1] }), undefined);
  assert.equal(nonCalculationReason({ ...source, section: 'static' }), undefined);
  assert.equal(nonCalculationReason({ ...source, quality: 1000 }), undefined);
});

test('pinning probabilities uses quality-scaled percentages directly', () => {
  assert.deepEqual(run('EntanglePlayer', 'skill_additional_fissure_chance_%', [25], 1, 20), [5]);
  assert.deepEqual(run('EntanglePlayer', 'skill_additional_fissure_chance_%', [25], 1, 10), [2.5]);
});
