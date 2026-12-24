import test from 'node:test';
import assert from 'node:assert/strict';
import { nextProgressionTask, progressionPlan, progressionRequirements } from './progression.ts';
import type { ProgressionMilestone } from './progression.ts';

function snapshot(id: string, level: number, changes: Record<string, unknown> = {}): ProgressionMilestone {
  return { id, name: id, level, notes: '', done: [], build: { level, equipment: {}, weaponSets: {}, poe2Skills: [], ...changes } };
}

test('roadmap uses saved order, retains legacy review, and independently tracks checklist steps', () => {
  const first = snapshot('first', 30);
  const second = { ...snapshot('second', 10), done: ['Reviewed'], notes: 'Get ascendancy points' };
  const input = [first, second];
  const original = structuredClone(input);
  const plan = progressionPlan(input);
  assert.deepEqual(plan.map(stage => stage.milestone.id), ['first', 'second']);
  assert.equal(plan[1].transition?.levelPlan.targetDelta, -20);
  assert.equal(plan[1].completed, 1);
  assert.equal(plan[1].tasks.length, 7);
  assert.equal(nextProgressionTask(plan)?.task.title, 'Reach level 30');
  assert.deepEqual(input, original);
  const finishedFirst = { ...first, done: plan[0].tasks.map(task => task.id) };
  assert.equal(nextProgressionTask(progressionPlan([finishedFirst, second]))?.milestone.id, 'second');
});

test('roadmap flags explicit gear level requirements across weapon sets, never invents missing attributes', () => {
  const milestone = snapshot('gear', 20, {
    equipment: { helmet: { id: 'helm', name: 'Helmet', requirements: { level: 25, strength: 40 } }, boots: { id: 'boot' } },
    weaponSets: { 2: { 'main-hand': { id: 'sword', requirements: { level: 10 } } } },
  });
  const requirements = progressionRequirements(milestone);
  assert.equal(requirements.length, 3);
  assert.deepEqual(requirements.filter(item => item.aboveTarget).map(item => item.label), ['Helmet']);
  assert.deepEqual(requirements.find(item => item.label === 'Boots')?.values, []);
  assert.deepEqual(requirements.find(item => item.label === 'Main Hand · Set 2')?.values, [{ key: 'level', value: 10 }]);
});

test('completed transition steps are invalidated by changed predecessor and target levels', () => {
  const a = snapshot('a', 10), b = snapshot('b', 20), c = snapshot('c', 30);
  const original = progressionPlan([a,b,c]);
  const completed = { ...b, done: original[1].tasks.map(task => task.id) };
  assert.equal(progressionPlan([a,completed,c])[1].completed, original[1].tasks.length);
  assert.equal(progressionPlan([a,{ ...completed, level: 25 },c])[1].completed, original[1].tasks.length - 2);
  assert.equal(progressionPlan([a,c,completed])[2].completed, 1);
});
