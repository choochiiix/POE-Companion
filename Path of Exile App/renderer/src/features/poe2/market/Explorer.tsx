import { useEffect, useMemo, useState } from 'react';
import type { Category, Item, Results } from '@legacy/market/model.ts';
import { Button } from '@/components/ui/button';
import { useMarket, Art, format, unitName } from './shared';
import { Spark } from './Chart';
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
  active?: boolean;
  online?: boolean;
  onShop?: (item: Item) => void;
};

export function Explorer({
  league,
  quote,
  categories,
  search,
  setSearch,
  open,
  direction,
  onCategory,
  active = true,
  online = false,
  onShop,
}: Props) {
  const [type, setType] = useState(
    direction && direction !== 'search' && direction !== 'active' && direction !== 'movers'
      ? direction
      : categories[0]?.type || 'Currency',
  );
  const [sort, setSort] = useState('volume');
  const [dir, setDir] = useState('desc');
  const [rarity, setRarity] = useState('');
  const [corrupted, setCorrupted] = useState('');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [activity, setActivity] = useState('');
  const [changeDirection, setChangeDirection] = useState('');
  const [baseType, setBaseType] = useState('');
  const [offset, setOffset] = useState(0);
  const [categoryQuery, setCategoryQuery] = useState('');
  useEffect(() => {
    setOffset(0);
  }, [search, sort, dir, min, max, activity, changeDirection, baseType, rarity, corrupted]);
  useEffect(() => {
    if (categories.some((c) => c.type === direction)) {
      setType(direction);
      setSearch('');
    }
    if (direction === 'movers' || direction === 'active') {
      setType('');
      setSort(direction === 'movers' ? 'change' : 'volume');
      setSearch('');
    }
  }, [direction]);
  const effectiveType = direction === 'search' && search ? '' : type;
  const params = useMemo(
    () => ({
      league,
      quote,
      type: effectiveType,
      q: search,
      sort,
      dir,
      min,
      max,
      activity,
      direction: changeDirection,
      baseType,
      rarity,
      corrupted,
      offset: String(offset),
      limit: '100',
    }),
    [
      league,
      quote,
      effectiveType,
      search,
      sort,
      dir,
      min,
      max,
      activity,
      changeDirection,
      baseType,
      rarity,
      corrupted,
      offset,
    ],
  );
  const { data, error, loading } = useMarket<Results>(active ? 'overview' : '', params);
  const items = data?.items ?? [];
  const selectedCategory = categories.find((c) => c.type === effectiveType);
  const activeFilterCount = [min, max, activity, changeDirection, baseType, rarity, corrupted]
    .filter(Boolean).length;
  const clear = () => {
    setSearch('');
    setRarity('');
    setCorrupted('');
    setMin('');
    setMax('');
    setActivity('');
    setChangeDirection('');
    setBaseType('');
    setSort('volume');
    setDir('desc');
    setOffset(0);
  };
  const updateType = (next: string) => {
    setType(next);
    setSearch('');
    setOffset(0);
    onCategory?.(next);
  };
  return (
    <section className="market-explorer" aria-label="Market explorer">
      <aside className="market-explorer-sidebar">
        <div className="market-explorer-sidehead">
          <span className="market-eyebrow">BROWSE</span>
          <h2>Categories</h2>
        </div>
        <input
          className="market-category-filter"
          placeholder="Find category"
          aria-label="Find category"
          value={categoryQuery}
          onChange={(e) => setCategoryQuery(e.target.value)}
        />
        <nav aria-label="Market categories">
          <button onClick={() => updateType('')}>All categories</button>
          {categories
            .filter((c) => c.label.toLowerCase().includes(categoryQuery.toLowerCase()))
            .map((category) => (
              <button
                key={category.type}
                type="button"
                className={category.type === type ? 'is-active' : ''}
                onClick={() => updateType(category.type)}
                aria-current={category.type === type ? 'page' : undefined}
              >
                <span>{category.label}</span>
                <small>{category.feed === 'exchange' ? 'Exchange' : 'Stash'}</small>
              </button>
            ))}
        </nav>
      </aside>
      <div className="market-explorer-content">
        <header className="market-explorer-heading">
          <div>
            <span className="market-eyebrow">
              {league} · {unitName(quote)}
            </span>
            <h2>
              {direction === 'search' && search
                ? 'Search results'
                : selectedCategory?.label || 'Market items'}
            </h2>
          </div>
        </header>
        <div className="market-filter-bar">
          <label>
            Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="volume">Activity</option>
              <option value="price">Price</option>
              <option value="change">Change</option>
              <option value="name">Name</option>
            </select>
          </label>
          <label>
            Order
            <select value={dir} onChange={(e) => setDir(e.target.value)}>
              <option value="desc">High to low</option>
              <option value="asc">Low to high</option>
            </select>
          </label>
          <details className="market-more-filters">
            <summary>
              More filters
              {activeFilterCount > 0 && <small>{activeFilterCount} active</small>}
            </summary>
            <div className="market-filter-options">
              <label>
                Min price
                <input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)}
                  placeholder="Any" aria-label="Minimum price" />
              </label>
              <label>
                Max price
                <input inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)}
                  placeholder="Any" aria-label="Maximum price" />
              </label>
              <label>
                Min activity
                <input inputMode="decimal" value={activity} onChange={(e) => setActivity(e.target.value)}
                  placeholder="Any" aria-label="Minimum activity" />
              </label>
              <label>
                Change
                <select value={changeDirection} onChange={(e) => setChangeDirection(e.target.value)}>
                  <option value="">Any direction</option>
                  <option value="up">Gainers</option>
                  <option value="down">Losers</option>
                </select>
              </label>
              <label>
                Base type
                <input value={baseType} onChange={(e) => setBaseType(e.target.value)}
                  placeholder="Any" aria-label="Base type" />
              </label>
              <label>
                Rarity
                <select value={rarity} onChange={(e) => setRarity(e.target.value)}>
                  <option value="">Any rarity</option>
                  <option>Normal</option>
                  <option>Magic</option>
                  <option>Rare</option>
                  <option>Unique</option>
                </select>
              </label>
              <label>
                Corruption
                <select value={corrupted} onChange={(e) => setCorrupted(e.target.value)}>
                  <option value="">Any</option>
                  <option value="true">Corrupted</option>
                  <option value="false">Uncorrupted</option>
                </select>
              </label>
              {activeFilterCount > 0 && (
                <button type="button" className="market-clear-button" onClick={clear}>
                  Clear filters
                </button>
              )}
            </div>
          </details>
        </div>
        <div className="market-results-summary" role="status">
          <strong>{data?.total ?? 0}</strong> matching {selectedCategory?.label || 'items'}
          {activeFilterCount > 0 && <span> · {activeFilterCount} filters</span>}
          {loading ? ' · updating…' : ''}
          {error && <span className="market-error-inline"> · {error}</span>}
          <span className="market-filter-basis">
            {sort === 'volume' && 'Activity uses reported volume or listings. '}
            7-day change requires comparable prices.
          </span>
        </div>
        <div className="market-table-wrap">
          <table className="market-table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Price · {unitName(quote)}</th>
                <th scope="col">7 day change</th>
                <th scope="col">Trend</th>
                <th scope="col">Activity</th>
                {onShop && <th scope="col">Basket</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr
                  key={item.type + ':' + item.id}
                  tabIndex={0}
                  onClick={() => open(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      open(item);
                    }
                  }}
                  aria-label={`Open ${item.name}`}
                >
                  <td>
                    <span className="market-table-item">
                      <Art item={item} size={38} />
                      <span>
                        <strong>{item.name}</strong>
                        {(item.variant || item.baseType || item.corrupted != null) && (
                          <small>
                            {[item.variant, item.baseType, item.corrupted ? 'Corrupted' : null]
                              .filter(Boolean)
                              .join(' · ')}
                          </small>
                        )}
                      </span>
                    </span>
                  </td>
                  <td className="market-number">
                    {format(item.price)} <small>{unitName(item.primary)}</small>
                  </td>
                  <td>
                    {item.changes?.['7'] == null
                      ? '—'
                      : <span className={item.changes['7'] > 0 ? 'market-positive' : item.changes['7'] < 0 ? 'market-negative' : 'market-muted'}>
                          {`${item.changes['7'] > 0 ? '+' : ''}${item.changes['7'].toFixed(1)}%`}
                        </span>}
                  </td>
                  <td>
                    <Spark item={item} />
                  </td>
                  <td className="market-number">
                    {item.volume != null ? (
                      <>
                        {format(item.volume)} <small>{unitName(item.volumeUnit || 'value')}</small>
                      </>
                    ) : item.listings != null ? (
                      <>
                        {format(item.listings)} <small>listings</small>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  {onShop && <td>
                    <Button type="button" size="xs" variant="outline"
                      aria-label={'Add ' + item.name + ' to shopping basket'}
                      onKeyDown={(event) => event.stopPropagation()}
                      onClick={(event) => { event.stopPropagation(); onShop(item); }}>Add</Button>
                  </td>}
                </tr>
              ))}
              {!items.length && !loading && (
                <tr>
                  <td colSpan={onShop ? 6 : 5} className="market-table-empty">
                    <div className="market-empty-state">
                      <strong>
                        {error ? 'Market results unavailable' : online ? 'No matching items' : 'No cached results'}
                      </strong>
                      <span>
                        {error
                          ? 'The latest request failed; cached quotes may still be available.'
                          : search
                            ? 'No results for “' + search + '” in this selection.'
                            : activeFilterCount
                              ? 'Try removing one or more filters.'
                              : 'This category has no saved observations yet.'}
                      </span>
                      {!online && <small>Market updates are offline. Cached data stays available.</small>}
                      {(search || activeFilterCount > 0) && (
                        <Button size="sm" variant="outline" onClick={clear}>
                          Clear search and filters
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
              {loading && !items.length && (
                <tr>
                  <td colSpan={onShop ? 6 : 5} className="market-table-empty">
                    Loading market items…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <nav className="market-pagination" aria-label="Market result pages">
          <button
            type="button"
            disabled={offset === 0 || loading}
            onClick={() => setOffset(Math.max(0, offset - 100))}
          >
            ← Previous
          </button>
          <span>
            Showing {data?.total ? offset + 1 : 0}–
            {Math.min(offset + items.length, data?.total ?? 0)} of {data?.total ?? 0}
          </span>
          <button
            type="button"
            disabled={loading || offset + items.length >= (data?.total ?? 0)}
            onClick={() => setOffset(offset + 100)}
          >
            Next →
          </button>
        </nav>
        <p className="market-table-footnote">
          Exchange volume is reported value for the provider’s reference pair. Stash activity counts
          listings, not completed trades.
        </p>
      </div>
    </section>
  );
}
