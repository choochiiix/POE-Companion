import assert from 'node:assert/strict';
import test from 'node:test';
import { reservation } from './reservation.ts';
import type { SkillsSnapshot } from '../skills-types.ts';
const data = { gems: [{ id: 'a', name: 'Aura', gemType: 'spirit', skillDefinitions: [{ primary: true, types: [], statSets: [{ levels: [{ level: 1, reservations: { spirit: 30 } }] }] }] }, { id: 'b', name: 'Aura B', gemType: 'spirit', skillDefinitions: [{ primary: true, types: [], statSets: [{ levels: [{ level: 1 }] }] }] }, { id: 'c', name: 'Hit', gemType: 'active', skillDefinitions: [] }] } as unknown as SkillsSnapshot;
test('sums only active-set persistent reservations', () => {
 assert.deepEqual(reservation({ weaponSet: 1, poe2Skills: [{ skillId: 'a', level: 1, weaponSet: 1 }, { skillId: 'a', level: 1, weaponSet: 2 }, { skillId: 'c', weaponSet: 1 }] }, data), { used: 30, unknown: [] });
});
test('reports missing reservation data and linked multipliers conservatively', () => {
 const value = reservation({ poe2Skills: [{ skillId: 'b', level: 1 }, { skillId: 'a', level: 1, supports: ['support'] }] }, data);
 assert.equal(value.used, null);
 assert.equal(value.unknown.length, 2);
});
test('disabled persistent groups do not reserve spirit', () => {
 assert.deepEqual(reservation({ poe2Skills: [{ skillId: 'a', level: 1, enabled: false }] }, data), { used: 0, unknown: [] });
});
