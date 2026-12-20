import assert from 'node:assert/strict';
import test from 'node:test';
import { mapScopedStatLine } from '../poe2/scoped-stat-lines.ts';

test('tree weapon clauses retain skill scope and ignore inapplicable weapon sets', () => {
  const bow = { skillId: 'selected', kind: 'attack' as const, weaponClass: 'Bow', weaponHands: 2 as const };
  assert.deepEqual(mapScopedStatLine('20% increased Physical Damage with Bows', 'node', bow), [{
    id: 'node', stat: 'physicalDamage', value: 20, kind: 'INC', scope: 'global',
    skillId: 'selected', skillKind: 'attack',
  }]);
  assert.deepEqual(mapScopedStatLine('10% increased Damage with One Handed [Melee] Weapons', 'node', bow), []);
  assert.deepEqual(mapScopedStatLine('10% increased Damage with Two Handed Weapons', 'node', bow)?.[0]?.stat, 'damage');
  assert.deepEqual(mapScopedStatLine('12% increased Damage with Swords', 'node', bow), []);
  assert.equal(mapScopedStatLine('12% increased Damage with Swords', 'node', { skillId: 'selected', kind: 'attack' }), undefined);
  assert.deepEqual(mapScopedStatLine('12% increased Damage with Swords', 'node', { skillId: 'selected', kind: 'spell' }), []);
});

test('delivery clauses preserve type and do not consume conditional effects', () => {
  const context = { skillId: 'hit', melee: true, projectile: false };
  assert.equal(mapScopedStatLine('15% reduced Melee Physical Damage', 'n', context)?.[0]?.value, -15);
  assert.deepEqual(mapScopedStatLine('10% increased Projectile Damage', 'n', context), []);
  assert.equal(mapScopedStatLine('10% increased Melee Damage while Holding a Shield', 'n', context), undefined);
  assert.equal(mapScopedStatLine('10% increased Melee Damage', 'n', { skillId: 'hit' }), undefined);
});
