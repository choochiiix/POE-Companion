import assert from 'node:assert/strict';
import test from 'node:test';
import { isNonHitActiveEffect, isHitOnlyActiveEffect, isHitNeutralDescription, withoutPairedActiveDisplayIds } from './non-hit-active-effects.ts';

test('only exact initiating-hit-neutral effects are classified', () => {
  for (const id of ['cannot_heavy_stun', 'cannot_cause_bleeding', 'inflict_impale_X_times_on_hit',
    'base_skill_applies_parry', 'active_skill_never_freeze_shock_ignite']) {
    assert.equal(isNonHitActiveEffect(id), true, id);
  }
  for (const id of ['quality_display_ember_fusilade_is_gem',
    'active_skill_aftershock_damage_+%_final', 'base_number_of_projectiles',
    'active_skill_base_physical_damage_%_to_convert_to_fire', 'unknown']) {
    assert.equal(isNonHitActiveEffect(id), false, id);
  }
});

test('delivery and subsequent-state effects require separate DPS gating', () => {
  for (const id of ['base_number_of_projectiles', 'base_skill_effect_duration',
    'skill_minimum_use_time_ms', 'apply_X_armour_break_on_hit', 'number_of_chains']) {
    assert.equal(isHitOnlyActiveEffect(id), true);
    assert.equal(isNonHitActiveEffect(id), false);
  }
  assert.equal(isHitOnlyActiveEffect('active_skill_aftershock_damage_+%_final'), false);
});

test('generic descriptions require a neutral complete sentence and single matching identity', () => {
  const ids = ['skill_specific_stat_description_mode'];
  for (const line of ['Cannot otherwise inflict Poison', 'Cannot be Knocked Back while Channelling',
    'Applies Immune to Weakness on Hit\nImmune to Weakness is removed when the target is Heavy Stunned',
    '150% more Area of Effect', 'Normal and Magic monsters grant 1 Frenzy Charge\nRare monsters grant 2 Frenzy Charges\nUnique monsters grant 3 Frenzy Charges']) {
    assert.equal(isHitNeutralDescription(ids, line), true, line);
  }
  for (const line of ['Only one secondary explosion from each Projectile explosion can Hit each target',
    'Effects are Doubled while you have High Mana', 'Damage is dealt by your thrown weapon',
    '150% more Area of Effect and Damage', 'Hits enemies every 0.5 seconds until affected Ignite expires',
    'Can be Ancestrally Boosted as though a Strike', 'Triggers a Blade eruption per Slam area']) {
    assert.equal(isHitNeutralDescription(ids, line), false, line);
  }
  assert.equal(isHitNeutralDescription([...ids, 'another_effect'], '150% more Area of Effect'), false);
});

test('display IDs are removed only alongside their matching source stat', () => {
  const radius = 'quality_display_active_skill_base_area_of_effect_radius_is_gem';
  assert.deepEqual(withoutPairedActiveDisplayIds(['active_skill_base_area_of_effect_radius', radius]),
    ['active_skill_base_area_of_effect_radius']);
  assert.deepEqual(withoutPairedActiveDisplayIds(['base_skill_effect_duration', radius]),
    ['base_skill_effect_duration', radius]);
  assert.deepEqual(withoutPairedActiveDisplayIds(['quality_display_mana_tempest_is_gem']),
    ['quality_display_mana_tempest_is_gem']);
});
