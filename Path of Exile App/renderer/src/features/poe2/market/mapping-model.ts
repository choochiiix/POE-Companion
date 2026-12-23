import type { Item } from '@legacy/market/model.ts';
import { measurePosition, positionFromItem } from './portfolio-model.ts';

export type MappingLine = {
  key: string;
  name: string;
  quantity: number;
  price: number | null;
  source: 'cache' | 'manual' | 'unknown';
  observed: number | null;
  itemId?: string;
  itemType?: string;
};

export type MappingRun = {
  id: string;
  name: string;
  league: string;
  quote: string;
  started: number;
  ended: number | null;
  entryCost: number | null;
  lines: MappingLine[];
};

export type MappingSave = {
  version: 1;
  active: MappingRun | null;
  runs: MappingRun[];
};

export const MAX_RUNS = 200;
export const MAX_LINES = 100;

const text = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= 512 && !/[\x00-\x1f]/.test(value);
const number = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1e15;
const instant = (value: unknown): value is number =>
  number(value) && value > 0 && Number.isSafeInteger(value);

export function parseDelta(value: string): number | null {
  if (!value.trim()) return null;
  const quantity = Number(value);
  return Number.isSafeInteger(quantity) && quantity !== 0 && Math.abs(quantity) <= 1e15 ? quantity : null;
}

export function frozenEstimate(item: Item, quote: string): Pick<MappingLine, 'price' | 'source' | 'observed'> {
  const estimate = measurePosition(positionFromItem(item), item, quote);
  return estimate.price == null
    ? { price: null, source: 'unknown', observed: null }
    : { price: estimate.price, source: 'cache', observed: item.time };
}

function parseRun(value: unknown, active: boolean): MappingRun | null {
  if (!value || typeof value !== 'object') return null;
  const run = value as MappingRun;
  if (!text(run.id) || !text(run.name) || !text(run.league) || !text(run.quote) ||
    !instant(run.started) || (active ? run.ended !== null : !instant(run.ended) || run.ended < run.started) ||
    !(run.entryCost === null || number(run.entryCost)) ||
    !Array.isArray(run.lines) || run.lines.length > MAX_LINES) return null;
  const keys = new Set<string>();
  const lines: MappingLine[] = [];
  for (const line of run.lines) {
    if (!line || !text(line.key) || !text(line.name) || keys.has(line.key) ||
      !Number.isSafeInteger(line.quantity) || line.quantity === 0 || Math.abs(line.quantity) > 1e15 ||
      (line.itemId !== undefined && !text(line.itemId)) || (line.itemType !== undefined && !text(line.itemType))) return null;
    const validSource = line.source === 'unknown' ? line.price === null && line.observed === null
      : line.source === 'manual' ? number(line.price) && line.observed === null
      : line.source === 'cache' && number(line.price) && line.price > 0 &&
        instant(line.observed) && text(line.itemId) && text(line.itemType);
    if (!validSource) return null;
    keys.add(line.key);
    lines.push({ key: line.key, name: line.name, quantity: line.quantity, price: line.price,
      source: line.source, observed: line.observed, itemId: line.itemId, itemType: line.itemType });
  }
  return { id: run.id, name: run.name, league: run.league, quote: run.quote, started: run.started,
    ended: run.ended, entryCost: run.entryCost, lines };
}

export function parseMappingSave(value: unknown): MappingSave {
  const empty: MappingSave = { version: 1, active: null, runs: [] };
  if (!value || typeof value !== 'object') return empty;
  const data = value as MappingSave;
  if (data.version !== 1 || !Array.isArray(data.runs) || data.runs.length > MAX_RUNS) return empty;
  const active = data.active === null ? null : parseRun(data.active, true);
  if (data.active !== null && !active) return empty;
  const runs: MappingRun[] = [];
  const ids = new Set(active ? [active.id] : []);
  for (const value of data.runs) {
    const run = parseRun(value, false);
    if (!run || ids.has(run.id)) return empty;
    ids.add(run.id);
    runs.push(run);
  }
  return { version: 1, active, runs };
}

export function measureRun(run: MappingRun, now = Date.now()) {
  const elapsed = Math.max(0, (run.ended ?? now) - run.started);
  let knownNet = 0;
  let knownLoot = 0;
  let knownConsumed = 0;
  let unknown = 0;
  for (const line of run.lines) {
    if (line.price === null) {
      unknown++;
      continue;
    }
    const value = line.price * line.quantity;
    knownNet += value;
    if (value >= 0) knownLoot += value;
    else knownConsumed -= value;
  }
  const profit = unknown === 0 && run.entryCost !== null ? knownNet - run.entryCost : null;
  return { elapsed, knownNet, knownLoot, knownConsumed, unknown, profit,
    perHour: profit !== null && elapsed > 0 ? profit * 3_600_000 / elapsed : null };
}

export function mappingGroups(runs: MappingRun[]) {
  const groups = new Map<string, { league: string; quote: string; count: number; complete: number;
    totalProfit: number; completeElapsed: number; totalElapsed: number; unknown: number }>();
  for (const run of runs) {
    const key = JSON.stringify([run.league, run.quote]);
    const group = groups.get(key) ?? { league: run.league, quote: run.quote, count: 0, complete: 0,
      totalProfit: 0, completeElapsed: 0, totalElapsed: 0, unknown: 0 };
    const result = measureRun(run);
    group.count++;
    group.totalElapsed += result.elapsed;
    group.unknown += result.unknown + Number(run.entryCost === null);
    if (result.profit !== null) {
      group.complete++;
      group.totalProfit += result.profit;
      group.completeElapsed += result.elapsed;
    }
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({ ...group,
    profit: group.complete ? group.totalProfit : null,
    perHour: group.completeElapsed > 0 ? group.totalProfit * 3_600_000 / group.completeElapsed : null }));
}


export function distribution(values: number[]) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const midpoint = Math.floor(sorted.length / 2);
  const median = sorted.length === 0 ? null : sorted.length % 2 ? sorted[midpoint]
    : (sorted[midpoint - 1] + sorted[midpoint]) / 2;
  return { count: sorted.length, median, low: sorted[0] ?? null, high: sorted.at(-1) ?? null };
}

/** Compare repeated strategies within their original league and accounting currency. */
export function mappingStrategies(runs: MappingRun[], windowSize = 5) {
  const groups = new Map<string, MappingRun[]>();
  for (const run of runs) {
    if (run.ended === null) continue;
    const key = JSON.stringify([run.league, run.quote, run.name.trim().toLocaleLowerCase()]);
    const group = groups.get(key) ?? [];
    group.push(run);
    groups.set(key, group);
  }
  return [...groups.entries()].map(([key, grouped]) => {
    const ordered = [...grouped].sort((a, b) => b.ended! - a.ended!);
    const measured = ordered.map((run) => ({ run, ...measureRun(run) }));
    const complete = measured.filter((row) => row.profit !== null);
    const recent = measured.slice(0, Math.max(1, windowSize));
    const recentPriced = recent.filter((row) => row.profit !== null && row.elapsed > 0);
    const elapsed = recentPriced.reduce((sum, row) => sum + row.elapsed, 0);
    const profit = recentPriced.reduce((sum, row) => sum + row.profit!, 0);
    const comparableRoi = complete.flatMap((row) => {
      const spent = row.run.entryCost! + row.knownConsumed;
      return spent > 0 ? [row.profit! / spent * 100] : [];
    });
    const latest = ordered[0];
    return {
      key, label: latest.name, league: latest.league, quote: latest.quote, latest,
      runs: measured.length, complete: complete.length,
      rollingCount: recent.length, rollingComplete: recentPriced.length,
      rollingPerHour: elapsed > 0 ? profit * 3_600_000 / elapsed : null,
      profit: distribution(complete.map((row) => row.profit!)),
      hourly: distribution(complete.flatMap((row) => row.perHour === null ? [] : [row.perHour])),
      breakEven: distribution(measured.filter((row) => row.unknown === 0).map((row) => row.knownNet)),
      duration: distribution(measured.map((row) => row.elapsed)),
      returns: distribution(comparableRoi),
      profitable: complete.filter((row) => row.profit! > 0).length,
    };
  });
}
