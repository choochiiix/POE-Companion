import test from 'node:test';
import assert from 'node:assert/strict';
import { addSession, archiveSession, deathPatterns, initialDeathStore, recordDeath, undoDeath, validateDeathStore } from './death-log-model.ts';
import { debriefReport } from './debrief-model.ts';
import { initialClock } from './run-clock-model.ts';

const session = { id: 's', name: 'Practice', buildId: 'build', buildName: 'Warrior', created: 1000 };
const entry = { id: 'one', timestamp: 1200, level: 20, area: 'Map', mechanics: ['Physical hit' as const], note: 'Suspected slam.' };
test('manual observations can be corrected and undone without deleting session records', () => {
  let store = addSession(initialDeathStore(), session);
  store = recordDeath(store, 's', entry);
  store = recordDeath(store, 's', { ...entry, note: 'Corrected' }, true);
  assert.equal(store.sessions[0].entries[0].note, 'Corrected');
  store = undoDeath(store);
  assert.deepEqual(store.sessions[0].entries, [entry]);
  store = recordDeath(store, 's', { ...entry, id: 'two' });
  store = undoDeath(store);
  assert.equal(store.sessions[0].entries.length, 1);
  store = archiveSession(store, 's', 2000);
  assert.equal(store.sessions[0].archivedAt, 2000);
  assert.throws(() => recordDeath(store, 's', { ...entry, id: 'new' }), /unarchived/);
  store = archiveSession(store, 's');
  assert.equal(store.sessions[0].archivedAt, undefined);
  assert.deepEqual(store.sessions[0].entries, [entry]);
});
test('validation rejects invalid observations and counts repeated labels across distinct sessions', () => {
  let store = addSession(initialDeathStore(), session);
  store = recordDeath(store, 's', entry);
  store = addSession(store, { ...session, id: 's2' });
  store = recordDeath(store, 's2', { ...entry, id: 'two', mechanics: ['Physical hit', 'Positioning / timing'] });
  assert.deepEqual(deathPatterns(store.sessions), [
    { mechanic: 'Physical hit', count: 2, sessions: 2 },
    { mechanic: 'Positioning / timing', count: 1, sessions: 1 },
  ]);
  assert.throws(() => recordDeath(store, 's2', { ...entry, id: 'bad', level: 101 }), /Invalid/);
  assert.throws(() => validateDeathStore({ ...store, selectedId: 'missing' }), /selection/);
});
test('debrief includes only the explicitly selected observation session and labels guesses accurately', () => {
  const input = { buildName: 'Other build', clock: initialClock(), elapsed: 0, generated: 2000,
    deathSession: { ...session, entries: [entry] } };
  const sections = { clock: false, tasks: false, taskDetails: false, notes: false, loot: false, deaths: true };
  const report = debriefReport(input, sections);
  assert.match(report, /Recorded build: Warrior/);
  assert.match(report, /Suspected mechanics are user-entered labels/);
  assert.match(report, /Suspected slam/);
  assert.ok(!debriefReport(input, { ...sections, deaths: false }).includes('Suspected slam'));
});
