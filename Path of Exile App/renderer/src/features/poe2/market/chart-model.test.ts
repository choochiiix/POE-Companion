import test from 'node:test';
import assert from 'node:assert/strict';
import { pathFor } from './chart-model.ts';

test('chart path skips missing prices and bounds coordinates', () => {
  const { path, coords } = pathFor(
    [
      { time: 1_000, value: 2 },
      { time: 2_000, value: null },
      { time: 3_000, value: 4 },
    ],
    100,
    50,
    5,
  );
  assert.equal(coords.length, 2);
  assert.equal(coords[0].x, 5);
  assert.equal(coords[0].y, 45);
  assert.equal(coords[1].x, 95);
  assert.equal(coords[1].y, 5);
  assert.match(path, /^M /);
  assert.match(path, / M /);
});

test('chart path leaves a visible gap across missing periods', () => {
  const { path } = pathFor(
    [
      { time: 0, value: 1 },
      { time: 3 * 86_400_000, value: 2 },
    ],
    100,
    50,
  );
  assert.match(path, /^M .* M /);
});

test('chart path returns an empty value for an empty series', () => {
  assert.deepEqual(pathFor([{ time: 1, value: null }], 100, 50), { path: '', coords: [] });
});
