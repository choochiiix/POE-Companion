import test from 'node:test';
import assert from 'node:assert/strict';
import type { Item } from '@legacy/market/model.ts';
import { distribution, frozenEstimate, mappingGroups, mappingStrategies, measureRun, parseDelta, parseMappingSave } from './mapping-model.ts';
import type { MappingRun } from './mapping-model.ts';

const run: MappingRun = {
  id: 'run1', name: 'Maps', league: 'Test', quote: 'exalted-orb', started: 1, ended: 1_800_001, entryCost: 20,
  lines: [
    { key: 'a', name: 'Currency', quantity: 4, price: 25, source: 'manual', observed: null },
    { key: 'b', name: 'Tablet', quantity: -2, price: 5, source: 'manual', observed: null },
  ],
};

test('calculates signed deltas, entry expenses and hourly rate', () => {
  assert.deepEqual(measureRun(run), {
    elapsed: 1_800_000, knownNet: 90, knownLoot: 100, knownConsumed: 10,
    unknown: 0, profit: 70, perHour: 140,
  });
});

test('keeps unknown prices and entry cost explicit, accepts manual zero', () => {
  assert.equal(measureRun({ ...run, entryCost: null }).profit, null);
  const partial = measureRun({ ...run, lines: [...run.lines,
    { key: 'c', name: 'Unknown', quantity: 1, price: null, source: 'unknown', observed: null }] });
  assert.equal(partial.knownNet, 90);
  assert.equal(partial.unknown, 1);
  assert.equal(partial.profit, null);
  assert.equal(partial.perHour, null);
  assert.equal(measureRun({ ...run, entryCost: 0 }).profit, 90);
});

test('groups currency and league independently, weighted by complete run time', () => {
  const second = { ...run, id: '2', ended: 3_600_001, entryCost: 80 };
  const incomplete = { ...run, id: '3', entryCost: null };
  const groups = mappingGroups([run, second, incomplete, { ...run, id: '4', quote: 'divine-orb' }]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].count, 3);
  assert.equal(groups[0].complete, 2);
  assert.equal(groups[0].profit, 80);
  assert.equal(groups[0].perHour, 80 / 1.5);
});

test('cached estimates are frozen and require matching currency', () => {
  const item: Item = { id: 'orb', type: 'Currency', name: 'Orb', primary: run.quote, price: 80, time: 500, fetched: 500 };
  assert.deepEqual(frozenEstimate(item, run.quote), { price: 80, source: 'cache', observed: 500 });
  assert.deepEqual(frozenEstimate(item, 'other'), { price: null, source: 'unknown', observed: null });
  item.price = 100;
  const snapshot = frozenEstimate(item, run.quote);
  item.price = 200;
  assert.equal(snapshot.price, 100);
});

test('validates persisted active timer and completed history', () => {
  const saved = { version: 1, active: { ...run, id: 'active', ended: null }, runs: [run] };
  assert.equal(parseMappingSave(saved).active?.id, 'active');
  assert.equal(parseMappingSave(saved).runs[0].entryCost, 20);
  assert.equal(parseMappingSave({ ...saved, runs: [{ ...run, ended: 0 }] }).runs.length, 0);
  assert.equal(parseMappingSave({ ...saved, runs: [{ ...run, lines: [{ ...run.lines[0], price: -1 }] }] }).runs.length, 0);
  assert.equal(parseDelta('-3'), -3);
  assert.equal(parseDelta('0'), null);
  assert.equal(parseDelta('0.5'), null);
});

test('strategy planner groups labels inside league and original accounting currency', () => {
  const recent: MappingRun = { ...run, id: 'new', name: 'Maps ', started: 3_000_000, ended: 6_600_000, entryCost: 80 };
  const unknown: MappingRun = { ...run, id: 'unknown', name: 'maps', started: 7_000_000, ended: 7_600_000,
    entryCost: null };
  const other = { ...run, id: 'other', quote: 'divine-orb' };
  const groups = mappingStrategies([run, unknown, recent, other], 2);
  assert.equal(groups.length, 2);
  const group = groups.find((entry) => entry.quote === run.quote)!;
  assert.equal(group.latest.id, 'unknown');
  assert.equal(group.runs, 3);
  assert.equal(group.complete, 2);
  assert.equal(group.rollingCount, 2);
  assert.equal(group.rollingComplete, 1);
  assert.equal(group.rollingPerHour, 10);
  assert.deepEqual(group.profit, { count: 2, median: 40, low: 10, high: 70 });
  assert.deepEqual(group.breakEven, { count: 3, median: 90, low: 90, high: 90 });
  assert.equal(group.returns.count, 2);
  assert.equal(group.duration.count, 3);
});

test('strategy projections exclude unknown loot, zero-basis ROI and zero elapsed hourly values', () => {
  const partial: MappingRun = { ...run, id: 'partial', lines: [...run.lines,
    { key: 'unknown', name: 'Unknown', quantity: 1, price: null, source: 'unknown', observed: null }] };
  const noCost: MappingRun = { ...run, id: 'free', entryCost: 0, ended: run.started, lines: [run.lines[0]] };
  const group = mappingStrategies([partial, noCost])[0];
  assert.equal(group.complete, 1);
  assert.equal(group.rollingComplete, 0);
  assert.equal(group.rollingPerHour, null);
  assert.equal(group.returns.count, 0);
  assert.equal(group.breakEven.count, 1);
  assert.deepEqual(distribution([]), { count: 0, median: null, low: null, high: null });
});
