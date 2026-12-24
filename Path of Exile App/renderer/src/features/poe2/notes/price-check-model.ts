import type { Item, Results } from '@legacy/market/model.ts';
import type { ItemRecord } from '../theory-data';
import type { NoteLink } from './types';

export type CurrencyIdentity = { id: string; name: string; category: string };
export type PriceIdentity = { kind: 'currency' | 'unique'; id: string; name: string; baseType?: string; variant?: string; ambiguous?: boolean };
export type PriceMatch = { item?: Item; reason: string };
const norm = (value?: string) => (value || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase();
export const priceKey = (link: Pick<NoteLink, 'kind' | 'sourceId'>) => JSON.stringify([link.kind, link.sourceId]);

export function priceLinks(links: NoteLink[]) {
  return [...new Map(links.filter((link) => link.kind === 'unique' || link.kind === 'currency')
    .map((link) => [priceKey(link), link])).values()];
}

export function resolvePriceIdentity(link: NoteLink, uniques: readonly ItemRecord[], currencies: readonly CurrencyIdentity[]): PriceIdentity | undefined {
  if (link.kind === 'currency') {
    const matches = currencies.filter((row) => row.id === link.sourceId);
    if (matches.length !== 1) return;
    const row = matches[0];
    return { kind: 'currency', id: row.id, name: row.name, ambiguous: currencies.filter((entry) => norm(entry.name) === norm(row.name)).length !== 1 };
  }
  if (link.kind !== 'unique') return;
  const matches = uniques.filter((row) => row.id === link.sourceId);
  if (matches.length !== 1) return;
  const row = matches[0];
  const variants = Array.isArray(row.variants) ? row.variants.length : 0;
  const duplicate = uniques.filter((entry) => norm(entry.name) === norm(row.name) &&
    norm(entry.baseType) === norm(row.baseType) && norm(entry.variant) === norm(row.variant)).length !== 1;
  return { kind: 'unique', id: row.id, name: row.name, baseType: row.baseType,
    variant: row.variant || (variants > 1 ? 'Unspecified source variant' : ''), ambiguous: duplicate || !row.baseType };
}

export function resolvePriceMatch(identity: PriceIdentity, results: Results, quote: string, exchangeTypes: ReadonlySet<string>): PriceMatch {
  if (identity.ambiguous) return { reason: 'Local identity is ambiguous' };
  if (results.total !== results.items.length) return { reason: 'Search result incomplete; identity unverified' };
  const matches = results.items.filter((item) => {
    if (norm(item.name) !== norm(identity.name)) return false;
    if (identity.kind === 'currency') return exchangeTypes.has(item.type);
    if (!item.type.startsWith('Unique') || norm(item.baseType) !== norm(identity.baseType) || item.corrupted === true) return false;
    if (identity.variant) return norm(item.variant) === norm(identity.variant);
    return !item.variant;
  });
  if (matches.length !== 1) return { reason: matches.length ? 'Multiple matching market variants' : 'No exact comparable identity' };
  const item = matches[0];
  if (item.primary !== quote || item.price === null || !Number.isFinite(item.price) || item.price <= 0 ||
    !Number.isFinite(item.time) || item.time <= 0) return { reason: 'Exact identity; comparable price unavailable' };
  return { item, reason: identity.kind === 'unique' && item.corrupted === undefined
    ? 'Exact generic quote · corruption unreported' : 'Exact cached match' };
}

export function validQuantity(value: string): number | null {
  const amount = Number(value);
  return value.trim() && Number.isSafeInteger(amount) && amount > 0 && amount <= 1_000_000 ? amount : null;
}

export function priceSubtotal(rows: { quantity: number | null; quote: string; match?: PriceMatch }[]) {
  const groups = new Map<string, { quote: string; total: number; priced: number; selected: number }>();
  for (const row of rows) {
    const group = groups.get(row.quote) ?? { quote: row.quote, total: 0, priced: 0, selected: 0 };
    group.selected++;
    const item = row.match?.item;
    if (row.quantity !== null && item?.primary === row.quote && item.price !== null &&
      Number.isFinite(item.price) && item.price > 0 && Number.isFinite(group.total + item.price * row.quantity)) {
      group.total += item.price * row.quantity;
      group.priced++;
    }
    groups.set(row.quote, group);
  }
  return [...groups.values()];
}
