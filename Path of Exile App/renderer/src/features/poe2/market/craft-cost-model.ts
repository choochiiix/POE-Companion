import type { Item, Results } from '@legacy/market/model.ts';

export type CostMatch = {
  item?: Item;
  rate: number | null;
  reason: string;
};

const normalized = (value: string) => value.trim().toLocaleLowerCase();

export function exactCostMatch(name: string, results: Results, quote: string): CostMatch {
  const identity = normalized(name);
  const matches = results.items.filter((item) =>
    normalized(item.name) === identity || normalized(item.id) === identity);
  if (matches.length > 1 || (matches.length && results.total > results.items.length)) {
    return { rate: null, reason: 'Ambiguous exact matches' };
  }
  const item = matches[0];
  if (!item) return { rate: null, reason: 'No exact cached match' };
  if (item.primary !== quote || item.price == null || !Number.isFinite(item.price) || item.price <= 0 ||
    !Number.isFinite(item.time) || item.time <= 0) {
    return { item, rate: null, reason: 'Exact identity, conversion unavailable' };
  }
  return { item, rate: item.price, reason: 'Exact cached match' };
}

export function parseCostAmount(input: string) {
  if (!input.trim()) return null;
  const value = Number(input);
  return Number.isFinite(value) && value >= 0 && value <= 1e15 ? value : null;
}

export function calculateCraftCost(
  costs: Record<string, number>,
  matches: ReadonlyMap<string, CostMatch>,
  overrides: ReadonlyMap<string, string>,
  sale: number | null,
) {
  const rows = Object.entries(costs).filter(([, quantity]) => Number.isFinite(quantity) && quantity > 0)
    .map(([name, quantity]) => {
      const match = matches.get(name);
      const manual = overrides.get(name)?.trim() || '';
      const rate = manual ? parseCostAmount(manual) : match?.rate ?? null;
      const raw = rate === null ? null : rate * quantity;
      const value = raw !== null && Number.isFinite(raw) ? raw : null;
      return { name, quantity, match, manual, rate, value,
        source: manual ? (rate !== null ? 'Manual' : 'Invalid manual value') : match?.reason || 'Unavailable' };
    });
  const priced = rows.filter((row) => row.value !== null);
  const known = priced.reduce((sum, row) => sum + (row.value ?? 0), 0);
  const subtotal = Number.isFinite(known) ? known : null;
  const total = priced.length === rows.length ? subtotal : null;
  return { rows, count: rows.length, priced: priced.length, known: subtotal, total,
    margin: sale !== null && total !== null ? sale - total : null };
}
