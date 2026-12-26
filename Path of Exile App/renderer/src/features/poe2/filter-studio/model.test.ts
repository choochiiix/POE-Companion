import assert from 'node:assert/strict';
import test from 'node:test';
import { collapseBases, compileRules, exportFilename, moveRule, parseSets, simulate, stageTemporaryGoal, subscribeTemporaryGoals, takeTemporaryGoal, temporaryGoalRule, type LootRule } from './model.ts';

const bases = collapseBases([
  { name: 'Ruby', itemClass: 'Jewel', icon: 'ruby.webp', dropLevel: 20 },
  { name: 'Ruby', itemClass: 'Jewel', icon: null, dropLevel: 20 },
  { name: 'Gold Ring', itemClass: 'Ring', icon: null, dropLevel: 10 },
  { name: 'Coral Ring', itemClass: 'Ring', icon: null, dropLevel: 10 },
  { name: '"\nHide', itemClass: 'Ring', icon: null, dropLevel: null },
]);
const available = new Set(bases.map(base => base.name));
const first: LootRule = { id: 'first', label: 'Strict', enabled: true, bases: ['Ruby','Gold Ring'], minLevel: 80, border: 1 };
const second: LootRule = { id: 'second', label: 'Broad', enabled: true, bases: ['Ruby','Coral Ring'], minLevel: 50, border: 3 };

test('duplicate base records collapse to exact filter names, unsafe names excluded', () => {
  assert.equal(bases.length, 3);
  assert.equal(bases.find(base => base.name === 'Ruby')?.records, 2);
});

test('groups expand to individual known Show blocks in explicit order, regardless of border', () => {
  const text = compileRules([first, second], available);
  assert.equal(text, [
    'Show\n    BaseType == "Ruby"\n    ItemLevel >= 80\n    SetBorderColor 110 180 255',
    'Show\n    BaseType == "Gold Ring"\n    ItemLevel >= 80\n    SetBorderColor 110 180 255',
    'Show\n    BaseType == "Ruby"\n    ItemLevel >= 50\n    SetBorderColor 255 190 85',
    'Show\n    BaseType == "Coral Ring"\n    ItemLevel >= 50\n    SetBorderColor 255 190 85',
  ].join('\n\n'));
  assert.throws(() => compileRules([{ ...first, bases: ['Unavailable'] }], available));
  assert.equal(compileRules([{ ...first, enabled: false }], available), '');
});

test('first matching group wins after level check and reorder updates winner', () => {
  const high = simulate([first, second], bases, 80);
  assert.equal(high.winnerByBase.get('Ruby'), 'first');
  assert.deepEqual(high.counts.get('second'), { candidates: 2, winners: 1 });
  const low = simulate([first, second], bases, 79);
  assert.equal(low.winnerByBase.get('Ruby'), 'second');
  assert.equal(low.winnerByBase.has('Gold Ring'), false);
  const reordered = moveRule([first, second], 'second', 'first');
  assert.equal(simulate(reordered, bases, 80).winnerByBase.get('Ruby'), 'second');
  assert.equal(simulate([{ ...second, enabled: false }, first], bases, 79).winnerByBase.size, 0);
});

test('saved sets reject unsafe rules, duplicate identities, invalid levels and duplicate names', () => {
  const set = { id: 'a', name: 'My set', rules: [first] };
  assert.deepEqual(parseSets(JSON.stringify([set])), [set]);
  assert.throws(() => parseSets(JSON.stringify([{ ...set, rules: [{ ...first, bases: ['Base"\nHide'] }] }])));
  assert.throws(() => parseSets(JSON.stringify([{ ...set, rules: [{ ...first, minLevel: 0 }] }])));
  assert.throws(() => parseSets(JSON.stringify([{ ...set, rules: [first, first] }])));
  assert.throws(() => parseSets(JSON.stringify([set, { ...set, id: 'b', name: 'my SET' }])));
  assert.equal(exportFilename('../Unsafe:Set'), 'UnsafeSet.filter');
});

test('temporary goal cue is constrained to a supported base and item level', () => {
  const rule = temporaryGoalRule('Gold Ring', 72, 'Ring 2 cold +35%');
  assert.deepEqual(rule.bases, ['Gold Ring']);
  assert.equal(rule.minLevel, 72);
  assert.throws(() => temporaryGoalRule('bad; command', 72, 'Goal'));
  assert.throws(() => temporaryGoalRule('Gold Ring', 101, 'Goal'));
  stageTemporaryGoal(rule);
  assert.deepEqual(takeTemporaryGoal(), rule);
  assert.equal(takeTemporaryGoal(), undefined);
});

test('Workshop previews reach active filters and drain once when filters reopen', () => {
  const received: LootRule[] = [];
  const receive = (rule: LootRule) => received.push(rule);
  const first = temporaryGoalRule('Gold Ring', 72, 'First');
  const second = temporaryGoalRule('Iron Ring', 80, 'Second');
  const stop = subscribeTemporaryGoals(receive);
  stageTemporaryGoal(first);
  assert.deepEqual(received, [first]);
  stop();
  stageTemporaryGoal(second);
  assert.deepEqual(received, [first]);
  subscribeTemporaryGoals(receive)();
  subscribeTemporaryGoals(receive)();
  assert.deepEqual(received, [first, second]);
});
