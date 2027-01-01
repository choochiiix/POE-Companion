import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeDecisionOutcomes } from './spending-model.ts';

test('full-build goal rate is separate from the recipe-target sample count and excludes unknown evaluations', () => {
  assert.deepEqual(summarizeDecisionOutcomes(['met', 'miss', 'unknown', 'met']), {
    sampled: 4, evaluable: 3, met: 2, probability: 2 / 3,
  });
  assert.deepEqual(summarizeDecisionOutcomes(['unknown', 'unknown']), {
    sampled: 2, evaluable: 0, met: 0, probability: null,
  });
});
