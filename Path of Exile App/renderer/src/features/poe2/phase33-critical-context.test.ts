import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCriticalSupportContext } from './phase33-critical-context.ts';

test('Power Charge critical bonus requires consumption on this use', () => {
  const source = 'skill_consume_power_charge_to_gain_critical_strike_chance_+%_final';
  const line = {
    text: 'Supported Skills will consume a Power Charge on use if possible\nSupported Skills have 40% more chance to Critically Hit when consuming Power Charges',
    sourceIds: [source], valuesById: { [source]: 40 },
  };
  assert.equal(resolveCriticalSupportContext(line, 'x', {}), undefined);
  assert.deepEqual(resolveCriticalSupportContext(line, 'x', { consumedPowerCharge: false }), []);
  assert.deepEqual(resolveCriticalSupportContext(line, 'x', { consumedPowerCharge: true }), [
    { id: 'x:critChance', stat: 'critChance', kind: 'MORE', value: 40 },
  ]);
});

test('Rage critical bonus counts complete groups of five', () => {
  const source = 'critical_strike_chance_+%_per_5_rage';
  const line = { text: 'Supported Skills get 20% increased Critical Hit chance per 5 Rage',
    sourceIds: [source], valuesById: { [source]: 20 } };
  assert.equal(resolveCriticalSupportContext(line, 'x', { rage: 14 })?.[0]?.value, 40);
  assert.equal(resolveCriticalSupportContext(line, 'x', { rage: -1 }), undefined);
});

test('Blindside requires blinded enemy', () => {
  const source = 'support_unseen_critical_strike_chance_+%_final_vs_blinded_enemies';
  const line = { text: 'Supported Skills have 15% more chance to Critically Hit Blinded Enemies',
    sourceIds: [source], valuesById: { [source]: 15 } };
  assert.equal(resolveCriticalSupportContext(line, 'x', { enemyBlinded: true })?.[0]?.kind, 'MORE');
  assert.equal(resolveCriticalSupportContext({ ...line, text: 'other' }, 'x', { enemyBlinded: true }), undefined);
});
