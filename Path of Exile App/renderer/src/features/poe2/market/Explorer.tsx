import { Fragment, useEffect, useMemo, useState } from 'react';
import type { Category, Item, Results } from '@legacy/market/model.ts';
import { Button } from '@/components/ui/button';
import { useMarket, Art, format, unitName } from './shared';
import { Chart, Spark } from './Chart';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChartNoAxesCombined,
  Compass,
  ListFilter,
  Pin,
  SearchIcon,
  Star,
} from '@/components/ui/icons';
import { CategoryArt } from './CategoryArt';
import { compareKey, type ComparePin } from './compare-model';
import { PriceQuote } from './PriceQuote';
import { Watchlist } from './Watchlist';
import { QuickExchange } from './QuickExchange';
import './lists.css';

type Props = {
  league: string;
  currencies: Item[];
  quote: string;
  categories: Category[];
  automatic: boolean;
  search: string;
  setSearch: (q: string) => void;
  open: (item: Item) => void;
  pins: ComparePin[];
  onPin: (item: Item) => void;
  pinNotice: string;
  onCategory?: (type: string) => void;
  active?: boolean;
  online?: boolean;
};

export function Explorer({
  league,
  currencies,
  quote,
  automatic,
  categories,
  search,
  setSearch,
  open,
  pins,
  onPin,
  pinNotice,
  onCategory,
  active = true,
  online = false,
}: Props) {
  // An empty type searches all categories. The watchlist has no feed type.
  const [type, setType] = useState<string | null>(categories[0]?.type || 'Currency');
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
  const [history, setHistory] = useState('');
  const [showCategories, browse] = useState(false);
  const [filtersOpen, expandFilters] = useState(false);
  const [categoryQuery, setCategoryQuery] = useState('');
  useEffect(() => {
    setOffset(0);
    setHistory('');
  }, [search, sort, dir, min, max, activity, changeDirection, baseType, rarity, corrupted]);
  const effectiveType = search ? '' : type;
  const watching = effectiveType === null;
  const params = useMemo(
    () => ({
      league,
      quote,
      type: effectiveType ?? '',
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
  const { data, error, loading } = useMarket<Results>(
    active && !watching ? 'overview' : '',
    params,
  );
  const items = data?.items ?? [];
  const missingChanges = items.some(item => item.changes?.['7'] == null);
  const hasTrends = items.some(item => (item.trend?.length ?? 0) > 1);
  const selectedCategory = categories.find((c) => c.type === effectiveType);
  const activeFilterCount = [
    min,
    max,
    activity,
    changeDirection,
    baseType,
    rarity,
    corrupted,
  ].filter(Boolean).length;
  const clear = () => {
    setRarity('');
    setCorrupted('');
    setMin('');
    setMax('');
    setActivity('');
    setChangeDirection('');
    setBaseType('');

    setOffset(0);
  };
  const updateType = (next: string | null) => {
    browse(false);
    setCategoryQuery('');
    setHistory('');
    setType(next);
    setSearch('');
    setOffset(0);
    if (next) onCategory?.(next);
  };
  const filtered = categories.filter((c) =>
    c.label.toLowerCase().includes(categoryQuery.trim().toLowerCase()),
  );
  const title = search ? 'Search results' : selectedCategory?.label || 'All categories';
  function sortHeading(key: string, label: string, hint?: string) {
    const current = sort === key;
    const Icon = current ? (dir === 'desc' ? ArrowDown : ArrowUp) : ArrowUpDown;
    return (
      <th
        scope="col"
        aria-sort={current ? (dir === 'desc' ? 'descending' : 'ascending') : undefined}
      >
        <button
          type="button"
          title={hint}
          onClick={() => {
            setSort(key);
            setDir(current ? (dir === 'desc' ? 'asc' : 'desc') : key === 'name' ? 'asc' : 'desc');
          }}
        >
          {label}
          <Icon size={13} aria-hidden />
        </button>
      </th>
    );
  }
  return (
    <section className="market-explorer" aria-label="Market explorer">
      <aside className="market-explorer-sidebar" data-browsing={showCategories}>
        <div className="market-mobile-browse">
          <button
            type="button"
            aria-expanded={showCategories}
            onClick={() => browse(!showCategories)}
          >
            <Compass size={15} />
            Categories
            <ChevronDown size={13} />
          </button>
          <button type="button" aria-pressed={watching} onClick={() => updateType(null)}>
            <Star size={14} />
            Watchlist
          </button>
        </div>
        <nav aria-label="Market categories">
          <div className="market-category-filter">
            <SearchIcon size={15} />
            <input
              type="search"
              placeholder="Find category"
              aria-label="Find category"
              value={categoryQuery}
              onChange={(e) => setCategoryQuery(e.target.value)}
            />
          </div>
          <button
            aria-current={effectiveType === '' ? 'page' : undefined}
            onClick={() => updateType('')}
          >
            <Compass size={17} />
            All categories
          </button>
          <button
            className="market-watch-button"
            aria-current={watching ? 'page' : undefined}
            onClick={() => updateType(null)}
          >
            <Star size={17} />
            Watchlist
          </button>
          {(['exchange', 'stash'] as const).map((feed) => {
            const entries = filtered.filter((c) => c.feed === feed);
            return entries.length ? (
              <Fragment key={feed}>
                <h3>{feed === 'exchange' ? 'Exchange' : 'Stash listings'}</h3>
                {entries.map((category) => (
                  <button
                    key={category.type}
                    type="button"
                    onClick={() => updateType(category.type)}
                    aria-current={category.type === effectiveType ? 'page' : undefined}
                  >
                    <CategoryArt type={category.type} />
                    <span>{category.label}</span>
                  </button>
                ))}
              </Fragment>
            ) : null;
          })}
          {!filtered.length && <p>No matching category.</p>}
        </nav>
      </aside>
      {watching && (
        <Watchlist automatic={automatic} league={league} quote={quote} pins={pins} open={open} />
      )}
      <div className="market-explorer-content" hidden={watching}>
        {effectiveType === 'Currency' && (
          <QuickExchange key={league} currencies={currencies} quote={quote} />
        )}
        <header className="market-explorer-heading">
          <h2>{title}</h2>
          <span className="market-results-summary" role="status">
            {loading ? 'Updating…' : error ? '' : <>{data?.total?.toLocaleString()} matching</>}
          </span>
          <div className="market-direction" role="group" aria-label="Price movement">
            {[
              ['', 'All'],
              ['up', 'Gainers'],
              ['down', 'Losers'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={key === changeDirection}
                onClick={() => setChangeDirection(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <Button
            size="sm"
            variant="outline"
            className="market-more-filters"
            aria-expanded={filtersOpen}
            onClick={() => expandFilters(!filtersOpen)}
          >
            <ListFilter size={15} />
            <span>More filters</span>
            {activeFilterCount > 0 && <b>{activeFilterCount}</b>}
          </Button>
        </header>
        {filtersOpen && (
          <div
            className="market-filter-options"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.currentTarget.parentElement
                  ?.querySelector<HTMLButtonElement>('.market-more-filters')
                  ?.focus();
                expandFilters(false);
              }
            }}
          >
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
                <option value="desc">Descending</option>
                <option value="asc">Ascending</option>
              </select>
            </label>
            <label>
              Min price · {unitName(quote)}
              <input
                inputMode="decimal"
                value={min}
                onChange={(e) => setMin(e.target.value)}
                placeholder="Any"
                aria-label="Minimum price"
              />
            </label>
            <label>
              Max price · {unitName(quote)}
              <input
                inputMode="decimal"
                value={max}
                onChange={(e) => setMax(e.target.value)}
                placeholder="Any"
                aria-label="Maximum price"
              />
            </label>
            <label>
              Min activity
              <input
                inputMode="decimal"
                value={activity}
                onChange={(e) => setActivity(e.target.value)}
                placeholder="Any"
                aria-label="Minimum activity"
              />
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
              <input
                value={baseType}
                onChange={(e) => setBaseType(e.target.value)}
                placeholder="Any"
                aria-label="Base type"
              />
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
            <button type="button" className="market-clear-button" onClick={clear}>
              Clear filters
            </button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {pinNotice && (
          <p role="status" className="market-info">
            {pinNotice}
          </p>
        )}
        <div className="market-table-wrap">
          {items.length > 0 && (
            <div className="market-table-key">
              {automatic && quote && (
                <span className="market-change-unit">7-day changes measured in {unitName(quote)}</span>
              )}
              {missingChanges && <span>— No comparable price for the 7-day change</span>}
              {hasTrends && <span>Trends use undated provider samples</span>}
            </div>
          )}
          <table className="market-table">
            <thead>
              <tr>
                {sortHeading('name', 'Item')}
                {sortHeading(
                  'price',
                  'Price',
                  automatic
                    ? 'Automatic units · Sorted in ' + unitName(quote)
                    : 'Price in ' + unitName(quote),
                )}
                {sortHeading('change', '7 days', 'Change from a comparable price seven days ago')}
                <th scope="col" title="Recent provider samples. Open a trend for dated history.">
                  Trend
                </th>
                {sortHeading(
                  'volume',
                  'Activity',
                  'Reported exchange volume or active stash listings',
                )}
                <th scope="col">
                  <span className="sr-only">Compare</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const key = compareKey(item);
                const pinned = pins.some((pin) => compareKey(pin) === key);
                const shown = key === history;
                const change = item.changes?.['7'];
                const metadata = [
                  ...new Set([item.variant, item.baseType, item.corrupted ? 'Corrupted' : null]),
                ]
                  .filter(
                    (value) => value && value !== item.name && value !== selectedCategory?.label,
                  )
                  .join(' · ');
                const pinLabel =
                  (pinned ? 'Unpin ' : 'Pin ') +
                  item.name +
                  (pinned ? ' from' : ' to') +
                  ' Watchlist and Compare';
                return (
                  <Fragment key={key}>
                    <tr
                      className="quote-row"
                      data-expanded={shown}
                      tabIndex={0}
                      onClick={() => open(item)}
                      onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          open(item);
                        }
                      }}
                      aria-label={'Open ' + item.name}
                    >
                      <td>
                        <span className="market-table-item">
                          <Art item={item} size={36} />
                          <span>
                            <strong>{item.name}</strong>
                            {metadata && <small>{metadata}</small>}
                          </span>
                        </span>
                      </td>
                      <td className="market-number">
                        <PriceQuote item={item} />
                      </td>
                      <td
                        className={
                          !change
                            ? 'market-muted'
                            : change > 0
                              ? 'market-positive'
                              : 'market-negative'
                        }
                      >
                        {change == null ? (
                          <span aria-label="No comparable seven-day price" title="No comparable seven-day price">—</span>
                        ) : (
                          (change > 0 ? '+' : '') + change.toFixed(1) + '%'
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="market-history-trigger"
                          aria-expanded={shown}
                          aria-label={'Price history for ' + item.name}
                          title="Inspect price history"
                          onClick={(event) => {
                            event.stopPropagation();
                            setHistory(shown ? '' : key);
                          }}
                        >
                          {item.trend && item.trend.length > 1 ? (
                            <Spark item={item} />
                          ) : (
                            <ChartNoAxesCombined size={16} />
                          )}
                        </button>
                      </td>
                      <td className="market-number">
                        {item.volume != null ? (
                          <>
                            {format(item.volume)}{' '}
                            <small>{unitName(item.volumeUnit || 'value')}</small>
                          </>
                        ) : item.listings != null ? (
                          <>
                            {format(item.listings)} <small>listings</small>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <div className="quote-actions">
                          <button
                            type="button"
                            aria-pressed={pinned}
                            aria-label={pinLabel}
                            title={pinLabel}
                            onClick={(event) => {
                              event.stopPropagation();
                              onPin(item);
                            }}
                          >
                            <Pin size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {shown && (
                      <tr className="quote-history">
                        <td colSpan={6}>
                          <Chart
                            item={item}
                            league={league}
                            watchPeriod={7}
                            onDetails={() => open(item)}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {!items.length && !loading && (
                <tr>
                  <td colSpan={6} className="market-table-empty">
                    <div className="market-empty-state">
                      <strong>
                        {error
                          ? 'Market results unavailable'
                          : online
                            ? 'No matching items'
                            : 'No cached results'}
                      </strong>
                      <span>
                        {error
                          ? 'Could not load these prices. Check the feed status above.'
                          : search
                            ? 'No results for “' + search + '” in this selection.'
                            : activeFilterCount
                              ? 'Try removing one or more filters.'
                              : 'This category has no saved observations yet.'}
                      </span>
                      {!online && (
                        <small>Market updates are offline. Cached data stays available.</small>
                      )}
                      {(search || activeFilterCount > 0) && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            clear();
                            setSearch('');
                          }}
                        >
                          Clear search and filters
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
              {loading && !items.length && (
                <tr>
                  <td colSpan={6} className="market-table-empty">
                    Loading market items…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {(offset > 0 || (data?.total ?? 0) > items.length) && <nav className="market-pagination" aria-label="Market result pages">
          <button
            type="button"
            disabled={offset === 0 || loading}
            onClick={() => {
              setHistory('');
              setOffset(Math.max(0, offset - 100));
            }}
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
            onClick={() => {
              setHistory('');
              setOffset(offset + 100);
            }}
          >
            Next →
          </button>
        </nav>}
      </div>
    </section>
  );
}
