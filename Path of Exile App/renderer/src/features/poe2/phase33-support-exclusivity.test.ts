import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolveDuplicateSupportEffects, resolveSupportTypeExclusions } from './phase33-support-exclusivity.ts';

test('identical effects prefer level then quality, preserving first on ties', () => {
  const result = resolveDuplicateSupportEffects([
    { instanceId: 'a', grantedEffectId: 'x', level: 1, quality: 20 },
    { instanceId: 'b', grantedEffectId: 'x', level: 2, quality: 0 },
    { instanceId: 'c', grantedEffectId: 'x', level: 2, quality: 10 },
    { instanceId: 'd', grantedEffectId: 'x', level: 2, quality: 10 },
    { instanceId: 'e' },
  ]);
  assert.deepEqual(result, { active: ['c'], superseded: ['a', 'b', 'd'], unresolved: ['e'] });
});

test('source exclusions evaluate other support types and postfix negation', () => {
  const { gems, skillTypes } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const rule = (name: string) => gems.find((gem: { name: string }) => gem.name === name)
    .skillDefinitions[0].supportRules;
  const frost = rule('Biting Frost I');
  const insight = rule("Mórrigan's Insight");
  assert.deepEqual(resolveSupportTypeExclusions(['Hit'], [
    { instanceId: 'frost', ...frost }, { instanceId: 'insight', ...insight },
  ], skillTypes), { excluded: [], unresolved: [] });
  const consume = { instanceId: 'consume', addedTypes: ['SkillConsumesFreeze'], excludedTypes: null };
  assert.deepEqual(resolveSupportTypeExclusions(['Hit'], [
    { instanceId: 'frost', ...frost }, consume,
  ], skillTypes).excluded, ['frost']);
  assert.deepEqual(resolveSupportTypeExclusions(['Hit'], [
    { instanceId: 'bad', excludedTypes: ['NOT'] },
  ], skillTypes).unresolved, ['bad']);
});
