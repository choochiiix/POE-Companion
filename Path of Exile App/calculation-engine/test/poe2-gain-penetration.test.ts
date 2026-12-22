import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';

const input = {
  version: 1 as const, ruleset: poe2Rules.id, pools: {},
  sources: [], enemy: { resistances: { fire: 30, cold: -10 } },
  skill: { id: 'spell', kind: 'spell' as const, baseTime: 1, baseCritChance: 0,
    damageEffectiveness: 1, damage: { physical: { min: 100, max: 100 }, fire: { min: 40, max: 40 },
      cold: { min: 20, max: 20 } } },
};

test('gain never recursively gains from another gained damage type', () => {
  const result = calculatePoe2({ ...input, sources: [{ id: 'support', kind: 'skill', modifiers: [
    { id: 'gain-fire', stat: 'damageGainAs', kind: 'BASE', value: 50, gainAs: { from: 'physical', to: 'fire' } },
    { id: 'gain-cold', stat: 'damageGainAs', kind: 'BASE', value: 50, gainAs: { from: 'fire', to: 'cold' } },
    { id: 'fire-inc', stat: 'fireDamage', kind: 'INC', value: 20 },
  ] }] });
  assert.equal(result.offence!.damage.fire.min, 108); // (40 + 50) × 1.2
  assert.equal(result.offence!.damage.cold.min, 40); // 20 + 40 × 0.5
  assert.equal(result.offence!.damage.physical.min, 100);
});

test('penetration cannot lower positive resistance below zero or affect negative resistance', () => {
  const result = calculatePoe2({ ...input, sources: [{ id: 'support', kind: 'skill', modifiers: [
    { id: 'elemental', stat: 'elementalPenetration', kind: 'BASE', value: 40 },
  ] }] });
  assert.equal(result.offence!.damage.fire.afterResistance, 40);
  assert.equal(result.offence!.damage.cold.afterResistance, 22);
  assert.equal(calculatePoe2(input).offence!.damage.fire.afterResistance, 28);
});

test('gain reads the remaining source after intrinsic physical conversion', () => {
  const result = calculatePoe2({ ...input, skill: { ...input.skill, kind: 'attack',
    intrinsicPhysicalConversion: { destination: 'fire', percent: 60 } },
  sources: [{ id: 'support', kind: 'skill', modifiers: [
    { id: 'gain', stat: 'damageGainAs', kind: 'BASE', value: 50,
      gainAs: { from: 'physical', to: 'cold' } },
  ] }] });
  assert.equal(result.offence!.damage.physical.min, 40);
  assert.equal(result.offence!.damage.fire.min, 100);
  assert.equal(result.offence!.damage.cold.min, 40);
});

test('simultaneous intrinsic splits draw on one physical range before nonrecursive gain', () => {
  const fire = { destination: 'fire' as const, percent: 25 };
  const cold = { destination: 'cold' as const, percent: 50 };
  for (const parts of [[fire, cold], [cold, fire]]) {
    const result = calculatePoe2({ ...input, skill: { ...input.skill, kind: 'attack',
      damage: { physical: { min: 80, max: 120 } }, intrinsicPhysicalSplits: parts },
      sources: [{ id: 'gain', kind: 'skill', modifiers: [
        { id: 'gain1', stat: 'damageGainAs', kind: 'BASE', value: 50, gainAs: { from: 'physical', to: 'fire' } },
        { id: 'gain2', stat: 'damageGainAs', kind: 'BASE', value: 50, gainAs: { from: 'fire', to: 'cold' } },
      ] }] });
    const { physical, fire: f, cold: c } = result.offence!.damage;
    assert.deepEqual([physical.min, physical.max, f.min, f.max, c.min, c.max], [20,30,30,45,50,75]);
  }
  for (const parts of [[fire,fire], [fire], ...[-1,76,NaN,Infinity].map(percent => [fire,{ ...cold, percent }])])
    assert.throws(() => calculatePoe2({ ...input, skill: { ...input.skill, kind: 'attack',
      intrinsicPhysicalSplits: parts } }), /intrinsic physical conversion/);
});
