import assert from 'node:assert/strict';
import test from 'node:test';
import { addSuggestions, currentSuggestions, goalSuggestions, moveTask, parseSessionStore, sessionText } from './session-board-model.ts';

test('current holes reflect saved slots and selected active set', () => {
  const build = { weaponSet: 2, equipment: { helmet: { itemId: 'helm', name: 'Helmet' } },
    weaponSets: { '1': { 'main-hand': { itemId: 'weapon' } }, '2': {} } };
  const suggestions = currentSuggestions(build);
  assert.ok(suggestions.some(task => task.id === 'current:skill:2'));
  assert.ok(suggestions.some(task => task.id === 'current:empty-main:2'));
  assert.ok(!suggestions.some(task => task.id === 'current:empty:helmet'));
  assert.ok(suggestions.some(task => task.id === 'current:empty:boots'));
});

test('goal suggestions compare level and actual target equipment without modifying builds', () => {
  const current = { level: 20, equipment: {}, tree: { allocatedNodeIds: ['1'] } };
  const target = { level: 30, equipment: { helmet: { itemId: 'helmet', name: 'Goal helmet' } }, tree: { allocatedNodeIds: ['1','2'] } };
  const initial = JSON.stringify(current);
  const suggestions = goalSuggestions(current, target, 'goal');
  assert.ok(suggestions.some(task => task.title === 'Reach level 30'));
  assert.ok(suggestions.some(task => task.title === 'Prepare Goal helmet'));
  assert.ok(suggestions.some(task => task.title.includes('missing target passives')));
  assert.equal(JSON.stringify(current), initial);
});

test('session data validates destinations and deduplicates source seeds while retaining task order', () => {
  let id = 0;
  const suggestions = [{ id: 'seed', title: 'Task', detail: 'Context', tool: 'links' as const, category: 'skills' }];
  const tasks = addSuggestions([], [...suggestions, ...suggestions], () => String(++id));
  assert.equal(tasks.length, 1);
  assert.equal(addSuggestions(tasks, suggestions, () => String(++id)).length, 1);
  const appended = addSuggestions(tasks, [{ ...suggestions[0], id: 'seed2', title: 'Second' }], () => String(++id));
  assert.equal(moveTask(appended, appended[1].id, -1)[0].title, 'Second');
  const desk = { buildId: 'working', buildName: 'Working', notes: 'Remember', tasks: appended };
  assert.deepEqual(parseSessionStore(JSON.stringify({ schemaVersion: 1, desks: [desk] }), new Set(['links'])).desks[0], desk);
  assert.throws(() => parseSessionStore(JSON.stringify({ schemaVersion: 1, desks: [desk] }), new Set()));
  assert.match(sessionText(desk), /Remember/);
});
