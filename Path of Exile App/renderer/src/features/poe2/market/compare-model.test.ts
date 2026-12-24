import test from 'node:test';
import assert from 'node:assert/strict';
import type { Series } from '@legacy/market/model.ts';
import { alignCompare, compareKey, comparePath, compareValue, HOUR, validatePins } from './compare-model.ts';

const a = { id: 'a', type: 'Currency', name: 'A' };
const b = { id: 'b', type: 'Essences', name: 'B' };
const quote = 'exalted-orb';
const series = (points: Series['points'], unit = quote): Series => ({
  points, step: HOUR, unit, activityUnit: 'volume', source: 'local',
});

test('aligns real observations by UTC hour, preserving actual timestamps and choosing latest', () => {
  const data = new Map([
    [compareKey(a), series([{ time: HOUR + 100, value: 2 }, { time: HOUR + 200, value: 4 }, { time: 3 * HOUR, value: 6 }])],
    [compareKey(b), series([{ time: HOUR + 500, value: 10 }, { time: 2 * HOUR, value: 20 }, { time: 3 * HOUR + 500, value: 13 }])],
  ]);
  const { aligned, baseline, matched } = alignCompare([a, b], data, quote);
  assert.equal(matched, 2);
  assert.equal(baseline?.time, HOUR);
  assert.deepEqual(baseline?.observations.get(compareKey(a)), { time: HOUR + 200, price: 4 });
  assert.equal(compareValue(aligned[0], compareKey(a), 'percent', baseline), 0);
  assert.equal(compareValue(aligned[1], compareKey(a), 'percent', baseline), null);
  assert.equal(compareValue(aligned[2], compareKey(a), 'percent', baseline), 50);
  assert.equal(compareValue(aligned[2], compareKey(b), 'price', baseline), 13);
});

test('requires a common positive baseline and rejects mismatched denomination', () => {
  const data = new Map([
    [compareKey(a), series([{ time: HOUR, value: 2 }, { time: 2 * HOUR, value: null }])],
    [compareKey(b), series([{ time: HOUR, value: 100 }], 'divine-orb')],
  ]);
  const result = alignCompare([a, b], data, quote);
  assert.equal(result.baseline, undefined);
  assert.equal(result.matched, 0);
  assert.equal(compareValue(result.aligned[0], compareKey(a), 'percent'), null);
  assert.equal(compareValue(result.aligned[0], compareKey(a), 'price'), 2);
});

test('latest explicit missing values leave gaps and paths cannot bridge missing hours', () => {
  const data = new Map([[compareKey(a), series([{ time: HOUR + 1, value: 2 }, { time: HOUR + 2, value: null }])]]);
  assert.equal(alignCompare([a], data, quote).aligned[0].observations.size, 0);
  const path = comparePath([
    { time: HOUR, value: 1 }, { time: 2 * HOUR, value: 2 }, { time: 3 * HOUR, value: null },
    { time: 4 * HOUR, value: 4 }, { time: 6 * HOUR, value: 6 },
  ], (time) => time / HOUR, (value) => value);
  assert.equal(path, 'M 1.00 1.00 L 2.00 2.00 M 4.00 4.00 M 6.00 6.00');
});

test('validates typed unique identities and bounds saved pins', () => {
  const rows = Array.from({ length: 8 }, (_, index) => ({ id: String(index), type: 'Currency', name: String(index) }));
  assert.equal(validatePins(rows).length, 5);
  assert.deepEqual(validatePins([a, a, { ...a, type: 'Other' }, null, b]), [a, { ...a, type: 'Other' }, b]);
});
