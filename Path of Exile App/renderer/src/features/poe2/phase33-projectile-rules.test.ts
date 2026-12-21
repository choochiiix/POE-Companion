import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewedPrimaryProjectileHit } from './phase33-projectile-rules.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const definition = (name: string) => catalog.gems.find((gem: { name: string }) => gem.name === name).skillDefinitions[0];

test('pinned direct projectile sets retain their own hit across levels', () => {
  for (const name of ['Essence Drain', 'Frostbolt']) {
    const skill = definition(name);
    const set = skill.statSets[0];
    for (const level of [1, 10, 20]) {
      const source = set.levels.find((entry: { level: number }) => entry.level === level);
      assert.equal(reviewedPrimaryProjectileHit(skill, set, source), true, name);
      assert.equal(reviewedPrimaryProjectileHit(skill, skill.statSets[1], source), false);
    }
  }
});

test('unreviewed projectile counts and changed descriptions remain unresolved', () => {
  const skill = definition('Frostbolt');
  const set = skill.statSets[0];
  const source = set.levels[0];
  assert.equal(reviewedPrimaryProjectileHit({ ...skill, description: 'Repeated hits' }, set, source), false);
  assert.equal(reviewedPrimaryProjectileHit(skill, { ...set }, source), true);
  assert.equal(reviewedPrimaryProjectileHit(skill, { ...set, levels: [{ ...source,
    statLines: [...source.statLines, { sourceIds: ['base_number_of_projectiles'] }] }] }, source), false);
  const free = definition('Freezing Shards');
  assert.equal(reviewedPrimaryProjectileHit(free, free.statSets[0], free.statSets[0].levels[0]), false);
});
