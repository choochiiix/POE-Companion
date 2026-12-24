import test from 'node:test';
import assert from 'node:assert/strict';
import { changeRoute, clockRows, elapsedAt, initialClock, parseClock, pauseClock, personalBest, resetClock, runCsv, splitClock, startClock, undoSplit } from './run-clock-model.ts';

test('clock pauses, resumes, records cumulative splits and preserves elapsed across reconstructed storage', () => {
  let store = changeRoute(initialClock(), ['Act 1','Act 2']);
  store = startClock(store,1000);
  assert.equal(elapsedAt(store.run,1500),500);
  assert.equal(elapsedAt(store.run,900,300),300);
  store = splitClock(store,500,1500);
  assert.deepEqual(store.run.splits,[500]);
  store = pauseClock(store,800);
  assert.equal(elapsedAt(store.run,5000),800);
  store = startClock(store,5000);
  store = parseClock(JSON.stringify(store));
  assert.equal(elapsedAt(store.run,5700),1500);
  store = splitClock(store,1500,5700);
  assert.equal(store.run.status,'finished');
  assert.deepEqual(clockRows(store.run).map(row=>row.segment),[500,1000]);
  assert.equal(personalBest(store)?.time,1500);
});

test('personal bests are ordered-route-specific and undoing accidental completion restores previous best', () => {
  let store = changeRoute(initialClock(),['A','B']);
  store = startClock(store,1000); store = splitClock(store,500,1500); store = splitClock(store,1000,2000);
  assert.equal(personalBest(store)?.time,1000);
  store = startClock(resetClock(store),3000); store = splitClock(store,400,3400); store = splitClock(store,800,3800);
  assert.equal(personalBest(store)?.time,800);
  assert.deepEqual(clockRows(store.run).map(row=>row.delta),[-100,-200]);
  store = undoSplit(store,800,4000);
  assert.equal(store.run.status,'running');
  assert.deepEqual(store.run.splits,[400]);
  assert.equal(personalBest(store)?.time,1000);
  store = changeRoute(resetClock(store),['B','A']);
  assert.equal(personalBest(store),undefined);
  assert.equal(personalBest(store,['A','B'])?.time,1000);
});

test('clock rejects corrupted split records and exports spreadsheet-safe user labels', () => {
  let store = changeRoute(initialClock(), ['=unsafe','Act 2']);
  assert.match(runCsv(store.run), /"'=unsafe"/);
  assert.throws(()=>changeRoute(store,[]));
  assert.throws(()=>parseClock(JSON.stringify({...store,run:{...store.run,status:'running',startedAt:null}})));
  store = startClock(store,1000); store = splitClock(store,100,1100);
  assert.throws(()=>parseClock(JSON.stringify({...store,run:{...store.run,splits:[200]}})));
});
