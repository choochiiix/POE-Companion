import { useMemo, useState } from 'react';
import type { Category, Dashboard, Item } from '@legacy/market/model.ts';
import { useMarket, Art, format, unitName } from './shared';
import { Chart, Spark } from './Chart';
import './lists.css';

type Props = {
  league: string;
  quote: string;
  categories: Category[];
  search: string;
  setSearch: (q: string) => void;
  open: (item: Item) => void;
  explore: (direction: string) => void;
  direction: string;
  onCategory?: (type: string) => void;
};

function signed(value: number | null | undefined, period: string) {
  if (value == null || !Number.isFinite(value)) return <span className="market-muted">—</span>;
  const sign = value > 0 ? '+' : '';
  return (
    <span
      className={value > 0 ? 'market-positive' : value < 0 ? 'market-negative' : 'market-muted'}
      aria-label={`${sign}${value.toFixed(1)} percent over ${period}`}
    >
      {sign}
      {value.toFixed(1)}%
    </span>
  );
}

function ItemLine({
  item,
  period,
  onOpen,
  showVolume = false,
}: {
  item: Item;
  period: string;
  onOpen: () => void;
  showVolume?: boolean;
}) {
  return (
    <button className="market-list-row" onClick={onOpen} type="button">
      <Art item={item} size={36} />
      <span className="market-row-name">
        <strong>{item.name}</strong>
        <small>{item.baseType || item.type}</small>
      </span>
      <span className="market-row-spark">
        <Spark item={item} />
      </span>
      <span className="market-row-price">
        {format(item.price)} <small>{unitName(item.primary)}</small>
      </span>
      <span className="market-row-change">{signed(item.changes?.[period], period + ' days')}</span>
      {showVolume && (
        <span className="market-row-volume">
          {format(item.volume)}
          <small>{unitName(item.volumeUnit)}</small>
        </span>
      )}
    </button>
  );
}

export function Overview({ league, quote, categories, open, explore, onCategory }: Props) {
  const { data, error, loading } = useMarket<Dashboard>('dashboard', { league, quote });
  const [selected, setSelected] = useState<Item | undefined>();
  const cards = data?.cards ?? [];
  const current = useMemo(
    () => cards.find((i) => i.id === selected?.id) || cards[0],
    [cards, selected],
  );
  const period = '7';
  const categoryCount = categories.length;
  return (
    <section className="market-overview" aria-label="Market overview">
      {error && (
        <p className="market-notice" role="status">
          Market data could not be loaded: {error}
        </p>
      )}
      {loading && !data && (
        <p className="market-loading" role="status">
          Loading cached market data…
        </p>
      )}
      <div className="market-benchmark-grid">
        {cards.slice(0, 3).map((item) => (
          <button
            type="button"
            className={`market-benchmark ${current?.id === item.id ? 'is-selected' : ''}`}
            key={item.type + ':' + item.id}
            onClick={() => setSelected(item)}
            aria-pressed={current?.id === item.id}
          >
            <Art item={item} size={46} />
            <span className="market-benchmark-copy">
              <strong>{item.name}</strong>
              <small>
                {item.benchmarkLabel ? 'Alternative · ' : ''}Price in {unitName(item.primary)}
              </small>
              <b>{format(item.price)}</b>
            </span>
            <span className="market-benchmark-change">
              {signed(item.changes?.[period], '7 days')}
              <small>7 days</small>
            </span>
            <span className="market-benchmark-spark">
              <Spark item={item} />
            </span>
          </button>
        ))}
        {!cards.length && !loading && (
          <div className="market-empty-card">
            No benchmark quotes are available for {league}. Choose another league or check again
            after sync.
          </div>
        )}
      </div>
      <div className="market-overview-main">
        <section className="market-panel market-chart-panel">
          <header className="market-panel-heading">
            <div>
              <span className="market-eyebrow">SELECTED MARKET</span>
              <h3>{current ? `${current.name} / ${unitName(quote)}` : 'Price history'}</h3>
            </div>
            <button
              type="button"
              className="market-link-button"
              onClick={() => current && open(current)}
              disabled={!current}
            >
              Item details ↗
            </button>
          </header>
          {current ? (
            <Chart item={current} league={league} />
          ) : (
            <div className="market-chart-empty">
              Select a priced market to see its available trend. Historical observations appear here
              as they are collected.
            </div>
          )}
        </section>
        <section className="market-panel market-movers-panel">
          <header className="market-panel-heading">
            <div>
              <span className="market-eyebrow">7 DAY CHANGE</span>
              <h3>Market movers</h3>
            </div>
            <button type="button" className="market-link-button" onClick={() => explore('movers')}>
              All markets →
            </button>
          </header>
          <div className="market-movers-columns">
            <div>
              <h4>Gainers</h4>
              {(data?.gainers ?? []).slice(0, 4).map((item) => (
                <ItemLine
                  key={item.type + ':' + item.id}
                  item={item}
                  period={period}
                  onOpen={() => open(item)}
                />
              ))}
              {!data?.gainers?.length && (
                <p className="market-muted">No comparable gainers loaded.</p>
              )}
            </div>
            <div>
              <h4>Losers</h4>
              {(data?.losers ?? []).slice(0, 4).map((item) => (
                <ItemLine
                  key={item.type + ':' + item.id}
                  item={item}
                  period={period}
                  onOpen={() => open(item)}
                />
              ))}
              {!data?.losers?.length && (
                <p className="market-muted">No comparable losers loaded.</p>
              )}
            </div>
          </div>
          {data?.eligibility && (
            <details className="market-ranking-note">
              <summary>Ranking method</summary>
              <p>{data.eligibility}</p>
            </details>
          )}
        </section>
      </div>
      <section className="market-panel market-active-panel">
        <header className="market-panel-heading">
          <div>
            <span className="market-eyebrow">
              7 DAY CHANGE · EXCHANGE VOLUME ·{' '}
              {unitName(data?.volumeUnit || 'reported primary value')}
            </span>
            <h3>Most active</h3>
          </div>
          <button type="button" className="market-link-button" onClick={() => explore('active')}>
            Browse {categoryCount} categories →
          </button>
        </header>
        <div className="market-active-list">
          {(data?.active ?? []).slice(0, 6).map((item) => (
            <ItemLine
              key={item.type + ':' + item.id}
              item={item}
              period={period}
              showVolume
              onOpen={() => open(item)}
            />
          ))}
          {!data?.active?.length && (
            <p className="market-muted">
              Activity rankings appear when exchange volume data is available.
            </p>
          )}
        </div>
        {categories.length > 0 && (
          <nav className="market-category-shortcuts" aria-label="Browse market categories">
            {categories.slice(0, 6).map((category) => (
              <button
                key={category.type}
                type="button"
                onClick={() => {
                  onCategory?.(category.type);
                  explore(category.type);
                }}
              >
                {category.label}
              </button>
            ))}
          </nav>
        )}
      </section>
    </section>
  );
}
