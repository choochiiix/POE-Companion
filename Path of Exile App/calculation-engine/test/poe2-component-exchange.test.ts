import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateEquation, type ComponentSource } from '../poe2/components/rule.ts';
import { resolveComponent } from '../poe2/components/exchange.ts';

function source(id: string, value: number): ComponentSource {
  return {
    gemId: 'test',
    gemType: 'active',
    definitionId: 'test',
    setId: 'test',
    types: [],
    level: 1,
    quality: 0,
    section: 'static',
    index: 0,
    ids: [id],
    text: '',
    raw: [value],
    values: [value],
    base: {},
  };
}

describe('PoE2 damage exchange component rules', () => {
  test('converts only the selected source pool and leaves its remainder', () => {
    const rule = resolveComponent(
      source('active_skill_base_physical_damage_%_to_convert_to_cold', 60),
    );
    assert.ok(rule);
    assert.deepEqual(evaluateEquation(rule, [250]), [150, 100]);
  });

  test('gains extra damage without subtracting the source subtotal', () => {
    const rule = resolveComponent(source('anvil_physical_damage_%_as_fire_if_ignited', 50));
    assert.ok(rule);
    assert.deepEqual(evaluateEquation(rule, [80]), [40]);
    assert.match(rule.scope, /while the Anvil is Ignited/);
  });

  test('caps a stage based gain at the exact paired source maximum', () => {
    const rule = resolveComponent({
      ...source('detonating_arrow_all_damage_%_to_gain_as_fire_per_stage', 120),
      ids: [
        'detonating_arrow_all_damage_%_to_gain_as_fire_per_stage',
        'detonating_arrow_max_number_of_stages',
      ],
      raw: [120, 4],
      values: [120, 4],
    });
    assert.ok(rule);
    assert.deepEqual(evaluateEquation(rule, [100, 3]), [360]);
    assert.equal(evaluateEquation(rule, [100, 5]), undefined);
  });

  test('requires and consumes the paired Heat amount before granting extra damage', () => {
    const rule = resolveComponent({
      ...source('consume_X_heat_on_skill_use', 5),
      ids: ['consume_X_heat_on_skill_use', 'active_skill_all_damage_%_as_fire_if_heat_is_consumed'],
      raw: [5, 50],
      values: [5, 50],
    });
    assert.ok(rule);
    assert.deepEqual(evaluateEquation(rule, [80, 5]), [5, 40]);
    assert.deepEqual(evaluateEquation(rule, [80, 4]), [0, 0]);
  });

  test('uses exact ID/value coordinates and rejects malformed or impossible data', () => {
    assert.equal(resolveComponent(source('unknown_damage_%_as_extra_fire', 40)), undefined);
    assert.equal(
      resolveComponent(source('active_skill_base_physical_damage_%_to_convert_to_cold', 101)),
      undefined,
    );
    assert.equal(
      resolveComponent({
        ...source('anvil_physical_damage_%_as_fire_if_ignited', 20),
        values: [20, 30],
      }),
      undefined,
    );
    const rule = resolveComponent(source('active_skill_base_all_damage_%_to_gain_as_cold', 20));
    assert.ok(rule);
    assert.equal(evaluateEquation(rule, [-1]), undefined);
    assert.equal(evaluateEquation(rule, [NaN]), undefined);
  });

  test('keeps a maximum-Mana step separate from the permyriad cost at a quality boundary', () => {
    const id =
      'archmage_all_damage_%_to_gain_as_lightning_to_grant_to_non_channelling_spells_per_100_max_mana';
    const quality = resolveComponent({
      ...source(id, 1),
      section: 'alternate-quality',
      quality: 20,
      ids: [id, 'archmage_max_mana_permyriad_to_add_to_non_channelled_spell_mana_cost'],
      raw: [50, 10000],
      values: [1, 200],
    });
    assert.ok(quality);
    assert.deepEqual(evaluateEquation(quality, [200, 199]), [2, 3.98]);
    assert.deepEqual(evaluateEquation(quality, [200, 200]), [4, 4]);
    const spell = resolveComponent(source(id, 4))!;
    assert.deepEqual(evaluateEquation(spell, [200, 199]), [8]);
  });

  test('checks the Ward cap and separates the hit applying Broken Stance from later hits', () => {
    const rate = 'stone_ward_gains_%_of_mitigated_physical_damage_as_guard';
    const ward = resolveComponent({
      ...source(rate, 30),
      ids: [rate, 'stone_ward_maximum_stored_mitigated_physical_damage'],
      raw: [30, 39],
      values: [30, 39],
    });
    assert.ok(ward);
    assert.deepEqual(evaluateEquation(ward, [100, 12]), [27, 39]);
    assert.deepEqual(evaluateEquation(ward, [100, 40]), undefined);
    const stance = resolveComponent({
      ...source('exploit_debuff_attack_damage_to_convert_to_magnitude_%', 20),
      setId: 'VaultingImpactDazedPlayer',
      base: { broken_stance_hit_limit: 10 },
    });
    assert.ok(stance);
    assert.deepEqual(evaluateEquation(stance, [150, 0]), [30, 0, 10]);
    assert.deepEqual(evaluateEquation(stance, [150, 11]), [30, 300, 0]);
  });

  test('uses completed Life-cost steps and a strictly bounded crystal lifetime', () => {
    const life = resolveComponent(
      source('gain_%_of_damage_as_physical_per_20_life_cost_up_to_40_%', 2),
    )!;
    assert.deepEqual(evaluateEquation(life, [50, 19]), [0, 0]);
    assert.deepEqual(evaluateEquation(life, [50, 20]), [2, 1]);
    assert.deepEqual(evaluateEquation(life, [50, 420]), [40, 20]);
    const verglas = resolveComponent({
      ...source('', 0),
      ids: [
        'support_crystalshatter_buff_damage_%_gained_as_extra_cold_per_2000_crystal_life',
        'support_crystalshatter_buff_duration',
      ],
      raw: [1, 6000],
      values: [1, 6000],
    })!;
    assert.deepEqual(evaluateEquation(verglas, [200, 4999, 5999]), [2, 4]);
    assert.deepEqual(evaluateEquation(verglas, [200, 4999, 6000]), [0, 0]);
  });

  test('resolves Font coverage, taken-as damage and exact Flask spends without rounding guesses', () => {
    const blood = resolveComponent({
      ...source('', 0),
      ids: [
        'allies_in_font_of_blood_radius_leech_%_of_my_physical_damage_as_life',
        'font_of_blood_radius',
      ],
      raw: [12, 40],
      values: [12, 40],
    })!;
    assert.deepEqual(evaluateEquation(blood, [200, 4]), [24]);
    assert.deepEqual(evaluateEquation(blood, [200, 4.01]), [0]);
    const storm = resolveComponent(source('physical_damage_taken_%_as_lightning', 30))!;
    assert.deepEqual(evaluateEquation(storm, [200]), [140, 60]);
    const flask = resolveComponent({
      ...source('', 0),
      ids: [
        'gain_%_damage_as_lighting_per_mana_flask_charge_consumed',
        'consume_%_of_maximum_mana_flask_charges_on_skill_use',
      ],
      raw: [2, 14],
      values: [2, 14],
    })!;
    assert.deepEqual(evaluateEquation(flask, [200, 50, 42]), [7, 35, 28]);
    assert.equal(evaluateEquation(flask, [200, 51, 42]), undefined);
    assert.equal(evaluateEquation(flask, [200, 50, 6]), undefined);
  });
});
