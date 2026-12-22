import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveProjectileEventSupport } from './phase33-projectile-event-support.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const line = (name: string, fragment: string) => {
  const gem = catalog.gems.find((entry: { name: string }) => entry.name === name);
  const set = gem.skillDefinitions[0].statSets[0];
  return [...set.staticLines, ...set.levels[0].statLines].find((entry: { sourceIds: string[] }) =>
    entry.sourceIds.some(id => id.includes(fragment)));
};
const types = ['Attack', 'Hit', 'Projectile', 'ProjectilesFromUser'];

test('chain and fork apply once to the explicitly selected event', () => {
  const chain = line('Chain I', 'after_chaining');
  const fork = line('Fork', 'forked_projectile_damage');
  assert.deepEqual(resolveProjectileEventSupport(chain, 'a', types, { priorChains: 0 }), []);
  assert.equal(resolveProjectileEventSupport(chain, 'a', types, { priorChains: 2 })?.[0]?.value, -30);
  assert.equal(resolveProjectileEventSupport(fork, 'a', types, { forked: true })?.[0]?.value, -30);
  assert.equal(resolveProjectileEventSupport(fork, 'a', types, {}), undefined);
});

test('pierce threshold and per-target modifiers differ', () => {
  const first = line('Pierce I', 'if_pierced_enemy');
  const third = line('Pierce III', 'per_pierced_target');
  assert.equal(resolveProjectileEventSupport(first, 'a', types, { priorPierces: 2 })?.[0]?.value, -20);
  assert.equal(resolveProjectileEventSupport(third, 'a', types, { priorPierces: 2 })?.[0]?.value, -40);
  assert.equal(resolveProjectileEventSupport(third, 'a', types, { priorPierces: 6 }), undefined);
  assert.equal(resolveProjectileEventSupport(first, 'a', [...types, 'Area'], { priorPierces: 1 }), undefined);
  assert.equal(resolveProjectileEventSupport({ ...first, text: 'changed' }, 'a', types, { priorPierces: 1 }), undefined);
});
