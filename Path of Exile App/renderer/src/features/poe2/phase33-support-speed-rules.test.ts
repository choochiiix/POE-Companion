import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveConditionalSupportSpeedRule } from './phase33-support-speed-rules.ts';

test('conditional support requires exact source, text and known context', () => {
  const source = 'critical_strike_chance_+%_vs_immobilised_enemies';
  const line = {
    text: 'Supported Skills have 50% increased Critical Hit Chance against Immobilised Enemies',
    sourceIds: [source], valuesById: { [source]: 50 },
  };
  assert.equal(resolveConditionalSupportSpeedRule(line, 'x', {}), undefined);
  assert.deepEqual(resolveConditionalSupportSpeedRule(line, 'x', { enemyImmobilised: false }), []);
  assert.deepEqual(resolveConditionalSupportSpeedRule(line, 'x', { enemyImmobilised: true }), [
    { id: 'x:critChance', stat: 'critChance', kind: 'INC', value: 50 },
  ]);
  assert.equal(resolveConditionalSupportSpeedRule({ ...line, text: 'Unrelated' }, 'x', {}), undefined);
  assert.equal(resolveConditionalSupportSpeedRule({ ...line, sourceIds: [source, source] }, 'x', {}), undefined);
});

test('Rage speed applies only below maximum rage', () => {
  const source = 'support_rage_attack_speed_+%_while_not_at_maximum_rage';
  const line = {
    text: 'Supported Skills have 10% increased Attack speed while you are not at maximum Rage',
    sourceIds: [source], valuesById: { [source]: 10 },
  };
  assert.deepEqual(resolveConditionalSupportSpeedRule(line, 'x', { atMaximumRage: true }), []);
  assert.equal(resolveConditionalSupportSpeedRule(line, 'x', { atMaximumRage: false })?.[0]?.value, 10);
});

test('critical prohibition requires exact supported-skill source', async () => {
  const { resolveSupportCriticalProhibition } = await import('./phase33-support-speed-rules.ts');
  const line = { text: 'Supported Skills cannot deal Critical Hits',
    sourceIds: ['global_cannot_crit'], valuesById: { global_cannot_crit: 1 } };
  assert.deepEqual(resolveSupportCriticalProhibition(line, 'x'), [
    { id: 'x:cannotCrit', stat: 'cannotCrit', kind: 'BASE', value: 1 },
  ]);
  assert.equal(resolveSupportCriticalProhibition({ ...line, text: 'You cannot deal Critical Hits' }, 'x'), undefined);
});
