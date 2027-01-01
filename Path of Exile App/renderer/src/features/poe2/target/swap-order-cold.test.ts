import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { createDraft, structuredSnapshot } from '../item-editor/item-bridge.ts';
import { compareItemWithProtection } from '../decisions/compare.ts';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation.ts';
import { compareMetricEvidence } from '../metric-evidence.ts';
import { explainTwoStepSwapOrders, orderedSwapSteps, simulateSwapOrder } from './swap-order-model.ts';

const read = (name: string) => JSON.parse(readFileSync(new URL('../../../../public/poe2/' + name + '.json', import.meta.url), 'utf8'));
const items = read('items/items');
const catalog = parseCatalog(items);
const itemData = { catalog, uniques: items.uniques, augments: read('augments/index').entries };
const data = { items, tree: read('tree/tree'), characters: read('character/classes'), skills: read('skills/data') };
const seed = JSON.parse(readFileSync(new URL('../intelligence/doctor-supported-fixture.json', import.meta.url), 'utf8'));
const encounter = { penalty: -30, enemy: 0 };
const goals = { life: 3069, fire: 75, cold: 75, lightning: 75 };
const rolls = [31, 32, 33, 34, 35];
const expected = [
  { ringFirst: 71, bootsFirst: 75, beforeCap: 77 },
  { ringFirst: 72, bootsFirst: 75, beforeCap: 78 },
  { ringFirst: 73, bootsFirst: 75, beforeCap: 79 },
  { ringFirst: 74, bootsFirst: 75, beforeCap: 80 },
  { ringFirst: 75, bootsFirst: 75, beforeCap: 81 },
];

function exactItem(baseName: string, modifiers: Array<{ id: string; values: Record<string, number> }>) {
  const base = catalog.bases.find(row => row.name === baseName);
  assert.ok(base, 'Pinned catalog contains ' + baseName);
  const draft = createDraft(itemData, base.id, 82);
  return structuredSnapshot(itemData, { ...draft, modifiers }).item;
}

const boots = exactItem('Rough Greaves', [
  { id: 'IncreasedLife8', values: { base_maximum_life: 120 } },
  { id: 'Strength7', values: { additional_strength: 28 } },
  { id: 'FireResist6', values: { 'base_fire_damage_resistance_%': 35 } },
  { id: 'ColdResist1', values: { 'base_cold_damage_resistance_%': 6 } },
]);
const oldBoots = exactItem('Rough Greaves', [
  { id: 'IncreasedLife7', values: { base_maximum_life: 110 } },
  { id: 'Strength7', values: { additional_strength: 30 } },
  { id: 'FireResist6', values: { 'base_fire_damage_resistance_%': 35 } },
]);
const current = {
  ...seed,
  equipment: {
    ...seed.equipment,
    boots: oldBoots,
    'ring-two': exactItem('Iron Ring', [
      { id: 'IncreasedLife7', values: { base_maximum_life: 110 } },
      { id: 'Strength7', values: { additional_strength: 30 } },
      { id: 'ColdResist6', values: { 'base_cold_damage_resistance_%': 35 } },
    ]),
  },
};

const value = (build: typeof seed, metric: string) => {
  const evaluation = evaluateBuild(build, data, encounter.penalty, encounter.enemy);
  assert.equal(evaluateBuildMetricEligibility(evaluation, metric).status, 'eligible', metric);
  if (metric === 'resources.life') return evaluation.result.resources.life.value;
  return evaluation.result.resistances.cold.effective;
};

test('all ten Cold swap stages use real items, compareItem, sequence simulation, and fresh evaluations', () => {
  for (const [rollIndex, cold] of rolls.entries()) {
    const ring = exactItem('Iron Ring', [
      { id: 'IncreasedLife8', values: { base_maximum_life: 120 } },
      { id: 'Strength7', values: { additional_strength: 28 } },
      { id: 'ColdResist6', values: { 'base_cold_damage_resistance_%': cold } },
    ]);
    const target = { ...current, equipment: { ...current.equipment, 'ring-two': ring, boots } };
    const source = structuredClone(current);
    assert.equal(value(source, 'resources.life'), 3068);
    assert.equal(value(source, 'resistances.cold'), 75);
    const plan = orderedSwapSteps(source, target);
    assert.deepEqual(plan.map(row => row.slot).sort(), ['boots', 'ring-two']);
    const cases = [
      { order: [plan.find(row => row.slot === 'ring-two')!, plan.find(row => row.slot === 'boots')!], firstCold: expected[rollIndex].ringFirst },
      { order: [plan.find(row => row.slot === 'boots')!, plan.find(row => row.slot === 'ring-two')!], firstCold: expected[rollIndex].bootsFirst },
    ];
    const evaluatedOrders: Array<ReturnType<typeof simulateSwapOrder>['stages']> = [];
    for (const { order, firstCold } of cases) {
      const result = simulateSwapOrder(source, order, new Set(), (build, set) =>
        evaluateBuild({ ...build, weaponSet: set }, data, encounter.penalty, encounter.enemy));
      assert.equal(result.stages.length, 2);
      let sequential = source;
      for (const [index, stage] of result.stages.entries()) {
        assert.equal(stage.state, 'applied');
        const fresh = evaluateBuild({ ...stage.build!, weaponSet: stage.set }, data, encounter.penalty, encounter.enemy);
        assert.equal(evaluateBuildMetricEligibility(fresh, 'resources.life').status, 'eligible');
        assert.equal(evaluateBuildMetricEligibility(fresh, 'resistances.cold').status, 'eligible');
        const freshLife = fresh.result.resources.life.value;
        const freshCold = fresh.result.resistances.cold;
        assert.equal(freshLife, index === 0 ? 3074 : 3080);
        assert.equal(freshCold.effective, index === 0 ? firstCold : 75);
        assert.equal(fresh.result.resistances.fire.effective, 75);
        assert.equal(fresh.result.resistances.lightning.effective, 75);
        const lifeEvidence = compareMetricEvidence(stage.beforeEvaluation!, fresh, 'resources.life');
        assert.equal(lifeEvidence.delta, 6);
        assert.ok(lifeEvidence.added.length > 0);
        assert.ok(lifeEvidence.removed.length > 0);
        assert.equal(value(stage.build!, 'resources.life'), freshLife);
        assert.equal(value(stage.build!, 'resistances.cold'), freshCold.effective);
        const direct = compareItemWithProtection(sequential, stage.step.target!, stage.step.slot, data, encounter, goals, true);
        assert.deepEqual(direct.build, stage.build);
        assert.deepEqual(direct.checks.map(row => [row.key, row.before, row.value]), [
          ['life', index === 0 ? 3068 : 3074, freshLife],
          ['fire', 75, 75], ['cold', index === 0 ? 75 : firstCold, freshCold.effective], ['lightning', 75, 75],
        ]);
        assert.equal(stage.breaksSequence, false);
        assert.equal(stage.requirements.length, 0);
        sequential = stage.build!;
      }
      assert.equal(result.stages[1].resistances.find(row => row.type === 'cold')?.before.uncapped,
        order[0].slot === 'boots' ? 81 : expected[rollIndex].ringFirst);
      assert.equal(result.stages[1].resistances.find(row => row.type === 'cold')?.after.uncapped,
        expected[rollIndex].beforeCap);
      assert.equal(value(result.draft, 'resources.life'), 3080);
      assert.equal(value(result.draft, 'resistances.cold'), 75, JSON.stringify({
        roll: cold, order: order.map(row => row.slot), last: result.stages.at(-1)?.resistances.find(row => row.type === 'cold'),
      }));
      evaluatedOrders.push(result.stages);
    }
    if (cold === 31) assert.equal(explainTwoStepSwapOrders(evaluatedOrders[0]!, evaluatedOrders[1]!),
      'Equipping Iron Ring first leaves Cold resistance at 71%; equipping Rough Greaves first leaves it at 75%. ' +
      'Both orders finish at 3080 Life and 77% Cold before the 75% cap (75% effective). ' +
      'The first order temporarily opens the Cold cap and restores it on the second step.');
  }
});

test('swap preview keeps real requirement failures and unknown modifiers visible', () => {
  const ring = exactItem('Iron Ring', [
    { id: 'IncreasedLife8', values: { base_maximum_life: 120 } },
    { id: 'Strength7', values: { additional_strength: 28 } },
    { id: 'ColdResist6', values: { 'base_cold_damage_resistance_%': 31 } },
  ]);
  const invalid = { ...ring, requirements: { ...(ring.requirements as Record<string, number>), strength: 999 } };
  const target = { ...current, equipment: { ...current.equipment, 'ring-two': invalid, boots } };
  const steps = orderedSwapSteps(current, target);
  const result = simulateSwapOrder(current, steps, new Set(), (build, set) =>
    evaluateBuild({ ...build, weaponSet: set }, data, encounter.penalty, encounter.enemy));
  assert.equal(result.stages.find(row => row.step.slot === 'ring-two')?.requirements.some(row => row.change === 'opened'), true);

  const unknown = { ...ring, explicit: [...(ring.explicit as Array<Record<string, unknown>>), {
    id: 'unknown:modifier', text: 'Unknown modifier from an unfamiliar source',
    stats: [{ id: 'unsupported_stat_from_unknown_source', value: 7 }],
  }] };
  const unknownTarget = { ...current, equipment: { ...current.equipment, 'ring-two': unknown } };
  const unknownSteps = orderedSwapSteps(current, unknownTarget);
  const unknownResult = simulateSwapOrder(current, unknownSteps, new Set(), (build, set) =>
    evaluateBuild({ ...build, weaponSet: set }, data, encounter.penalty, encounter.enemy));
  const cold = unknownResult.stages[0].resistances.find(row => row.type === 'cold');
  assert.equal(cold?.cap, 'unverified');
  assert.equal(cold?.delta, null);
});
