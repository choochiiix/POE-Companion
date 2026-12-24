import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateBuild } from '../evaluation.ts';
import { contributionChanges, contributionMatches, formulaMetrics, sourceIdentity } from './breakdown-model.ts';
import type { Poe2Contribution } from '../../../../../calculation-engine/poe2/model.ts';

const build = { className: 'Warrior', level: 10 };
const data = { characters: { classes: [{
  name: 'Warrior', ascendancies: [], baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 },
}] } };
const evaluation = evaluateBuild(build, data, -60, 0);
const contribution: Poe2Contribution = {
  sourceId: 'equipment:ring-one', id: 'test-life', stat: 'life', kind: 'BASE', value: 30,
};

test('formula metrics reflect canonical breakdown fields and resistance stages', () => {
  const entries = formulaMetrics(evaluation.result);
  const life = entries.find(metric => metric.id === 'resources.life')!;
  assert.equal(life.value, evaluation.result.resources.life.value);
  assert.equal(life.stages[0].value, evaluation.result.resources.life.breakdown?.base);
  assert.deepEqual(life.contributions, evaluation.result.resources.life.breakdown?.contributions);
  const fire = entries.find(metric => metric.id === 'resistances.fire')!;
  assert.equal(fire.value, evaluation.result.resistances.fire.effective);
  assert.equal(fire.stages[1].value, -60);
  assert.equal(fire.stages[2].value, 75);
  const chance = entries.find(metric => metric.id === 'defences.incomingChanceToHit')!;
  assert.equal(chance.value, null);
  assert.equal(chance.stages.length, 0);
});

test('source search handles stat, source label, and multiple words', () => {
  assert.equal(contributionMatches(contribution, 'Ring one', 'ring life'), true);
  assert.equal(contributionMatches(contribution, 'Ring one', 'chaos'), false);
  const sourced = sourceIdentity('equipment:ring-one', evaluation);
  assert.equal(sourced.label, 'equipment:ring-one');
});

test('pinned contribution comparison identifies additions, removals and direct modifier changes', () => {
  const revised = { ...contribution, value: 45 };
  const newContribution = { ...contribution, sourceId: 'equipment:helmet', value: 10 };
  assert.deepEqual(contributionChanges([contribution], [revised, newContribution]), [
    { before: contribution, after: revised },
    { before: undefined, after: newContribution },
  ]);
  assert.deepEqual(contributionChanges([contribution], []), [{ before: contribution, after: undefined }]);
  assert.deepEqual(contributionChanges([contribution], [contribution]), []);
});
