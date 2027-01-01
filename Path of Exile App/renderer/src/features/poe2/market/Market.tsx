import { useEffect, useRef, useState } from 'react';
import type { Item, Status } from '@legacy/market/model.ts';
import type { Props } from '../platform';
import { Button } from '@/components/ui/button';
import { ChevronDown, RotateCcw, SearchIcon } from '@/components/ui/icons';
import { SpringSelect } from '@/components/ui/spring-select';
import { Revision, useMarket } from './shared';
import { useMarketStatus } from './MarketConnection';
import { TradeCounter } from './TradeCounter';
import { inspectionUnit } from './convert';
import { QuoteProvider } from './PriceQuote';
import { Explorer } from './Explorer';
import { Converter } from './Converter';
import { Detail } from './Detail';
import { useTool } from '../tools';
import { Compare } from './Compare';
import { compareKey, COMPARE_LIMIT, pinFromItem, validatePins } from './compare-model';
import type { ComparePin } from './compare-model';
import { readSave, writeSave } from '@/adapters/storage';
import './market.css';
import './terminal.css';

const stamp = (time?: number) => (time ? new Date(time).toLocaleString() : 'No observations');
type Control = (action: string, league?: string, type?: string) => void;

export default function Market({ active }: Props) {
  const { status, error, update } = useMarketStatus();
  return (
    <div className="market">
      {error && (
        <p role="alert">
          {error} <Button onClick={() => update()}>Retry</Button>
        </p>
      )}
      {!status && !error && <p role="status">Opening local market…</p>}
      {status && (
        <Revision.Provider
          value={JSON.stringify([
            status.league,
            status.last,
            status.categories.map((c) => status.feeds[c.type]?.success),
          ])}
        >
          <Workspace key={status.league} status={status} control={update} active={active} />
        </Revision.Provider>
      )}
    </div>
  );
}

function Workspace({
  status: s,
  control,
  active,
}: {
  status: Status;
  control: Control;
  active: boolean;
}) {
  const { league, categories, feeds } = s;
  const { data: currencies = [], error } = useMarket<Item[]>('rates', { league });
  const [selection, choose] = useState('');
  const primary = currencies[0]?.primary;
  const units = currencies.filter(
    (i) => i.id === primary || (/^(Exalted|Chaos|Divine) Orb$/i.test(i.name) && i.price),
  );
  const quote =
    units.find((i) => i.id === selection)?.id ||
    units.find((i) => i.name === 'Exalted Orb')?.id ||
    primary ||
    '';
  const [tab, show] = useState('Explorer');
  const tabs = league ? ['Explorer', 'Compare', 'Converter'] : ['Explorer'];
  const compareStorageKey = 'poe-companion:market-compare:v1:' + encodeURIComponent(league);
  const [comparePins, setComparePins] = useState(() => readSave(compareStorageKey, validatePins));
  const [compareNotice, setCompareNotice] = useState('');
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const sources = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function outside(event: Event) {
      if (
        sources.current?.open &&
        event.target instanceof Node &&
        !sources.current.contains(event.target)
      ) {
        sources.current.open = false;
      }
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && sources.current?.open) {
        sources.current.open = false;
        sources.current.querySelector('summary')?.focus();
      }
    }
    document.addEventListener('focusin', outside);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('focusin', outside);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  const [selected, select] = useState<Item>();
  const browsing = tab === 'Explorer' || !!selected;
  const automatic = !units.some((item) => item.id === selection);
  useTool('marketCompare', () => {
    select(undefined);
    show('Compare');
  });
  const previous = useRef<{ element: HTMLElement; scroll: number; windowTop: number } | undefined>(
    undefined,
  );
  const detailQuote = inspectionUnit(selected, currencies, quote, automatic);
  const latest = useMarket<Item>(selected ? 'item' : '', {
    league,
    quote: detailQuote,
    type: selected?.type || '',
    id: selected?.id || '',
  });
  const loaded = categories.map((c) => feeds[c.type]).filter((f) => f?.success);
  const last = Math.max(0, ...loaded.map((f) => f.data || 0));
  const stale = last > 0 && Date.now() - last > 7200000;
  const marketState = !s.online
    ? 'offline'
    : s.busy
      ? 'syncing'
      : s.paused
        ? 'paused'
        : stale
          ? 'stale'
          : 'online';
  const marketStateLabel = marketState[0].toUpperCase() + marketState.slice(1);
  const priceStatus = last
    ? (stale && marketState !== 'stale' ? 'Stale · ' : 'Updated ') +
      new Date(last).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : 'No cached prices';
  useEffect(() => {
    if (!active || !league) return;
    function handleMarketShortcut(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.isComposing
      )
        return;
      const target = event.target;
      if (
        !(target instanceof HTMLElement) ||
        target.closest('[role="dialog"], dialog, [role="listbox"]')
      )
        return;
      const pane = searchRef.current?.closest('.poe2-page');
      if (target.closest('.poe2-page') && !pane?.contains(target)) return;
      const isEditing =
        target.isContentEditable ||
        target.matches('input, textarea, select, [role="textbox"], [role="combobox"]');
      if (event.key === '/' && !isEditing) {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (event.key === 'Escape' && target === searchRef.current && search) {
        setSearch('');
      }
    }
    window.addEventListener('keydown', handleMarketShortcut);
    return () => window.removeEventListener('keydown', handleMarketShortcut);
  }, [active, league, search]);
  function open(item: Item) {
    const main = document.getElementById('workspace-content');
    previous.current = {
      element: document.activeElement as HTMLElement,
      scroll: main?.scrollTop || 0,
      windowTop: window.scrollY,
    };
    select(item);
    requestAnimationFrame(() => {
      main?.scrollTo(0, 0);
      document.querySelector<HTMLElement>('.market-back')?.focus();
    });
  }
  function back() {
    select(undefined);
    requestAnimationFrame(() => {
      previous.current?.element.focus({ preventScroll: true });
      document.getElementById('workspace-content')?.scrollTo(0, previous.current?.scroll || 0);
      window.scrollTo(0, previous.current?.windowTop || 0);
    });
  }
  function storePins(next: ComparePin[]) {
    setComparePins(next);
    setCompareNotice(writeSave(compareStorageKey, next));
  }
  function pinComparison(item: Item) {
    if (comparePins.some((pin) => compareKey(pin) === compareKey(item))) return;
    if (comparePins.length >= COMPARE_LIMIT) {
      setCompareNotice('Remove a pin before adding another item.');
      return;
    }
    storePins(validatePins([...comparePins, pinFromItem(item)]));
  }
  function navigate(next: string) {
    show(next);
    select(undefined);
  }
  return (
    <>
      <header className="market-tools" data-cached={Boolean(league)}>
        <h1>Market</h1>
        {league && (
          <div className="market-search-field">
            <SearchIcon size={16} />
            <input
              ref={searchRef}
              type="search"
              aria-label="Search market"
              aria-keyshortcuts="/"
              placeholder="Search currency or item"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                navigate('Explorer');
              }}
            />
            {search ? (
              <button
                type="button"
                className="market-search-clear"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setSearch('');
                  searchRef.current?.focus();
                }}
                aria-label="Clear market search"
              >
                Clear
              </button>
            ) : (
              <kbd aria-hidden="true">/</kbd>
            )}
          </div>
        )}
        {s.leagues.length > 0 && (
          <div className="market-context-field">
            <span>League</span>
            <SpringSelect
              aria-label="League"
              value={league}
              disabled={!s.leagues.length}
              onChange={(e) => control('select', e.target.value)}
            >
              {!league && <option value="">No leagues cached</option>}
              {s.leagues.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.id + (l.archived ? ' · Archived' : '')}
                </option>
              ))}
            </SpringSelect>
          </div>
        )}
        {league && (
          <div className="market-context-field">
            <span>{browsing ? 'Prices in' : 'Currency'}</span>
            <SpringSelect
              aria-label="Denomination"
              value={browsing && automatic ? '' : quote}
              disabled={!quote}
              onChange={(e) => choose(e.target.value)}
            >
              {browsing && <option value="">Auto</option>}
              {primary && !units.some((i) => i.id === primary) && (
                <option value={primary || ''}>{primary || 'No rates'}</option>
              )}
              {units.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </SpringSelect>
          </div>
        )}
        <details ref={sources} className="market-sources">
          <summary
            className="market-fresh"
            data-state={marketState}
            data-stale={stale}
            aria-label={'Market sources · ' + marketStateLabel + ' · ' + priceStatus}
            title={'Sources and price updates · ' + stamp(last)}
          >
            <span className="market-state">
              <i aria-hidden="true" />
              {marketStateLabel}
              {' · '}
              {loaded.length}/{categories.length} categories
            </span>
            <span className="market-updated">{priceStatus}</span>
            <ChevronDown size={14} aria-hidden="true" />
          </summary>
          <div className="market-source-sheet">
            <h2>Price sources</h2>
            <p>
              <a href="https://poe.ninja/docs/api" target="_blank" rel="noreferrer">
                poe.ninja
              </a>{' '}
              supplies estimates and trends.{' '}
              <a
                href="https://www.pathofexile.com/developer/docs/reference#currency-exchange"
                target="_blank"
                rel="noreferrer"
              >
                GGG
              </a>{' '}
              supplies hourly traded pairs across leagues.
            </p>
            {s.message && <p>{s.message}</p>}
            {feeds.ggg?.error && <p>{feeds.ggg.error}</p>}
            <p>
              Trade history · {stamp(s.first)} {s.last ? ' – ' + stamp(s.last) : ''}{' '}
            </p>
            <div className="market-feeds">
              {categories.map((c) => (
                <p key={c.type}>
                  {c.label} ·{' '}
                  {feeds[c.type]?.error ||
                    (feeds[c.type]?.empty ? 'Empty' : stamp(feeds[c.type]?.data))}{' '}
                  {feeds[c.type]?.checked && (
                    <small>· Checked {stamp(feeds[c.type].checked)}</small>
                  )}
                </p>
              ))}
            </div>
          </div>
        </details>
        {s.online && (
          <Button
            size="icon-sm"
            variant="outline"
            disabled={!s.online || s.paused}
            aria-label="Refresh market"
            title="Refresh due feeds"
            onClick={() => control('refresh')}
          >
            <RotateCcw />
          </Button>
        )}
      </header>
      <div className="market-tabs">
        <nav className="market-nav-group" aria-label={league ? 'Browse' : 'Market tools'}>
          {tabs.map((t) => (
            <Button
              key={t}
              variant="ghost"
              size="sm"
              aria-pressed={(!league || tab === t) && !selected}
              onClick={() => navigate(t)}
            >
              {t}
              {t === 'Compare' && comparePins.length > 0 && (
                <span className="market-pin-count" aria-hidden>
                  {comparePins.length}
                </span>
              )}
            </Button>
          ))}
        </nav>
        <span className="market-credit">poe.ninja &amp; GGG</span>
      </div>
      {(error || (s.message && s.message !== 'Offline')) && (
        <p className="market-info" role="status">
          {error || s.message}
        </p>
      )}
      {!league ? (
        <TradeCounter
          title={
            s.online
              ? s.paused
                ? 'Market updates paused'
                : 'Discovering leagues…'
              : 'Get league prices'
          }
          waiting={s.online && !s.paused}
          onConnect={() => control('online')}
        />
      ) : (
        <QuoteProvider currencies={currencies} quote={quote} auto={automatic}>
          <div hidden={!!selected || tab !== 'Explorer'}>
            <Explorer
              league={league}
              currencies={currencies}
              quote={quote}
              automatic={automatic}
              categories={categories}
              pins={comparePins}
              pinNotice={compareNotice}
              onPin={(item) => {
                if (comparePins.some((pin) => compareKey(pin) === compareKey(item))) {
                  storePins(comparePins.filter((pin) => compareKey(pin) !== compareKey(item)));
                } else pinComparison(item);
              }}
              search={search}
              setSearch={setSearch}
              open={open}
              active={tab === 'Explorer'}
              online={s.online}
              onCategory={(type) => {
                if (s.online) control('prioritize', league, type);
              }}
            />
          </div>
          <div hidden={!!selected || tab !== 'Converter'}>
            {currencies.length ? (
              <Converter currencies={currencies} quote={quote} />
            ) : (
              <p>Waiting for Currency rates.</p>
            )}
          </div>
          {tab === 'Compare' && !selected && (
            <Compare
              currencies={currencies}
              league={league}
              quote={quote}
              pins={comparePins}
              add={pinComparison}
              remove={(pin) =>
                storePins(comparePins.filter((entry) => compareKey(entry) !== compareKey(pin)))
              }
              notice={compareNotice}
            />
          )}
          {selected && (
            <Detail
              item={latest.data || selected}
              currencies={currencies}
              pinned={comparePins.some((pin) => compareKey(pin) === compareKey(selected))}
              pending={latest.loading && selected.primary !== detailQuote}
              league={league}
              onBack={back}
              onCompare={(item) => {
                pinComparison(item);
                show('Compare');
                select(undefined);
                requestAnimationFrame(() => {
                  document
                    .querySelector<HTMLInputElement>('[aria-label="Find items to compare"]')
                    ?.focus();
                });
              }}
            />
          )}
        </QuoteProvider>
      )}
    </>
  );
}
