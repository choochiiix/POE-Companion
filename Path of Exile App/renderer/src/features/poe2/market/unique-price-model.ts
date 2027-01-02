import { automaticQuote, orbId, quoteRates, rowConversion } from './convert.ts';
import { marketNumber } from './market-format.ts';
import type { Item, Results } from '@legacy/market/model.ts';
import type { ItemRecord } from '../items-types';

type Unique = Pick<ItemRecord, 'category' | 'name' | 'baseType'>;
const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

// poe.ninja groups off-hands (including quivers) with armour.
export function uniqueFeed(category: string) {
  if (['Amulet', 'Ring', 'Belt'].includes(category)) return 'UniqueAccessories';
  if (['Body Armour', 'Helmet', 'Gloves', 'Boots', 'Shield', 'Focus', 'Quiver'].includes(category))
    return 'UniqueArmours';
  if (category === 'Jewel') return 'UniqueJewels';
  if (
    [
      'Mace',
      'Quarterstaff',
      'Wand',
      'Staff',
      'Bow',
      'Crossbow',
      'Sceptre',
      'Spear',
      'Talisman',
      'Sword',
      'Dagger',
    ].includes(category)
  )
    return 'UniqueWeapons';
}

export function uniquePrices(record: Unique, catalog: readonly Unique[], results: Results) {
  const name = normalize(record.name);
  const base = normalize(record.baseType);
  const type = uniqueFeed(record.category);
  const rows = results.items.filter(
    (row) =>
      row.type === type &&
      normalize(row.name) === name &&
      row.baseType &&
      row.price != null &&
      Number.isFinite(row.price) &&
      row.price > 0 &&
      row.primary &&
      row.primary !== 'Unknown' &&
      Number.isFinite(row.time) &&
      row.time > 0,
  );
  // Catalog versions (e.g. "Current" and "Pre 0.2.0") are not provider variants.
  // Only promote one unambiguous, uncorrupted base estimate. Keep every other
  // observation under its provider label, including alternate and runeforged bases.
  const exact = rows.filter(
    (row) => normalize(row.baseType ?? '') === base && !row.variant && row.corrupted !== true,
  );
  const distinct =
    catalog.filter((other) => normalize(other.name) === name && normalize(other.baseType) === base)
      .length === 1;
  const primary =
    distinct && exact.length === 1 && results.total === results.items.length ? exact[0] : undefined;
  return { primary, others: rows.filter((row) => row !== primary) };
}

export function priceLabel(item: Item) {
  return [item.baseType, item.variant, item.corrupted ? 'Corrupted' : undefined]
    .filter(Boolean)
    .join(' · ');
}

export function displayPrice(row: Item, rates: readonly Item[]) {
  if (row.price == null || !Number.isFinite(row.price) || row.price <= 0) return;
  const display = automaticQuote(row, quoteRates(rates, row.primary));
  const orb = orbId(display.unit);
  const missingRate = orb === 'divine' && row.price < 1 && orbId(row.primary) === 'divine';
  return { amount: missingRate ? '<1' : marketNumber(display.value), orb, missingRate };
}

/** Compare unrounded quotes in one currency, even when cards show different orbs. */
export function comparablePrices(prices: ReadonlyMap<string, Item>, rates: readonly Item[]) {
  const quotes = { divine: new Map<string, number>(), chaos: new Map<string, number>(), exalted: new Map<string, number>() };
  for (const [id, row] of prices) {
    const price = displayPrice(row, rates);
    if (!price?.orb || price.missingRate) continue;
    const snapshot = quoteRates(rates, row.primary);
    for (const unit of ['divine', 'chaos', 'exalted'] as const) {
      const value = rowConversion(row, snapshot, unit);
      if (value != null) quotes[unit].set(id, value);
    }
  }
  // Partial or stale rates can make some currencies incomparable.
  return Object.values(quotes).reduce((best, next) => next.size > best.size ? next : best);
}

export function byPrice(values: ReadonlyMap<string, number>, direction: 1 | -1) {
  return (a: Pick<ItemRecord, 'id'>, b: Pick<ItemRecord, 'id'>) => {
    const left = values.get(a.id);
    const right = values.get(b.id);
    if (left == null) return right == null ? 0 : 1;
    if (right == null) return -1;
    return direction * (left - right);
  };
}
