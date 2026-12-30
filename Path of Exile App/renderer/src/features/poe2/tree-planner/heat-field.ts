export interface HeatPoint { x: number; y: number; strength: number }

// Compact, smooth falloff with a bright core and a wider, softer skirt.
// Work in tree coordinates so panning and zooming cannot change relative heat.
function influence(distanceSquared: number, radiusSquared: number) {
  if (distanceSquared >= radiusSquared) return 0;
  const t = 1 - distanceSquared / radiusSquared;
  const t3 = t * t * t;
  return t3 * (.39 + .61 * t3 * t3 * t3 * t3);
}

// One excellent node can outshine a pair of minor ones. Each additional
// neighbour has diminishing influence and can only fill part of the headroom.
function combine(peak: number, sum: number) {
  return peak + .62 * (1 - peak) * (1 - Math.exp(.7 * (peak - sum)));
}

export function heatAt(x: number, y: number, points: HeatPoint[], radius: number) {
  let peak = 0, sum = 0, count = 0;
  const r2 = radius * radius;
  for (const point of points) {
    const dx = x - point.x, dy = y - point.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r2) continue;
    if (d2 <= r2 / 4) count++;
    const value = point.strength * influence(d2, r2);
    peak = Math.max(peak, value);
    sum += value;
  }
  return { heat: combine(peak, sum), count };
}

// A single ramp drives the field, the legend and the results.
const stops = [
  [0,    45,  47, 255,   0],
  [.035, 52,  54, 255, 116],
  [.125, 34,  72, 255, 218],
  [.28,   0, 207, 255, 229],
  [.42,   7, 249, 200, 232],
  [.57,  37, 248,  98, 234],
  [.68, 181, 254,  34, 241],
  [.76, 255, 238,  32, 245],
  [.84, 255, 150,  18, 248],
  [.90, 255,  56,  31, 250],
  [1,   255,  27,  48, 253],
] as const;

export const heatGradient = 'linear-gradient(90deg, ' + stops.map(([t, r, g, b]) =>
  'rgb(' + r + ' ' + g + ' ' + b + ') ' + t * 100 + '%').join(', ') + ')';

const palette = new Uint8ClampedArray(256 * 4);
for (let i = 0, stop = 1; i < 256; i++) {
  const value = i / 255;
  while (value > stops[stop][0]) stop++;
  const a = stops[stop - 1], b = stops[stop];
  const mix = (value - a[0]) / (b[0] - a[0]);
  for (let c = 0; c < 4; c++) palette[4 * i + c] = a[c + 1] + mix * (b[c + 1] - a[c + 1]);
}

export function heatColor(heat: number) {
  const i = Math.round(255 * heat) * 4;
  return 'rgb(' + palette[i] + ' ' + palette[i + 1] + ' ' + palette[i + 2] + ')';
}

export function heatOpacity(scale: number) {
  // Detailed passive artwork replaces the overview dots at .065.
  const t = Math.min(1, Math.max(0, (scale - .034) / .092));
  return 1 - t * t * (3 - 2 * t);
}

export function rasterizeHeat(points: HeatPoint[], radius: number) {
  if (!points.length) return;
  const xs = points.map(point => point.x), ys = points.map(point => point.y);
  const left = Math.min(...xs) - radius, top = Math.min(...ys) - radius;
  const w = Math.max(...xs) + radius - left, h = Math.max(...ys) + radius - top;
  const step = Math.max(26, Math.max(w, h) / 1440);
  const width = Math.ceil(w / step) + 1, height = Math.ceil(h / step) + 1;
  const totals = new Float32Array(width * height), peaks = new Float32Array(width * height);
  const reach = radius / step, r2 = reach * reach;
  for (const point of points) {
    const x = (point.x - left) / step, y = (point.y - top) / step;
    const startX = Math.ceil(x - reach), endX = Math.floor(x + reach);
    for (let j = Math.ceil(y - reach); j <= y + reach; j++) {
      const dy = (j - y) ** 2;
      for (let i = startX; i <= endX; i++) {
        const distance = dy + (i - x) ** 2;
        if (distance >= r2) continue;
        const offset = j * width + i;
        const value = influence(distance, r2) * point.strength;
        totals[offset] += value;
        if (value > peaks[offset]) peaks[offset] = value;
      }
    }
  }
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < peaks.length; i++) {
    if (peaks[i] === 0) continue;
    const colour = Math.round(combine(peaks[i], totals[i]) * 255) * 4;
    for (let c = 0; c < 4; c++) pixels[4 * i + c] = palette[colour + c];
  }
  return { pixels, width, height, step, left: left - step / 2, top: top - step / 2 };
}
