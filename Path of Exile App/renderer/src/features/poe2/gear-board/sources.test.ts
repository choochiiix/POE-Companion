import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateBuild } from '../evaluation.ts';
import type { Poe2EquipmentSlot } from '../character-model.ts';
import type { Poe2Contribution } from '../../../../../calculation-engine/poe2/model.ts';
import { poe2CampaignRewardIds } from '../../../../../calculation-engine/poe2/model.ts';
import { gearBoardRows } from './model.ts';
import { gearSources } from './sources.ts';

const data = {
  characters: { classes: [{ name: 'Warrior', ascendancies: [], baseStats: {
    life: 16, mana: 30, strength: 15, dexterity: 7, intelligence: 7,
  } }] },
  items: { bases: [] },
};

type Modifier = Omit<Poe2Contribution, 'sourceId'> & { sourceId?: string };
type Item = { itemId: string; name: string; modifiers?: Modifier[] };

function item(name: string, modifiers: Modifier[] = []): Item {
  return { name, itemId: name, modifiers };
}

function evaluated(equipment: Partial<Record<Poe2EquipmentSlot, Item>> = {}, weaponSets?: Record<string, Record<string, Item>>) {
  const build = { className: 'Warrior', level: 20, equipment,
    calculation: { campaignRewards: Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) },
    ...(weaponSets ? { weaponSets } : {}) };
  const board = gearBoardRows(build, []);
  return { board, evaluation: evaluateBuild(build, data) };
}

function source(slot: string, id: string, stat: string, kind: Poe2Contribution['kind'], value: number,
  extra: Partial<Poe2Contribution> = {}): Modifier {
  return { sourceId: slot, id, stat: stat as Poe2Contribution['stat'], kind, value, ...extra };
}

test('Life trace sums repeated direct rolls and excludes attributes and scaling', () => {
  const { board, evaluation: engineEvaluation } = evaluated({
    'ring-one': item('Twin Ring', [
      source('', 'life-a', 'life', 'BASE', 23), source('', 'life-b', 'life', 'BASE', 7),
      source('', 'life-scale', 'life', 'INC', 12),
      source('', 'life-strength', 'life', 'BASE', 2, { perAttribute: { attribute: 'strength', divisor: 5 } }),
    ]),
    helmet: item('Crown', [source('', 'life-negative', 'life', 'BASE', -5)]),
  });
  const evaluation = structuredClone(engineEvaluation);
  Object.assign(evaluation.result.resources.life.breakdown!, { contributions: [
    { sourceId: 'equipment:ring-one', id: 'life-a', stat: 'life', kind: 'BASE', value: 23 },
    { sourceId: 'equipment:ring-one', id: 'life-b', stat: 'life', kind: 'BASE', value: 7 },
    { sourceId: 'equipment:ring-one', id: 'life-scale', stat: 'life', kind: 'INC', value: 12 },
    { sourceId: 'equipment:ring-one', id: 'life-strength', stat: 'life', kind: 'BASE', value: 2,
      perAttribute: { attribute: 'strength', divisor: 5 } },
    { sourceId: 'equipment:helmet', id: 'life-negative', stat: 'life', kind: 'BASE', value: -5 },
  ] });
  const result = gearSources(board, evaluation).life;
  assert.equal(result.total, 25);
  assert.deepEqual(result.sources, [
    { slot: 'ring-one', amount: 30 }, { slot: 'helmet', amount: -5 },
  ]);
  assert.ok(result.notes.some(note => note.includes('Increased Life scaling')));
  assert.ok(result.notes.some(note => note.includes('derived or local Life')));
});

test('engine-backed elemental traces count flat, negative, cap, scaling and repeated rolls by slot', () => {
  const { board, evaluation } = evaluated({
    'ring-one': item('Shared Ring', [
      source('', 'cold-a', 'coldResistance', 'BASE', 18),
      source('', 'cold-b', 'coldResistance', 'BASE', -4),
      source('', 'cold-scale', 'coldResistance', 'INC', 25),
      source('', 'cold-cap', 'coldMaximumResistance', 'BASE', 2),
    ]),
    'ring-two': item('Shared Ring', [source('', 'all-cold', 'coldResistance', 'BASE', 12)]),
  });
  const result = gearSources(board, evaluation).cold;
  assert.equal(result.total, 26);
  assert.deepEqual(result.sources, [
    { slot: 'ring-one', amount: 14 }, { slot: 'ring-two', amount: 12 },
  ]);
  assert.ok(result.notes.some(note => note.includes('Increased cold resistance scaling')));
  assert.ok(result.notes.some(note => note.includes('cold maximum resistance')));
  assert.equal(gearSources(board, evaluation).fire.total, null,
    'unverified equipment must not turn a partial resistance value into zero');
});

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const monk = read('../intelligence/doctor-supported-fixture.json');
const pinned = {
  items: read('../../../../public/poe2/items/items.json'),
  characters: read('../../../../public/poe2/character/classes.json'),
  tree: read('../../../../public/poe2/tree/tree.json'),
  skills: read('../../../../public/poe2/skills/data.json'),
};

test('Monk totals come from the active build and equal Cold rolls follow canonical slot order', () => {
  const before = JSON.stringify(monk);
  const evaluation = evaluateBuild(monk, pinned, -30);
  const result = gearSources(gearBoardRows(monk, []), evaluation);
  assert.equal(result.life.total, 880);
  assert.equal(evaluation.result.resources.life.value, 3068);
  assert.equal(result.cold.total, 105);
  assert.deepEqual(result.cold.issues, []);
  assert.deepEqual(result.cold.sources.map(source => source.slot), ['body-armour', 'belt', 'ring-two']);
  assert.equal(evaluation.result.resistances.cold.uncapped, 75);
  assert.equal(JSON.stringify(monk), before);
});

test('real all-element expansion, repeated rolls and a cap count once per direct contribution', () => {
  const ring = { ...monk.equipment['ring-one'], explicit: [
    '+12% to all Elemental Resistances', '+5% to Cold Resistance', '+5% to Cold Resistance',
    '+3% to maximum Cold Resistance', '+10 to maximum Life', '8% increased maximum Life',
  ] };
  const build = { ...monk, equipment: { 'ring-one': ring }, weaponSets: {} };
  const evaluated = evaluateBuild(build, pinned);
  const result = gearSources(gearBoardRows(build, []), evaluated);
  assert.equal(result.cold.total, 22);
  assert.equal(result.fire.total, 12);
  assert.equal(result.lightning.total, 12);
  assert.equal(result.chaos.total, 0);
  assert.equal(result.life.total, 10);
  assert.equal(evaluated.result.resistances.cold.maximum, 78);
  assert.deepEqual(result.cold.issues, []);
});

test('retained inactive Ring 3 does not contribute after refund and reappears on reallocation', () => {
  const build = { className: 'Huntress', ascendancy: 'Ritualist', level: 100,
    equipment: { 'ring-three': monk.equipment['ring-two'] } };
  for (const allocatedNodeIds of [['34785'], [], ['34785']]) {
    const current = { ...build, tree: { allocatedNodeIds } };
    const board = gearBoardRows(current, []);
    const cold = gearSources(board, evaluateBuild(current, pinned)).cold;
    assert.equal(board.occupied, allocatedNodeIds.length);
    assert.equal(cold.total, allocatedNodeIds.length ? 35 : 0);
    assert.equal(cold.sources.length, allocatedNodeIds.length);
  }
});

test('active weapon-set identities resolve only to the active hand rows', () => {
  const build = {
    className: 'Warrior', level: 20, weaponSet: 2,
    calculation: { campaignRewards: Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) },
    weaponSets: {
      1: { 'main-hand': item('Set One', [source('', 'old', 'fireResistance', 'BASE', 90)]) },
      2: { 'main-hand': item('Set Two', [source('', 'new', 'fireResistance', 'BASE', 11)]) },
    },
  };
  const board = gearBoardRows(build, []);
  const evaluation = evaluateBuild(build, data);
  const result = gearSources(board, evaluation).fire;
  assert.equal(result.total, 11);
  assert.deepEqual(result.sources, [{ slot: 'main-hand', amount: 11 }]);
});

test('conditional accepted contribution is retained, while inactive Ring 3 evidence is unresolved', () => {
  const build = { className: 'Huntress', ascendancy: 'Ritualist', level: 20,
    tree: { allocatedNodeIds: ['34785'] }, equipment: { 'ring-three': item('Retained Ring', [
    source('', 'conditional', 'lightningResistance', 'BASE', 9, { conditions: ['stationary'] }),
    ]) },
    calculation: { campaignRewards: Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) } };
  const board = gearBoardRows(build, []);
  const evaluation = evaluateBuild(build, data);
  const activeEvaluation = structuredClone(evaluation);
  Object.assign(activeEvaluation.result.resistances.lightning, { contributions: [{ sourceId: 'equipment:ring-three',
    id: 'conditional', stat: 'lightningResistance', kind: 'BASE', value: 9, conditions: ['stationary'] }] });
  const active = gearSources(board, activeEvaluation).lightning;
  assert.equal(active.total, 9);
  assert.deepEqual(active.sources, [{ slot: 'ring-three', amount: 9 }]);

  const altered = structuredClone(evaluation);
  Object.assign(altered.result.resistances.lightning, { contributions: [{ sourceId: 'equipment:ring-three',
    id: 'inactive', stat: 'lightningResistance', kind: 'BASE', value: 9 }] });
  const inactiveBoard = gearBoardRows({ ...build, tree: { allocatedNodeIds: [] } }, []);
  const inactive = gearSources(inactiveBoard, altered).lightning;
  assert.equal(inactive.total, null);
  assert.match(inactive.issues.join(' '), /active equipped slot/);
});

test('unknown sources preserve confirmed subtotals and identify unresolvable evidence', () => {
  const { board, evaluation } = evaluated({ 'ring-one': item('Known', [
    source('', 'fire', 'fireResistance', 'BASE', 14),
  ]) });
  const altered = structuredClone(evaluation);
  Object.assign(altered.result.resistances.fire, { contributions: [
    { sourceId: 'equipment:ring-one', id: 'known', stat: 'fireResistance', kind: 'BASE', value: 14 },
    { sourceId: 'equipment:ring-one:nested', id: 'nested', stat: 'fireResistance', kind: 'BASE', value: 8 },
  ] });
  const result = gearSources(board, altered).fire;
  assert.equal(result.total, 14);
  assert.deepEqual(result.sources, [{ slot: 'ring-one', amount: 14 }]);
  assert.match(result.issues.join(' '), /\+8 .*equipment:ring-one:nested/);
});

test('missing breakdowns are unknown, while complete empty evidence is a true zero', () => {
  const { board, evaluation } = evaluated();
  assert.equal(gearSources(board, evaluation).chaos.total, 0);
  assert.equal(gearSources(board, evaluateBuild({}, data)).life.total, 0);
  assert.equal(gearSources(board, evaluation, ['Items unavailable']).life.total, null);
  const missing = structuredClone(evaluation);
  Object.assign(missing.result.resources.life, { breakdown: undefined });
  assert.equal(gearSources(board, missing).life.total, null);
  assert.match(gearSources(board, undefined).life.issues[0]!, /evaluation is unavailable/);
});

test('direct source totals do not use the capped or final character resistance value', () => {
  const { board, evaluation } = evaluated({
    belt: item('Capped Belt', [source('', 'fire', 'fireResistance', 'BASE', 120)]),
  });
  const result = gearSources(board, evaluation).fire;
  assert.equal(result.total, 120);
  assert.notEqual(result.total, evaluation.result.resistances.fire.effective);
  assert.equal(result.total, evaluation.result.resistances.fire.uncapped);
});
