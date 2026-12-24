import test from 'node:test';
import assert from 'node:assert/strict';
import { journeyStep, journeySummary } from './progression-journey.ts';
import { progressionPlan, type ProgressionMilestone } from './progression.ts';

const milestone = (id: string, level: number, actual: number, gear = {}, campaignRewards = {}): ProgressionMilestone => ({ id, name: id, level, notes: '', done: [], build: { level: actual, className: 'Warrior', ascendancy: '', equipment: gear, weaponSets: {}, poe2Skills: [], calculation: { campaignRewards }, tree: { className: 'Warrior', ascendancy: '', allocatedNodeIds: ['a'], nodeWeaponSets: {}, attributeSelections: {}, variantSelections: {}, masterySelections: {} } } });

test('journey steps follow captured saved order and stop at either endpoint', () => {
  assert.equal(journeyStep(0, 3, -1), null);
  assert.equal(journeyStep(0, 3, 1), 1);
  assert.equal(journeyStep(1, 3, 1), 2);
  assert.equal(journeyStep(2, 3, 1), null);
  assert.equal(journeyStep(2, 3, -1), 1);
});

test('journey summary uses actual captured inputs instead of target-level inference', () => {
  const first = milestone('first', 20, 10);
  const second = milestone('second', 90, 15, { helmet: { id: 'item' } }, { 'act1.beira.cold-resistance': 'present' });
  const original = structuredClone([first, second]);
  const plan = progressionPlan([first, second]);
  assert.equal(journeySummary(plan[0]), null);
  const summary = journeySummary(plan[1], plan[0]);
  assert.equal(summary?.level, 5);
  assert.equal(summary?.targetLevel, 70);
  assert.equal(summary?.gear, 1);
  assert.equal(summary?.campaign, 1);
  assert.deepEqual([first,second], original);
});
