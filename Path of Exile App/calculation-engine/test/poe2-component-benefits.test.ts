import test from 'node:test';
import assert from 'node:assert/strict';
import { componentRun as run } from './poe2-component-fixture.ts';

test('Fully Broken and Sundered Armour add separately to damage taken', () => {
  assert.deepEqual(
    run(
      'SupportBreachlordsRift',
      'fully_broken_armour_and_sundered_armour_you_inflict_also_applies_to_cold_and_lightning_damage',
      [200, 100, 1, 10],
    ),
    [50, 320, 160],
  );
  assert.deepEqual(
    run(
      'SupportBrittleArmourPlayer',
      'fully_broken_armour_and_sundered_armour_you_inflict_also_applies_to_cold_damage',
      [200, 0, 10],
    ),
    [25, 270],
  );
  assert.deepEqual(
    run(
      'SupportMeginordsPridePlayer',
      'support_hits_inflict_sundered_armour_on_hit',
      [100, 0, 15000, 14999],
    ),
    [150, 1],
  );
  assert.deepEqual(
    run(
      'SupportMeginordsPridePlayer',
      'support_hits_inflict_sundered_armour_on_hit',
      [100, 0, 15000, 15000],
    ),
    [100, 0],
  );
  assert.deepEqual(
    run('SupportArmourExplosionPlayer', 'support_armour_explosion', [25, 30]),
    [0, 1],
  );
  assert.deepEqual(
    run('SupportArmourExplosionPlayer', 'support_armour_explosion', [0, 30]),
    [0, 0],
  );
});

test('Mysticism transfers the cost only at full Energy Shield', () => {
  assert.deepEqual(
    run(
      'SupportMysticismPlayer',
      'you_have_mysticism_while_on_full_energy_shield',
      [50, 50, 100, 10],
    ),
    [115, 0, 10],
  );
  assert.deepEqual(
    run(
      'SupportMysticismPlayer',
      'you_have_mysticism_while_on_full_energy_shield',
      [49, 50, 100, 10],
    ),
    [100, 10, 0],
  );
  assert.equal(
    run(
      'SupportMysticismPlayer',
      'you_have_mysticism_while_on_full_energy_shield',
      [51, 50, 100, 10],
    ),
    'invalid',
  );
});

test('Vampiric Boost leeches from the damage actually dealt', () => {
  assert.deepEqual(
    run('SupportSevirasHungerPlayer', 'your_strikes_are_vampirically_boosted', [200, 0.5]),
    [260, 130, 39],
  );
  assert.deepEqual(
    run('SupportSevirasMalicePlayer', 'hits_cannot_consume_corrupted_blood', [80, 30]),
    [30, 30],
  );
  assert.deepEqual(
    run(
      'SupportLifeLeechPlayerThree',
      'life_leech_from_source_not_removed_at_full_life',
      [4, 1, 50, 120],
    ),
    [3, 120],
  );
  assert.deepEqual(
    run(
      'SupportLifeLeechPlayerThree',
      'life_leech_from_source_not_removed_at_full_life',
      [4, 5, 50, 120],
    ),
    [0, 0],
  );
});

test('Relentless Rage arms once, while the combined ice threshold grants once', () => {
  assert.deepEqual(
    run(
      'SupportRelentlessRagePlayer',
      'support_relentless_rage_spending_X_rage_grants_rage_on_next_skill_use|support_relentless_rage_gain_X_rage_on_skill_use_if_enough_was_spent',
      [29, 20, 25],
    ),
    [0, 0, 20],
  );
  assert.deepEqual(
    run(
      'SupportRelentlessRagePlayer',
      'support_relentless_rage_spending_X_rage_grants_rage_on_next_skill_use|support_relentless_rage_gain_X_rage_on_skill_use_if_enough_was_spent',
      [30, 20, 25],
    ),
    [1, 5, 25],
  );
  assert.deepEqual(
    run('SupportVruunsAftermath', 'support_warcries_detonate_your_ice_fragments', [3, 1]),
    [3, 0],
  );
  assert.deepEqual(
    run('SupportVruunsAftermath', 'support_warcries_explode_ice_crystals', [3, 2]),
    [2, 3],
  );
  assert.deepEqual(
    run('SupportVruunsAftermath', 'support_warcries_explode_ice_crystals', [3, 12]),
    [12, 3],
  );
});

test('curse slots, reflection prevention, elemental routing and Parried magnitude remain local', () => {
  assert.deepEqual(
    run('SupportAtzirisAllurePlayer', 'curse_ignores_curse_limit', [1, 1, 2]),
    [3, 0],
  );
  assert.deepEqual(run('SupportAtzirisAllurePlayer', 'curses_reflected_to_self', [4, 1]), [3]);
  assert.equal(run('SupportAtzirisAllurePlayer', 'curses_reflected_to_self', [2, 3]), 'invalid');
  assert.deepEqual(
    run('SupportEternalMarkPlayer', 'marks_avoid_consumption_when_first_activated', [1]),
    [1, 1],
  );
  assert.deepEqual(
    run('SupportEternalMarkPlayer', 'marks_avoid_consumption_when_first_activated', [3]),
    [2, 0],
  );
  assert.deepEqual(
    run(
      'TriggeredElementalDischargeOnConsumeIgnitePlayer',
      'elemental_discharge_no_physical_chaos_damage',
      [20, 30, 40, 50, 60, 1, 0, 1],
    ),
    [60, 140],
  );
  assert.deepEqual(
    run('ArcaneParryExplosionPlayer', 'base_skill_applies_parry', [100, 20, 50]),
    [160, 50],
  );
});
