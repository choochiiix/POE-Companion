import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { derivePoe2BuildLegality } from './build-legality.ts';
import { readPoe2TreePointAllocations, resolvePoe2ProgressionEvidence } from './progression-evidence.ts';
import { calculatePoe2, poe2Rules } from '../../../../calculation-engine/poe2/index.ts';
import { campaignRewardContributions, validatePoe2CampaignRewardState } from '../../../../calculation-engine/poe2/campaign.ts';
import { poe2CampaignRewardIds, type Poe2CalculationInput } from '../../../../calculation-engine/poe2/model.ts';

const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
const emptyResult = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, sources: [] });

function treeBuild(level: unknown, ids: string[], extra: Record<string, unknown> = {}, className = 'Warrior') {
  const start = tree.classStartNodeIds[className] as string;
  return {
    className, level,
    tree: { className, ascendancy: 'None', allocatedNodeIds: ids,
      nodeWeaponSets: {}, attributeSelections: {}, variantSelections: {}, masterySelections: {},
      passivePointBudget: 500, ascendancyPointBudget: 8,
      weaponSetPointBudgets: { '1': 500, '2': 500, '3': 500 }, pointBudgetProvenance: 'verified',
      ...extra.tree as object },
  };
}

test('level gives an earned lower bound without inventing quest or specialization points', () => {
  const build = treeBuild(2, []);
  const allocations = readPoe2TreePointAllocations(build, tree);
  assert.deepEqual(allocations, { passive: 0, weaponSet1: 0, weaponSet2: 0, weaponSet3: 0, ascendancy: 0 });
  const evidence = resolvePoe2ProgressionEvidence(build, allocations!);
  assert.equal(evidence.budgets.passive.status, 'proven');
  assert.equal(evidence.budgets.passive.earnedLowerBound, 1);
  assert.equal(evidence.budgets.passive.exactEarned, undefined);
  assert.equal(evidence.budgets.ascendancy.source, 'no-spend');
  assert.equal(evidence.budgets.weaponSet1.status, 'proven');
});

test('one connected ordinary passive is proven at level two and stays visible but unresolved at level one', () => {
  for (const row of tree.classes) {
    const root = tree.classStartNodeIds[row.name] as string;
    const first = (tree.nodes[root].links as string[]).find(id => tree.nodes[id] &&
      tree.nodes[id].type !== 'masteryMarker' && !tree.nodes[id].ascendancyId)!;
    const ids = [root, first];
    const levelTwo = treeBuild(2, ids, {}, row.name);
    const levelOne = treeBuild(1, ids, {}, row.name);
    assert.equal(derivePoe2BuildLegality(levelTwo, { tree }, emptyResult).passives, 'verified', row.name);
    assert.equal(derivePoe2BuildLegality(levelOne, { tree }, emptyResult).passives, 'unknown', row.name);
  }
  const root = tree.classStartNodeIds.Warrior as string;
  const first = (tree.nodes[root].links as string[]).find(id => tree.nodes[id] &&
    tree.nodes[id].type !== 'masteryMarker' && !tree.nodes[id].ascendancyId)!;
  assert.equal(derivePoe2BuildLegality(treeBuild(0, [root, first]), { tree }, emptyResult).passives, 'unknown');
});

test('saved verified and manual budget numbers cannot prove unearned points', () => {
  const root = tree.classStartNodeIds.Warrior as string;
  const first = (tree.nodes[root].links as string[]).find(id => tree.nodes[id] &&
    tree.nodes[id].type !== 'masteryMarker' && !tree.nodes[id].ascendancyId)!;
  const base = treeBuild(1, [root, first]);
  assert.equal(derivePoe2BuildLegality(base, { tree }, emptyResult).passives, 'unknown');
  const manual = { ...base, tree: { ...(base.tree as object), pointBudgetProvenance: 'manual' } };
  assert.equal(derivePoe2BuildLegality(manual, { tree }, emptyResult).passives, 'unknown');
  const malformed = { ...base, tree: { ...(base.tree as object), allocatedNodeIds: [root, first, first] } };
  assert.equal(derivePoe2BuildLegality(malformed, { tree }, emptyResult).passives, 'illegal');
  const forgedInternal = { ...base, tree: { ...(base.tree as object), pointBudgetProvenance: 'controlled-level-only' } };
  assert.equal(derivePoe2BuildLegality(forgedInternal, { tree }, emptyResult).passives, 'illegal');
  const malformedBudget = { ...base, tree: { ...(base.tree as object), passivePointBudget: -1 } };
  assert.equal(derivePoe2BuildLegality(malformedBudget, { tree }, emptyResult).passives, 'illegal');
});

test('invalid levels do not produce progression allowance and a reward stays independent of level', () => {
  for (let level = 1; level <= 100; level++) {
    const atLimit = resolvePoe2ProgressionEvidence({ level, tree: {} }, {
      passive: level - 1, weaponSet1: 0, weaponSet2: 0, weaponSet3: 0, ascendancy: 0,
    });
    const overLimit = resolvePoe2ProgressionEvidence({ level, tree: {} }, {
      passive: level, weaponSet1: 0, weaponSet2: 0, weaponSet3: 0, ascendancy: 0,
    });
    assert.equal(atLimit.budgets.passive.status, 'proven', `level ${level} lower bound`);
    assert.equal(atLimit.budgets.passive.earnedLowerBound, level - 1, `level ${level} allowance`);
    assert.equal(overLimit.budgets.passive.status, 'unknown', `level ${level} over bound`);
  }
  for (const level of [0, 101, 2.5, Number.NaN, undefined]) {
    const evidence = resolvePoe2ProgressionEvidence({ level, tree: {} }, {
      passive: 0, weaponSet1: 0, weaponSet2: 0, weaponSet3: 0, ascendancy: 0,
    });
    assert.equal(evidence.level, null);
    assert.equal(evidence.budgets.passive.earnedLowerBound, undefined);
    assert.equal(evidence.budgets.passive.status, 'unknown');
  }
  const rewardInput = { version: 1, ruleset: poe2Rules.id, pools: {}, sources: [],
    campaignRewards: { 'act1.king-in-mists.spirit': 'present' } } as Poe2CalculationInput;
  assert.deepEqual(campaignRewardContributions(rewardInput).map(row => [row.stat, row.value]), [['spirit', 30]]);
  for (const id of poe2CampaignRewardIds) {
    const state = { [id]: 'present' } as Poe2CalculationInput['campaignRewards'];
    assert.ok(campaignRewardContributions({ ...rewardInput, campaignRewards: state }).length > 0, id);
    assert.equal(campaignRewardContributions({ ...rewardInput, campaignRewards: { [id]: 'absent' } }).length, 0, id);
    validatePoe2CampaignRewardState({ [id]: 'present' });
  }
  assert.throws(() => validatePoe2CampaignRewardState({
    'act4.tawhoa.dexterity': 'present', 'act4.tawhoa.lightning-resistance': 'present',
  }), /Mutually exclusive/);
});
