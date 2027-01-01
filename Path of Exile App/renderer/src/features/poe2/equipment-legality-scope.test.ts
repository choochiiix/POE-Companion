import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../../../../calculation-engine/poe2/index.ts';
import { derivePoe2BuildLegality } from './build-legality.ts';

const base = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, sources: [] });
const requirement = (sourceId: string, slot: string, status: 'met' | 'unmet' = 'met') => ({
  sourceId, slot, status, deficits: status === 'unmet' ? { strength: 1 } : {}, reasons: [],
});

test('inactive weapon-set requirements cannot make active-set equipment illegal', () => {
  const build = { weaponSet: 1, weaponSets: { '1': { 'main-hand': { itemClass: 'Bow' } },
    '2': { 'main-hand': { itemClass: 'Two Hand Sword' }, 'off-hand': { itemClass: 'Shield' } } } };
  const result = { ...base, requirements: [
    requirement('weapon-set-1:main-hand', 'main-hand'),
    requirement('weapon-set-2:main-hand', 'main-hand', 'unmet'),
    requirement('weapon-set-2:off-hand', 'off-hand', 'unmet'),
  ] };
  assert.equal(derivePoe2BuildLegality(build, {}, result).equipment, 'verified');
});

test('conditional third ring is checked only while its passive-unlocked slot is active', () => {
  const ring = { itemClass: 'Ring' };
  const inactive = { className: 'Huntress', ascendancy: 'Ritualist', equipment: { 'ring-three': ring },
    tree: { allocatedNodeIds: [] } };
  const inactiveResult = { ...base, requirements: [requirement('equipment:ring-three', 'ring-three', 'unmet')] };
  assert.equal(derivePoe2BuildLegality(inactive, {}, inactiveResult).equipment, 'verified');

  const active = { ...inactive, tree: { allocatedNodeIds: ['34785'] } };
  const activeResult = { ...base, requirements: [requirement('equipment:ring-three', 'ring-three')] };
  assert.equal(derivePoe2BuildLegality(active, {}, activeResult).equipment, 'verified');
  assert.equal(derivePoe2BuildLegality(active, {}, { ...base, requirements: [] }).equipment, 'unknown');
});
