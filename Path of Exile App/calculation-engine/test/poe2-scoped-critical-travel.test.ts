import assert from 'node:assert/strict';
import test from 'node:test';
import { mapScopedCriticalTravel } from '../poe2/scoped-critical-travel.ts';

const ambush = '40% increased [CriticalDamageBonus|Critical Damage Bonus] with [Ambushing] Skills';
const arrow = 'Arrows gain [CriticalDamageBonus|Critical Damage Bonus] as they travel farther, up to\n50% increased [CriticalDamageBonus|Critical Damage Bonus] after 7 metres';

test('critical bonuses require explicit source scope', () => {
  assert.equal(mapScopedCriticalTravel(ambush, 'a', { skillId: 's', skillTypes: ['Attack', 'Melee'] }), undefined);
  assert.deepEqual(mapScopedCriticalTravel(ambush, 'a', { skillId: 's', skillTypes: ['Ambushing'] }),
    [{ id: 'a', stat: 'critMultiplier', kind: 'INC', value: 40, scope: 'global', skillId: 's' }]);
  assert.equal(mapScopedCriticalTravel(arrow, 'a', { skillId: 's', skillTypes: ['Bow', 'Projectile'], enemyDistanceMeters: 7 }), undefined);
  assert.deepEqual(mapScopedCriticalTravel(arrow, 'a', { skillId: 's', projectile: false }), []);
});

test('arrow critical bonus follows the pinned distance ramp', () => {
  for (const [distance, expected] of [[0, 0], [3.5, 0], [5.25, 25], [7, 50], [12, 50]]) {
    const result = mapScopedCriticalTravel(arrow, 'a', {
      skillId: 's', skillTypes: ['Arrow'], enemyDistanceMeters: distance!,
    });
    assert.equal(result?.[0]?.value, expected);
    assert.equal(result?.[0]?.skillId, 's');
  }
  assert.equal(mapScopedCriticalTravel(arrow, 'a', { skillId: 's', skillTypes: ['Arrow'] }), undefined);
  assert.equal(mapScopedCriticalTravel(arrow, 'a', { skillId: 's', skillTypes: ['Arrow'], enemyDistanceMeters: -1 }), undefined);
});
