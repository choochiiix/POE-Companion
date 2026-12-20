import test from 'node:test';
import assert from 'node:assert/strict';
import { checkConsumerEvidence, checkDispositionInventory, checkNumericEvidence, createFamilyInventory, modifierShape } from './poe2-phase33-evidence.mjs';

test('family inventory retains occurrence counts and failures across repeated values', () => {
  const inventory = createFamilyInventory();
  inventory.add(['life', 'BASE'], 'first');
  inventory.add(['life', 'BASE'], 'second', ['Invalid roll']);
  assert.deepEqual(inventory.result(), { members: 2, families: [
    { key: ['life', 'BASE'], members: 2, example: 'first', problems: ['Invalid roll'] },
  ] });
  assert.deepEqual(modifierShape({ id: 'a', stat: 'life', value: 42, kind: 'BASE' }),
    modifierShape({ id: 'b', stat: 'life', value: 17, kind: 'BASE' }));
});

test('source inventory detects missing, duplicate and unresolved components', () => {
  const row = { id: 'a', status: 'supported', ruleId: 'r', metric: 'life', provenance: 'source:a', reason: 'flat life' };
  assert.deepEqual(checkDispositionInventory(['a'], [row]).problems, []);
  assert.ok(checkDispositionInventory(['a', 'b'], [row, row]).problems.length >= 2);
  assert.ok(checkDispositionInventory(['a'], [{ ...row, status: 'unreviewed' }]).problems.length);
});

test('deferred effects require safety evidence and do not excuse unresolved ordinary effects', () => {
  const row = { id: 'a', status: 'deferred', metric: 'offence.dps', provenance: 'source:a', reason: 'conversion', safetyTest: 'conversion-blocked', inScopeUnresolved: false };
  assert.deepEqual(checkDispositionInventory(['a'], [row]).problems, []);
  assert.ok(checkDispositionInventory(['a'], [{ ...row, safetyTest: undefined }]).problems.length);
  assert.ok(checkDispositionInventory(['a'], [{ ...row, inScopeUnresolved: true }]).problems.length);
  assert.ok(checkDispositionInventory(['a'], [{ ...row, inScopeUnresolved: undefined }]).problems.length);
});

test('numeric coverage requires eligible matching values for every family', () => {
  const row = { family: 'life', caseId: 'a', source: 'capture:a', ruleId: 'r', metric: 'life',
    expected: 10, actual: 10, tolerance: 0, eligibility: 'eligible' };
  assert.deepEqual(checkNumericEvidence(['life'], [row]).problems, []);
  for (const change of [{ actual: 11 }, { eligibility: 'unknown' }, { actual: NaN }]) {
    assert.ok(checkNumericEvidence(['life'], [{ ...row, ...change }]).problems.length);
  }
  assert.ok(checkNumericEvidence(['life', 'spirit'], [row]).problems.length);
});

test('consumer coverage rejects missing and unsuccessful production assertions', () => {
  const row = { consumer: 'doctor', caseId: 'positive', source: 'evaluateBuild', assertion: 'objective met', passed: true };
  assert.deepEqual(checkConsumerEvidence(['doctor'], [row]).problems, []);
  assert.ok(checkConsumerEvidence(['doctor', 'vault'], [row]).problems.length);
  for (const change of [{ passed: false }, { assertion: '' }, { source: '' }])
    assert.ok(checkConsumerEvidence(['doctor'], [{ ...row, ...change }]).problems.length);
});

test('excluded effects require explicit safety proof and cannot mask in-scope gaps', () => {
  const row = { id: 'x', status: 'not-applicable', metric: 'offence.dps', provenance: 'source:x',
    reason: 'different weapon', safetyTest: 'weapon-mismatch', inScopeUnresolved: false };
  assert.deepEqual(checkDispositionInventory(['x'], [row]).problems, []);
  assert.ok(checkDispositionInventory(['x'], [{ ...row, inScopeUnresolved: true }]).problems.length);
  assert.ok(checkDispositionInventory(['x'], [{ ...row, safetyTest: '' }]).problems.length);
});
