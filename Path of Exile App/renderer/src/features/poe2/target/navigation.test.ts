import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consumeTargetFocus, consumeVaultEntryFocus, requestTargetFocus, requestVaultEntryFocus } from './navigation.ts';

test('target focus is exact, shared, and consumed once', () => {
  requestTargetFocus('Gems', { gemKey: 'gem-copy-2' });
  assert.deepEqual(consumeTargetFocus(), { view: 'Gems', gemKey: 'gem-copy-2' });
  assert.equal(consumeTargetFocus(), undefined);
});

test('Vault focus keeps the exact entry ID until the destination consumes it', () => {
  requestVaultEntryFocus('vault-exact-17');
  assert.equal(consumeVaultEntryFocus(), 'vault-exact-17');
  assert.equal(consumeVaultEntryFocus(), undefined);
});
