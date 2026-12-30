import { useEffect, useState } from 'react';
import { Tooltip } from 'radix-ui';
import { ConversionTip } from './PriceQuote';
import { quoteRates } from './convert';
import type { Item, Results, Status } from '@legacy/market/model.ts';
import { Button } from '@/components/ui/button';
import { ArrowUpRight, MarketIcon } from '@/components/ui/icons';
import type { ItemRecord } from '../items-types';
import { format, unitName, useMarket } from './shared';
import { useMarketStatus } from './MarketConnection';
import { displayPrice, priceLabel, uniqueFeed, uniquePrices } from './unique-price-model';
import './unique-price.css';

type Props = { item: ItemRecord; catalog: ItemRecord[]; variant?: string };

function Quote({ row, rates }: { row: Item; rates: Item[] }) {
  const price = displayPrice(row, rates);
  if (!price) return null;
  const { orb } = price;
  const unit = unitName(orb ?? row.primary);
  return (
    <div className="unique-quote">
      <Tooltip.Provider delayDuration={150}>
        <ConversionTip
          item={row}
          rates={quoteRates(rates, row.primary)}
          price={price.amount}
          unit={unit}
          variant="unique"
        >
          <strong>
            {orb && (
              <img src={`/poe2/crafting/currency/${orb}.webp`} alt="" width="22" height="22" />
            )}
            {price.amount} {unit}
          </strong>
        </ConversionTip>
      </Tooltip.Provider>
      {price.missingRate && <span>Exchange rate unavailable</span>}
      <span>
        {priceLabel(row)}
        {row.corrupted === undefined && ' · Corruption unknown'}
      </span>
      {row.listings != null && (
        <span>
          {format(row.listings)} {row.listings === 1 ? 'listing' : 'listings'}
        </span>
      )}
    </div>
  );
}

function Prices({
  item,
  catalog,
  variant,
  league,
  type,
  retry,
}: Props & {
  league: string;
  type: string;
  retry: () => void;
}) {
  const { data, loading, error } = useMarket<Results>('overview', { league, type, q: item.name });
  const { data: rates = [], loading: converting } = useMarket<Item[]>('rates', { league });
  if (error)
    return (
      <div>
        Price lookup failed.{' '}
        <Button size="xs" variant="outline" onClick={retry}>
          Retry
        </Button>
      </div>
    );
  if (loading || !data || converting) return <span>Checking prices…</span>;
  const { primary, others } = uniquePrices(item, catalog, data);
  if (!primary && !others.length) return <span>No poe.ninja estimate for this unique.</span>;
  const rows = others.map((row) => <Quote key={row.id} row={row} rates={rates} />);
  return (
    <>
      {primary ? (
        <Quote row={primary} rates={rates} />
      ) : (
        <span>No exact match. Compare these market listings by base and variant.</span>
      )}
      {variant && variant !== 'Current' && (
        <span>Prices cover the base item, regardless of the selected version.</span>
      )}
      {primary && others.length ? (
        <details>
          <summary>Other bases and variants ({others.length})</summary>
          {rows}
        </details>
      ) : (
        rows
      )}
    </>
  );
}

function age(time: number) {
  const minutes = Math.max(0, Math.floor((Date.now() - time) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
  return `${Math.floor(minutes / 1440)} d ago`;
}

function Estimate({
  status,
  type,
  update,
  ...props
}: Props & {
  status: Status;
  type: string;
  update: ReturnType<typeof useMarketStatus>['update'];
}) {
  const [retry, setRetry] = useState(0);
  const { league, online, paused, feeds } = status;
  const archived = status.leagues.find((entry) => entry.id === league)?.archived;
  const feed = feeds[type];
  const time = feed?.data;
  const due = online && !paused && !archived && league && (!feed?.next || feed.next <= Date.now());
  useEffect(() => {
    if (due) void update('prioritize', league, type);
  }, [due, league, type, update]);

  const problem = !league ? feeds.leagues?.error : feed?.error;
  const state = archived ? 'Archived' : !online ? 'Offline' : paused ? 'Paused' : '';
  return (
    <>
      <div className="unique-price-line">
        <span>{[league, state].filter(Boolean).join(' · ') || 'Connecting…'}</span>
      </div>
      <div className="unique-price-body" role="status">
        {league && time ? (
          <>
            <Prices
              key={JSON.stringify([league, type, time, feeds.Currency?.data, retry])}
              {...props}
              league={league}
              type={type}
              retry={() => setRetry(retry + 1)}
            />
            <time dateTime={new Date(time).toISOString()} title={new Date(time).toLocaleString()}>
              {Date.now() - time > 7_200_000
                ? 'Stale · '
                : state || problem
                  ? 'Cached · '
                  : 'Updated '}
              {age(time)}
            </time>
          </>
        ) : state ? (
          <span>{archived ? 'No cached price.' : 'Use the top toolbar to fetch prices.'}</span>
        ) : (
          !problem && <span>Fetching {league ? 'prices' : 'leagues'}…</span>
        )}
        {archived && <span>Choose an active league in Market for updates.</span>}
        {!online && status.message && <span>{status.message}</span>}
        {online && !state && problem && <span>Update failed. {problem}</span>}
      </div>
    </>
  );
}

export function UniquePrice(props: Props) {
  const type = uniqueFeed(props.item.category);
  const { status, error, update } = useMarketStatus();
  if (!type) return null;
  return (
    <section className="unique-price" aria-label="Market price">
      <div className="unique-price-line">
        <strong>
          <MarketIcon size={14} aria-hidden="true" /> poe.ninja estimate
        </strong>
        <a href="#market">
          Market <ArrowUpRight size={13} aria-hidden="true" />
        </a>
      </div>
      {error ? (
        <div role="status">
          Market unavailable.{' '}
          <Button size="xs" variant="outline" onClick={() => update()}>
            Retry
          </Button>
        </div>
      ) : status ? (
        <Estimate {...props} type={type} status={status} update={update} />
      ) : (
        <span role="status">Checking Market…</span>
      )}
    </section>
  );
}
