import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveComponent } from '../poe2/components/resource.ts';
import { evaluateEquation, type ComponentSource } from '../poe2/components/rule.ts';

function source(overrides: Partial<ComponentSource> = {}): ComponentSource {
  return {
    gemId: 'Metadata/Items/Gem/SkillGemAscendancyMeditate',
    gemType: 'active',
    definitionId: 'meditate',
    setId: 'MeditatePlayer',
    types: [],
    level: 20,
    quality: 20,
    section: 'quality',
    index: 0,
    ids: ['meditate_energy_shield_recharge_rate_+%_final'],
    text: 'more Energy Shield Recharge Rate',
    raw: [10],
    values: [10],
    base: {},
    ...overrides,
  };
}

test('Meditate recharge bonus is a more multiplier with a stated active condition', () => {
  const rule = resolveComponent(source());
  assert.ok(rule);
  assert.match(rule.scope, /under Meditate/);
  assert.deepEqual(evaluateEquation(rule, [100]), [110]);
  assert.deepEqual(evaluateEquation(rule, [-1]), undefined);
  assert.equal(resolveComponent(source({ ids: ['unknown'] })), undefined);
  assert.equal(resolveComponent(source({ values: [Number.NaN] })), undefined);
});

test('Jade quality converts the consumed count and maximum Life to Guard', () => {
  const rule = resolveComponent(
    source({
      gemId: 'Metadata/Items/Gem/SkillGemAscendancyEncasedInJade',
      definitionId: 'encase_in_jade',
      setId: 'EncaseInJadePlayer',
      section: 'quality',
      ids: ['maximum_life_%_damage_absorbed_per_jade_consumed'],
      raw: [7],
      values: [7],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [2000, 3]), [420]);
  assert.deepEqual(evaluateEquation(rule, [2000, 1.5]), undefined);
});

test('Arsonist added Fire damage scales from the linked minion Life', () => {
  const rule = resolveComponent(
    source({
      gemId: 'Metadata/Items/Gem/SkillGemDetonateMinion',
      definitionId: 'bombadier_destructive_link',
      setId: 'DestructiveLinkSkeletonBombadierMinion',
      ids: ['arsonist_destructive_link_%_of_life_as_fire_damage'],
      raw: [8],
      values: [8],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [1250]), [100]);
});

test('Discipline quality contributes to the shared increased recharge pool', () => {
  const rule = resolveComponent(
    source({
      gemId: 'Metadata/Items/Gems/SkillGemDiscipline',
      definitionId: 'discipline',
      setId: 'DisciplinePlayer',
      ids: ['base_skill_buff_energy_shield_recharge_rate_+%_to_apply'],
      raw: [15],
      values: [15],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100, 25]), [40, 140]);
});

test('Mana cost reduction accounts for other reductions and rejects impossible totals', () => {
  const rule = resolveComponent(
    source({ gemId: 'mana_cost', ids: ['base_mana_cost_-%'], values: [20], raw: [20] }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100, 10]), [30, 70]);
  assert.deepEqual(evaluateEquation(rule, [100, 81]), undefined);
});

test('Recovery from maximum Life is calculated from the event-specific percent', () => {
  const rule = resolveComponent(
    source({
      gemId: 'bloodstalker',
      ids: ['bloodstalker_%_maximum_life_recovered_on_marked_kill'],
      values: [15],
      raw: [15],
    }),
  );
  assert.ok(rule);
  assert.match(rule.scope, /marked Prey is slain/);
  assert.deepEqual(evaluateEquation(rule, [2400]), [360]);
});

test('Charge retention expectation uses charge count and event chance', () => {
  const rule = resolveComponent(
    source({
      gemId: 'charge_skip',
      ids: ['charge_skip_consume_chance_%'],
      values: [25],
      raw: [25],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [4, 2]), [2]);
  assert.deepEqual(evaluateEquation(rule, [4, 2.5]), undefined);
});

test('Support cost modifiers use costs as the input instead of echoing a stat', () => {
  const rule = resolveComponent(
    source({
      gemType: 'support',
      gemId: 'ward_support',
      ids: ['base_skill_ward_cost_as_%_of_life_and_mana_cost'],
      values: [20],
      raw: [20],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [10, 40]), [10]);
});

test('Cost Efficiency divides the applicable cost subtotal', () => {
  const rule = resolveComponent(
    source({
      gemType: 'spirit',
      gemId: 'cost_efficiency',
      section: 'static',
      ids: ['base_skill_cost_efficiency_+%'],
      values: [25],
      raw: [25],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100, 0]), [80]);
  assert.deepEqual(evaluateEquation(rule, [100, 25]), [100 / 1.5]);
  assert.equal(evaluateEquation(rule, [100, -125]), undefined);
});

test('Dread Banner Flask charge rate converts minutes to seconds', () => {
  const rule = resolveComponent(
    source({
      gemId: 'dread_banner',
      setId: 'DreadBannerPlayer',
      ids: ['base_skill_buff_flask_charge_per_min_to_apply'],
      values: [30],
      raw: [30],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [10]), [5]);
});

test('Sorcery Ward Barrier capacity uses the Armour and Evasion cap', () => {
  const rule = resolveComponent(
    source({
      gemId: 'sorcery_ward',
      setId: 'SorceryWardPlayer',
      ids: ['aegis_unique_shield_max_value_from_%_armour_evasion'],
      values: [30],
      raw: [30],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [10000, 10000]), [5000]);
  assert.deepEqual(evaluateEquation(rule, [3000, 2000]), [1500]);
});

test('Maximum Life is converted to the Blood Boil Corrupted Blood amount', () => {
  const rule = resolveComponent(
    source({
      gemId: 'blood_boil',
      setId: 'BloodBoilPlayer',
      ids: ['blood_boil_%_health_as_corrupted_blood'],
      values: [2],
      raw: [2],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [80000]), [1600]);
});

test('Rending Dash accounts for its consumed amount, Life loss share, and rate', () => {
  const rule = resolveComponent(
    source({
      gemId: 'rending_dash',
      setId: 'RendingDashPlayer',
      section: 'static',
      ids: [
        'sword_dash_consume_%_of_blood_loss',
        'sword_dash_%_consumed_blood_loss_to_deal_as_life_loss',
        'sword_dash_blood_loss_percent_of_max_life_consumed_to_apply_1_sec_life_loss',
      ],
      values: [100, 50, 10],
      raw: [100, 50, 10],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [1000, 5000]), [1000, 500, 1]);
});

test('Warding Steel stored damage uses percentage and cap together', () => {
  const rule = resolveComponent(
    source({
      setId: 'IronWardPlayer',
      section: 'level',
      ids: [
        'warding_steel_gains_%_of_damage_from_mitigated_physical_damage',
        'warding_steel_maximum_stored_mitigated_physical_damage',
        'quality_display_warding_steel_is_gem',
      ],
      values: [880, 82074, 1],
      raw: [880, 82074, 1],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100, 8000]), [8880]);
  assert.deepEqual(evaluateEquation(rule, [100, 82074]), [82074]);
});

test('Swarm hit applies self damage only when it hits and caps its stack', () => {
  const rule = resolveComponent(
    source({
      setId: 'QueensProcessionReservationPlayer',
      section: 'level',
      ids: [
        'active_skill_minimum_physical_self_damage_to_take',
        'active_skill_maximum_physical_self_damage_to_take',
        'maximum_locust_stacks',
      ],
      values: [104, 157, 50],
      raw: [104, 157, 50],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [1, 49]), [104, 157, 50]);
  assert.deepEqual(evaluateEquation(rule, [0, 10]), [0, 0, 10]);
});

test('Eternal March converts Ward actually spent to revived minion maximum Life', () => {
  const rule = resolveComponent(
    source({
      setId: 'EternalMarchPlayer',
      section: 'level',
      ids: ['skill_eternal_march_maximum_ward_cost', 'skill_eternal_march_life_per_ward_spent_%'],
      values: [6397, 3700],
      raw: [6397, 3700],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100]), [100, 3700]);
});

test('per-Stage and per-Charge more bonuses scale linearly with active count', () => {
  const stages = resolveComponent(
    source({
      setId: 'ScavengedPlatingPlayer',
      ids: ['scavenged_plating_armour_+%_final_per_stack'],
      raw: [4],
      values: [4],
      section: 'static',
    }),
  );
  assert.ok(stages);
  assert.deepEqual(evaluateEquation(stages, [100, 10]), [140]);

  const charges = resolveComponent(
    source({
      setId: 'BonestormExplosionPlayer',
      ids: ['bone_spear_power_charged_aoe_+%_final_per_additional_power_charge'],
      raw: [40],
      values: [40],
      section: 'static',
    }),
  );
  assert.ok(charges);
  assert.deepEqual(evaluateEquation(charges, [100, 2]), [180]);
});

test('Blood Boil area adds the per-Boil more percentage linearly', () => {
  const rule = resolveComponent(
    source({
      setId: 'BloodBoilPlayer',
      ids: ['blood_boil_explosion_area_+%_final_per_boil'],
      raw: [20],
      values: [20],
    }),
  );
  assert.ok(rule);
  assert.deepEqual(evaluateEquation(rule, [100, 2]), [140]);
});

test('Mana Drain slower leech rate increases duration instead of speeding recovery', () => {
  const rule = resolveComponent(
    source({
      setId: 'ManaDrainPlayer',
      ids: ['base_mana_leech_rate_+%'],
      raw: [-70],
      values: [-70],
      section: 'static',
    }),
  );
  assert.ok(rule);
  const [rate, duration] = evaluateEquation(rule, [100, 1]) ?? [];
  assert.ok(Math.abs((rate ?? 0) - 30) < 1e-9);
  assert.ok(Math.abs((duration ?? 0) - 1 / 0.3) < 1e-9);
});

test('Cannibalism recovers its stated percent of maximum Life, and fixed Ward cost is not availability-clamped', () => {
  const recovery = resolveComponent(
    source({
      setId: 'SupportCannibalismPlayer',
      ids: ['support_cannibalism_recover_%_maximum_life_on_kill'],
      raw: [2],
      values: [2],
      gemType: 'support',
      section: 'static',
    }),
  );
  assert.ok(recovery);
  assert.deepEqual(evaluateEquation(recovery, [4000]), [80]);

  const ward = resolveComponent(
    source({
      setId: 'SupportOlrothsConvictionPlayer',
      ids: ['base_ward_cost_+'],
      raw: [500],
      values: [500],
      gemType: 'support',
      section: 'static',
    }),
  );
  assert.ok(ward);
  assert.deepEqual(evaluateEquation(ward, [300]), [500, 0]);
  assert.deepEqual(evaluateEquation(ward, [700]), [500, 1]);
});

test('signed less modifiers reduce Icicle Life and supported Glory requirements', () => {
  const life = resolveComponent(
    source({
      ids: ['support_icicle_ice_crystal_maximum_life_+%_final'],
      raw: [-50],
      values: [-50],
      gemType: 'support',
      section: 'static',
    }),
  );
  assert.ok(life);
  assert.deepEqual(evaluateEquation(life, [1000]), [500]);

  const glory = resolveComponent(
    source({
      ids: ['support_glory_required_+%_final'],
      raw: [-50],
      values: [-50],
      gemType: 'support',
      section: 'static',
    }),
  );
  assert.ok(glory);
  assert.deepEqual(evaluateEquation(glory, [100]), [50]);
  assert.equal(
    resolveComponent(
      source({
        ids: ['support_glory_required_+%_final'],
        raw: [50],
        values: [50],
        gemType: 'support',
        section: 'static',
      }),
    ),
    undefined,
  );
});

test('Pinnacle of Power and Bloodstone Lance more bonuses scale linearly per consumed charge or Lance', () => {
  const pinnacle = resolveComponent(
    source({
      setId: 'PinnacleOfPowerPlayer',
      section: 'static',
      ids: [
        'elemental_power_elemental_damage_+%_final_per_power_charge',
        'quality_stat_elemental_power_elemental_damage_+%_final_per_power_charge_is_gem',
      ],
      raw: [15, 1],
      values: [15, 1],
    }),
  );
  assert.ok(pinnacle);
  assert.deepEqual(evaluateEquation(pinnacle, [100, 3]), [145]);

  const lance = resolveComponent(
    source({
      setId: 'ShatteringSpitePlayer',
      section: 'static',
      ids: ['damage_per_bloodstone_lance_+%_final'],
      raw: [20],
      values: [20],
    }),
  );
  assert.ok(lance);
  assert.deepEqual(evaluateEquation(lance, [100, 3]), [160]);
});
