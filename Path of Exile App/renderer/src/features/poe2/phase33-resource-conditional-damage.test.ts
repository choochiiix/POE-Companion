import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { isRetaliateStunOnly, resolveResourceConditionalDamage } from './phase33-resource-conditional-damage.ts';
import { resolveGroupSupports } from './phase33-group-support-resolution.ts';

const catalog = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const gem = (name: string) => catalog.gems.find((entry: { name: string }) => entry.name === name);
const lines = (name: string) => gem(name).skillDefinitions[0].statSets[0].staticLines;

test('Zenith uses a strict 90% mana threshold for spell damage', () => {
  const line = lines('Zenith II')[1];
  assert.equal(resolveResourceConditionalDamage(line, 'z', ['Spell'], {}), undefined);
  assert.deepEqual(resolveResourceConditionalDamage(line, 'z', ['Spell'], { currentMana: 90, maximumMana: 100 }), []);
  assert.equal(resolveResourceConditionalDamage(line, 'z', ['Spell'], { currentMana: 91, maximumMana: 100 })?.[0]?.value, 30);
  assert.equal(resolveResourceConditionalDamage(line, 'z', ['Spell'], { currentMana: 101, maximumMana: 100 }), undefined);
  const active = gem('Fireball');
  assert.equal(resolveGroupSupports(active, active.skillDefinitions[0].id,
    [{ instanceId: 'z', gem: gem('Zenith II'), level: 1, quality: 0 }], catalog.skillTypes).state, 'eligible');
});

test('Retaliate separates its stun-only sibling from conditional attack damage', () => {
  const [stun, damage] = lines('Retaliate II');
  assert.equal(isRetaliateStunOnly(stun), true);
  assert.equal(isRetaliateStunOnly({ ...stun, valuesById: { [stun.sourceIds[0]]: 50 } }), false);
  assert.equal(resolveResourceConditionalDamage(damage, 'r', ['Attack'], {}), undefined);
  assert.deepEqual(resolveResourceConditionalDamage(damage, 'r', ['Attack'], { stunBuildup: 0 }), []);
  assert.equal(resolveResourceConditionalDamage(damage, 'r', ['Attack'], { stunBuildup: 1 })?.[0]?.value, 40);
  const active = gem('Armour Breaker');
  assert.equal(resolveGroupSupports(active, active.skillDefinitions[0].id,
    [{ instanceId: 'r', gem: gem('Retaliate II'), level: 1, quality: 0 }], catalog.skillTypes).state, 'eligible');
});
