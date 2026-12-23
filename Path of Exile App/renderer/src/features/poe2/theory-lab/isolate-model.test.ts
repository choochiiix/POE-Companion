import test from 'node:test';
import assert from 'node:assert/strict';
import { isolationOptions, isolateEvaluation, isolateMetric, validIsolationEncounter } from './isolate-model.ts';

const item = (id: string) => ({ itemId: id, name: id });

test('removing one active weapon preserves the other hand and all saved sets', () => {
  const draft = { weaponSet: 2, weaponSets: { 1: { 'main-hand': item('one') },
    2: { 'main-hand': item('two'), 'off-hand': item('shield') } }, equipment: { helmet: item('helmet') } };
  const before = structuredClone(draft);
  const options = isolationOptions(draft);
  assert.deepEqual(options.map(row => row.name), ['helmet', 'two', 'shield']);
  const removed = options.find(row => row.name === 'two')!;
  assert.deepEqual(removed.changes, { weaponSets: {
    1: { 'main-hand': item('one') }, 2: { 'main-hand': null, 'off-hand': item('shield') },
  } });
  assert.deepEqual(draft, before);
});

test('legacy weapon removal does not materialize a weapon set or discard a second hand', () => {
  const draft = { weaponSet: 1, equipment: { helmet: item('helmet'), 'main-hand': item('legacy'), 'off-hand': item('shield') } };
  const option = isolationOptions(draft).find(row => row.name === 'legacy')!;
  assert.deepEqual(option.changes, { equipment: { helmet: item('helmet'), 'main-hand': null, 'off-hand': item('shield') } });
  assert.equal(option.sourceId, 'weapon-set-1:main-hand');
});

test('removing a support affects only its exact group and preserves other support metadata', () => {
  const group = { groupId: 'a', name: 'Main', skillId: 'Gem', weaponSet: 1, supports: ['S', 'T'],
    supportMetadata: { S: { slot: 1, level: 2 }, T: { socket: 4, level: 3 } } };
  const other = { ...group, groupId: 'b', name: 'Other' };
  const draft = { weaponSet: 1, poe2Skills: [group, other, { ...other, groupId: 'off', weaponSet: 2 }] };
  const options = isolationOptions(draft);
  assert.equal(options.length, 4);
  const changes = options[0]!.changes.poe2Skills as typeof draft.poe2Skills;
  assert.deepEqual(changes[0]!.supports, ['T']);
  assert.deepEqual(changes[0]!.supportMetadata, { T: { socket: 4, level: 3 } });
  assert.deepEqual(changes[1], other);
  assert.deepEqual(changes[2], draft.poe2Skills[2]);
  assert.deepEqual(group.supports, ['S', 'T']);
});

test('comparison runs the independent engine and blocks unverified objective deltas', () => {
  const draft = { className: 'Warrior', level: 10,
    equipment: { helmet: { itemId: 'test', name: 'Unresolved helmet', explicitMods: ['+20 to maximum Life'] } } };
  const data = { characters: { classes: [{ name: 'Warrior', ascendancies: [],
    baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 } }] } };
  const option = isolationOptions(draft, data)[0]!;
  const pair = isolateEvaluation(draft, option, data, { penalty: 0, enemy: 0 });
  assert.equal(pair.candidate.equipment && (pair.candidate.equipment as Record<string, unknown>).helmet, null);
  const row = isolateMetric(pair, 'resources.life')!;
  assert.notEqual(row.before.value, row.after.value);
  assert.equal(row.difference, null);
  assert.ok(row.reasons.length);
  assert.equal(validIsolationEncounter({ penalty: 0, enemy: 0, distanceMeters: 1001 }), null);
  assert.equal(validIsolationEncounter({ penalty: 0, enemy: 0, accuracy: -1 }), null);
});
