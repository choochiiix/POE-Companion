import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveAssaultSupportDamage } from './phase33-assault-support.ts';

const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const lines = (name: string) => gems.find((gem: { name: string }) => gem.name === name).skillDefinitions[0].statSets[0].staticLines;
test('Pursuit and Retreat use distinct recent-hit conditions and delivery prohibitions', () => {
  const pursuit = lines('Pursuit I');
  assert.deepEqual(resolveAssaultSupportDamage(pursuit[0], 'p', 'melee', { projectileAttackHitInPast8Seconds: true }),
    [{ id: 'p', stat: 'damage', kind: 'MORE', value: 20 }]);
  assert.equal(resolveAssaultSupportDamage(pursuit[0], 'p', 'melee', {}), undefined);
  assert.deepEqual(resolveAssaultSupportDamage(pursuit[1], 'p', 'projectile', {}),
    [{ id: 'p', stat: 'damage', kind: 'MORE', value: -100 }]);
  const retreat = lines('Retreat III');
  assert.deepEqual(resolveAssaultSupportDamage(retreat[1], 'r', 'projectile', { meleeHitInPast4Seconds: false }), []);
  assert.deepEqual(resolveAssaultSupportDamage(retreat[1], 'r', 'projectile', { meleeHitInPast4Seconds: true }),
    [{ id: 'r', stat: 'damage', kind: 'MORE', value: 35 }]);
  assert.equal(resolveAssaultSupportDamage(retreat[1], 'r', undefined, {}), undefined);
  assert.equal(resolveAssaultSupportDamage({ ...retreat[1], text: retreat[1].text + ' always' }, 'r', 'projectile',
    { meleeHitInPast4Seconds: true }), undefined);
});

test('all six pinned support versions resolve both clauses for their own delivery', () => {
  const context = { projectileAttackHitInPast4Seconds: true, projectileAttackHitInPast8Seconds: true,
    meleeHitInPast4Seconds: true, meleeHitInPast8Seconds: true };
  for (const family of ['Pursuit', 'Retreat']) for (const tier of ['I', 'II', 'III']) {
    const delivery = family === 'Pursuit' ? 'melee' : 'projectile';
    for (const line of lines(family + ' ' + tier)) {
      assert.notEqual(resolveAssaultSupportDamage(line, 'test', delivery, context), undefined, family + ' ' + tier);
    }
  }
});
