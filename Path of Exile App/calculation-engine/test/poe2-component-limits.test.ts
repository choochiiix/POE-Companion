import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveComponent } from '../poe2/components/limits.ts';
import { evaluateEquation, type ComponentSource } from '../poe2/components/rule.ts';
function source(
  ids: string[],
  values: number[],
  section: ComponentSource['section'] = 'static',
): ComponentSource {
  return {
    gemId: 'example',
    gemType: 'active',
    definitionId: 'example',
    setId: 'Player',
    types: [],
    level: 1,
    quality: 0,
    section,
    index: 0,
    ids,
    text: '',
    raw: values,
    values,
    base: {},
  };
}
test('final area modifier scales eligible subtotal', () => {
  const r = resolveComponent(source(['active_skill_area_of_effect_+%_final'], [25]));
  assert.ok(r);
  assert.deepEqual(evaluateEquation(r, [80]), [100]);
  assert.equal(
    resolveComponent(source(['active_skill_area_of_effect_+%_final'], [-100.1])),
    undefined,
  );
});
test('explicit limit modifier calculates capacity and rejects negative base inputs', () => {
  const r = resolveComponent(source(['base_limit_+'], [2]));
  assert.ok(r);
  assert.deepEqual(evaluateEquation(r, [3, 1]), [5, 4]);
  assert.equal(evaluateEquation(r, [-1, 0]), undefined);
});
test('radius decimetres yield metres, circular area and boundary inclusion', () => {
  const r = resolveComponent(source(['active_skill_base_area_of_effect_radius'], [24]));
  assert.ok(r);
  const out = evaluateEquation(r, [2.4]);
  assert.ok(out);
  assert.equal(out[0], 2.4);
  assert.equal(out[2]!, 1);
  assert.ok(Math.abs(out[1]! - 18.09557368467721) < 1e-12);
  assert.equal(evaluateEquation(r, [2.41])?.[2], 0);
});
test('paired area and count tuple applies both numeric operations', () => {
  const r = resolveComponent(
    source(
      ['active_skill_area_of_effect_+%_final', 'sand_disk_base_number_of_disks_to_create'],
      [50, 3],
    ),
  );
  assert.ok(r);
  assert.deepEqual(evaluateEquation(r, [100, 2]), [150, 5]);
});
test('unknown, compound unsupported, empty and non-finite tuples stay unavailable', () => {
  assert.equal(resolveComponent(source(['invented_limit'], [1])), undefined);
  assert.equal(
    resolveComponent(source(['base_limit_+', 'number_of_tornados_allowed'], [1, 2])),
    undefined,
  );
  assert.equal(resolveComponent(source(['base_limit_+'], [Infinity])), undefined);
  assert.equal(resolveComponent(source([], [])), undefined);
});
test('chance values produce expected additional events and reject over 100 percent', () => {
  const r = resolveComponent(source(['skill_additional_fissure_chance_%'], [20]));
  assert.ok(r);
  assert.deepEqual(evaluateEquation(r, [25]), [5]);
  assert.equal(resolveComponent(source(['skill_additional_fissure_chance_%'], [101])), undefined);
});
test('paired radius requires the display applicability flag to be true', () => {
  const ids = [
    'active_skill_base_area_of_effect_radius',
    'quality_display_active_skill_base_area_of_effect_radius_is_gem',
  ];
  assert.equal(resolveComponent(source(ids, [24, 0])), undefined);
  const r = resolveComponent(source(ids, [24, 1]));
  assert.ok(r);
  assert.deepEqual(evaluateEquation(r, [2]), [2.4, 1]);
});
test('channel stage and limit doubling computations enforce valid integer inputs', () => {
  const stages = resolveComponent(
    source(['gain_dangerous_resolve_stack_per_X_ms_channeling'], [1000]),
  );
  assert.ok(stages);
  assert.deepEqual(evaluateEquation(stages, [2999]), [2]);
  const doubled = resolveComponent(source(['skill_has_double_limit'], [1]));
  assert.ok(doubled);
  assert.deepEqual(evaluateEquation(doubled, [4, 3]), [8, 5]);
  assert.equal(resolveComponent(source(['skill_has_double_limit'], [0])), undefined);
});
test('per-stage radius, broken-seal increase and conditional more area use explicit counts and state', () => {
  const radius = resolveComponent(source(['winter_fusillade_radius_+_per_stage'], [2]));
  assert.ok(radius);
  assert.deepEqual(evaluateEquation(radius, [5, 3]), [0.6, 5.6]);
  const seals = resolveComponent(source(['skill_area_of_effect_+%_per_broken_seal'], [30]));
  assert.ok(seals);
  assert.deepEqual(evaluateEquation(seals, [100, 3, 10]), [90, 200]);
  const sprint = resolveComponent(
    source(['skill_area_of_effect_+%_final_if_sprinted_recently'], [32]),
  );
  assert.ok(sprint);
  assert.deepEqual(evaluateEquation(sprint, [100, 0]), [100]);
  assert.deepEqual(evaluateEquation(sprint, [100, 1]), [132]);
});
test('kill-scaled more area caps and section distinguishes base limit from quality bonus', () => {
  const r = resolveComponent(source(['viper_bite_serpent_area_on_kill_+%_final_magnitude'], [5]));
  assert.ok(r);
  assert.deepEqual(evaluateEquation(r, [100, 20]), [50, 150]);
  const base = resolveComponent(source(['base_maximum_seals_for_skill'], [3], 'static'));
  assert.ok(base);
  assert.deepEqual(evaluateEquation(base, [4, 0]), [0]);
  const quality = resolveComponent(source(['base_maximum_seals_for_skill'], [2], 'quality'));
  assert.ok(quality);
  assert.deepEqual(evaluateEquation(quality, [3, 4]), [5, 1]);
});
test('level-specific Hyena count, tame modifier cap and Parried prohibition are executable', () => {
  const hyenas = resolveComponent(source(['skill_hyena_cackle_size'], [12], 'level'));
  assert.ok(hyenas);
  assert.deepEqual(evaluateEquation(hyenas, [2]), [24]);
  const tame = resolveComponent(source(['display_tame_beast_mod_limit'], [1]));
  assert.ok(tame);
  assert.deepEqual(evaluateEquation(tame, [7]), [4]);
  const blocked = resolveComponent(source(['base_cannot_apply_parried'], [1]));
  assert.ok(blocked);
  assert.deepEqual(evaluateEquation(blocked, [2]), [0]);
});
test('less area, increased effect and conditional more retain correct units and signs', () => {
  const less = resolveComponent(source(['support_corrupting_cry_area_of_effect_+%_final'], [30]));
  assert.ok(less);
  assert.deepEqual(evaluateEquation(less, [100]), [70]);
  const effect = resolveComponent(source(['curse_effect_+%'], [20]));
  assert.ok(effect);
  assert.deepEqual(evaluateEquation(effect, [100, 0]), [20, 120]);
  const conditional = resolveComponent(
    source(['hexblast_area_of_effect_+%_final_while_curse_is_50%_expired'], [25]),
  );
  assert.ok(conditional);
  assert.deepEqual(evaluateEquation(conditional, [80, 1]), [100]);
});
test('conditional empowered-next-skill area and curse magnitude use their proper subtotal units', () => {
  const triskelion = resolveComponent(
    source(['triskelion_cascade_next_skill_area_of_effect_+%_final'], [250]),
  );
  assert.ok(triskelion);
  assert.deepEqual(evaluateEquation(triskelion, [100, 1]), [350]);
  assert.deepEqual(evaluateEquation(triskelion, [100, 0]), [100]);
  const blasphemy = resolveComponent(source(['support_blasphemy_curse_effect_+%_final'], [250]));
  assert.ok(blasphemy);
  assert.equal(blasphemy.outputs[0], 'Modified subtotal (% curse magnitude)');
  assert.deepEqual(evaluateEquation(blasphemy, [40]), [140]);
});
test('Raise Husk quality adds its scaled count to the pinned base cap', () => {
  const base = resolveComponent(source(['base_number_of_husks_allowed'], [10], 'static'));
  assert.ok(base);
  assert.deepEqual(evaluateEquation(base, [4, 0]), [6]);
  const quality = resolveComponent(source(['base_number_of_husks_allowed'], [2], 'quality'));
  assert.ok(quality);
  assert.deepEqual(evaluateEquation(quality, [10, 5]), [12, 7]);
});
