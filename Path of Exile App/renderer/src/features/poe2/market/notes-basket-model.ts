import type { Item } from '@legacy/market/model.ts';
import { positionKey } from './portfolio-model.ts';
import { lineFromItem, MAX_BASKETS, MAX_LIST_ITEMS, validateShopping } from './shopping-model.ts';
import type { Basket, BasketSource, ShoppingSave } from './shopping-model.ts';

export type NoteBasketEntry = {
  item: Item;
  canonicalName: string;
  source: BasketSource;
  quantity: number;
};

const normalize = (value: string) => value.replace(/\s+/g, ' ').trim().toLocaleLowerCase();
const text = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= 512 && !/[\x00-\x1f]/.test(value);

function sortedJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedJson);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
    .map(([key, entry]) => [key, sortedJson(entry)]));
  return value;
}

export function checkedExistingShopping(value: unknown, league: string): ShoppingSave {
  const validated = validateShopping(value, league);
  if (value !== null && JSON.stringify(sortedJson(value)) !== JSON.stringify(sortedJson(validated))) {
    throw Error('The existing basket save needs review in Market before a new basket can be added.');
  }
  return validated;
}

export function makeNoteBasket(
  existing: ShoppingSave, league: string, quote: string, name: string,
  entries: NoteBasketEntry[], id: string, now = Date.now(),
): { save: ShoppingSave; basket: Basket } {
  if (existing.league !== league || !text(league) || !text(quote) || !text(id) ||
    !text(name) || name.trim().length > 120) throw Error('Choose a valid basket name, league and price currency.');
  if (existing.baskets.length >= MAX_BASKETS) throw Error('The league basket limit has been reached.');
  if (!entries.length || entries.length > MAX_LIST_ITEMS) throw Error('Select at least one exact priced reference within the basket item limit.');
  if (existing.baskets.some((basket) => normalize(basket.name) === normalize(name))) {
    throw Error('Choose a new basket name. Existing baskets are not replaced.');
  }
  if (existing.baskets.some((basket) => basket.id === id)) throw Error('Could not assign a new basket identity.');
  const keys = new Set<string>();
  const sourceKeys = new Set<string>();
  const lines = entries.map(({ item, source, quantity, canonicalName }) => {
    if (!text(source.noteId) || !text(source.sourceId) || !text(item.id) || !text(item.type) ||
      !text(canonicalName) || normalize(item.name) !== normalize(canonicalName) || item.primary !== quote ||
      !(source.kind === 'unique' ? item.type.startsWith('Unique') : source.kind === 'currency' && !item.type.startsWith('Unique')) ||
      !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1_000_000 ||
      item.price === null || !Number.isFinite(item.price) || item.price <= 0 ||
      !Number.isSafeInteger(item.time) || item.time <= 0) throw Error('Only exact matched, scoped cached prices can be added.');
    const key = positionKey(item);
    const sourceKey = JSON.stringify([source.kind, source.sourceId]);
    if (keys.has(key) || sourceKeys.has(sourceKey)) throw Error('Duplicate linked reference or Market item. Select it once.');
    keys.add(key);
    sourceKeys.add(sourceKey);
    const line = lineFromItem(item, quote, now);
    if (!line.snapshot) throw Error('A comparable cached shortlist observation is unavailable.');
    return { ...line, quantity, source: { ...source } };
  });
  const basket: Basket = { id, name: name.trim(), quote, budget: null, lines };
  const next = { ...existing, baskets: [...existing.baskets, basket], selectedId: basket.id };
  const save = validateShopping(next, league);
  if (save.baskets.length !== existing.baskets.length + 1 || save.baskets.at(-1)?.lines.length !== lines.length)
    throw Error('The new basket could not be validated.');
  return { save, basket: save.baskets.at(-1)! };
}
