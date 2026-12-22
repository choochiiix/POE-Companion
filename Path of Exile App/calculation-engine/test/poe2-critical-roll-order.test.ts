import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';

const input = {
  version: 1 as const, ruleset: poe2Rules.id, pools: {},
  character: { level: 1, baseAccuracy: 1000 },
  enemy: { evasion: 2000 },
  skill: { id: 'attack', kind: 'attack' as const, baseCritChance: 7.236,
    critMultiplier: 1.5, baseTime: 1, damage: { physical: { min: 100, max: 100 } } },
};

test('critical roll rounds before the second accuracy check', () => {
  const result = calculatePoe2({ ...input, sources: [{ id: 'tree', kind: 'passive',
    modifiers: [{ id: 'inc', stat: 'critChance', kind: 'INC', value: 20 }] }] });
  // 125 * 1000 / (1000 + 0.3 * 2000) rounds to 78.
  // 7.236 * 1.2 = 8.6832, rounded to 8.68 before multiplying by 0.78.
  assert.equal(result.offence?.chanceToHit, 78);
  assert.ok(Math.abs((result.offence?.criticalChance ?? NaN) - 6.7704) < 1e-10);
});

test('critical prohibition wins over increases and an unknown base', () => {
  const { baseCritChance: _base, ...skill } = input.skill;
  const result = calculatePoe2({ ...input, skill, sources: [{ id: 'support', kind: 'skill',
    modifiers: [
      { id: 'no-crit', stat: 'cannotCrit', kind: 'BASE', value: 1 },
      { id: 'inc', stat: 'critChance', kind: 'INC', value: 200 },
    ] }] });
  assert.equal(result.offence?.criticalChance, 0);
  assert.equal(result.offence?.criticalMultiplier, 0);
  assert.equal(result.offence?.chanceToHit, 78);
  assert.ok(Math.abs((result.offence?.averageHit ?? NaN) - 78) < 1e-10);
  assert.ok(!result.diagnostics.some(d => d.effect.includes('Base critical chance is unavailable')));
});
