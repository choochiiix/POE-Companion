import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mapNormalBodyArmourBonus } from '../poe2/normal-body-armour-bonuses.ts';

test('pinned normal body armour bonuses retain their operations and units', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8')) as {
    nodes: Record<string, { stats: string[] }>;
  };
  for (const [node, stat, kind, value] of [
    ['22908', 'spirit', 'INC', 30], ['49340', 'strength', 'INC', 20],
    ['61039', 'fireResistance', 'BASE', 75],
  ] as const) {
    assert.deepEqual(mapNormalBodyArmourBonus(tree.nodes[node]!.stats[0]!, node),
      { id: node, stat, kind, value, scope: 'global' });
  }
});

test('unrecognized body armour clauses remain unresolved', () => {
  assert.equal(mapNormalBodyArmourBonus('Body Armour grants -30% increased Spirit', 'x'), undefined);
  assert.equal(mapNormalBodyArmourBonus('Body Armour grants 30% increased Spirit while Channelling', 'x'), undefined);
  assert.equal(mapNormalBodyArmourBonus('Body Armour grants 50% of Armour also applies to Elemental Damage', 'x'), undefined);
});
