import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolveExtraSupportDamage } from './phase33-support-extra-rules.ts';
import { resolveGroupSupports } from './phase33-group-support-resolution.ts';

const catalog = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const gem = (name: string) => catalog.gems.find((entry: { name: string }) => entry.name === name);
const lines = (name: string) => gem(name).skillDefinitions[0].statSets[0].staticLines;

test('Bloodlust requires bleeding and applies only to melee physical hits', () => {
  const line = lines('Bloodlust')[1];
  assert.equal(resolveExtraSupportDamage(line, 'b', ['Melee'], {}), undefined);
  assert.deepEqual(resolveExtraSupportDamage(line, 'b', ['Melee'], { enemyBleeding: false }), []);
  assert.deepEqual(resolveExtraSupportDamage(line, 'b', ['Melee'], { enemyBleeding: true }),
    [{ id: 'b', stat: 'physicalDamage', kind: 'MORE', value: 30 }]);
  assert.deepEqual(resolveExtraSupportDamage(line, 'b', ['Melee', 'Travel'], { enemyBleeding: true }), []);
  assert.equal(resolveExtraSupportDamage({ ...line, text: line.text + ' while moving' }, 'b', ['Melee'],
    { enemyBleeding: true }), undefined);
});

test('Execute conditions are independent and both link to a melee hit', () => {
  const active = gem('Armour Breaker');
  const supports = ['Bloodlust', 'Execute III'].map(name =>
    ({ instanceId: name, gem: gem(name), level: 1, quality: 0 }));
  assert.equal(resolveGroupSupports(active, active.skillDefinitions[0].id, supports, catalog.skillTypes).state, 'eligible');
  const execute = lines('Execute III');
  const context = { playerOnLowLife: true, enemyOnLowLife: false };
  assert.equal(resolveExtraSupportDamage(execute[0], 'p', ['Melee'], context)?.[0]?.value, 30);
  assert.deepEqual(resolveExtraSupportDamage(execute[1], 'e', ['Melee'], context), []);
  assert.equal(resolveExtraSupportDamage(execute[1], 'e', ['Melee'], { playerOnLowLife: true }), undefined);
});
