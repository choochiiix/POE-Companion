import test from 'node:test';
import assert from 'node:assert/strict';
import { projectedBuild, projectionRequirements, projectionTransition } from './projection-model.ts';
import type { Poe2ItemRequirementInput, Poe2RequirementResult } from '../../../../../calculation-engine/poe2/model.ts';

const item = (id: string) => ({ itemId: id, baseId: id, name: id, baseType: id, itemClass: 'Helmet', rarity: 'Normal', requirements: { level: 1, strength: 0, dexterity: 0, intelligence: 0 }, implicit: [], explicit: [], modifiers: [], tags: [], level: 1, baseStats: {} });

test('level projection stages gear or gems without inheriting class, tree, reward state or active set', () => {
  const base = { level: 20, className: 'Warrior', weaponSet: 1, tree: { allocatedNodeIds: ['a'] }, calculation: { campaignRewards: { 'act1.beira.cold-resistance': 'present' } }, equipment: { helmet: item('old') }, poe2Skills: [] };
  const donor = { level: 90, className: 'Witch', weaponSet: 2, tree: { allocatedNodeIds: ['b'] }, calculation: { campaignRewards: {} }, equipment: { helmet: item('new') }, poe2Skills: [{ skillId: 'gem', level: 2 }] };
  const original = structuredClone(base);
  const projection = projectedBuild(base, 10, donor, { gear: true, skills: false });
  assert.equal(projection.level, 10);
  assert.equal(projection.className, 'Warrior');
  assert.equal(projection.weaponSet, 1);
  assert.deepEqual(projection.tree, original.tree);
  assert.deepEqual(projection.calculation, original.calculation);
  assert.deepEqual(projection.equipment, donor.equipment);
  assert.deepEqual(projection.poe2Skills, original.poe2Skills);
  assert.deepEqual(base, original);
  assert.equal(projectionTransition(base, projection, 20, 10).equipment.changes.length, 1);
  assert.throws(() => projectedBuild(base, 101));
});

test('requirement markers group only sourced levels and preserve canonical legality', () => {
  const inputs: Poe2ItemRequirementInput[] = [
    { sourceId: 'one', slot: 'helmet', requiredLevel: 20, requirementsKnown: true },
    { sourceId: 'two', slot: 'active-gem', kind: 'active-gem', requiredLevel: 20, requirementsKnown: true },
    { sourceId: 'three', slot: 'support-gem', kind: 'support-gem', requiredLevel: 60, requirementsKnown: true },
    { sourceId: 'four', slot: 'boots', requirementsKnown: false },
  ];
  const results: Poe2RequirementResult[] = [{ sourceId: 'one', slot: 'helmet', status: 'unmet', deficits: { strength: 5 }, reasons: ['Strength'] }];
  const projection = projectionRequirements(inputs, results, 20);
  assert.deepEqual(projection.markers.map(marker => [marker.level, marker.rows.length]), [[20, 2], [60, 1]]);
  assert.deepEqual([projection.reached, projection.future, projection.unknown], [2, 1, 1]);
  assert.equal(projection.rows[0].levelState, 'reached');
  assert.equal(projection.rows[0].result?.status, 'unmet');
});
