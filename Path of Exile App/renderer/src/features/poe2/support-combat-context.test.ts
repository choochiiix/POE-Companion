import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSupportCombatContext } from './support-combat-context.ts';

test('combat context preserves explicit false and zero and rejects invalid values', () => {
  assert.deepEqual(normalizeSupportCombatContext(undefined), {});
  assert.deepEqual(normalizeSupportCombatContext({ enemyBlinded: false, rage: 0,
    consumedPowerCharge: true, empowered: 'yes', enemyImmobilised: null, extra: true }),
  { enemyBlinded: false, rage: 0, consumedPowerCharge: true });
  for (const rage of [-1, 0.5, NaN, Infinity, '5']) {
    assert.equal(normalizeSupportCombatContext({ rage }).rage, undefined);
  }
  assert.deepEqual(normalizeSupportCombatContext([]), {});
});
