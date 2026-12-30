import type { Point } from '@legacy/market/model.ts';

export function plottedHistory(
  points: Point[],
  width: number,
  height: number,
  step: number,
  activity: boolean,
) {
  const samples = points.flatMap((point, i) =>
    point.value != null && Number.isFinite(point.value)
      ? [{ ...point, value: point.value, index: i }]
      : [],
  );
  if (!samples.length) return;
  const start = samples[0];
  const end = samples.at(-1)!;
  const values = samples.map((p) => p.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  // Price labels stop at tenths. For tight markets use the opening observation
  // as a percentage baseline instead of repeating one rounded price on the axis.
  const relative = !activity && high > low && high - low < 0.4 && start.value > 0;
  const project = (n: number) => (relative ? (n / start.value - 1) * 100 : n);
  const min = activity ? 0 : project(low);
  const max = project(high);
  const extent = max - min;
  const target = (extent || Math.max(1, max / 20)) / 4;
  const scale = 10 ** Math.floor(Math.log10(target));
  const stride = Math.max(0.1, ([1, 2, 5, 10].find((n) => n * scale >= target) ?? 10) * scale);
  const lower = activity ? 0 : extent === 0 ? min - stride * 2 : Math.floor(min / stride) * stride;
  const upper = extent === 0 ? max + stride * 2 : Math.ceil(max / stride) * stride;
  const top = 14,
    bottom = height - 29;
  const from = start.time,
    to = end.time;
  const y = (v: number) => top + ((upper - v) / (upper - lower)) * (bottom - top);
  const ticks = Array.from({ length: Math.round((upper - lower) / stride) + 1 }, (_, index) => {
    const value = Number((lower + index * stride).toFixed(8));
    return { value, y: y(value) };
  }).filter((t) => relative || t.value >= 0);
  const left = Math.min(
    width / 3,
    22 +
      Math.max(3, ...ticks.map((t) => Math.round(t.value).toLocaleString().length)) * 7 +
      (relative ? 11 : 0),
  );
  const right = width - 10;
  const x = (t: number) => left + (right - left) * (from === to ? 0.5 : (t - from) / (to - from));
  const coords = samples.map((p, index) => {
    const prev = samples[index - 1];
    return {
      ...p,
      x: x(p.time),
      y: y(project(p.value)),
      gap: !!prev && (p.index !== prev.index + 1 || p.time - prev.time > 1.5 * step),
    };
  });
  const segments: (typeof coords)[] = [];
  for (const p of coords) {
    if (!segments.length || p.gap) segments.push([]);
    segments.at(-1)!.push(p);
  }
  const paths = segments.map((group) => {
    const path = group
      .map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(2) + ' ' + p.y.toFixed(2))
      .join(' ');
    return { path, first: group[0], last: group.at(-1)!, count: group.length };
  });
  const gaps = coords.flatMap((point, i) =>
    point.gap ? [{ from: coords[i - 1].x, to: point.x }] : [],
  );
  const days = (to - from) / 86_400_000;
  const limit = days <= 1 ? 8 : Math.min(8, Math.floor(days) + 1);
  const count = from === to ? 1 : Math.max(2, Math.min(limit, Math.floor((right - left) / 92) + 1));
  const labels = Array.from({ length: count }, (_, i) => {
    const time = from + ((to - from) * i) / Math.max(1, count - 1);
    return { time, x: x(time) };
  });
  return { paths, coords, ticks, labels, relative, gaps, left, right, top, bottom, from, to };
}
