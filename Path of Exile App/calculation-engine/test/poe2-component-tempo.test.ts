import test from 'node:test';
import assert from 'node:assert/strict';
import { componentRun } from './poe2-component-fixture.ts';
import { resolveComponent } from '../poe2/components/tempo.ts';
import { evaluateEquation, type ComponentSource } from '../poe2/components/rule.ts';

function source(overrides: Partial<ComponentSource> = {}): ComponentSource {
  return {
    gemId: 'tempo-fixture',
    gemType: 'active',
    definitionId: 'Metadata/Items/Gem/TempoFixture',
    setId: 'TempoFixturePlayer',
    types: [],
    level: 20,
    quality: 0,
    section: 'static',
    index: 0,
    ids: ['active_skill_attack_speed_+%_final'],
    text: '30% more Attack Speed',
    raw: [30],
    values: [30],
    base: {},
    ...overrides,
  };
}

test('tempo: a final attack speed stat is one multiplicative more factor', () => {
  const rule = resolveComponent(source());
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [2]), [2.6]);
  assert.equal(resolveComponent(source({ values: [-101], raw: [-101] })), undefined);
});

test('tempo: cooldown rate changes repeat periods and counts events in the requested window', () => {
  const id = 'cooldown_recovery_modifiers_also_apply_to_repeat_interval';
  const rule = resolveComponent(source({ ids: [id], raw: [1], values: [1], text: 'Flag' }));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [4, 100, 8]), [2, 5]);
  assert.equal(resolveComponent(source({ ids: [id], raw: [0], values: [0] })), undefined);
  assert.equal(resolveComponent(source({ ids: [id], raw: [2], values: [2] })), undefined);
});

test('tempo: cooldown recovery rate converts directly to an adjusted cooldown duration', () => {
  const id = 'base_cooldown_speed_+%';
  const rule = resolveComponent(source({ ids: [id], raw: [100], values: [100] }));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [8, 0]), [4]);
  const impossible = resolveComponent(source({ ids: [id], raw: [-100], values: [-100] }));
  assert.ok(impossible);
  assert.equal(evaluateEquation(impossible, [8, 0]), undefined);
});

test('tempo: per totem attack speed needs both base rate and active count', () => {
  const id = 'totems_attack_speed_+%_per_active_totem';
  const rule = resolveComponent(source({ gemType: 'support', ids: [id], raw: [10], values: [10] }));
  assert.ok(rule);
  const output = evaluateEquation(rule, [1.5, 3]);
  assert.ok(output);
  assert.equal(output[0], 30);
  assert.ok(output[1] !== undefined && Math.abs(output[1] - 1.95) < 1e-12);
  assert.equal(evaluateEquation(rule, [1.5, 1.5]), undefined);
});

test('tempo: repeated interval milliseconds convert to seconds and reject zero', () => {
  const id = 'base_cooldown_modifiable_repeat_interval_ms';
  const rule = resolveComponent(source({ ids: [id], raw: [2500], values: [2500] }));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [5001]), [2.5, 2, 2499]);
  assert.equal(resolveComponent(source({ ids: [id], raw: [0], values: [0] })), undefined);
});

test('tempo: attack speed per recent use is a more factor per integer stack', () => {
  const id = 'support_measured_speed_attack_speed_+%_final_per_stack';
  const rule = resolveComponent(source({ gemType: 'support', ids: [id], raw: [8], values: [8] }));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [3]), [24]);
  assert.equal(evaluateEquation(rule, [1.2]), undefined);
});

test('tempo: capped totem speed needs both source values and a nonnegative age', () => {
  const ids = [
    'totem_skill_skill_speed_+%_per_second_of_totem_current_lifetime_up_to_cap',
    'totem_skill_skill_speed_+%_from_totem_current_lifetime_cap',
  ];
  const rule = resolveComponent(source({ gemType: 'support', ids, raw: [5, 20], values: [5, 20] }));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [2]), [10]);
  assert.deepEqual(evaluateEquation(rule, [5]), [20]);
  assert.equal(resolveComponent(source({ ids, raw: [5, -1], values: [5, -1] })), undefined);
});

test('Trinity quality uses 0.75 points per quality and the combined 250 Affinity threshold', () => {
  const id = 'trinity_skill_speed_+%_while_all_resonance_is_at_least_250_to_grant';
  assert.deepEqual(componentRun('TrinityPlayer', id, [4, 0, 80, 80, 89]), [0, 4]);
  assert.deepEqual(componentRun('TrinityPlayer', id, [4, 0, 80, 80, 90]), [15, 4.6]);
  assert.deepEqual(componentRun('TrinityPlayer', id, [4, 0, 80, 80, 90], 1, 10), [7, 4.28]);
});

test('a negative interval is never interpreted as a period by dropping its sign', () => {
  const ids = ['base_cooldown_modifiable_repeat_interval_ms'];
  assert.equal(resolveComponent(source({ ids, raw: [-100_000], values: [-100_000] })), undefined);
  assert.equal(
    resolveComponent(
      source({ ids, raw: [-100_000], values: [-2000], section: 'alternate-quality' }),
    ),
    undefined,
  );
  assert.deepEqual(
    componentRun(
      'SeethingMetalReservationPlayer',
      'base_cooldown_modifiable_repeat_interval_ms|sword_assault_buried_blades_to_consume_per_interval',
      [6000, 2],
    ),
    [2, 2, 0],
  );
});

test('tempo: eligible increased Attack Speed adds to Critical Damage Bonus, while a false flag is rejected', () => {
  const id = 'attack_speed_+%_applies_to_critical_bonus';
  const rule = resolveComponent(source({ ids: [id], raw: [1], values: [1] }));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100, 25, 125]), [250]);
  assert.equal(resolveComponent(source({ ids: [id], raw: [0], values: [0] })), undefined);
});

test('tempo: unmodifiable Attack Speed reports the original rate and blocked proposal', () => {
  const id = 'attack_speed_cannot_be_modified';
  const rule = resolveComponent(source({ ids: [id], raw: [1], values: [1] }));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [2, 50]), [2, 3]);
  assert.equal(resolveComponent(source({ ids: [id], raw: [2], values: [2] })), undefined);
});

test('tempo: Last Gasp speed applies to supported minions only while Undying', () => {
  const id = 'support_last_gasp_attack_and_cast_speed_+%_while_undying';
  const rule = resolveComponent(source({ gemType: 'support', ids: [id], raw: [40], values: [40] }));
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [1, 0]), [40, 1.4]);
});

test('tempo: Warcry Rage bypass uses the selected source value, including 15 and 20 variants', () => {
  const id = 'warcry_bypass_cooldown_spending_X_rage_instead_of_endurance_charge';
  const fifteen = resolveComponent(
    source({ gemType: 'support', ids: [id], raw: [15], values: [15] }),
  );
  const twenty = resolveComponent(
    source({ gemType: 'support', ids: [id], raw: [20], values: [20] }),
  );
  assert.ok(fifteen && twenty);
  assert.deepEqual(evaluateEquation(fifteen, [15]), [1, 0]);
  assert.deepEqual(evaluateEquation(twenty, [15]), [0, 15]);
});

test('Combat Frenzy subtracts a signed quality delay from the selected level', () => {
  assert.deepEqual(
    componentRun(
      'CombatFrenzyPlayer',
      'skill_combat_frenzy_x_ms_cooldown',
      [5099],
      20,
      20,
      'alternate-quality',
    ),
    [5100, 1, 0],
  );
});
