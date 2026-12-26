import test from 'node:test';
import assert from 'node:assert/strict';
import { appendTrialStep, moveTrial, type TrialHistory } from '../theory-lab/trial-history.ts';

test('bounded trial history preserves the original baseline and branches after undo', () => {
  const base = { name: 'Kept', level: 1 };
  const step = (level: number) => ({ label: String(level), build: { ...base, level } });
  let trial: TrialHistory = { base, steps: [step(1)], cursor: 0 };
  for (let i = 2; i < 40; i++) trial = appendTrialStep(trial, step(i));
  assert.equal(trial.steps.length, 30);
  assert.equal(trial.steps[0]!.build.level, 1);
  assert.equal(trial.cursor, 29);
  assert.equal(appendTrialStep(trial, step(39)), trial);
  const earlier = moveTrial(moveTrial(trial, -1), -1);
  assert.equal(earlier.steps[earlier.cursor]!.build.level, 37);
  const branch = appendTrialStep(earlier, step(72));
  assert.equal(branch.steps[branch.cursor]!.build.level, 72);
  assert.equal(moveTrial(branch, 1).cursor, branch.cursor);
  assert.equal(trial.steps[trial.cursor]!.build.level, 39);
  assert.deepEqual(base, { name: 'Kept', level: 1 });
});
