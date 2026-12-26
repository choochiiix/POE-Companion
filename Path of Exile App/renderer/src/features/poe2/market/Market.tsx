import { useEffect, useRef, useState } from 'react';
import type { Item, Status } from '@legacy/market/model.ts';
import type { Props } from '../platform';
import { Button } from '@/components/ui/button';
import { RotateCcw, SearchIcon } from '@/components/ui/icons';
import { SpringSelect } from '@/components/ui/spring-select';
import { read, Revision, useMarket } from './shared';
import { Explorer } from './Explorer';
import { Overview } from './Overview';
import { Converter } from './Converter';
import { Detail } from './Detail';
import { Portfolio } from './Portfolio';
import { TradeJournal } from './TradeJournal';
import { useTool } from '../tools';
import { MappingLog } from './MappingLog';
import { Compare } from './Compare';
import { Shopping } from './Shopping';
import { dismissNoteBasketHandoff, useNoteBasketHandoff } from './notes-basket';
import { Cockpit } from './Cockpit';
import { LiveTrade } from './LiveTrade';
import { compareKey, COMPARE_LIMIT, pinFromItem, validatePins } from './compare-model';
import type { ComparePin } from './compare-model';
import { readSave, writeSave } from '@/adapters/storage';
import './market.css';
import './terminal.css';

const stamp = (time?: number) => (time ? new Date(time).toLocaleString() : 'No observations');
type Control = (action: string, league?: string, type?: string) => void;

export default function Market({ active }: Props) {
  const [status, set] = useState<Status>();
  const [error, fail] = useState('');
  const request = useRef(0);
  const pending = useRef(false);
  async function update(action = '', league = '', type = '') {
    if (!action && pending.current) return;
    const seq = ++request.current;
    pending.current = true;
    try {
      const next = action
        ? await read<Status>('sync?' + new URLSearchParams({ action, league, type }), {
            method: 'POST',
            headers: { 'X-Market-Control': '1' },
          })
        : await read<Status>('status', {});
      if (seq === request.current) {
        set(next);
        fail('');
      }
    } catch (e) {
      if (seq === request.current) fail((e as Error).message);
    } finally {
      if (seq === request.current) pending.current = false;
    }
  }
  useEffect(() => {
    if (!active) return;
    void update();
    const timer = window.setInterval(() => void update(), status?.online ? 2500 : 15000);
    return () => clearInterval(timer);
  }, [active, status?.online]);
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
  const [setup, showSetup] = useState(false);
  const [selection, choose] = useState('');
  const primary = currencies[0]?.primary;
  const units = currencies.filter(
    (i) => i.id === primary || (/^(Exalted|Divine) Orb$/i.test(i.name) && i.price),
  );
  const quote =
    units.find((i) => i.id === selection)?.id ||
    units.find((i) => i.name === 'Exalted Orb')?.id ||
    primary ||
    '';
  const [tab, show] = useState('Overview');
  const needsLeague = !league && tab !== 'Mapping log' && tab !== 'Live trade';
  const navigation = league
    ? [
        { label: 'Browse', tabs: ['Overview', 'Explorer', 'Compare', 'Converter', 'Live trade'] },
        { label: 'Plan & track', tabs: ['Portfolio', 'Shopping', 'Mapping log'] },
      ]
    : [{ label: 'Market tools', tabs: ['Overview', 'Mapping log', 'Live trade'] }];

  function toggleUpdates() {
    showSetup(true);
    control(s.online ? 'offline' : 'online');
  }
  const [visited, setVisited] = useState<string[]>(['Overview']);
  const [portfolioItem, setPortfolioItem] = useState<Item>();
  const [shoppingItem, setShoppingItem] = useState<Item>();
  const [tradeItem, setTradeItem] = useState<Item>();
  const [shoppingRequestId, setShoppingRequestId] = useState<string>();
  const [shoppingRevision, setShoppingRevision] = useState(0);
  const noteBasket = useNoteBasketHandoff();
  const compareStorageKey = 'poe-companion:market-compare:v1:' + encodeURIComponent(league);
  const [comparePins, setComparePins] = useState(() => readSave(compareStorageKey, validatePins));
  const [compareNotice, setCompareNotice] = useState('');
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const [direction, filter] = useState('');
  const [selected, select] = useState<Item>();
  useTool('portfolio', () => {
    select(undefined);
    show('Portfolio');
  });
  useTool('marketCompare', () => {
    select(undefined);
    show('Compare');
  });
  useTool('mapping', () => {
    select(undefined);
    show('Mapping log');
  });
  useEffect(() => {
    if (!noteBasket || location.hash !== '#market' || noteBasket.league !== league) return;
    dismissNoteBasketHandoff(noteBasket);
    setShoppingItem(undefined);
    setShoppingRequestId(noteBasket.basketId);
    setShoppingRevision((value) => value + 1);
    select(undefined);
    show('Shopping');
  }, [noteBasket, league]);
  const previous = useRef<{ element: HTMLElement; scroll: number; windowTop: number } | undefined>(
    undefined,
  );
  const latest = useMarket<Item>(selected ? 'item' : '', {
    league,
    quote,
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
    ? (stale && marketState !== 'stale' ? 'Stale · ' : 'Updated ') + stamp(last)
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
  function shop(item: Item) {
    setShoppingItem(item);
    show('Shopping');
    select(undefined);
  }
  function journal(item?: Item) {
    setTradeItem(item);
    navigate('Journal');
  }
  function navigate(next: string) {
    setVisited((previous) => (previous.includes(next) ? previous : [...previous, next]));
    show(next);
    select(undefined);
    filter('');
  }
  function explore(value: string) {
    setVisited((previous) =>
      previous.includes('Explorer') ? previous : [...previous, 'Explorer'],
    );
    filter(value);
    show('Explorer');
    select(undefined);
  }
  const props = {
    league,
    quote,
    categories,
    search,
    setSearch,
    open,
    explore,
    direction,
    onCategory: (type: string) => {
      if (type && s.online) control('prioritize', league, type);
    },
  };
  return (
    <>
      <header className="market-tools" data-cached={Boolean(league)}>
        <h1>Market</h1>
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
            <span>Quote currency</span>
            <SpringSelect
              aria-label="Denomination"
              value={quote}
              disabled={!quote}
              onChange={(e) => choose(e.target.value)}
            >
              {!units.some((i) => i.id === primary) && (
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
        <span
          className="market-fresh"
          data-state={marketState}
          data-stale={stale}
          aria-label={'Market ' + marketStateLabel.toLowerCase() + ', ' + priceStatus}
        >
          <i aria-hidden="true" />
          <strong>{marketStateLabel}</strong>
          <span>{priceStatus}</span>
        </span>
        {(!needsLeague || s.online) && (
          <Button
            size="sm"
            variant="outline"
            title={s.online ? 'Stop market updates and work offline' : 'Start market updates'}
            onClick={toggleUpdates}
          >
            {s.online ? 'Go offline' : 'Go online'}
          </Button>
        )}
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
        {navigation.map((group) => (
          <nav className="market-nav-group" key={group.label} aria-label={group.label}>
            {league && <small>{group.label}</small>}
            {group.tabs.map((t) => (
              <Button
                key={t}
                variant="ghost"
                size="sm"
                aria-pressed={
                  ((needsLeague && t === 'Overview') ||
                    tab === t ||
                    (t === 'Portfolio' && tab === 'Journal')) &&
                  !selected
                }
                onClick={() => navigate(t)}
              >
                {t}
              </Button>
            ))}
          </nav>
        ))}
        {league && (
          <label className="market-search-field">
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
                explore('search');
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
          </label>
        )}
      </div>
      <details className="market-sources">
        <summary>
          Sources · {s.online ? (s.paused ? 'Paused' : 'Online') : 'Offline'} · {loaded.length}/
          {categories.length} categories · poe.ninja &amp; GGG
        </summary>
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
          {s.online && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => control(s.paused ? 'resume' : 'pause')}
            >
              {s.paused ? 'Resume sync' : 'Pause sync'}
            </Button>
          )}
        </p>
        <div>
          {categories.map((c) => (
            <p key={c.type}>
              {c.label} ·{' '}
              {feeds[c.type]?.error ||
                (feeds[c.type]?.empty ? 'Empty' : stamp(feeds[c.type]?.data))}{' '}
              {feeds[c.type]?.checked && <small>· Checked {stamp(feeds[c.type].checked)}</small>}
            </p>
          ))}
        </div>
      </details>
      {tab !== 'Live trade' &&
        (error || (s.message && s.message !== 'Offline' && (setup || s.online || !league))) && (
          <p className="market-info" role="status">
            {error || s.message}
          </p>
        )}
      {league && tab === 'Overview' && (
        <div hidden={!!selected}>
          <Cockpit status={s} quote={quote} pins={comparePins} open={open} navigate={navigate} />
        </div>
      )}
      {noteBasket && noteBasket.league !== league && (
        <p className="market-info" role="status">
          Shopping basket “{noteBasket.name}” is saved in {noteBasket.league}. Choose that league to
          open it.{' '}
          <Button variant="ghost" size="xs" onClick={() => dismissNoteBasketHandoff(noteBasket)}>
            Dismiss
          </Button>
        </p>
      )}
      {tab === 'Mapping log' && !selected && <MappingLog league={league} quote={quote} />}
      {tab === 'Live trade' && !selected && <LiveTrade league={league} />}
      {tab === 'Live trade' ? null : !league ? (
        needsLeague && (
          <>
            <section className="market-start">
              <div>
                <h2>
                  {s.online
                    ? s.paused
                      ? 'Market updates paused'
                      : 'Discovering leagues…'
                    : tab === 'Overview'
                      ? 'Get league prices'
                      : tab + ' needs a league'}
                </h2>
                <p>
                  Going online fetches leagues and hourly price estimates. Cached prices and charts
                  work offline.
                </p>
                {!s.online && <Button onClick={toggleUpdates}>Go online</Button>}
                {s.online && s.paused && (
                  <Button onClick={() => control('resume')}>Resume sync</Button>
                )}
              </div>
              <div className="market-start-art" aria-hidden="true">
                {['chaos', 'divine', 'exalted'].map((orb) => (
                  <img key={orb} src={'/poe2/crafting/currency/' + orb + '.webp'} alt="" />
                ))}
              </div>
            </section>
            <p className="market-start-note">
              Mapping log works offline. Live trade sends your search filters to the official site.
            </p>
          </>
        )
      ) : (
        <>
          <div hidden={!!selected || tab !== 'Overview'}>
            <Overview {...props} />
          </div>
          {visited.includes('Explorer') && (
            <div hidden={!!selected || tab !== 'Explorer'}>
              <Explorer {...props} active={tab === 'Explorer'} online={s.online} onShop={shop} />
            </div>
          )}
          <div hidden={!!selected || tab !== 'Converter'}>
            {currencies.length ? (
              <Converter currencies={currencies} quote={quote} />
            ) : (
              <p>Waiting for Currency rates.</p>
            )}
          </div>
          {tab === 'Shopping' && !selected && (
            <Shopping
              key={shoppingRevision}
              league={league}
              quote={quote}
              fromDetail={shoppingItem}
              requestedBasketId={shoppingRequestId}
              onConsumeBasket={() => setShoppingRequestId(undefined)}
              onConsumeDetail={() => setShoppingItem(undefined)}
            />
          )}
          {tab === 'Compare' && !selected && (
            <Compare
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
          {tab === 'Journal' && !selected && (
            <TradeJournal
              key={league}
              league={league}
              quote={quote}
              fromDetail={tradeItem}
              onConsumeDetail={() => setTradeItem(undefined)}
              onBack={() => navigate('Portfolio')}
            />
          )}
          {tab === 'Portfolio' && (
            <div hidden={!!selected}>
              <Portfolio
                league={league}
                quote={quote}
                fromDetail={portfolioItem}
                onConsumeDetail={() => setPortfolioItem(undefined)}
                open={open}
                onShop={shop}
                onJournal={journal}
              />
            </div>
          )}
          {selected && (
            <Detail
              item={latest.data || selected}
              league={league}
              onBack={back}
              onShop={shop}
              onTrade={journal}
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
              onTrack={(item) => {
                setPortfolioItem(item);
                show('Portfolio');
                select(undefined);
              }}
            />
          )}
        </>
      )}
    </>
  );
}
