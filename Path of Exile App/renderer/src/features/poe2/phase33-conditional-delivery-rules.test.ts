import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolveConditionalDeliveryDamage } from './phase33-conditional-delivery-rules.ts';
import { resolveGroupSupports } from './phase33-group-support-resolution.ts';

const catalog = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const gem = (name: string) => catalog.gems.find((entry: { name: string }) => entry.name === name);

test('Pursuit and Retreat use the matching hit history and delivery', () => {
  for (const [name, delivery, condition, value] of [
    ['Pursuit II', 'Melee', 'projectileAttackHitPast8s', 25],
    ['Pursuit III', 'Melee', 'projectileAttackHitRecently', 35],
    ['Retreat II', 'Projectile', 'meleeHitPast8s', 25],
    ['Retreat III', 'Projectile', 'meleeHitRecently', 35],
  ] as const) {
    const line = gem(name).skillDefinitions[0].statSets[0].staticLines.find(
      (entry: { text: string }) => entry.text.includes('if you have Damaged'));
    const types = ['Attack', delivery];
    assert.equal(resolveConditionalDeliveryDamage(line, 'x', types, {}), undefined);
    assert.deepEqual(resolveConditionalDeliveryDamage(line, 'x', types, { [condition]: false }), []);
    assert.equal(resolveConditionalDeliveryDamage(line, 'x', types, { [condition]: true })?.[0]?.value, value);
    assert.equal(resolveConditionalDeliveryDamage(line, 'x', ['Attack', 'Travel', delivery],
      { [condition]: true }), undefined);
  }
});

test('Vorana’s Siege links to a hit and requires an isolated target', () => {
  const active = gem('Armour Breaker'), support = gem("Vorana's Siege");
  const result = resolveGroupSupports(active, active.skillDefinitions[0].id,
    [{ instanceId: 'v', gem: support, level: 1, quality: 0 }], catalog.skillTypes);
  assert.equal(result.state, 'eligible');
  const line = support.skillDefinitions[0].statSets[0].staticLines[1];
  assert.equal(resolveConditionalDeliveryDamage(line, 'v', result.effectiveTypes!, { enemyIsolated: true })?.[0]?.value, 25);
  assert.deepEqual(resolveConditionalDeliveryDamage(line, 'v', result.effectiveTypes!, { enemyIsolated: false }), []);
  assert.equal(resolveConditionalDeliveryDamage({ ...line, text: line.text + ' while moving' },
    'v', result.effectiveTypes!, { enemyIsolated: true }), undefined);
});

test('Pursuit and Retreat have legal source links on their respective deliveries', () => {
  for (const [activeName, supportNames] of [
    ['Armour Breaker', ['Pursuit II', 'Pursuit III']],
    ['Lightning Arrow', ['Retreat II', 'Retreat III']],
  ] as const) {
    const active = gem(activeName);
    assert.ok(active);
    for (const name of supportNames) {
      const result = resolveGroupSupports(active, active.skillDefinitions[0].id,
        [{ instanceId: name, gem: gem(name), level: 1, quality: 0 }], catalog.skillTypes);
      assert.equal(result.state, 'eligible', name);
    }
  }
});
