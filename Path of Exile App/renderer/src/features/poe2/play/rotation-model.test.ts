import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { actionTiming, moveAction, readRotation, rotationGroups, rotationTotals, saveRotation, validateRotation, type RotationAction, type RotationPlan } from './rotation-model.ts';

const skill: RotationAction = { id: 'cast', kind: 'skill', ref: { groupId: 'g', skillId: 'spell', set: 1 }, count: 3 };
const wait: RotationAction = { id: 'pause', kind: 'wait', seconds: 2 };
const plan: RotationPlan = { name: 'Test sequence', actions: [skill, wait], startingMana: 100, manaPerSecond: 2 };

test('rotation validation rejects invalid fields and keeps manual timing distinct', () => {
  assert.deepEqual(validateRotation(plan), plan);
  assert.equal(validateRotation({ ...plan, actions: [{ ...skill, count: 0 }] }), undefined);
  assert.equal(validateRotation({ ...plan, actions: [{ ...skill, manualSeconds: -1 }] }), undefined);
  assert.equal(validateRotation({ ...plan, actions: [skill, skill] }), undefined);
  assert.equal(validateRotation({ ...plan, startingMana: -1 }), undefined);
  const manual = { ...skill, manualSeconds: 2, manualMana: 10 };
  assert.deepEqual(actionTiming(manual, { seconds: 1, mana: 5 }), { seconds: 6, mana: 30, intervalSource: 'manual', costSource: 'manual' });
});

test('unknown action durations and costs remain unknown until explicitly established', () => {
  assert.deepEqual(rotationTotals([actionTiming(skill), actionTiming(wait)], plan), { duration: undefined, cost: undefined, knownSeconds: 2, knownMana: 0, remaining: undefined });
  assert.deepEqual(rotationTotals([actionTiming(skill, { seconds: 1, mana: 10 }), actionTiming(wait)], plan), { duration: 5, cost: 30, knownSeconds: 5, knownMana: 30, remaining: 80 });
});

test('saved group references are stable and fallback plans remain isolated by build', () => {
  assert.equal(rotationGroups({ poe2Skills: [{ skillId: 'spell', weaponSet: 1 }, { skillId: 'spell', weaponSet: 1 }, { skillId: 'spell', weaponSet: 2, groupId: 'x' }] }).length, 1);
  assert.deepEqual(moveAction(plan.actions, 0, 1), [wait, skill]);
  saveRotation('test-build-a', plan);
  assert.deepEqual(readRotation('test-build-a'), plan);
  assert.equal(readRotation('test-build-b').actions.length, 0);
});
