import test from 'node:test';
import assert from 'node:assert/strict';
import { changeRoute, initialClock, startClock, splitClock, resetClock } from './run-clock-model.ts';
import { debriefReport, debriefStats } from './debrief-model.ts';

const sections = { clock: true, tasks: true, taskDetails: false, notes: false, loot: true };
test('debrief compares cumulative splits to the reference captured at run start, separately from current PB', () => {
  let clock = changeRoute(initialClock(), ['Act 1', 'Act 2']);
  clock = startClock(clock, 1);
  clock = splitClock(clock, 1000, 1001);
  clock = splitClock(clock, 3000, 3001);
  clock = startClock(resetClock(clock), 4000);
  clock = splitClock(clock, 900, 4900);
  clock = splitClock(clock, 2500, 6500);
  const stats = debriefStats(clock);
  assert.equal(stats.reference?.time, 3000);
  assert.equal(stats.personalBest?.time, 2500);
  assert.equal(stats.latest?.delta, -500);
  const markdown = debriefReport({ buildName: 'Test', clock, elapsed: 2500, generated: 100 }, sections);
  assert.match(markdown, /Run reference PB: 00:00:03\.0/);
  assert.match(markdown, /Current route PB record: 00:00:02\.5/);
  assert.match(markdown, /−00:00:00\.5/);
});
test('sections preserve actual task and raw selected loot counts without attribution or rate', () => {
  const clock = initialClock();
  const desk = { buildId: 'test', buildName: 'Test', notes: 'private notes', tasks: [
    { id: 'task1', title: 'Done', detail: 'private detail', done: true },
    { id: 'task2', title: 'Pending', detail: '', done: false },
  ] };
  const loot = { id: 'tally', name: 'Other session', started: 1, updated: 2, league: 'Test', quote: '',
    lines: [{ id: 'x', name: 'Orb', gained: 10, spent: 3 }], undo: [] };
  const report = debriefReport({ buildName: 'Test', clock, elapsed: 0, desk, loot, generated: 100 }, sections);
  assert.match(report, /- \[x\] Done/);
  assert.match(report, /- \[ \] Pending/);
  assert.match(report, /\| Orb \| 10 \| 3 \| 7 \|/);
  assert.match(report, /does not attribute tasks or loot/);
  assert.ok(!report.includes('private'));
  const partial = debriefReport({ buildName: 'Test', clock, elapsed: 0, desk, loot, generated: 100 },
    { ...sections, clock: false, loot: false, tasks: false }, false);
  assert.ok(!partial.includes('Other session') && !partial.includes('Status: idle'));
});
