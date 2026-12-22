import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';

const input = {
  version: 1 as const, ruleset: poe2Rules.id, pools: {}, sources: [],
  skill: { id: 'spell', kind: 'spell' as const, damage: { fire: { min: 10, max: 10 } },
    supportMechanicsVerified: true, verifiedSupportIds: ['support-b', 'support-a'] },
};

test('verified enabled supports retain identity when conditional modifiers are inactive', () => {
  assert.deepEqual(calculatePoe2(input).skillIdentity?.supportIds, ['support-a', 'support-b']);
});

test('verified support identities must be unique and nonempty', () => {
  for (const verifiedSupportIds of [['a', 'a'], [''], [' ']])
    assert.throws(() => calculatePoe2({ ...input, skill: { ...input.skill, verifiedSupportIds } }),
      /support identities must be unique nonempty strings/);
});
