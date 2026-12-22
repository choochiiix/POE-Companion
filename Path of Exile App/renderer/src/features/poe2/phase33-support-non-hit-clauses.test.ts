import test from 'node:test';
import assert from 'node:assert/strict';
import { isReviewedSupportNonHitClause } from './phase33-support-non-hit-clauses.ts';

test('Decay bonus affects inflicted Decay only', () => {
  const source = 'support_decay_decay_inflicted_+%_final';
  const line = { text: 'Supported Skills inflict 100% more Decay',
    sourceIds: [source], valuesById: { [source]: 100 } };
  assert.equal(isReviewedSupportNonHitClause(line, ['Hit']), true);
  assert.equal(isReviewedSupportNonHitClause({ ...line, text: line.text + ' while moving' }, ['Hit']), false);
});

test('ancestral boost adds strike targets for non-Slam strikes', () => {
  const source = 'strikes_are_ancestrally_boosted';
  const line = { text: 'Supported Strikes are Ancestrally Boosted',
    sourceIds: [source], valuesById: { [source]: 1 } };
  assert.equal(isReviewedSupportNonHitClause(line, ['Attack', 'Strike']), true);
  assert.equal(isReviewedSupportNonHitClause(line, ['Attack', 'Strike', 'Slam']), false);
  assert.equal(isReviewedSupportNonHitClause(line, ['Spell']), false);
});
