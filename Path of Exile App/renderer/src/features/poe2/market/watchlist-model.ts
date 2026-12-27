import type { Dashboard, Item } from '@legacy/market/model.ts';
import { compareKey, pinFromItem, type ComparePin } from './compare-model.ts';

export type WatchPeriod = 1 | 7 | 30;
export type WatchSort = { column: 'name' | 'price' | 'change'; ascending: boolean };
export type WatchRow = {
  key: string;
  name: string;
  pinned: boolean;
  item?: Item | null;
  change?: number | null;
};

export function watchlistRows(
  dashboard: Dashboard | undefined,
  pins: ComparePin[],
  quotes: ReadonlyMap<string, Item | null>,
  period: WatchPeriod,
  sort: WatchSort,
) {
  const rows = new Map<string, WatchRow>();
  function add(pin: ComparePin, pinned: boolean, item?: Item | null) {
    const key = compareKey(pin);
    if (rows.has(key)) return;
    rows.set(key, { key, name: pin.name, pinned, item, change: item?.changes?.[period] });
  }

  // Keep every explicit pin and benchmark. Fill short lists without saving suggestions as pins.
  for (const pin of pins) add(pin, true, quotes.get(compareKey(pin)));
  for (const item of dashboard?.cards ?? []) add(pinFromItem(item), false, item);
  for (const item of dashboard?.active ?? []) {
    if (rows.size >= 5) break;
    if (item.price == null || (item.type === 'Currency' && item.id === item.primary)) continue;
    add(pinFromItem(item), false, item);
  }

  return [...rows.values()].sort((a, b) => {
    const byName = a.name.localeCompare(b.name) || a.key.localeCompare(b.key);
    const direction = sort.ascending ? 1 : -1;
    if (sort.column === 'name') return direction * byName;
    const left = sort.column === 'price' ? a.item?.price : a.change;
    const right = sort.column === 'price' ? b.item?.price : b.change;
    if (left == null || right == null)
      return Number(left == null) - Number(right == null) || byName;
    return direction * (left - right) || byName;
  });
}
