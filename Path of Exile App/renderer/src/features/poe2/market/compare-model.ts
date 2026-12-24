import type { Item, Point, Series } from '@legacy/market/model.ts';

export const COMPARE_LIMIT = 5;
export const HOUR = 3_600_000;
export type ComparePin = { id: string; type: string; name: string };
export type CompareObservation = { time: number; price: number };
export type CompareBucket = { time: number; observations: Map<string, CompareObservation> };
const validText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= 512 && !/[\x00-\x1f]/.test(value);

export function compareKey(pin: Pick<ComparePin, 'type' | 'id'>) {
  return JSON.stringify([pin.type, pin.id]);
}

export function pinFromItem(item: Item): ComparePin {
  return { id: item.id, type: item.type, name: [item.name, item.variant, item.corrupted ? 'Corrupted' : ''].filter(Boolean).join(' · ') };
}

export function validatePins(value: unknown): ComparePin[] {
  if (!Array.isArray(value)) return [];
  const pins: ComparePin[] = [];
  const keys = new Set<string>();
  for (const pin of value) {
    if (!pin || !validText(pin.id) || !validText(pin.type) || !validText(pin.name)) continue;
    const key = compareKey(pin);
    if (keys.has(key)) continue;
    keys.add(key);
    pins.push({ id: pin.id, type: pin.type, name: pin.name });
    if (pins.length === COMPARE_LIMIT) break;
  }
  return pins;
}

function validPoint(point: Point) {
  return Number.isFinite(point.time) && point.time > 0 &&
    point.value != null && Number.isFinite(point.value) && point.value > 0;
}

export function alignCompare(pins: ComparePin[], series: ReadonlyMap<string, Series>, quote: string) {
  const buckets = new Map<number, CompareBucket>();
  for (const pin of pins) {
    const key = compareKey(pin);
    const data = series.get(key);
    if (!data || data.unit !== quote || data.step !== HOUR) continue;
    const latestByHour = new Map<number, Point>();
    for (const point of data.points) {
      if (!Number.isFinite(point.time) || point.time <= 0) continue;
      const hour = Math.floor(point.time / HOUR) * HOUR;
      const previous = latestByHour.get(hour);
      if (!previous || previous.time <= point.time) latestByHour.set(hour, point);
    }
    for (const [time, point] of latestByHour) {
      const bucket = buckets.get(time) ?? { time, observations: new Map() };
      if (validPoint(point)) bucket.observations.set(key, { time: point.time, price: point.value! });
      buckets.set(time, bucket);
    }
  }
  const aligned = [...buckets.values()].sort((a, b) => a.time - b.time);
  const baseline = aligned.find((bucket) => pins.length >= 2 && bucket.observations.size === pins.length);
  return { aligned, baseline, matched: aligned.filter((bucket) => bucket.observations.size === pins.length).length };
}

export function compareValue(bucket: CompareBucket, key: string, mode: 'price' | 'percent', baseline?: CompareBucket) {
  const observation = bucket.observations.get(key);
  if (!observation) return null;
  if (mode === 'price') return observation.price;
  const start = baseline?.observations.get(key);
  if (!start || !baseline || bucket.time < baseline.time) return null;
  const change = (observation.price / start.price - 1) * 100;
  return Number.isFinite(change) ? change : null;
}

export function comparePath(values: { time: number; value: number | null }[], x: (time: number) => number, y: (value: number) => number) {
  let previous: number | undefined;
  const commands: string[] = [];
  for (const point of values) {
    if (point.value === null) { previous = undefined; continue; }
    const command = previous !== undefined && point.time - previous === HOUR ? 'L' : 'M';
    commands.push(`${command} ${x(point.time).toFixed(2)} ${y(point.value).toFixed(2)}`);
    previous = point.time;
  }
  return commands.join(' ');
}
