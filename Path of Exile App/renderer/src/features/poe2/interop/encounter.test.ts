import assert from 'node:assert/strict';
import test from 'node:test';
import { commonEncounter, validEncounterValue } from './encounter.ts';
import { mappingReport } from './report.ts';

test('only complete equal resistance channels can be applied to the common Lab context', () => {
  assert.deepEqual(commonEncounter({ resistancePenalty: -10, enemyFireResist: 20, enemyColdResist: 20, enemyLightningResist: 20, enemyChaosResist: 20 }), { penalty: -10, enemy: 20 });
  assert.equal(commonEncounter({ resistancePenalty: -10, enemyFireResist: 20 }), null);
  assert.equal(commonEncounter({ resistancePenalty: -10, enemyFireResist: 20, enemyColdResist: 21, enemyLightningResist: 20, enemyChaosResist: 20 }), null);
  assert.equal(validEncounterValue('resistancePenalty', 1), false);
});

test('mapping reports deduplicate and sort identical issues', () => {
  const issue = { domain: 'tree', path: '/tree/1', status: 'unsupported' as const, message: 'Unknown' };
  assert.equal(mappingReport([issue, issue], { tree: { mapped: 1, total: 2 } }).issues.length, 1);
});
