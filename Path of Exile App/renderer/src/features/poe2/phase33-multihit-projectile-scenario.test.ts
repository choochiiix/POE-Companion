import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { reviewedMultiHitProjectiles } from './phase33-multihit-projectile-scenario.ts';

test('reviewed knife attacks require explicit ordinary projectile hit counts', () => {
  const data = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  for (const name of ['Ethereal Knives', 'Whirling Blades']) {
    const gem = data.gems.find((entry: { name: string }) => entry.name === name);
    const definition = gem.skillDefinitions[0];
    const set = definition.statSets[0];
    const context = { singleWeapon: true, projectileHits: 3, quality: 0,
      supportCount: 0, fromStealth: false, darknessSpent: 0 };
    for (const level of [1, 12, 20, 30, 40]) {
      const row = set.levels.find((entry: { level: number }) => entry.level === level);
      assert.equal(reviewedMultiHitProjectiles(definition, set, row, context), 3);
      for (const invalid of [{ projectileHits: 0 }, { projectileHits: 21 },
        { projectileHits: 1.5 }, { quality: 1 }, { supportCount: 1 }, { singleWeapon: false }])
        assert.equal(reviewedMultiHitProjectiles(definition, set, row, { ...context, ...invalid }), undefined);
      assert.equal(reviewedMultiHitProjectiles(definition, set, row, { ...context,
        ...(name === 'Ethereal Knives' ? { fromStealth: true } : { darknessSpent: 1 }),
      }), undefined);
    }
  }
});
