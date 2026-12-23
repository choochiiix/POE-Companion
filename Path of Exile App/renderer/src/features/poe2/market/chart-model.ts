import type { Point } from '@legacy/market/model.ts';

const DAY = 86_400_000;

export function pathFor(points: Point[], width: number, height: number, pad = 5, step = DAY) {
  const values = points.filter((point) => point.value != null && Number.isFinite(point.value));
  if (!values.length) return { path: '', coords: [] as { x: number; y: number; point: Point }[] };
  const minT = Math.min(...values.map((point) => point.time));
  const maxT = Math.max(...values.map((point) => point.time));
  const nums = values.map((point) => point.value as number);
  const minV = Math.min(...nums);
  const maxV = Math.max(...nums);
  const spanT = maxT - minT || 1;
  const spanV = maxV - minV || Math.max(Math.abs(maxV) * 0.04, 1);
  const coords = values.map((point) => ({
    x: pad + ((point.time - minT) / spanT) * (width - pad * 2),
    y: height - pad - (((point.value as number) - minV) / spanV) * (height - pad * 2),
    point,
  }));
  const breaks = new Set(points.filter((p, i) => i && points[i - 1].value == null));
  let d = '';
  let previous: Point | undefined;
  for (const coord of coords) {
    d +=
      !previous || coord.point.time - previous.time > step * 1.5 || breaks.has(coord.point)
        ? `M ${coord.x.toFixed(2)} ${coord.y.toFixed(2)} `
        : `L ${coord.x.toFixed(2)} ${coord.y.toFixed(2)} `;
    previous = coord.point;
  }
  return { path: d.trim(), coords };
}
