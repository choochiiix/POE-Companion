import test from 'node:test';
import assert from 'node:assert/strict';
import { replaySpendingDecision, summarizeSpendingRuns, type SpendingPolicy } from './spending-model.ts';

const policy: SpendingPolicy = {
  maxAttempts: 4, budget: 10, retryOnMiss: true, salvageOnMiss: false,
  baseCost: 2, prices: { transmute: 1, regal: 3 },
};

test('seeded retry replays identical decisions and charges replacement bases and failed attempts', () => {
  const trial = (seed: number) => ({ seed, success: seed !== 42, preferred: false, spent: { transmute: 1 } });
  const run = replaySpendingDecision(42, policy, trial);
  assert.deepEqual(run, replaySpendingDecision(42, policy, trial));
  assert.equal(run.attempts, 2);
  assert.equal(run.success, true);
  assert.equal(run.total, 6);
  assert.equal(run.basesUsed, 2);
  assert.deepEqual(run.materialsSpent, { transmute: 2 });
  assert.deepEqual(run.ledger.map(row => row.action), ['retry', 'keep']);
});

test('missing material and base prices keep total incomplete instead of treating them as free', () => {
  const unknownMaterial = replaySpendingDecision(1, { ...policy, prices: {} }, seed =>
    ({ seed, success: false, preferred: false, spent: { exalt: 1 } }));
  assert.equal(unknownMaterial.total, null);
  assert.equal(unknownMaterial.ledger[0]?.cost, null);
  assert.equal(unknownMaterial.attempts, 0);
  assert.equal(unknownMaterial.budgetStopped, true);
  assert.deepEqual([summarizeSpendingRuns([unknownMaterial]).completed, summarizeSpendingRuns([unknownMaterial]).sampled], [0, 1]);
  const unknownBase = replaySpendingDecision(1, { ...policy, baseCost: null }, seed =>
    ({ seed, success: true, preferred: false, spent: {} }));
  assert.equal(unknownBase.total, null);
  assert.equal(unknownBase.successSpend, null);
});

test('budget stops before the next attempt and summary separates success spend', () => {
  const runs = [replaySpendingDecision(10, { ...policy, budget: 4 }, seed =>
    ({ seed, success: false, preferred: false, spent: { transmute: 1 } }))];
  assert.equal(runs[0]?.budgetStopped, true);
  assert.equal(runs[0]?.attempts, 1);
  assert.equal(summarizeSpendingRuns(runs).budgetStopped, 1);
  assert.equal(summarizeSpendingRuns(runs).median, 3);
});

test('solo self-found mode consumes owned bases and materials without prices', () => {
  const ssf = replaySpendingDecision(1, { ...policy, ssf: true, ownedBases: 1,
    ownedMaterials: { transmute: 1 }, baseCost: null, prices: {} }, seed =>
    ({ seed, success: false, preferred: false, spent: { transmute: 1 } }));
  assert.equal(ssf.basesUsed, 1);
  assert.deepEqual(ssf.materialsSpent, { transmute: 1 });
  assert.equal(ssf.budgetStopped, true);
  assert.equal(ssf.total, null);
});

test('keep, salvage and abandon are explicit bounded branch outcomes', () => {
  const miss = (seed: number) => ({ seed, success: false, preferred: false, spent: { transmute: 1 } });
  const kept = replaySpendingDecision(1, { ...policy, missAction: 'keep' }, miss);
  const salvaged = replaySpendingDecision(1, { ...policy, missAction: 'salvage' }, miss);
  const abandoned = replaySpendingDecision(1, { ...policy, missAction: 'abandon' }, miss);
  assert.deepEqual(kept.ledger.map(row => row.action), ['keep']);
  assert.deepEqual(salvaged.ledger.map(row => row.action), ['salvage', 'salvage', 'salvage', 'abandon']);
  assert.deepEqual(abandoned.ledger.map(row => row.action), ['abandon']);
});

test('a bounded seed batch reproduces the same outcome distribution and spend ledger', () => {
  const batch = () => Array.from({ length: 40 }, (_, index) => {
    const seed = (7429 + Math.imul(index, 0x9e3779b1)) >>> 0;
    return replaySpendingDecision(seed, policy, current => ({ seed: current,
      success: current % 3 === 0, preferred: false, spent: { transmute: current % 2 + 1 } }));
  });
  const left = batch(), right = batch();
  assert.deepEqual(left, right);
  assert.equal(summarizeSpendingRuns(left).completed, 40);
});
