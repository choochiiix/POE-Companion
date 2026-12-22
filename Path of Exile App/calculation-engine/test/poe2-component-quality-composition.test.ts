import test from 'node:test';
import assert from 'node:assert/strict';
import { componentFixture } from './poe2-component-fixture.ts';
import { evaluateComponent, matchComponent } from '../poe2/components/registry.ts';
import type { ComponentCalculation } from '../poe2/components/registry.ts';

// The expected numbers below are hand-derived from the pinned raw/base columns,
// rather than from the resolver or its formula text. All are level 1, 20 quality.
const cases = [
  { set:'ClusterTrapBombletPlayer', ids:'base_number_of_projectiles|base_skill_detonation_time', domain:'trajectories', raw:[150,25000], values:[3,500], base:[15,3000], inputs:[15], expected:[18,3.5] },
  { set:'ExplosiveConcoctionSecondPlayer', ids:'explosive_concoction_number_of_secondary_projectiles', domain:'trajectories', raw:[100], values:[2], base:[4], inputs:[10], expected:[6] },
  { set:'VineArrowFlowerPlayer', ids:'poison_vine_arrow_vine_stored_poison_damage_+%_final', domain:'trajectories', raw:[500], values:[10], base:[-50], inputs:[1000], expected:[600] },
  { set:'DetonateLivingExplodePlayer', ids:'corpse_explosion_monster_life_permillage_physical', domain:'actors', raw:[1000], values:[20], base:[66], inputs:[1000], expected:[86] },
  { set:'HeraldOfBloodExplosionPlayer', ids:'skill_herald_bleeding_enemies_explode_for_%_blood_loss_as_unscalable_physical_damage', domain:'ailment', raw:[200], values:[4], base:[15], inputs:[1000], expected:[190] },
  { set:'AcidicConcoctionPlayer', ids:'active_skill_base_area_of_effect_radius', domain:'limits', raw:[200], values:[4], base:[18], inputs:[2.2], expected:[2.2,Math.PI * 2.2 ** 2,1] },
  { set:'SacrificePlayer', ids:'harvester_minion_resummon_speed_+%_final', domain:'timing', raw:[250], values:[5], base:[-59], inputs:[100], expected:[46] },
  { set:'BloodBoilPlayer', ids:'blood_boil_phys_damage_per_minute_%_corrupted_blood', domain:'timing', raw:[500], values:[10], base:[10], inputs:[600,2,2], expected:[4,4] },
] as const;

function assertValues(calculation: ComponentCalculation, inputs: readonly number[], expected: readonly number[]) {
  const result = evaluateComponent(calculation, true, inputs);
  assert.equal(result.state, 'calculated');
  if (result.state !== 'calculated') return;
  assert.equal(result.values.length, expected.length);
  expected.forEach((value, i) => assert.ok(Math.abs(result.values[i]! - value) < 1e-9,
    `output ${i}: expected ${value}, got ${result.values[i]}`));
}

for (const row of cases) test(`pinned quality composition: ${row.set}`, () => {
  const { source } = componentFixture(row.set, row.ids, 1, 20, row.set === 'ClusterTrapBombletPlayer' ? 'alternate-quality' : 'quality');
  assert.deepEqual(source.raw, row.raw);
  assert.deepEqual(source.values, row.values);
  assert.deepEqual(source.ids.map(id => source.base[id] ?? null), row.base);
  const result = matchComponent(source);
  assert.ok(result);
  assert.equal(result.domain, row.domain);
  assertValues(result, row.inputs, row.expected);
});

test('same-domain increment-only Cluster Trap result fails the numeric control', () => {
  const row = cases[0];
  const { source } = componentFixture(row.set, row.ids, 1, 20, 'alternate-quality');
  const actual = matchComponent(source);
  assert.ok(actual); assert.equal(actual.domain, 'trajectories');
  const wrong: ComponentCalculation = { ...actual, equation: { ...actual.equation, run: () => [18, 0.5] } };
  assert.throws(() => assertValues(wrong, row.inputs, row.expected), /expected 3.5/);
});

test('signed quality is truncated toward zero, then added to the selected radius', () => {
  const id = 'active_skill_base_secondary_area_of_effect_radius';
  const first = componentFixture('HollowFocusPlayer', id, 1, 1, 'quality').source;
  const twenty = componentFixture('HollowFocusPlayer', id, 1, 20, 'quality').source;
  assert.deepEqual(first.raw, [-200]); assert.deepEqual(first.values, [0]);
  assert.deepEqual(twenty.values, [-4]); assert.equal(twenty.base[id], 30);
  const a = matchComponent(first), b = matchComponent(twenty);
  assert.ok(a); assert.ok(b);
  assertValues(a, [2.9], [3, Math.PI * 9, 1]);
  assertValues(b, [2.9], [2.6, Math.PI * 2.6 ** 2, 0]);
});

test('missing bases are labelled as increments and never presented as totals', () => {
  const missing = [
    ['VineArrowPlayer','poison_vine_arrow_vine_stored_poison_damage_+%_final',[1000],[100]],
    ['DetonateLivingPlayer','corpse_explosion_monster_life_permillage_physical',[1000],[20]],
    ['HeraldOfBloodPlayer','skill_herald_bleeding_enemies_explode_for_%_blood_loss_as_unscalable_physical_damage',[1000],[40]],
  ] as const;
  for (const [set, id, inputs, expected] of missing) {
    const { source } = componentFixture(set,id,1,20,'quality');
    assert.equal(source.base[id], undefined, set);
    const result = matchComponent(source); assert.ok(result, set);
    assert.match(result.equation.scope + ' ' + result.equation.outputs.join(' '), /increment|additional|added/i, set);
    assertValues(result,inputs,expected);
  }
});

test('Explosive Concoction requires an entered pre-quality cap for a bounded scenario', () => {
  const id = 'explosive_concoction_number_of_secondary_projectiles';
  const source = componentFixture('ExplosiveConcoctionPlayer', id, 1, 20, 'quality').source;
  assert.equal(source.base[id], undefined);
  assert.deepEqual(source.values, [2]);
  const result = matchComponent(source); assert.ok(result);
  assert.deepEqual(result.equation.inputs.map(input => input.label), ['Assumed pre-quality projectile cap', 'Ignited enemies']);
  assert.match(result.equation.outputs[0]!, /Scenario.*entered base cap/i);
  assert.equal(evaluateComponent(result, true, []).state, 'invalid');
  assert.equal(evaluateComponent(result, true, [4]).state, 'invalid');
  assert.equal(evaluateComponent(result, undefined, [4, 5]).state, 'unconfirmed');
  assertValues(result, [4, 5], [5]);
  assertValues(result, [4, 7], [6]);
  assertValues(result, [1, 7], [3]);
});

test('missing radius requires an entered pre-quality radius for a bounded scenario', () => {
  const id = 'active_skill_base_area_of_effect_radius';
  const source = componentFixture('AcidicConcoctionCloudPlayer', id, 1, 20, 'quality').source;
  assert.equal(source.base[id], undefined);
  assert.deepEqual(source.values, [4]);
  const result = matchComponent(source); assert.ok(result);
  assert.deepEqual(result.equation.inputs.map(input => input.label), ['Known pre-quality radius (m)', 'Distance from centre (m)']);
  assert.match(result.equation.scope, /supplied pre-quality radius.*base radius unavailable/i);
  assert.match(result.equation.outputs[0]!, /Scenario radius/i);
  assert.equal(evaluateComponent(result, true, []).state, 'invalid');
  assert.equal(evaluateComponent(result, true, [2]).state, 'invalid');
  assert.equal(evaluateComponent(result, undefined, [2, 2.3]).state, 'unconfirmed');
  assertValues(result, [2, 2.3], [2.4, Math.PI * 2.4 ** 2, 1]);
  assertValues(result, [3, 3.5], [3.4, Math.PI * 3.4 ** 2, 0]);
  const signedId = 'active_skill_base_secondary_area_of_effect_radius';
  const signed = componentFixture('HollowFocusNovaPlayer', signedId, 1, 20, 'quality').source;
  assert.equal(signed.base[signedId], undefined); assert.deepEqual(signed.values, [-4]);
  const signedResult = matchComponent(signed); assert.ok(signedResult);
  assert.equal(evaluateComponent(signedResult, true, []).state, 'invalid');
  assert.equal(evaluateComponent(signedResult, true, [0.3, 0]).state, 'invalid');
  assertValues(signedResult, [2, 1.5], [1.6, Math.PI * 1.6 ** 2, 1]);
});
