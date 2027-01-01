import { Fragment, useContext, useEffect, useState } from 'react';
import type { Dashboard, Item } from '@legacy/market/model.ts';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Pin } from '@/components/ui/icons';
import { Chart, WatchTrend } from './Chart';
import { compareKey, type ComparePin } from './compare-model';
import { PriceQuote } from './PriceQuote';
import { Art, Revision, read, unitName, useMarket } from './shared';
import { watchlistRows, type WatchPeriod, type WatchSort } from './watchlist-model';
import './watchlist.css';

function usePinnedQuotes(
  league: string,
  quote: string,
  positions: Pick<ComparePin, 'id' | 'type'>[],
) {
  const revision = useContext(Revision);
  const identities = JSON.stringify(positions.map(({ type, id }) => ({ type, id })));
  const [snapshot, setSnapshot] = useState<{
    key: string;
    items: Map<string, Item | null>;
    errors: number;
  }>();
  const key = JSON.stringify([league, quote, identities, revision]);
  useEffect(() => {
    if (!quote) return;
    const controller = new AbortController();
    const queue = JSON.parse(identities) as Pick<ComparePin, 'type' | 'id'>[];
    const items = new Map<string, Item | null>();
    let errors = 0;
    async function worker() {
      while (queue.length && !controller.signal.aborted) {
        const position = queue.shift()!;
        try {
          const item = await read<Item | null>(
            'item?' +
              new URLSearchParams({
                league,
                quote,
                type: position.type,
                id: position.id,
              }),
            { signal: controller.signal },
          );
          items.set(compareKey(position), item);
        } catch {
          if (!controller.signal.aborted) errors++;
        }
      }
    }
    void Promise.all(Array.from({ length: Math.min(queue.length, 4) }, worker)).then(() => {
      if (!controller.signal.aborted) setSnapshot({ key, items, errors });
    });
    return () => controller.abort();
  }, [key]);
  return snapshot?.key === key
    ? snapshot
    : {
        items: new Map<string, Item | null>(),
        errors: 0,
        loading: !!quote && !!positions.length,
      };
}

type Props = {
  league: string;
  quote: string;
  automatic: boolean;
  pins: ComparePin[];
  open: (item: Item) => void;
};

const columns = [
  ['name', 'Item'],
  ['price', 'Price'],
  ['change', 'Change'],
] as const;

export function Watchlist({ league, quote, automatic, pins, open }: Props) {
  const [period, setPeriod] = useState<WatchPeriod>(7);
  const [sort, setSort] = useState<WatchSort>({ column: 'name', ascending: true });
  const [expanded, setExpanded] = useState('');
  const { data: dashboard, loading, error } = useMarket<Dashboard>('dashboard', { league, quote });
  const favorites = usePinnedQuotes(league, quote, pins);
  const rows = watchlistRows(quote ? dashboard : undefined, pins, favorites.items, period, sort);
  const unit = quote ? unitName(quote) + ' per item' : 'No quote currency';

  const notice = error ? (
    <p className="market-notice" role="status">
      Market data could not be loaded: {error}
    </p>
  ) : loading ? (
    <p className="market-loading" role="status">
      Loading cached market data…
    </p>
  ) : null;
  if (!rows.length) {
    return (
      notice ?? (
        <p className="market-empty-card">
          No cached prices for {league}. Choose another league or check again after sync.
        </p>
      )
    );
  }

  return (
    <section className="market-watchlist" aria-label="Watchlist">
      <header>
        <div>
          <h2>Watchlist</h2>
          <span>{automatic && quote ? 'Trends in ' + unitName(quote) : unit}</span>
        </div>
        <div className="watch-period" role="group" aria-label="Watchlist time range">
          {([1, 7, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              aria-pressed={period === days}
              onClick={() => setPeriod(days)}
            >
              {days}D
            </button>
          ))}
        </div>
      </header>
      {notice}
      {favorites.errors > 0 && <p role="status">Some pinned prices could not be loaded.</p>}
      {rows.some(row => row.item && row.change == null) && (
        <p className="watch-change-key">— No comparable price for the {period}-day change</p>
      )}
      <table className="watch-table" aria-label="Market watchlist">
        <thead>
          <tr>
            {columns.map(([column, label]) => {
              const current = sort.column === column;
              const Icon = current ? (sort.ascending ? ArrowUp : ArrowDown) : ArrowUpDown;
              return (
                <th
                  key={column}
                  scope="col"
                  aria-sort={current ? (sort.ascending ? 'ascending' : 'descending') : undefined}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSort({
                        column,
                        ascending: current ? !sort.ascending : column === 'name',
                      })
                    }
                  >
                    {label}
                    <Icon size={13} aria-hidden />
                  </button>
                </th>
              );
            })}
            <th scope="col">{period}D trend</th>
            <th scope="col">
              <span className="sr-only">History</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, name, item, pinned, change }) => {
            const visible = expanded === key && !!item;
            const tone = !change
              ? 'market-muted'
              : change > 0
                ? 'market-positive'
                : 'market-negative';
            const stale = item && Date.now() - item.time > 7_200_000;
            const observed = item?.time
              ? 'Observed ' + new Date(item.time).toLocaleString()
              : undefined;
            return (
              <Fragment key={key}>
                <tr
                  className="watch-row"
                  data-expanded={visible}
                  onClick={item ? () => setExpanded(visible ? '' : key) : undefined}
                >
                  <th scope="row">
                    <button
                      type="button"
                      aria-label={pinned ? name + ', pinned' : name}
                      aria-expanded={visible}
                      disabled={!item}
                      title={observed}
                    >
                      {item && <Art item={item} size={34} />}
                      <span>{name}</span>
                      {pinned && <Pin size={13} aria-hidden />}
                    </button>
                  </th>
                  <td>
                    {item ? <PriceQuote item={item} variant="watch" /> : '—'}
                    {stale && <small>Stale</small>}
                    {!item && (
                      <small>
                        {'loading' in favorites && favorites.loading ? 'Loading' : 'Unavailable'}
                      </small>
                    )}
                  </td>
                  <td className={tone}>
                    {change == null ? (
                      <span title="No comparable price for this range">—</span>
                    ) : (
                      (change > 0 ? '+' : '') + change.toFixed(1) + '%'
                    )}
                  </td>
                  <td className={tone}>
                    {item ? <WatchTrend item={item} league={league} days={period} /> : '—'}
                  </td>
                  <td>{item && <ChevronDown size={16} aria-hidden />}</td>
                </tr>
                {visible && item && (
                  <tr className="watch-history">
                    <td colSpan={5}>
                      <Chart
                        key={period}
                        item={item}
                        league={league}
                        watchPeriod={period}
                        onDetails={() => open(item)}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
