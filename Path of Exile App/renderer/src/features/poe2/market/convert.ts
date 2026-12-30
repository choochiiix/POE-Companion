import type { Item } from '@legacy/market/model.ts';

export type ConversionLeg = { currencyId: string; quantity: number };
export type LegResult = {
  currency?: Item;
  quantity: number;
  converted: number | null;
  reason?: string;
};

/** Prices are primary-currency units per item. */
export function conversionRate(source: Item | undefined, target: Item | undefined): number | null {
  if (!source || !target) return null;
  if (source.id === target.id) return 1;
  if (source.primary !== target.primary || source.time !== target.time) return null;
  const from = source.price;
  const to = target.price;
  if (
    from == null ||
    to == null ||
    !Number.isFinite(from) ||
    !Number.isFinite(to) ||
    from <= 0 ||
    to <= 0
  )
    return null;
  const rate = from / to;
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

export function convertLeg(leg: ConversionLeg, currencies: Item[], target?: Item): LegResult {
  const currency = currencies.find((item) => item.id === leg.currencyId);
  if (!Number.isFinite(leg.quantity) || leg.quantity < 0)
    return {
      currency,
      quantity: leg.quantity,
      converted: null,
      reason: 'Enter a non-negative amount.',
    };
  if (!currency)
    return { quantity: leg.quantity, converted: null, reason: 'Currency is unavailable.' };
  const rate = conversionRate(currency, target);
  if (rate == null)
    return {
      currency,
      quantity: leg.quantity,
      converted: null,
      reason: 'A comparable price is unavailable.',
    };
  const converted = leg.quantity * rate;
  return Number.isFinite(converted)
    ? { currency, quantity: leg.quantity, converted }
    : {
        currency,
        quantity: leg.quantity,
        converted: null,
        reason: 'Result is outside the supported numeric range.',
      };
}

export function convertTotal(legs: ConversionLeg[], currencies: Item[], target?: Item) {
  const results = legs.map((leg) => convertLeg(leg, currencies, target));
  const priced = results.filter((result) => result.converted != null);
  const total = priced.reduce((sum, result) => sum + (result.converted ?? 0), 0);
  return {
    results,
    total: Number.isFinite(total) ? total : null,
    complete: priced.length === results.length,
    pricedCount: priced.length,
  };
}

export function isStale(item: Item | undefined, now = Date.now(), maxAgeMs = 2 * 60 * 60 * 1000) {
  return (
    !item || !Number.isFinite(item.fetched) || item.fetched <= 0 || now - item.fetched > maxAgeMs
  );
}

// A displayed price can already be denominated in a different orb from the feed.
// Resolve both sides once per rates snapshot and keep the unrounded quote throughout.
export type Orb = 'exalted' | 'chaos' | 'divine';
type QuoteRates = Partial<Record<Orb | 'source', Item>>;
const orbs = ['divine', 'chaos', 'exalted'] as const;

export function orbId(name: string) {
  const id = name.toLowerCase().replace(/[- ]orb$/, '');
  return orbs.find((orb) => orb === id);
}

export function quoteRates(currencies: readonly Item[], quote: string): QuoteRates {
  const source = currencies.find((item) => item.id === quote && item.type === 'Currency');
  const result: QuoteRates = { source };
  for (const item of currencies) {
    if (item.type !== 'Currency' || item.primary !== (source?.primary ?? quote)) continue;
    const key = orbId(item.id) ?? orbId(item.name);
    if (key) result[key] = item;
  }
  return result;
}

export function rowConversion(item: Item, rates: QuoteRates, key: Orb) {
  const amount = item.price;
  if (amount == null || !Number.isFinite(amount) || amount < 0) return null;
  const target = rates[key];
  if (item.primary === target?.id || orbId(item.primary) === key) return amount;
  if (
    !target ||
    !Number.isFinite(item.time) ||
    !Number.isFinite(target.time) ||
    target.time <= 0 ||
    Math.abs(item.time - target.time) > 3_600_000
  )
    return null;
  const source = rates.source;
  if (source && item.primary !== source.id) return null;
  // Stash records may be in the league base unit even if the rates feed
  // omits its identity row. Cross-rates require the same currency snapshot.
  const cost = item.primary === target.primary ? target.price : conversionRate(target, source);
  if (cost == null || !Number.isFinite(cost) || cost <= 0 || !Number.isFinite(amount / cost))
    return null;
  return amount / cost;
}

// The most valuable whole orb the price can buy wins. Below one of every
// available orb, use the smallest unit. Round only after making the choice.
export function automaticQuote(item: Item, rates: QuoteRates) {
  let best: { value: number; unit: Orb } | undefined;
  for (const unit of orbs) {
    const value = rowConversion(item, rates, unit);
    if (value == null) continue;
    if (!best || (best.value < 1 ? value > best.value : value >= 1 && value < best.value)) {
      best = { value, unit };
    }
  }
  // A currency priced in itself is a tautology. Prefer an exchange rate.
  if (best && item.type === 'Currency' && (orbId(item.id) ?? orbId(item.name)) === best.unit) {
    for (const unit of ['exalted', 'chaos', 'divine'] as const) {
      if (unit === best.unit) continue;
      const value = rowConversion(item, rates, unit);
      if (value != null) return { value, unit };
    }
  }
  return best ?? { value: item.price, unit: item.primary };
}

// Request a series in the same currency as the headline, using historical
// rates for every sample. Never rescale the past with today's rate.
export function inspectionUnit(
  item: Item | undefined,
  currencies: Item[],
  quote: string,
  auto: boolean,
) {
  if (!item || (!auto && (item.type !== 'Currency' || item.id !== quote))) return quote;
  const rates = quoteRates(currencies, item.primary);
  const unit = orbId(automaticQuote(item, rates).unit);
  return (unit && rates[unit]?.id) || quote;
}
