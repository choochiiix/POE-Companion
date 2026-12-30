import { useEffect, useMemo, useState } from 'react';
import { Tooltip } from 'radix-ui';
import type { Item, Results } from '@legacy/market/model.ts';
import type { ItemRecord } from '../items-types';
import { useMarketStatus } from './MarketConnection';
import { read, unitName, useMarket } from './shared';
import { quoteRates } from './convert';
import { ConversionTip } from './PriceQuote';
import { displayPrice, uniqueFeed, uniquePrices } from './unique-price-model';

type Feed = { key: string; rows: Results };

// Read each visible category from the local cache once. Never issue a lookup or
// prioritize a provider feed per card. Partial pages cannot establish uniqueness.
function useFeed(league: string, type: string, time?: number) {
  const key = JSON.stringify([league, type, time]);
  const [snapshot, set] = useState<Feed>();
  useEffect(() => {
    if (!league || !time) return;
    const controller = new AbortController();
    async function collect() {
      const items: Item[] = [];
      let total: number | undefined;
      do {
        const params = new URLSearchParams({
          league,
          type,
          limit: '100',
          offset: String(items.length),
        });
        const page = await read<Results>('overview?' + params, { signal: controller.signal });
        if (!page.items.length || (total != null && total !== page.total)) return;
        total = page.total;
        items.push(...page.items);
      } while (items.length < total && !controller.signal.aborted);
      if (!controller.signal.aborted && items.length === total)
        set({ key, rows: { items, total } });
    }
    // A failed optional batch leaves cards unpriced. The inspector has its own retry action.
    void collect().catch(() => {
      if (!controller.signal.aborted) set(undefined);
    });
    return () => controller.abort();
  }, [league, type, time, key]);
  return snapshot?.key === key ? snapshot.rows : undefined;
}

export function useUniqueCardPrices(visible: ItemRecord[], catalog: ItemRecord[], active: boolean) {
  const { status } = useMarketStatus();
  const league = active ? status?.league || '' : '';
  const types = useMemo(() => new Set(visible.map((item) => uniqueFeed(item.category))), [visible]);
  const time = (type: NonNullable<ReturnType<typeof uniqueFeed>>) =>
    types.has(type) ? status?.feeds[type]?.data : undefined;
  const weapons = useFeed(league, 'UniqueWeapons', time('UniqueWeapons'));
  const armours = useFeed(league, 'UniqueArmours', time('UniqueArmours'));
  const accessories = useFeed(league, 'UniqueAccessories', time('UniqueAccessories'));
  const jewels = useFeed(league, 'UniqueJewels', time('UniqueJewels'));
  const { data: rates } = useMarket<Item[]>(
    'rates',
    { league: status?.feeds.Currency?.data ? league : '' },
    String(status?.feeds.Currency?.data ?? ''),
  );
  return useMemo(() => {
    if (!league) return { prices: new Map<string, Item>(), rates: [] };
    const feeds = {
      UniqueWeapons: weapons,
      UniqueArmours: armours,
      UniqueAccessories: accessories,
      UniqueJewels: jewels,
    };
    const prices = new Map<string, Item>();
    for (const record of visible) {
      const type = uniqueFeed(record.category);
      const results = type && feeds[type];
      if (!results) continue;
      const { primary } = uniquePrices(record, catalog, results);
      if (primary) prices.set(record.id, primary);
    }
    return { prices, rates: rates ?? [] };
  }, [league, visible, catalog, rates, weapons, armours, accessories, jewels]);
}

export function UniqueCardPrice({ row, rates }: { row?: Item; rates: Item[] }) {
  if (!row) return null;
  const price = displayPrice(row, rates);
  if (!price?.orb || price.missingRate) return null;
  const unit = unitName(price.orb);
  return (
    <Tooltip.Provider delayDuration={160}>
      <ConversionTip
        item={row}
        rates={quoteRates(rates, row.primary)}
        price={price.amount}
        unit={unit}
        variant="card"
      >
        <img src={'/poe2/crafting/currency/' + price.orb + '.webp'} alt="" width={17} height={17} />
        {price.amount} {unit.replace(/ Orb$/, '')}
      </ConversionTip>
    </Tooltip.Provider>
  );
}
