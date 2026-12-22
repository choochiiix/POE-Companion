import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewedFirstFrostboltHit } from './phase33-frostbolt-scenario.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const frost = catalog.gems.find((gem: { name: string }) => gem.name === 'Frostbolt').skillDefinitions[0];

test('first Frostbolt hit excludes terrain explosion and post-pierce quality scaling', () => {
  const projectile = frost.statSets[0];
  for (const level of [1, 10, 20, 40]) {
    const row = projectile.levels[level - 1];
    assert.equal(reviewedFirstFrostboltHit(frost, projectile, row,
      { firstEnemyHit: true, terrainExplosionHitsTarget: false }), true);
    assert.equal(reviewedFirstFrostboltHit(frost, projectile, row), false);
    assert.equal(reviewedFirstFrostboltHit(frost, projectile, row,
      { firstEnemyHit: false, terrainExplosionHitsTarget: false }), false);
    assert.equal(reviewedFirstFrostboltHit(frost, projectile, row,
      { firstEnemyHit: true, terrainExplosionHitsTarget: true }), false);
    assert.equal(reviewedFirstFrostboltHit(frost, frost.statSets[1], row,
      { firstEnemyHit: true, terrainExplosionHitsTarget: false }), false);
  }
  assert.ok(projectile.qualityLines.some((line: { sourceIds?: string[] }) =>
    line.sourceIds?.includes('active_skill_projectile_damage_+%_final_if_pierced_enemy')));
});
