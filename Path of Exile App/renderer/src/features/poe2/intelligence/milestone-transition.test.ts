import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeMilestoneTransitions } from './milestone-transition.ts';
import type { MilestoneSnapshot } from './milestone-transition.ts';

const tree = (changes: Record<string, unknown> = {}) => ({ className: 'Warrior', ascendancy: 'None',
  allocatedNodeIds: ['1', '2'], nodeWeaponSets: { '2': [1] }, attributeSelections: { '2': 'strength' },
  variantSelections: {}, masterySelections: {}, ...changes });
const milestone = (id: string, target: number, build: Record<string, unknown>): MilestoneSnapshot => ({ id, name: id, level: target, build });
const base = () => ({ className: 'Warrior', level: 10, tree: tree(), equipment: {}, weaponSets: { '1': {}, '2': {}, '3': {} }, poe2Skills: [] });

test('uses adjacent saved order, preserves captured and target levels, and never mutates snapshots', () => {
  const a = base(), b = { ...base(), level: 20 }, c = { ...base(), level: undefined };
  const milestones = [milestone('first', 90, a), milestone('second', 5, b), milestone('third', 50, c)];
  const original = structuredClone(milestones), rows = summarizeMilestoneTransitions(milestones);
  assert.deepEqual(milestones, original);
  assert.deepEqual(rows.map(x => [x.from.id, x.to.id]), [['first', 'second'], ['second', 'third']]);
  assert.deepEqual([rows[0].from.targetLevel, rows[0].from.capturedLevel, rows[0].to.targetLevel, rows[0].to.capturedLevel], [90, 10, 5, 20]);
  assert.equal(rows[0].numeric.comparable, false); assert.match(rows[0].numeric.reason, /levels differ/);
  assert.equal(rows[1].to.capturedLevel, null); assert.match(rows[1].numeric.reason, /missing/);
  assert.equal(summarizeMilestoneTransitions([milestones[0]]).length, 0);
  assert.equal(summarizeMilestoneTransitions([milestones[0], milestone('same', 99, base())])[0].numeric.comparable, true);
});

test('describes planned level intervals and each captured level relative to its own target', () => {
  const plans = [
    milestone('first', 10, { ...base(), level: 8 }),
    milestone('second', 20, { ...base(), level: 20 }),
    milestone('third', 20, { ...base(), level: 21 }),
    milestone('fourth', 1, { ...base(), level: 20 }),
    milestone('legacy', 100, { ...base(), level: undefined }),
  ];
  const original = structuredClone(plans);
  const rows = summarizeMilestoneTransitions(plans);
  assert.deepEqual(rows.map(row => row.levelPlan), [
    { targetDelta: 10, from: { status: 'below', levels: 2 }, to: { status: 'at', levels: 0 } },
    { targetDelta: 0, from: { status: 'at', levels: 0 }, to: { status: 'above', levels: 1 } },
    { targetDelta: -19, from: { status: 'above', levels: 1 }, to: { status: 'above', levels: 19 } },
    { targetDelta: 99, from: { status: 'above', levels: 19 }, to: { status: 'unknown', levels: null } },
  ]);
  assert.deepEqual(plans, original, 'Reviewing the level plan cannot alter captured builds or saved order.');
});

test('withholds invalid level comparisons without changing the captured-level numeric gate', () => {
  const invalidLevels = [undefined, null, '10', NaN, Infinity, 0, 101, 1.5];
  for (const invalid of invalidLevels) {
    const badCapture = milestone('invalid-capture', 20, { ...base(), level: invalid });
    const badTarget = { ...milestone('invalid-target', 20, base()), level: invalid as number };
    const valid = milestone('valid', 10, base());
    const capture = summarizeMilestoneTransitions([valid, badCapture])[0];
    assert.equal(capture.levelPlan.targetDelta, 10);
    assert.deepEqual(capture.levelPlan.to, { status: 'unknown', levels: null });
    assert.equal(capture.numeric.comparable, false);
    const target = summarizeMilestoneTransitions([valid, badTarget])[0];
    assert.equal(target.levelPlan.targetDelta, null);
    assert.deepEqual(target.levelPlan.to, { status: 'unknown', levels: null });
    assert.equal(target.numeric.comparable, true, 'Target level is not an evaluation input.');
  }
});

test('compares allocated tree, retained choices and weapon-set assignments only for matching identities', () => {
  const a = base(), b = { ...base(), tree: tree({ allocatedNodeIds: ['2', '3'], nodeWeaponSets: { '2': [2, 3] },
    attributeSelections: { '2': 'dexterity', '3': 'strength' }, variantSelections: { '2': 4 } }) };
  const row = summarizeMilestoneTransitions([milestone('a', 10, a), milestone('b', 20, b)])[0].tree;
  assert.ok(row.comparable);
  assert.deepEqual(row.added, ['3']); assert.deepEqual(row.removed, ['1']);
  assert.deepEqual(row.weaponSets, [{ id: '2', before: [1], after: [2, 3] }]);
  assert.deepEqual(row.choices.map(c => [c.id, c.kind, c.before, c.after]), [['2', 'attributeSelections', 'strength', 'dexterity'], ['2', 'variantSelections', undefined, 4]]);
  for (const other of [{ ...b, tree: undefined }, { ...b, tree: tree({ ascendancy: 'Titan' }) }, { ...b, className: 'Ranger' }]) {
    const result = summarizeMilestoneTransitions([milestone('a', 1, a), milestone('b', 2, other)])[0].tree;
    assert.equal(result.comparable, false); assert.ok('reason' in result && result.reason); assert.equal('added' in result, false);
  }
  const missingMaps = { ...base(), tree: tree({ nodeWeaponSets: undefined, masterySelections: undefined }) };
  const partial = summarizeMilestoneTransitions([milestone('a', 1, a), milestone('b', 2, missingMaps)])[0].tree;
  assert.ok(partial.comparable && partial.limitations.some(x => x.includes('Weapon-set')));
  assert.ok(partial.comparable && partial.limitations.some(x => x.includes('masterySelections')));
});

test('compares shared equipment and all captured weapon sets, preserving replacement versus modified rolls and sockets', () => {
  const a = { ...base(), equipment: { helmet: { itemId: 'helm', explicit: ['life 10'], sockets: ['r'] } },
    weaponSets: { '1': { 'main-hand': { itemId: 'sword' } }, '2': { 'main-hand': { itemId: 'wand' } }, '3': {} } };
  const b = { ...base(), equipment: { helmet: { itemId: 'helm', explicit: ['life 20'], sockets: ['b'] } },
    weaponSets: { '1': { 'main-hand': { itemId: 'axe' } }, '2': {}, '3': { 'off-hand': { itemId: 'shield' } } } };
  const out = summarizeMilestoneTransitions([milestone('a', 1, a), milestone('b', 2, b)])[0].equipment;
  assert.deepEqual(out.changes.map(c => [c.slot, c.weaponSet, c.kind, c.changedFields]), [
    ['helmet', null, 'modified', ['explicit', 'sockets']], ['main-hand', 1, 'replaced', []],
    ['main-hand', 2, 'removed', []], ['off-hand', 3, 'added', []],
  ]);
  assert.match(out.limitations.join(' '), /same base/);
  const missing = summarizeMilestoneTransitions([milestone('a', 1, a), milestone('b', 2, { ...b, equipment: undefined })])[0].equipment;
  assert.ok(missing.limitations.some(text => text.includes('equipment is missing')));
  assert.equal(missing.changes.some(row => row.slot === 'helmet'), false);
});

test('matches stable skill group IDs within sets and only unambiguous legacy identities', () => {
  const a = { ...base(), poe2Skills: [
    { groupId: 'a', weaponSet: 1, skillId: 'fire', level: 1, quality: 0, enabled: true, supports: ['x'], supportMetadata: { x: { level: 1 } } },
    { skillId: 'ice', weaponSet: 2, level: 1 }, { skillId: 'dup', level: 1 }, { skillId: 'dup', level: 2 },
    { groupId: 'move', skillId: 'wind', weaponSet: 1 },
  ] };
  const b = { ...base(), poe2Skills: [
    { groupId: 'a', weaponSet: 1, skillId: 'fire', level: 2, quality: 10, enabled: false, supports: ['y'], supportMetadata: { y: { level: 1 } } },
    { skillId: 'ice', weaponSet: 2, level: 3 }, { skillId: 'dup', level: 3 }, { skillId: 'dup', level: 4 },
    { groupId: 'move', skillId: 'wind', weaponSet: 2 },
  ] };
  const result = summarizeMilestoneTransitions([milestone('a', 1, a), milestone('b', 2, b)])[0].skills;
  assert.ok(result.comparable);
  assert.deepEqual(result.changed.map(row => [row.matchedBy, row.set, row.changes.map(c => c.field)]), [
    ['groupId', 1, ['level', 'quality', 'enabled', 'supports', 'supportMetadata']], ['legacyIdentity', 2, ['level']],
  ]);
  assert.deepEqual(result.unmatchedBefore.map(row => row.index), [2, 3, 4]);
  assert.deepEqual(result.unmatchedAfter.map(row => row.index), [2, 3, 4]);
  const absent = summarizeMilestoneTransitions([milestone('a', 1, a), milestone('b', 2, { ...b, poe2Skills: undefined })])[0].skills;
  assert.equal(absent.comparable, false);
});

test('does not infer tree provenance or a missing or invalid captured level', () => {
  const a = base(), b = { ...base(), level: 101, tree: tree({ sourceCommit: 'untrusted-extra' }) };
  const result = summarizeMilestoneTransitions([milestone('a', 20, a), milestone('b', 20, b)])[0];
  assert.equal(result.to.capturedLevel, null);
  assert.equal(result.numeric.comparable, false);
  assert.ok(result.tree.comparable && result.tree.source === 'unverified');
  assert.ok(result.tree.comparable && result.tree.limitations.some(text => text.includes('source-unverified')));
});
