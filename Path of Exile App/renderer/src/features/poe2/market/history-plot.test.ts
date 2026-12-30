import test from 'node:test';
import assert from 'node:assert/strict';
import { plottedHistory } from './history-plot.ts';
import { marketNumber } from './market-format.ts';

const plot = (values: (number | null)[], volume = false) =>
  plottedHistory(
    values.map((value, i) => ({ value, time: 1000 * i })),
    480,
    230,
    1000,
    volume,
  );

test('display quotes use at most tenths and distinguish missing, zero and tiny prices', () => {
  const rounded = (x: number) => x.toLocaleString(undefined, { maximumFractionDigits: 1 });
  assert.equal(marketNumber(53.762), rounded(53.8));
  assert.equal(marketNumber(12000), rounded(12000));
  assert.equal(marketNumber(0.002), '<' + rounded(0.1));
  assert.equal(marketNumber(-0.002), '>-' + rounded(0.1));
  assert.equal(marketNumber(0), '0');
  assert.equal(marketNumber(-0), '0');
  assert.equal(marketNumber(null), '—');
  assert.equal(marketNumber(NaN), '—');
});

test('price paths break at missing samples and respect elapsed time', () => {
  const chart = plot([1, 2, null, 4, 5])!;
  assert.deepEqual(
    chart.paths.map((s) => s.count),
    [2, 2],
  );
  assert.equal(chart.gaps.length, 1);
  const sparse = plottedHistory(
    [
      { time: 0, value: 1 },
      { time: 1, value: 1 },
      { time: 10, value: 3 },
    ],
    500,
    240,
    1,
    false,
  )!;
  assert.equal(sparse.paths.length, 2);
  assert.equal(sparse.coords[1].x, sparse.left + (sparse.right - sparse.left) / 10);
  assert.equal(plot([null, null]), undefined);
  const single = plot([5])!;
  assert.equal(single.labels.length, 1);
  assert.ok(Number.isFinite(single.coords[0].y));
});
test('tight prices use distinct relative ticks and activity bars start at zero', () => {
  const tight = plot([0.008, 0.0075, 0.009])!;
  assert.equal(tight.relative, true);
  assert.equal(tight.coords[0].value, 0.008);
  const ticks = tight.ticks.map((t) => marketNumber(t.value));
  assert.equal(new Set(ticks).size, ticks.length);
  for (const bars of [plot([0, 9, 14], true)!, plot([0, 0], true)!]) {
    assert.equal(bars.relative, false);
    assert.equal(bars.coords[0].y, bars.bottom);
  }
});
