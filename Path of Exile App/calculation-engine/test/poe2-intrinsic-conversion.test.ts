import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import type { Poe2CalculationInput } from '../poe2/model.ts';

const input: Poe2CalculationInput = {
  version: 1, ruleset: poe2Rules.id, pools: {},
  sources: [{ id: 'gear', kind: 'equipment', modifiers: [
    { id: 'physical-flat', stat: 'physicalDamage', kind: 'BASE', value: 0, damageRange: { min: 20, max: 40 } },
    { id: 'cold-flat', stat: 'coldDamage', kind: 'BASE', value: 0, damageRange: { min: 10, max: 20 } },
    { id: 'physical-inc', stat: 'physicalDamage', kind: 'INC', value: 100 },
    { id: 'cold-inc', stat: 'coldDamage', kind: 'INC', value: 50 },
  ] }],
  skill: { id: 'attack', kind: 'attack', damage: {}, weaponDamage: { physical: { min: 100, max: 200 } },
    damageEffectiveness: 1, baseTime: 1, baseCritChance: 0,
    intrinsicPhysicalConversion: { destination: 'cold', percent: 80 } },
};

test('intrinsic conversion splits weapon and added physical before destination scaling', () => {
  const damage = calculatePoe2(input).offence!.damage;
  assert.deepEqual([damage.physical.min, damage.physical.max], [48, 96]);
  assert.deepEqual([damage.cold.min, damage.cold.max], [159, 318]);
});

test('invalid or non-attack conversion is rejected', () => {
  assert.throws(() => calculatePoe2({ ...input, skill: { ...input.skill!,
    intrinsicPhysicalConversion: { destination: 'cold', percent: 101 } } }), RangeError);
  assert.throws(() => calculatePoe2({ ...input, skill: { ...input.skill!, kind: 'spell' } }), RangeError);
});
