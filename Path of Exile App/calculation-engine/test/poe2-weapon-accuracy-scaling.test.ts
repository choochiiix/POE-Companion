import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { mapWeaponAccuracyScaling } from '../poe2/weapon-accuracy-scaling.ts';

const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
const modifiers = mapWeaponAccuracyScaling(tree.nodes['41008'].stats[0], 'penetrate')!;
const skill = { id: 'strike', kind: 'attack' as const, baseTime: 1, baseCritChance: 0,
  damage: {}, weaponDamage: { physical: { min: 10, max: 10 } }, damageEffectiveness: 0.5,
  weaponBaseAccuracy: 101,
  mechanicProfile: { definitionId: 'strike', statSetId: 'strike', level: 1, actor: 'player' as const,
    delivery: 'strike' as const, formula: 'weapon' as const, alwaysHits: true, hitReasons: [], dpsReasons: [] } };
const input = { version: 1 as const, ruleset: poe2Rules.id, pools: {},
  sources: [{ id: 'tree', kind: 'passive' as const, modifiers }], skill };

test('Penetrate scales local base Accuracy with upward rounding and skill effectiveness', () => {
  assert.equal(modifiers[0]?.weaponAccuracyPercent, 25);
  const result = calculatePoe2(input);
  const baseline = calculatePoe2({ ...input, sources: [] });
  assert.equal(result.offence!.damage.physical.min - baseline.offence!.damage.physical.min, 13);
  assert.equal(result.offence!.damage.physical.max - baseline.offence!.damage.physical.max, 13);
});

test('unknown weapon Accuracy is gated and spells do not receive the modifier', () => {
  const { weaponBaseAccuracy: _accuracy, ...skillWithoutAccuracy } = skill;
  const missing = calculatePoe2({ ...input, skill: skillWithoutAccuracy });
  assert.equal(missing.validity['offence.averageHit']?.status, 'unsupported');
  const spell = calculatePoe2({ ...input, skill: { ...skill, kind: 'spell' } });
  const baseline = calculatePoe2({ ...input, skill: { ...skill, kind: 'spell' }, sources: [] });
  assert.deepEqual(spell.offence?.damage, baseline.offence?.damage);
  assert.equal(mapWeaponAccuracyScaling('Attacks using your Weapons have Added Physical Damage equal to 25% of the Accuracy Rating on the Weapon while moving', 'bad'), undefined);
});
