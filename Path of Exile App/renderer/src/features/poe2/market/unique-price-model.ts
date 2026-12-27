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

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const orbId = (value: string) =>
  /^(divine|chaos|exalted)(?:-orb| orb)?$/i.exec(value)?.[1].toLowerCase();

// Both feeds quote in units of the league's primary currency. Prefer a whole
// orb when possible, then the cheapest available orb for fractional prices.
export function displayPrice(row: Item, rates: readonly Item[]) {
  const price = row.price;
  const primary = orbId(row.primary);
  if (price == null || !Number.isFinite(price) || price <= 0) return;
  let amount = price;
  let orb = primary;
  if (price < 1) {
    const cheaper = rates
      .flatMap((rate) => {
        const id = orbId(rate.id) ?? orbId(rate.name);
        if (
          (id !== 'chaos' && id !== 'exalted') ||
          rate.type !== 'Currency' ||
          rate.primary !== row.primary ||
          !Number.isFinite(rate.time) ||
          rate.time <= 0 ||
          Math.abs(rate.time - row.time) > 3_600_000 ||
          rate.price == null ||
          !(rate.price > 0 && rate.price < 1)
        )
          return [];
        return [{ id, value: rate.price }];
      })
      .sort((a, b) => b.value - a.value);
    const unit = cheaper.find((rate) => rate.value <= price) ?? cheaper.at(-1);
    if (unit && Number.isFinite(price / unit.value)) {
      amount = price / unit.value;
      orb = unit.id;
    } else if (primary === 'divine') {
      return { amount: '<1', orb, missingRate: true };
    }
  }
  return { amount: amount < 0.01 ? '<0.01' : number.format(amount), orb, missingRate: false };
}
