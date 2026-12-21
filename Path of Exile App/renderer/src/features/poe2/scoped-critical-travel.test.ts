import assert from 'node:assert/strict';
import test from 'node:test';
import { addLineModifiers } from './calculations-adapter.ts';
import type { Poe2Modifier, Poe2UnsupportedIssue } from '../../../../calculation-engine/poe2/model.ts';
import { stackModifiers } from '../../../../calculation-engine/poe2/modifiers.ts';

test('explicit arrow scope reaches critical bonus aggregation and unknown scope stays gated', () => {
  const line = 'Arrows gain [CriticalDamageBonus|Critical Damage Bonus] as they travel farther, up to\n50% increased [CriticalDamageBonus|Critical Damage Bonus] after 7 metres';
  const mods: Poe2Modifier[] = [];
  const unsupported: string[] = [];
  const issues: Poe2UnsupportedIssue[] = [];
  addLineModifiers(mods, unsupported, line, 'passive:11526', {
    id: 'arrow-skill', bow: true, kind: 'attack', projectile: true,
    skillTypes: ['Attack', 'Projectile', 'Arrow'], enemyDistanceMeters: 5.25,
  }, issues);
  assert.deepEqual(unsupported, []);
  assert.deepEqual(issues, []);
  const result = stackModifiers(100, mods.map(mod => ({ ...mod, sourceId: 'passive:11526' })),
    mod => mod.stat === 'critMultiplier');
  assert.equal(result.value, 125);
  const unknown: Poe2Modifier[] = [];
  const unknownIssues: Poe2UnsupportedIssue[] = [];
  addLineModifiers(unknown, [], line, 'passive:11526', {
    id: 'bow-skill', bow: true, kind: 'attack', projectile: true,
    skillTypes: ['Attack', 'Projectile', 'Bow'], enemyDistanceMeters: 7,
  }, unknownIssues);
  assert.deepEqual(unknown, []);
  assert.deepEqual(unknownIssues[0]?.domains, ['offence']);
});
