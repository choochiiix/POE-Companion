import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { reviewedUnsealedSalvo } from './phase33-sealed-attack-scenario.ts';

test('Freezing Salvo at zero seals and no projectile modifiers has one impact', () => {
  const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const gem = data.gems.find((entry: { name: string }) => entry.name === 'Freezing Salvo');
  const definition = gem.skillDefinitions[0];
  const set = definition.statSets[0];
  const context = { seals: 0, quality: 0, supportCount: 0, singleWeapon: true };
  for (const level of [1, 12, 20, 30, 40]) {
    const row = set.levels.find((entry: { level: number }) => entry.level === level);
    assert.ok(row.damageMultiplier > 0);
    assert.equal(reviewedUnsealedSalvo(definition, set, row, context), true);
    for (const invalid of [{ seals: 1 }, { seals: undefined }, { quality: 1 },
      { supportCount: 1 }, { singleWeapon: false }])
      assert.equal(reviewedUnsealedSalvo(definition, set, row, { ...context, ...invalid }), false);
    assert.equal(reviewedUnsealedSalvo(definition, set, { ...row,
      statLines: [...row.statLines, { sourceIds: ['base_number_of_projectiles'] }],
    }, context), false);
  }
});
