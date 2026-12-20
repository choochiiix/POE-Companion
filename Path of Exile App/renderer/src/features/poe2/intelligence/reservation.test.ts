import assert from 'node:assert/strict';
import test from 'node:test';
import { reservation } from './reservation.ts';
import type { SkillsSnapshot } from '../skills-types.ts';
const data = { gems: [{ id: 'a', name: 'Aura', gemType: 'spirit', skillDefinitions: [{ primary: true, types: [], statSets: [{ levels: [{ level: 1, reservations: { spirit: 30 } }] }] }] }, { id: 'b', name: 'Aura B', gemType: 'spirit', skillDefinitions: [{ primary: true, types: [], statSets: [{ levels: [{ level: 1 }] }] }] }, { id: 'c', name: 'Hit', gemType: 'active', skillDefinitions: [] }] } as unknown as SkillsSnapshot;
test('sums only active-set persistent reservations', () => {
 assert.deepEqual(reservation({ weaponSet: 1, poe2Skills: [{ skillId: 'a', level: 1, quality: 0, weaponSet: 1 }, { skillId: 'a', level: 1, quality: 0, weaponSet: 2 }, { skillId: 'c', weaponSet: 1 }] }, data), { used: 30, unknown: [] });
});
test('persistent quality must be known before a reservation is complete', () => {
 assert.equal(reservation({ poe2Skills: [{ skillId: 'a', level: 1 }] }, data).used, null);
 assert.equal(reservation({ poe2Skills: [{ skillId: 'a', level: 1, quality: 10 }] }, data).used, null);
});
test('persistent reservations use the selected part rather than an unrelated stat set', () => {
 const multi = { gems: [{ id: 'multi', name: 'Multiple parts', gemType: 'spirit', skillDefinitions: [
  { primary: true, types: [], statSets: [
   { id: 'first', levels: [{ level: 1 }] },
   { id: 'second', levels: [{ level: 1, reservations: { spirit: 30 } }] },
  ] },
 ] }] } as unknown as SkillsSnapshot;
 assert.equal(reservation({ poe2Skills: [{ skillId: 'multi', level: 1, quality: 0 }] }, multi).used, null);
 assert.equal(reservation({ poe2Skills: [{ skillId: 'multi', level: 1, quality: 0, skillPart: 1 }] }, multi).used, null);
 assert.equal(reservation({ poe2Skills: [{ skillId: 'multi', level: 1, quality: 0, skillPart: 2 }] }, multi).used, 30);
});
test('a generic support cost percentage is not assumed to scale Spirit', () => {
 const catalog = { skillTypes: ['Spell'], gems: [
  { id: 'aura', kind: 'active', name: 'Aura', gemType: 'spirit', grantIds: [], skillDefinitions: [
   { primary: true, types: ['Spell'], statSets: [{ levels: [{ level: 1, reservations: { spirit: 30 } }] }] },
  ] },
  { id: 'support', kind: 'support', name: 'Support', grantIds: [], skillDefinitions: [
   { supportRules: { allowedTypes: ['Spell'], excludedTypes: [], costMultiplier: 120 },
    statSets: [{ levels: [{ level: 1, statLines: [] }] }] },
  ] },
 ] } as unknown as SkillsSnapshot;
 const value = reservation({ poe2Skills: [{ skillId: 'aura', level: 1, quality: 0, supports: ['support'],
  supportMetadata: { support: { level: 1, quality: 0 } } }] }, catalog);
 assert.equal(value.used, null);
 assert.ok(value.unknown.some(reason => reason.includes('cost multiplier applicability')));
});
test('reports missing reservation data and linked multipliers conservatively', () => {
 const value = reservation({ poe2Skills: [{ skillId: 'b', level: 1 }, { skillId: 'a', level: 1, supports: ['support'] }] }, data);
 assert.equal(value.used, null);
 assert.equal(value.unknown.length, 2);
});
test('disabled persistent groups do not reserve spirit', () => {
 assert.deepEqual(reservation({ poe2Skills: [{ skillId: 'a', level: 1, enabled: false }] }, data), { used: 0, unknown: [] });
});

test('active-tagged skills with explicit Spirit costs reserve without a persistent tag', () => {
 const catalog = { gems: [{ id: 'active', name: 'Active', gemType: 'active', skillDefinitions: [
  { primary: true, types: [], statSets: [{ levels: [{ level: 1, reservations: { spirit: 20 } }] }] },
 ] }] } as unknown as SkillsSnapshot;
 assert.equal(reservation({ poe2Skills: [{ skillId: 'active', level: 1, quality: 0 }] }, catalog).used, 20);
});

test('unhandled skill reservation modifiers prevent authoritative totals', () => {
 const catalog = { gems: [{ id: 'a', name: 'Aura', gemType: 'spirit', skillDefinitions: [
  { primary: true, types: [], statSets: [{ staticLines: [{ text: 'Reserves 20% less Spirit' }],
   levels: [{ level: 1, reservations: { spirit: 30 } }] }] },
 ] }] } as unknown as SkillsSnapshot;
 const value = reservation({ poe2Skills: [{ skillId: 'a', level: 1, quality: 0 }] }, catalog);
 assert.equal(value.used, null);
 assert.ok(value.unknown.some(reason => reason.includes('Unresolved skill reservation effect')));
});
