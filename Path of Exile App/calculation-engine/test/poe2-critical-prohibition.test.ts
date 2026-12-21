import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';

test('critical prohibition resolves even when base critical chance is unknown', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {},
    sources: [{ id: 'support', kind: 'skill', modifiers: [
      { id: 'no-crit', stat: 'cannotCrit', kind: 'BASE', value: 1 },
      { id: 'crit', stat: 'critChance', kind: 'INC', value: 200 },
    ] }],
    skill: { id: 'hit', kind: 'spell', damage: { fire: { min: 10, max: 10 } } },
  });
  assert.equal(result.offence?.criticalChance, 0);
  assert.equal(result.offence?.criticalMultiplier, 0);
  assert.equal(result.offence?.averageHit, 10);
  assert.ok(!result.diagnostics.some(d => d.effect.includes('Base critical chance is unavailable')));
});
