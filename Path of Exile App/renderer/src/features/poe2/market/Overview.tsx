import type { Category, Dashboard, Item } from '@legacy/market/model.ts';
import { useMarket, Art, format, unitName } from './shared';
import { Spark } from './Chart';
import { Watchlist } from './Watchlist';
import type { ComparePin } from './compare-model';
import './lists.css';

type Props = {
  league: string;
  quote: string;
  categories: Category[];
  pins: ComparePin[];
  open: (item: Item) => void;
  explore: (direction: string) => void;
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

export function Overview({ league, quote, categories, pins, open, explore, onCategory }: Props) {
  const { data, error, loading } = useMarket<Dashboard>('dashboard', { league, quote });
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
      <Watchlist league={league} quote={quote} dashboard={data} pins={pins} open={open} />
      {data && (data.active.length > 0 || data.cards.length > 0) && (
        <div className="market-rankings">
          <details className="market-movers-panel">
            <summary>Market movers</summary>
            <header className="market-panel-heading">
              <span className="market-eyebrow">7 day change</span>
              <button
                type="button"
                className="market-link-button"
                onClick={() => explore('movers')}
              >
                All markets →
              </button>
            </header>
            <div className="market-movers-columns">
              <div>
                <h4 className="market-positive">
                  Gainers <span>↑</span>
                </h4>
                {data.gainers.slice(0, 4).map((item) => (
                  <ItemLine
                    key={item.type + ':' + item.id}
                    item={item}
                    period={period}
                    onOpen={() => open(item)}
                  />
                ))}
                {!data.gainers.length && (
                  <p className="market-muted">No comparable gainers loaded.</p>
                )}
              </div>
              <div>
                <h4 className="market-negative">
                  Losers <span>↓</span>
                </h4>
                {data.losers.slice(0, 4).map((item) => (
                  <ItemLine
                    key={item.type + ':' + item.id}
                    item={item}
                    period={period}
                    onOpen={() => open(item)}
                  />
                ))}
                {!data.losers.length && (
                  <p className="market-muted">No comparable losers loaded.</p>
                )}
              </div>
            </div>
            {data.eligibility && (
              <details className="market-ranking-note">
                <summary>Ranking method</summary>
                <p>{data.eligibility}</p>
              </details>
            )}
          </details>
          <details className="market-active-panel">
            <summary>Most active</summary>
            <header className="market-panel-heading">
              <span className="market-eyebrow">
                7 DAY CHANGE · EXCHANGE VOLUME ·{' '}
                {unitName(data.volumeUnit || 'reported primary value')}
              </span>
              <button
                type="button"
                className="market-link-button"
                onClick={() => explore('active')}
              >
                Browse {categoryCount} categories →
              </button>
            </header>
            <div className="market-active-list">
              {data.active.slice(0, 6).map((item) => (
                <ItemLine
                  key={item.type + ':' + item.id}
                  item={item}
                  period={period}
                  showVolume
                  onOpen={() => open(item)}
                />
              ))}
              {!data.active.length && (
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
          </details>
        </div>
      )}
    </section>
  );
}
