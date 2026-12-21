import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';

const main = { weaponDamage: { physical: { min: 100, max: 100 } }, baseTime: 0.5,
  baseCritChance: 5, accuracy: 100 };
const off = { weaponDamage: { physical: { min: 200, max: 200 } }, baseTime: 1,
  baseCritChance: 20, accuracy: 500 };
const input = { version: 1 as const, ruleset: poe2Rules.id, pools: {}, sources: [],
  character: { level: 50, baseAccuracy: 100 }, enemy: { evasion: 1000 },
  skill: { id: 'strike', kind: 'attack' as const, damage: {}, damageEffectiveness: 1 } };

test('dual wield calculates each hand before combining speed and damage', () => {
  const a = calculatePoe2({ ...input, skill: { ...input.skill, ...main } }).offence!;
  const b = calculatePoe2({ ...input, skill: { ...input.skill, ...off } }).offence!;
  const run = (mode: 'alternating' | 'separate-hits') => calculatePoe2({ ...input,
    skill: { ...input.skill, dualWield: { mode, mainHand: main, offHand: off } } });
  const alternating = run('alternating').offence!;
  assert.equal(alternating.rate, 4 / 3);
  assert.equal(alternating.averageHit, (a.averageHit + b.averageHit) / 2);
  assert.ok(Math.abs(alternating.dps! - (a.averageHit + b.averageHit) / 1.5) < 1e-9);
  assert.equal(run('separate-hits').offence!.dps, alternating.dps! * 2);
  assert.equal(run('alternating').defences.outgoingChanceToHit.value, (a.chanceToHit! + b.chanceToHit!) / 2);
});

test('missing hand timing and critical chance remain unavailable', () => {
  const result = calculatePoe2({ ...input, skill: { ...input.skill, dualWield: {
    mode: 'alternating', mainHand: main, offHand: { weaponDamage: off.weaponDamage },
  } } });
  assert.equal(result.offence!.rate, null);
  assert.equal(result.offence!.criticalChance, null);
  assert.notEqual(result.validity['offence.dps']?.status, 'verified');
});

test('invalid hand values are rejected', () => {
  assert.throws(() => calculatePoe2({ ...input, skill: { ...input.skill, dualWield: {
    mode: 'alternating', mainHand: main, offHand: { ...off, baseTime: -1 },
  } } }), RangeError);
});

