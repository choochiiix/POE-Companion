import assert from 'node:assert/strict';
import test from 'node:test';
import { mapOrdinaryPassiveStatLine } from '../poe2/passive-stat-lines.ts';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';

test('flat critical chance is a base addition before increased and more', () => {
  const flat = mapOrdinaryPassiveStatLine('+1% to Critical Hit Chance', 'flat');
  assert.deepEqual(flat!.map(({ stat, kind, value }) => ({ stat, kind, value })),
    [{ stat: 'critChance', kind: 'BASE', value: 1 }]);
  assert.equal(mapOrdinaryPassiveStatLine('+0.5% to Critical Strike Chance', 'decimal')?.[0]?.value, 0.5);
  assert.deepEqual(mapOrdinaryPassiveStatLine('+1% to Critical Hit Chance against Burning Enemies', 'conditional'), undefined);
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {},
    character: { level: 1, baseAccuracy: 1000 }, enemy: { evasion: 2000 },
    skill: { id: 'attack', kind: 'attack', baseCritChance: 5, damage: { physical: { min: 10, max: 10 } } },
    sources: [{ id: 'item', kind: 'equipment', modifiers: [...flat!,
      { id: 'inc', stat: 'critChance', kind: 'INC', value: 13 },
      { id: 'more', stat: 'critChance', kind: 'MORE', value: 60 },
    ] }],
  });
  // (5 + 1) * 1.13 * 1.6 = 10.848, rounded to 10.85, then 78% hit confirmation.
  assert.ok(Math.abs((result.offence?.criticalChance ?? NaN) - 8.463) < 1e-10);
});

