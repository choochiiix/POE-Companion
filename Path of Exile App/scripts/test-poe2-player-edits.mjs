import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { loadPlayerData, playerBuilds, read, roundTrip } from './poe2-player-corpus.mjs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';
import { compareMetricEvidence, explainMetric } from '../renderer/src/features/poe2/metric-evidence.ts';
import { compareItemWithProtection } from '../renderer/src/features/poe2/decisions/compare.ts';
import { timedActionFacts } from '../renderer/src/features/poe2/timed-action-facts.ts';
import { evaluateTimedActionWindow } from '../calculation-engine/poe2/action-window.ts';
import { mergePoe2Build } from '../renderer/src/features/poe2/platform.ts';

const data = loadPlayerData();
const kits = new Map([...playerBuilds(data)].map(row => [row.name, row]));
const source = kits.get('Monk/Ice Nova');
const base = structuredClone(source.levelled);
Object.assign(base.poe2Skills[0], { skillInfusion: 'none', nearFrostbolt: false });
const gear = read('renderer/src/features/poe2/intelligence/doctor-supported-fixture.json');
const node = data.tree.nodes[data.tree.classStartNodeIds.Monk].links.find(id =>
  data.tree.nodes[id] && !data.tree.nodes[id].ascendancyId && data.tree.nodes[id].type !== 'masteryMarker');
const encounter = { penalty: -30, enemy: 0 };
const evaluate = (b, d, enemy = 0) => evaluateBuild(b, d, 0, enemy);
const metrics = ['resources.life', 'resistances.cold', 'reservation.remaining', 'offence.averageHit', 'offence.dps'];

function answer({ build, enemy, windowMs, mana }, catalog) {
  const e = evaluate(roundTrip(build), catalog, enemy);
  const copy = structuredClone(e);
  const facts = timedActionFacts(e);
  const trace = metrics.map(id => explainMetric(e, id));
  const window = facts.status === 'ready' ? evaluateTimedActionWindow({ ...facts, windowMs, startingMana: mana,
    manaPerSecond: 0, actor: 'player', target: 'one enemy', action: facts.skillName, part: '1', cause: 'cast' }) : null;
  assert.deepEqual(e, copy, 'tracing mutated the evaluation');
  return { e, trace, window, changes: metrics.map(id => compareMetricEvidence(evaluate(base, catalog), e, id)) };
}

test('seed 0x3179e492 · fresh catalogs, one edit and its inverse under a reused logical build ID', () => {
  let seed = 0x3179e492;
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
  const inputs = { build: base, enemy: 0, windowMs: 4000, mana: 14 };
  const original = answer(inputs, data);
  const choices = [
    ['level', x => x.build.level = 3],
    ['gem', x => x.build.poe2Skills[0].level = 2],
    ['quality', x => x.build.poe2Skills[0].quality = 20],
    ['support', x => x.build.poe2Skills[0].supports = ['Metadata/Items/Gem/SupportGemRapidCasting']],
    ['origin', x => x.build.poe2Skills[0].nearFrostbolt = true],
    ['tree', x => x.build.tree.allocatedNodeIds = [node]],
    ['set', x => x.build.weaponSet = 2],
    ['inactive', x => x.build.weaponSets['2'] = structuredClone(kits.get('Huntress/Twister').start.weaponSets['1'])],
    ['enemy', x => x.enemy = 50],
    ['window', x => x.windowMs = 2000],
    ['resource', x => x.mana = 7],
    ['reward', x => x.build.calculation.campaignRewards['act1.king-in-mists.spirit'] = 'present'],
  ];
  const only = process.env.POE2_EDIT;
  if (only) assert.ok(choices.some(([id]) => id === only), 'Unknown POE2_EDIT');
  while (choices.length) {
    const [id, edit] = choices.splice(rng() % choices.length, 1)[0];
    if (only && id !== only) continue;
    const state = structuredClone(inputs);
    edit(state);
    const actual = answer(state, data);
    assert.deepEqual(actual, answer(structuredClone(state), loadPlayerData()), 'replay POE2_EDIT=' + id);
    if (id === 'inactive') assert.deepEqual(actual.e.result, original.e.result);
    if (id === 'enemy') assert.equal(actual.window.damage, original.window.damage / 2);
    if (id === 'resource') assert.equal(actual.window.paidUses, 1);
    if (id === 'window') assert.equal(actual.window.completedUses, 1);
    assert.deepEqual(answer(inputs, data), original, 'restore after ' + id);
  }
  const next = { ...data, snapshotId: data.snapshotId + '-changed' };
  assert.equal(compareMetricEvidence(original.e, evaluate(base, next), 'resources.life').delta, null);
  const second = structuredClone(base);
  second.poe2Skills[0].groupId = 'a different socket';
  assert.equal(compareMetricEvidence(original.e, evaluate(second, data), 'offence.dps').delta, null);
  assert.equal(compareMetricEvidence(original.e, evaluate(second, data), 'resources.life').delta, 0);
});

test('item instance, independent order, cap, protected goals and restoration use fresh decision inputs', () => {
  const item = structuredClone(gear.equipment['ring-two']);
  const pristine = structuredClone(gear);
  const decide = (d, goals, protect) => compareItemWithProtection(gear, item, 'ring-two', d, encounter, goals, protect);
  for (const cold of [35, 34, 36, 35]) {
    item.explicit[2].text = '+' + cold + '% to Cold Resistance';
    for (const protect of [true, false]) {
      const goals = { life: 3068, cold: 75 };
      const actual = decide(data, goals, protect);
      assert.deepEqual(actual, decide(loadPlayerData(), goals, protect));
      assert.equal(actual.status, cold < 35 ? 'miss' : 'met');
      assert.equal(decide(data, { ...goals, life: 3069 }, protect).status, 'miss');
    }
  }
  const reordered = { ...gear, equipment: Object.fromEntries(Object.entries(gear.equipment).reverse()) };
  const a = evaluateBuild(gear, data, -30, 0);
  const b = evaluateBuild(reordered, data, -30, 0);
  assert.deepEqual(a.result.resources, b.result.resources);
  assert.deepEqual(a.result.resistances, b.result.resistances);
  assert.deepEqual(gear, pristine);
});

test('unverified imports and copied markers cannot supply missing facts, direct starts can record only known rewards', () => {
  const direct = source.direct;
  const assumed = roundTrip({ ...direct, calculation: { campaignRewards: base.calculation.campaignRewards } });
  const levelled = evaluate(base, data);
  const complete = evaluate(assumed, data);
  const imported = evaluate({ ...base, name: 'Locally renamed', pobSource: { omissions: [] } }, data);
  assert.equal(imported.legality.passives, 'unknown');
  assert.equal(evaluateBuildMetricEligibility(evaluate(direct, data), 'resources.life').status, 'unknown');
  assert.equal(evaluateBuildMetricEligibility(complete, 'resources.life').status, 'eligible');
  assert.equal(complete.result.resources.life.value, levelled.result.resources.life.value);
  const allocated = roundTrip({ ...base, tree: { ...base.tree, allocatedNodeIds: [node] } });
  const reduced = roundTrip(mergePoe2Build(allocated, { level: 1 }));
  assert.deepEqual(reduced.tree.allocatedNodeIds, [node]);
  assert.equal(evaluate(reduced, data).legality.passives, 'unknown');
  assert.deepEqual(evaluate(roundTrip(mergePoe2Build(reduced, { level: 2 })), data), evaluate(allocated, data));
  assert.throws(() => roundTrip({ ...base, tree: { ...base.tree, pointBudgetProvenance: 'controlled-level-only' } }));
  for (const level of [0, 101, 2.1, Infinity, NaN]) assert.throws(() => roundTrip({ ...base, level }));
  const unlevelled = { ...base };
  delete unlevelled.level;
  assert.notEqual(evaluateBuildMetricEligibility(evaluate(unlevelled, data), 'resources.life').status, 'eligible');
});

test('independent oracle rejects six faults even with valid units', () => {
  const oracle = value => {
    assert.deepEqual(value.life, [54, 'Life']);
    assert.equal(value.unresolved, null);
    assert.equal(value.requirement, 'illegal');
    assert.deepEqual(value.order, ['start','payment','release','impact']);
    assert.deepEqual(value.recalculated, [42, 'Life']);
    assert.equal(value.dps, 'unknown');
  };
  const blocked = structuredClone(base);
  blocked.weaponSets['1']['main-hand'].requirements.strength = 999;
  const initial = answer({ build: base, enemy: 0, windowMs: 4000, mana: 14 }, data);
  const spark = evaluate(kits.get('Witch/Spark').start, data);
  const actual = {
    life: [initial.e.result.resources.life.value, 'Life'],
    unresolved: evaluate(kits.get('Witch/Contagion').start, data).result.offence,
    requirement: evaluate(blocked, data).legality.equipment,
    order: initial.window.events.slice(0,4).map(row => row.phase),
    recalculated: [evaluate(source.start, data).result.resources.life.value, 'Life'],
    dps: evaluateBuildMetricEligibility(spark, 'offence.dps').status,
  };
  oracle(actual);
  for (const fault of [{ life: [66,'Life'] }, { unresolved: 0 }, { requirement: 'verified' },
    { order: ['start','impact','payment','release'] }, { recalculated: actual.life }, { dps: 'eligible' }]) {
    assert.throws(() => oracle({ ...actual, ...fault }), assert.AssertionError);
  }
});

test('every level boundary uses an increasing connected Monk tree, with lower level and refund replay', () => {
  const root = data.tree.classStartNodeIds.Monk;
  const path = [root];
  const seen = new Set(path);
  for (const id of path) {
    for (const next of data.tree.nodes[id].links) {
      const n = data.tree.nodes[next];
      if (!n || seen.has(next) || n.type === 'classStart' || n.type === 'masteryMarker' || n.ascendancyId) continue;
      seen.add(next);
      path.push(next);
    }
    if (path.length > 100) break;
  }
  assert.ok(path.length > 100);
  const passiveBuild = (level, spent) => {
    const allocatedNodeIds = path.slice(1, spent + 1);
    const attributeSelections = Object.fromEntries(allocatedNodeIds.filter(id =>
      data.tree.nodes[id].isGenericAttribute).map(id => [id, 'strength']));
    return roundTrip({ ...base, level, tree: { ...base.tree, allocatedNodeIds, attributeSelections } });
  };
  for (let level = 1; level <= 100; level++) {
    const allowed = passiveBuild(level, level - 1);
    const over = passiveBuild(level, level);
    const current = evaluate(allowed, data);
    assert.equal(current.legality.passives, 'verified', 'level ' + level);
    assert.equal(current.context.progression.budgets.passive.allocated, level - 1);
    assert.equal(evaluate(over, data).legality.passives, 'unknown', 'over at level ' + level);
    assert.deepEqual(evaluate(roundTrip(mergePoe2Build(over, { tree: allowed.tree })), data), current);
  }
  const saved = passiveBuild(2, 1);
  const other = roundTrip(mergePoe2Build(saved, { className: 'Warrior' }));
  assert.equal(other.tree.allocatedNodeIds.length, 0);
  assert.equal(evaluate(other, data).legality.passives, 'verified');
  const restored = roundTrip(mergePoe2Build(other, { className: 'Monk' }));
  assert.deepEqual(restored.tree.allocatedNodeIds, saved.tree.allocatedNodeIds);
  assert.deepEqual(evaluate(restored, data), evaluate(saved, data));
  assert.equal(evaluate({ ...saved, tree: { ...saved.tree, allocatedNodeIds: [path.at(-1)] } }, data)
    .legality.passives, 'illegal');
});

test('a complete verified input retains its constraints, a copied permission or a missing budget cannot replace them', () => {
  const imported = roundTrip(gear);
  for (const level of [100, 99, 100]) {
    const build = roundTrip(mergePoe2Build(imported, { level }));
    assert.equal(evaluate(build, data).legality.passives, 'verified');
    const conflicting = structuredClone(build);
    conflicting.tree.passivePointBudget = 0;
    assert.equal(evaluate(conflicting, data).legality.passives, 'illegal');
    const unverified = structuredClone(build);
    unverified.tree.pointBudgetProvenance = 'unverified';
    unverified.pobSource = { omissions: [] };
    assert.equal(evaluate(unverified, data).legality.passives, 'unknown');
  }
});

test('all 16 historical benchmark inputs, results and legality match 3179e492', () => {
  // Captured by replaying the original revision. The full benchmark also includes
  // presentation notes and selection/progression context, which have changed.
  const fixture = read('calculation-engine/poe2/validation/reference-driven/phase33-melee-support-inputs.json')
    .fixtures[0].companionBuild;
  const { characters, items, skills, tree } = data;
  const digest = createHash('sha256');
  for (let i = 0; i < 16; i++) {
    const { input, result, legality } = evaluateBuild(
      { ...fixture, level: fixture.level + i }, { characters, items, skills, tree });
    digest.update(JSON.stringify({ input, result, legality }));
  }
  assert.equal(digest.digest('hex'), 'fcfea2c11b95bd827f50a6c9f18f94dfc13d05e5259aff0519c9b7f0292ce62c');
});
