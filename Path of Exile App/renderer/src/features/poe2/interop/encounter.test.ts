import assert from 'node:assert/strict';
import test from 'node:test';
import { commonEncounter, validEncounterValue } from './encounter.ts';
import { mappingIssueAffectsCalculation, mappingReport } from './report.ts';

test('coverage counts preserve explicitly material issue status outside coverage', () => {
  const issue = { domain: 'equipment', path: '/equipment/1', status: 'unsupported' as const,
    message: '1 of 2 records mapped; remaining effect is unknown.', affectsCalculation: true };
  const coverage = { domain: 'equipment', path: '/equipment/coverage', status: 'mapped' as const,
    message: '1 of 2 records mapped.' };
  assert.equal(mappingIssueAffectsCalculation(issue), true);
  assert.equal(mappingIssueAffectsCalculation(coverage), false);
  const report = mappingReport([issue, coverage, { ...issue, status: 'invalid', message: 'Invalid: 1 of 2 records mapped.' }], {});
  assert.equal(report.issues.filter(row => row.affectsCalculation).length, 2);
  assert.ok(report.issues.some(row => row.status === 'mapped' && row.path === coverage.path));
});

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

test('mapping reports separate preserved notes from invalid and unresolved mechanics', () => {
  const report = mappingReport([
    { domain: 'encounter', path: '/config/1', status: 'unsupported', message: 'Configuration mystery retained in source only', affectsCalculation: true },
    { domain: 'source', path: '/metadata/1', status: 'unsupported', message: 'Unrecognized active source fields were carried forward where their source association remained clear; review them after export.', affectsCalculation: true },
    { domain: 'tree', path: '/tree/1', status: 'unsupported', message: 'Invalid duplicate passive allocation', affectsCalculation: true },
    { domain: 'equipment', path: '/equipment/1', status: 'unsupported', message: 'Unknown active equipment effect', affectsCalculation: true },
    { domain: 'skills', path: '/skills/coverage', status: 'mapped', message: '2 of 2 records mapped.' },
  ], { tree: { mapped: 2, total: 2 } });
  assert.deepEqual(Object.fromEntries(report.issues.map(issue => [issue.path, issue.status])), {
    '/config/1': 'preserved', '/equipment/1': 'unsupported', '/skills/coverage': 'mapped',
    '/metadata/1': 'preserved', '/tree/1': 'invalid',
  });
  assert.deepEqual(report.issues.filter(mappingIssueAffectsCalculation).map(issue => issue.message), [
    'Unknown active equipment effect', 'Invalid duplicate passive allocation',
  ]);
});
