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
