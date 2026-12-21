import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import type { Poe2CalculationInput } from '../poe2/model.ts';

const input: Poe2CalculationInput = {
  version: 1, ruleset: poe2Rules.id, pools: {},
  sources: [{ id: 'support-and-gear', kind: 'skill', modifiers: [
    { id: 'flat', stat: 'physicalDamage', kind: 'BASE', value: 0, damageRange: { min: 20, max: 40 } },
    { id: 'inc', stat: 'physicalDamage', kind: 'INC', value: 100 },
    { id: 'heft', stat: 'physicalDamage', kind: 'MORE', value: 30, damageEndpoint: 'maximum' },
    { id: 'fire', stat: 'fireDamage', kind: 'BASE', value: 0, damageRange: { min: 10, max: 20 } },
  ] }],
  skill: { id: 'attack', kind: 'attack', damage: {}, weaponDamage: { physical: { min: 100, max: 200 } },
    damageEffectiveness: 0.5, baseTime: 1, baseCritChance: 0 },
};

test('maximum physical hit scales only the maximum after added damage and ordinary scaling', () => {
  const damage = calculatePoe2(input).offence!.damage;
  assert.deepEqual([damage.physical.min, damage.physical.max], [120, 312]);
  assert.deepEqual([damage.fire.min, damage.fire.max], [5, 10]);
});

test('conversion interaction is not authoritative and invalid endpoint modifiers are rejected', () => {
  const converted = calculatePoe2({ ...input, skill: { ...input.skill!,
    intrinsicPhysicalConversion: { destination: 'cold', percent: 80 } } });
  assert.notEqual(converted.validity['offence.averageHit']?.status, 'verified');
  assert.ok(converted.validity['offence.averageHit']?.reasons.some(reason => reason.includes('physical conversion')));
  assert.throws(() => calculatePoe2({ ...input, sources: [{ id: 'bad', kind: 'skill', modifiers: [
    { id: 'bad', stat: 'fireDamage', kind: 'MORE', value: 30, damageEndpoint: 'maximum' },
  ] }] }), TypeError);
});
