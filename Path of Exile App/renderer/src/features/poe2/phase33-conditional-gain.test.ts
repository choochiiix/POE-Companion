import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolveConditionalSupportGain } from './phase33-conditional-gain.ts';
import { resolveGroupSupports } from './phase33-group-support-resolution.ts';

const catalog = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const gem = (name: string) => catalog.gems.find((entry: { name: string }) => entry.name === name);

test('Immolate gains fire from attack damage only against an ignited target', () => {
  const line = gem('Immolate').skillDefinitions[0].statSets[0].staticLines[1];
  assert.equal(resolveConditionalSupportGain(line, 'i', ['Attack'], {}), undefined);
  assert.deepEqual(resolveConditionalSupportGain(line, 'i', ['Attack'], { enemyIgnited: false }), []);
  assert.deepEqual(resolveConditionalSupportGain(line, 'i', ['Attack'], { enemyIgnited: true }),
    [{ id: 'i', stat: 'damageGainAs', kind: 'BASE', value: 30,
      gainAs: { from: 'all', to: 'fire' } }]);
  assert.deepEqual(resolveConditionalSupportGain(line, 'i', ['Spell'], { enemyIgnited: true }), []);
  assert.equal(resolveConditionalSupportGain({ ...line, text: line.text + ' while moving' },
    'i', ['Attack'], { enemyIgnited: true }), undefined);
});

test('Immolate has a legal source link on Armour Breaker', () => {
  const active = gem('Armour Breaker');
  assert.equal(resolveGroupSupports(active, active.skillDefinitions[0].id,
    [{ instanceId: 'i', gem: gem('Immolate'), level: 1, quality: 0 }], catalog.skillTypes).state, 'eligible');
});
