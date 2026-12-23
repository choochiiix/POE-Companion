import type { Item } from '@legacy/market/model.ts';
import { measurePosition, positionFromItem, positionKey } from './portfolio-model.ts';

export const MAX_BASKETS = 20;
export const MAX_LIST_ITEMS = 100;
export type ShortlistQuote = { quote: string; price: number; observed: number };
export type BasketSource = { noteId: string; kind: 'unique' | 'currency'; sourceId: string };
export type BasketLine = {
  id: string; type: string; name: string; quantity: number; filled: number; ceiling: number | null;
  addedAt?: number; snapshot?: ShortlistQuote; source?: BasketSource;
};
export type Basket = {
  id: string; name: string; quote: string; budget: number | null; lines: BasketLine[];
};
export type ShoppingSave = {
  version: 1; league: string; baskets: Basket[]; selectedId: string;
};

const text = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= 512 && !/[\x00-\x1f]/.test(value);
const amount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1e15;
const timestamp = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 8_640_000_000_000_000;

export function emptyShopping(league: string): ShoppingSave {
  return { version: 1, league, baskets: [], selectedId: '' };
}

export function validateShopping(value: unknown, league: string): ShoppingSave {
  const empty = emptyShopping(league);
  if (!value || typeof value !== 'object') return empty;
  const data = value as ShoppingSave;
  if (data.version !== 1 || data.league !== league || !Array.isArray(data.baskets) || data.baskets.length > MAX_BASKETS) return empty;
  const baskets: Basket[] = [];
  const ids = new Set<string>();
  for (const basket of data.baskets) {
    if (!basket || !text(basket.id) || !text(basket.name) || !text(basket.quote) || ids.has(basket.id) ||
      !(basket.budget === null || amount(basket.budget)) || !Array.isArray(basket.lines) || basket.lines.length > MAX_LIST_ITEMS) return empty;
    const lines: BasketLine[] = [];
    const keys = new Set<string>();
    for (const line of basket.lines) {
      if (!line || !text(line.id) || !text(line.type) || !text(line.name) ||
        !amount(line.quantity) || !Number.isSafeInteger(line.quantity) || line.quantity < 1 ||
        !amount(line.filled) || !Number.isSafeInteger(line.filled) || line.filled > line.quantity ||
        !(line.ceiling === null || amount(line.ceiling))) return empty;
      const key = positionKey(line);
      if (keys.has(key)) return empty;
      keys.add(key);
      const snapshot = line.snapshot && line.snapshot.quote === basket.quote && amount(line.snapshot.price) &&
        line.snapshot.price > 0 && timestamp(line.snapshot.observed)
        ? { quote: basket.quote, price: line.snapshot.price, observed: line.snapshot.observed } : undefined;
      const source = line.source && text(line.source.noteId) && text(line.source.sourceId) &&
        (line.source.kind === 'unique' || line.source.kind === 'currency')
        ? { noteId: line.source.noteId, kind: line.source.kind, sourceId: line.source.sourceId } : undefined;
      lines.push({ id: line.id, type: line.type, name: line.name, quantity: line.quantity,
        filled: line.filled, ceiling: line.ceiling,
        ...(timestamp(line.addedAt) && { addedAt: line.addedAt }), ...(snapshot && { snapshot }), ...(source && { source }) });
    }
    ids.add(basket.id);
    baskets.push({ id: basket.id, name: basket.name, quote: basket.quote, budget: basket.budget, lines });
  }
  return { version: 1, league, baskets,
    selectedId: ids.has(data.selectedId) ? data.selectedId : baskets[0]?.id || '' };
}

export function shortlistQuote(line: BasketLine, item: Item | null | undefined, quote: string): ShortlistQuote | undefined {
  if (!item || item.id !== line.id || item.type !== line.type || item.primary !== quote ||
    !amount(item.price) || item.price <= 0 || !timestamp(item.time)) return;
  return { quote, price: item.price, observed: item.time };
}

export function lineFromItem(item: Item, quote = item.primary, now = Date.now()): BasketLine {
  const position = positionFromItem(item);
  const line: BasketLine = { id: position.id, type: position.type, name: position.name,
    quantity: 1, filled: 0, ceiling: null, addedAt: now };
  const snapshot = shortlistQuote(line, item, quote);
  return { ...line, ...(snapshot && { snapshot }) };
}

export function measureBasket(basket: Basket, quotes: ReadonlyMap<string, Item | null>, now = Date.now()) {
  let availableBudget = basket.budget;
  const rows = basket.lines.map((line) => {
    const remaining = line.quantity - line.filled;
    const item = quotes.get(positionKey(line));
    const estimate = measurePosition({ ...line, quantity: remaining, cost: null, target: null, direction: 'above' }, item, basket.quote, now);
    const ceilingCost = remaining === 0 ? 0 : line.ceiling === null ? null : line.ceiling * remaining;
    const baseline = line.snapshot?.quote === basket.quote ? line.snapshot : undefined;
    const change = baseline && item && item.time >= baseline.observed && estimate.price !== null
      ? estimate.price - baseline.price : null;
    const changePercent = change !== null && baseline && Number.isFinite(change / baseline.price * 100)
      ? change / baseline.price * 100 : null;
    const budgetFit = basket.budget !== null && estimate.value !== null ? estimate.value <= basket.budget : null;
    const atTarget = estimate.price !== null && line.ceiling !== null && estimate.price <= line.ceiling;
    let planned = 0;
    let reason = 'Filled';
    if (remaining > 0) {
      if (estimate.price === null || estimate.value === null) reason = 'Price unavailable';
      else if (estimate.stale) reason = 'Stale price';
      else if (line.ceiling === null) reason = 'Set buy ceiling';
      else if (!atTarget) reason = 'Above ceiling';
      else if (availableBudget === null) reason = 'Set budget';
      else {
        const tolerance = Number.EPSILON * availableBudget * 8;
        planned = Math.min(remaining, Math.max(0, Math.floor((availableBudget + tolerance) / estimate.price)));
        availableBudget = Math.max(0, availableBudget - planned * estimate.price);
        reason = planned === remaining ? 'Fits queue' : planned > 0 ? 'Part fits queue' : 'Budget exhausted';
      }
    }
    return { line, item, remaining, price: estimate.price, stale: estimate.stale, baseline,
      change, changePercent, budgetFit, atTarget, planned, reason,
      estimated: remaining === 0 ? 0 : estimate.value, ceilingCost,
      unitGap: estimate.price === null || line.ceiling === null ? null : estimate.price - line.ceiling };
  });
  const pending = rows.filter((row) => row.remaining > 0);
  const priced = pending.filter((row) => row.estimated !== null);
  const capped = pending.filter((row) => row.ceilingCost !== null);
  const knownEstimate = priced.reduce((sum, row) => sum + row.estimated!, 0);
  const knownCeiling = capped.reduce((sum, row) => sum + row.ceilingCost!, 0);
  const estimate = priced.length === pending.length ? knownEstimate : null;
  const ceiling = capped.length === pending.length ? knownCeiling : null;
  const compared = pending.filter((row) => row.change !== null);
  const knownChange = compared.reduce((sum, row) => sum + row.change! * row.remaining, 0);
  const times = priced.flatMap((row) => row.item ? [row.item.time] : []);
  return { rows, pending: pending.length, priced: priced.length, capped: capped.length, knownEstimate, knownCeiling,
    estimate, ceiling, remainingUnits: pending.reduce((sum, row) => sum + row.remaining, 0),
    budgetGap: basket.budget !== null && estimate !== null ? basket.budget - estimate : null,
    compared: compared.length, knownChange, stale: priced.filter((row) => row.stale).length,
    earliest: times.length ? Math.min(...times) : undefined, latest: times.length ? Math.max(...times) : undefined,
    plannedUnits: pending.reduce((sum, row) => sum + row.planned, 0),
    plannedCost: basket.budget !== null && availableBudget !== null ? basket.budget - availableBudget : null,
    availableBudget };
}

export function ceilingTotals(baskets: Basket[]) {
  const groups = new Map<string, { quote: string; known: number; pending: number; capped: number }>();
  for (const basket of baskets) {
    const group = groups.get(basket.quote) ?? { quote: basket.quote, known: 0, pending: 0, capped: 0 };
    const summary = measureBasket(basket, new Map());
    group.known += summary.knownCeiling;
    group.pending += summary.pending;
    group.capped += summary.capped;
    groups.set(basket.quote, group);
  }
  return [...groups.values()];
}

export function shoppingText(basket: Basket, league: string) {
  const lines = basket.lines.filter((line) => line.quantity > line.filled).map((line) =>
    `${line.quantity - line.filled} × ${line.name} · ${line.ceiling === null ? 'No ceiling' : 'Max ' + line.ceiling + ' ' + basket.quote + ' each'}`);
  return [`${basket.name} · ${league} · ${basket.quote}`, ...lines].join('\n');
}
