import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewedFreezingShardsHits } from './phase33-freezing-shards-scenario.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const shards = catalog.gems.find((gem: { name: string }) => gem.name === 'Freezing Shards').skillDefinitions[0];

test('Freezing Shards permits explicit simultaneous projectile hits within the base count', () => {
  const set = shards.statSets[0];
  for (const level of [1, 10, 20, 40]) {
    const row = set.levels[level - 1];
    assert.equal(reviewedFreezingShardsHits(shards, set, row, { projectileHits: 5 }), 5);
    assert.equal(reviewedFreezingShardsHits(shards, set, row, { projectileHits: 1 }), 1);
    for (const projectileHits of [0, 6, 1.5, NaN])
      assert.equal(reviewedFreezingShardsHits(shards, set, row, { projectileHits }), undefined);
    assert.equal(reviewedFreezingShardsHits(shards, set, row), undefined);
  }
  assert.ok(set.qualityLines.some((line: { sourceIds?: string[] }) => line.sourceIds?.includes('base_number_of_projectiles')));
});
