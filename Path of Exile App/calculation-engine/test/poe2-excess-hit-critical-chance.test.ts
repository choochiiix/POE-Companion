import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { mapExcessHitCriticalChance } from '../poe2/excess-hit-critical-chance.ts';

test('excess hit chance grants base critical chance before increases', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8')) as {
    nodes: Record<string, { stats: string[] }>;
  };
  const flag = mapExcessHitCriticalChance(tree.nodes['9294']!.stats[0]!, 'flag');
  assert.ok(flag);
  const input = { version: 1 as const, ruleset: poe2Rules.id, pools: {},
    character: { level: 1, baseAccuracy: 100 },
    skill: { id: 'attack', kind: 'attack' as const, baseTime: 1, baseCritChance: 5,
      damage: { physical: { min: 100, max: 100 } } },
    enemy: { evasion: 0 }, sources: [{ id: 'tree', kind: 'passive' as const, modifiers: [
      flag, { id: 'inc', stat: 'critChance' as const, kind: 'INC' as const, value: 100 },
    ] }] };
  const result = calculatePoe2(input);
  assert.equal(result.offence?.chanceToHit, 100);
  assert.equal(result.offence?.criticalChance, 22.5);
  assert.equal(calculatePoe2({ ...input, enemy: { evasion: 1000 } }).offence?.criticalChance, 10 * 31 / 100);
  assert.equal(calculatePoe2({ ...input, skill: { ...input.skill, kind: 'spell' } })
    .offence?.criticalChance, 10);
});

test('both clauses are required for mapping', () => {
  assert.equal(mapExcessHitCriticalChance('Chance to Hit with Attacks can exceed 100%', 'x'), undefined);
});
