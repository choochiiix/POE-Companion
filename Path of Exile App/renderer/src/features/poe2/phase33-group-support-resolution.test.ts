import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolveGroupSupports } from './phase33-group-support-resolution.ts';
import type { SkillGem } from './skills-types.ts';

const catalog = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const gem = (name: string): SkillGem => catalog.gems.find((entry: { name: string }) => entry.name === name);
const link = (name: string, instanceId = name) => ({ instanceId, gem: gem(name), level: 1, quality: 0 });

test('duplicate support instances contribute once and retain the winning identity', () => {
  const active = gem('Fireball');
  const result = resolveGroupSupports(active, active.skillDefinitions[0]!.id,
    [link('Cold Attunement', 'first'), link('Cold Attunement', 'second')], catalog.skillTypes);
  assert.equal(result.state, 'eligible');
  assert.deepEqual(result.activeInstanceIds, ['first']);
  assert.deepEqual(result.supersededInstanceIds, ['second']);
});

test('different supports sharing an exclusivity marker remain unresolved', () => {
  const active = gem('Fireball');
  const result = resolveGroupSupports(active, active.skillDefinitions[0]!.id,
    [link('Biting Frost I'), link("Mórrigan's Insight")], catalog.skillTypes);
  assert.equal(result.state, 'unverified');
  assert.equal(result.effectiveTypes, undefined);
});

test('ordinary paired supports resolve together when all source rules permit', () => {
  const active = gem('Fireball');
  const result = resolveGroupSupports(active, active.skillDefinitions[0]!.id,
    [link('Cold Attunement'), link('Fire Attunement')], catalog.skillTypes);
  assert.equal(result.state, 'eligible');
  assert.deepEqual(result.activeInstanceIds, ['Cold Attunement', 'Fire Attunement']);
});
