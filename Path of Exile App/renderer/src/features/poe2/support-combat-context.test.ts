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

test('combat context retains all supported boolean and numeric scenario fields', () => {
  const booleans = Object.fromEntries([
    'usedManaFlaskInPast8Seconds', 'consumedPowerCharge', 'enemyBlinded', 'enemyIgnited',
    'enemyBleeding', 'playerOnLowLife', 'enemyOnLowLife', 'targetOnFullLife',
    'targetHasBloodLoss', 'targetParried', 'targetShocked', 'targetChilled', 'targetFrozen',
    'hasAnyCharge', 'bothRollingSlamImpacts', 'rollingSlamSecondHeavyStunned',
    'completeStrikeCombo', 'oneGrenadeHit', 'playerOutsideGrenadeBlast',
    'targetArmourFullyBroken', 'projectileAttackHitPast8s', 'projectileAttackHitRecently',
    'meleeHitPast8s', 'meleeHitRecently', 'enemyIsolated', 'enemyImmobilised',
    'enemyWithinTwoMetres', 'projectileForked', 'empowered', 'atMaximumRage',
  ].map(key => [key, false]));
  const numbers = Object.fromEntries([
    'rage', 'manaPercent', 'stunBuildup', 'elementalAilmentCount', 'priorChains',
    'priorPierces', 'enemyPoisonStacks', 'stationaryMs', 'distinctCooldownSkillsInPast8Seconds',
    'distinctSpellsCastInPast8Seconds', 'secondsSinceDodgeOrTravel',
    'secondsSinceLastSupportedCritical', 'comboBeforeUse', 'heat', 'corpsesConsumedOnUse',
  ].map(key => [key, 0]));
  assert.deepEqual(normalizeSupportCombatContext({ ...booleans, ...numbers, ignored: true }),
    { ...booleans, ...numbers });
});

test('bounded combat counts and percentages reject invalid values without dropping valid state', () => {
  assert.deepEqual(normalizeSupportCombatContext({ targetOnFullLife: true, manaPercent: 101,
    elementalAilmentCount: -1, corpsesConsumedOnUse: 11, priorChains: 0.5 }),
  { targetOnFullLife: true });
});
