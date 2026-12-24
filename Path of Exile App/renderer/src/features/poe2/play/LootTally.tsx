import { useEffect, useRef, useState } from 'react';
import type { Item, Results, Status } from '@legacy/market/model.ts';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { Copy, History, Plus, RotateCcw, Star, CloseIcon } from '@/components/ui/icons';
import { fetchJson } from '@/adapters/api';
import { readSave, writeSave } from '@/adapters/storage';
import { Artwork } from '../Artwork';
import { openTool } from '../tools';
import { read, format, unitName } from '../market/shared';
import { exactCostMatch } from '../market/craft-cost-model';
import { MAX_FAVORITES, MAX_SESSIONS, tally, tallyReport, tallyValue, undoTally, validateCurrencyCatalog, validateLoot } from './loot-tally-model';
import type { CurrencyDrop, LootSave, LootSession } from './loot-tally-model';
import './loot-tally.css';

const KEY = 'poe-companion:play-loot-tally:v1';
const DEFAULTS = ['Exalted Orb', 'Divine Orb', 'Chaos Orb', 'Regal Orb', 'Orb of Alchemy',
  'Vaal Orb', 'Orb of Augmentation', 'Orb of Transmutation', 'Orb of Annulment',
  "Artificer's Orb", "Gemcutter's Prism", 'Mirror of Kalandra'];
const signed = (value: number | null) => value === null ? '—' : (value > 0 ? '+' : '') + format(value);
function newSession(name: string, league = ''): LootSession {
  const now = Date.now();
  return { id: crypto.randomUUID(), name, league, quote: '', started: now, updated: now, lines: [], undo: [] };
}
function initialSave() {
  const saved = readSave(KEY, validateLoot);
  if (saved.sessions.length) return saved;
  const session = newSession('Loot session');
  return { ...saved, sessions: [session], selectedId: session.id };
}

function useLootQuotes(currencies: Pick<CurrencyDrop, 'id' | 'name'>[], league: string, quote: string, enabled: boolean, refresh: number) {
  const identities = JSON.stringify(currencies.map(({ id, name }) => ({ id, name })).sort((a, b) => a.id.localeCompare(b.id)));
  const key = JSON.stringify([identities, league, quote, refresh]);
  const [snapshot, setSnapshot] = useState<{ key: string; items: Map<string, Item | null>; errors: number }>();
  useEffect(() => {
    if (!enabled || !league || !quote) return;
    const controller = new AbortController();
    const queue = JSON.parse(identities) as Pick<CurrencyDrop, 'id' | 'name'>[];
    const items = new Map<string, Item | null>();
    let errors = 0;
    async function worker() {
      while (queue.length && !controller.signal.aborted) {
        const currency = queue.shift()!;
        try {
          const results = await read<Results>('overview?' + new URLSearchParams({
            league, quote, q: currency.name, limit: '100',
          }), { signal: controller.signal });
          const match = exactCostMatch(currency.name, results, quote);
          items.set(currency.id, match.rate !== null && match.item ? match.item : null);
        } catch { if (!controller.signal.aborted) errors++; }
      }
    }
    void Promise.all(Array.from({ length: Math.min(queue.length, 4) }, worker)).then(() => {
      if (!controller.signal.aborted) setSnapshot({ key, items, errors });
    });
    return () => controller.abort();
  }, [key, enabled]);
  return enabled && snapshot?.key === key ? { ...snapshot, loading: false } :
    { items: new Map<string, Item | null>(), errors: 0, loading: enabled && !!currencies.length };
}

export function LootTally() {
  const [save, setSave] = useState(initialSave);
  const current = useRef(save);
  const [catalog, setCatalog] = useState<CurrencyDrop[]>([]);
  const [catalogError, setCatalogError] = useState('');
  const [status, setStatus] = useState<Status>();
  const [rateData, setRateData] = useState<{ league: string; items: Item[] }>();
  const [refresh, setRefresh] = useState(0);
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [storageNotice, setStorageNotice] = useState('');
  const session = save.sessions.find((entry) => entry.id === save.selectedId)!;
  const rates = rateData?.league === session.league ? rateData.items : [];
  const defaultIds = DEFAULTS.flatMap((currency) => catalog.find((entry) => entry.name === currency)?.id || []);
  const favoriteIds = save.favorites ?? defaultIds;
  const favorites = favoriteIds.flatMap((id) => catalog.find((entry) => entry.id === id) || []);
  const matching = query.trim() ? catalog.filter((entry) => (entry.name + ' ' + entry.category).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).slice(0, 12) : [];
  const quoteAvailable = !!session.league && !!session.quote && rates.some((item) => item.id === session.quote || item.primary === session.quote);
  const valuationCurrencies = [...new Map([...favorites, ...session.lines].map((entry) => [entry.id, entry])).values()];
  const prices = useLootQuotes(valuationCurrencies, session.league, session.quote, quoteAvailable, refresh);
  const summary = tallyValue(session, prices.items);
  const step = Number(quantity);
  const validStep = Number.isSafeInteger(step) && step >= 1 && step <= 100000;
  const units = [...new Set([...rates.map((item) => item.primary), ...rates
    .filter((item) => /^(Exalted|Divine|Chaos) Orb$/i.test(item.name)).map((item) => item.id),
    ...(session.quote ? [session.quote] : [])])].filter(Boolean);

  function persist(next: LootSave) {
    current.current = next;
    setSave(next);
    setStorageNotice(writeSave(KEY, next));
  }
  function update(id: string, change: (entry: LootSession) => LootSession) {
    const previous = current.current;
    persist({ ...previous, sessions: previous.sessions.map((entry) => entry.id === id ? change(entry) : entry) });
  }

  useEffect(() => {
    let live = true;
    void fetchJson<unknown>('/poe2/currency/catalog.json').then((data) => {
      if (live) setCatalog(validateCurrencyCatalog(data));
    }, () => { if (live) setCatalogError('Local currency catalog unavailable. Existing tallies remain editable.'); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void read<Status>('status', { signal: controller.signal }).then((data) => {
      if (controller.signal.aborted) return;
      setStatus(data);
      if (refresh === 0 && data.league) {
        const active = current.current.sessions.find((row) => row.id === current.current.selectedId);
        if (active && !active.league && !active.lines.length) update(active.id, (row) => ({ ...row, league: data.league }));
      }
    }).catch(() => { /* The clicker remains fully usable without the Market cache. */ });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!session.league) return;
    const controller = new AbortController();
    const id = session.id;
    const league = session.league;
    void read<Item[]>('rates?' + new URLSearchParams({ league }), { signal: controller.signal }).then((items) => {
      if (controller.signal.aborted) return;
      setRateData({ league, items });
      const active = current.current.sessions.find((row) => row.id === id);
      const quote = items.find((item) => item.name === 'Exalted Orb' && item.price !== null)?.id || items[0]?.primary;
      if (active && active.league === league && !active.quote && quote) update(id, (row) => ({ ...row, quote }));
    }).catch(() => { if (!controller.signal.aborted) setRateData({ league, items: [] }); });
    return () => controller.abort();
  }, [session.league, session.id, refresh]);

  function add(currency: Pick<CurrencyDrop, 'id' | 'name'>, delta: number) {
    if (!validStep) return;
    const active = current.current.sessions.find((entry) => entry.id === current.current.selectedId);
    if (!active) return;
    const next = tally(active, currency, delta);
    if (next === active) { setNotice('Currency quantity or session limit reached.'); return; }
    update(active.id, () => next);
    setNotice((delta > 0 ? '+' : '') + delta + ' ' + currency.name);
  }

  function undo() {
    const active = current.current.sessions.find((entry) => entry.id === current.current.selectedId);
    if (!active?.undo.length) return;
    update(active.id, undoTally);
    setNotice('Last tally action undone.');
  }

  function toggleFavorite(id: string) {
    const previous = current.current;
    const ids = previous.favorites ?? defaultIds;
    if (!ids.includes(id) && ids.length >= MAX_FAVORITES) { setNotice('Favorites limit reached.'); return; }
    persist({ ...previous, favorites: ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id] });
  }

  function create() {
    if (!name.trim() || current.current.sessions.length >= MAX_SESSIONS) return;
    const next = newSession(name.trim(), session.league || status?.league || '');
    persist({ ...current.current, sessions: [next, ...current.current.sessions], selectedId: next.id });
    setName('');
    setNotice('New loot session created.');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(tallyReport(session, prices.items));
      setNotice('Loot report copied.');
    } catch { setNotice('Clipboard unavailable. Select the report text below to copy it.'); }
  }
  const unit = unitName(session.quote);
  return (
    <section className="play-loot" aria-label="Loot tally">
      <header className="loot-heading">
        <div><h2>Loot tally</h2><p>Record drops and spending without leaving your local session.</p></div>
        <Button size="sm" variant="outline" onClick={() => openTool('mapping')}><History size={16} /> Mapping log</Button>
        <Button size="sm" variant="outline" onClick={copy}><Copy size={15} /> Copy report</Button>
      </header>
      <div className="loot-session-bar">
        <label>Session
          <SpringSelect value={session.id} onChange={(event) => persist({ ...current.current, selectedId: event.target.value })}>
            {save.sessions.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </SpringSelect>
        </label>
        <form onSubmit={(event) => { event.preventDefault(); create(); }}>
          <label>New session<input maxLength={120} value={name} placeholder="Name this run" onChange={(event) => setName(event.target.value)} /></label>
          <Button type="submit" size="sm" disabled={!name.trim() || save.sessions.length >= MAX_SESSIONS}><Plus size={15} /> Create</Button>
        </form>
        <label>League
          <SpringSelect value={session.league} disabled={!!session.league && session.lines.some((row) => row.gained || row.spent)}
            onChange={(event) => update(session.id, (entry) => ({ ...entry, league: event.target.value, quote: '' }))}>
            <option value="">Offline / unscoped</option>
            {session.league && !status?.leagues.some((entry) => entry.id === session.league) && <option value={session.league}>{session.league}</option>}
            {status?.leagues.map((entry) => <option key={entry.id} value={entry.id}>{entry.id}</option>)}
          </SpringSelect>
        </label>
        <label>Value currency
          <SpringSelect value={session.quote} disabled={!units.length}
            onChange={(event) => update(session.id, (entry) => ({ ...entry, quote: event.target.value }))}>
            {!session.quote && <option value="">No cached rates</option>}
            {units.map((item) => <option key={item} value={item}>{unitName(item)}</option>)}
          </SpringSelect>
        </label>
        <Button size="sm" variant="ghost" onClick={() => setRefresh((value) => value + 1)}><RotateCcw size={15} /> Read cache</Button>
      </div>
      <div className="loot-metrics">
        <div><span>Known loot value</span><strong>{format(summary.knownGained)}</strong><small>{unit}</small></div>
        <div><span>Known spend</span><strong>{format(summary.knownSpent)}</strong><small>{unit}</small></div>
        <div><span>Session net</span><strong className={summary.net === null ? '' : summary.net >= 0 ? 'loot-gain' : 'loot-loss'}>{signed(summary.net)}</strong>
          <small>{summary.net === null ? 'Partial known net ' + signed(summary.knownNet) : unit}</small></div>
        <div><span>Price coverage</span><strong>{summary.priced}/{summary.rows.length}</strong><small>{prices.loading ? 'Reading local observations…' : 'Tallied currencies priced'}</small></div>
      </div>
      <div className="loot-quickbar">
        <div><h3>Favorite drops</h3><small>Main tile adds loot. Minus records spend.</small></div>
        <div className="loot-step">
          <span>Click size</span>
          {[1, 5, 10, 20].map((value) => <Button key={value} size="xs" variant="outline" aria-pressed={step === value}
            onClick={() => setQuantity(String(value))}>{value}</Button>)}
          <input aria-label="Custom click quantity" inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
        </div>
        <Button size="sm" variant="outline" disabled={!session.undo.length} onClick={undo}>Undo last</Button>
      </div>
      <div className="loot-tiles">
        {favorites.map((currency) => {
          const line = session.lines.find((entry) => entry.id === currency.id);
          const item = prices.items.get(currency.id);
          return <article className="loot-tile" key={currency.id}>
            <button type="button" className="loot-tile-main" disabled={!validStep} aria-label={'Add ' + (validStep ? step : '') + ' ' + currency.name}
              onClick={() => add(currency, step)}>
              <Artwork src={currency.icon} name={currency.name} kind="item" className="loot-art" />
              <strong>{currency.name}</strong><span className="loot-tile-count">{signed(line ? line.gained - line.spent : 0)}</span>
              <small>{item?.price == null ? 'Unpriced' : format(item.price) + ' ' + unit}</small>
            </button>
            <div className="loot-tile-actions">
              <button type="button" disabled={!validStep} aria-label={'Subtract ' + currency.name} onClick={() => add(currency, -step)}>−{validStep ? step : ''}</button>
              <button type="button" aria-label={'Remove favorite ' + currency.name} title="Remove favorite" onClick={() => toggleFavorite(currency.id)}><CloseIcon size={13}/></button>
            </div>
          </article>;
        })}
        {!favorites.length && <p>{catalogError || 'Choose favorite drops from the currency catalog below.'}</p>}
      </div>
      <section className="loot-panel loot-catalog">
        <header><h3>Customize tiles</h3><small>{favoriteIds.length}/{MAX_FAVORITES} favorites</small></header>
        <input type="search" aria-label="Search currency catalog" placeholder="Find any local currency" value={query} onChange={(event) => setQuery(event.target.value)} />
        {matching.length > 0 && <div className="loot-catalog-results">{matching.map((currency) => <div key={currency.id}>
          <Artwork src={currency.icon} name={currency.name} kind="item" className="loot-small-art" />
          <span><strong>{currency.name}</strong><small>{currency.category}</small></span>
          <Button size="xs" variant="ghost" aria-pressed={favoriteIds.includes(currency.id)} onClick={() => toggleFavorite(currency.id)}><Star size={15} />{favoriteIds.includes(currency.id) ? 'Pinned' : 'Pin'}</Button>
          <Button size="xs" disabled={!validStep} onClick={() => add(currency, step)}>+{validStep ? step : ''}</Button>
        </div>)}</div>}
        {query.trim() && !matching.length && <p>No matching currency.</p>}
      </section>
      {(notice || storageNotice || prices.errors > 0) && <p className="loot-status" role="status">{notice} {storageNotice} {prices.errors > 0 && 'Some cached price reads failed.'}</p>}
      <section className="loot-panel">
        <header><h3>{session.name} ledger</h3><small>Started {new Date(session.started).toLocaleString()}</small></header>
        {summary.rows.length ? <div className="loot-table-scroll">
          <table className="loot-table"><thead><tr><th>Currency</th><th>Dropped</th><th>Spent</th><th>Net qty</th><th>Cached unit price</th><th>Net value</th><th>Adjust</th></tr></thead>
            <tbody>{summary.rows.map((row) => <tr key={row.line.id}>
              <td>{row.line.name}</td><td>{format(row.line.gained)}</td><td>{format(row.line.spent)}</td>
              <td>{signed(row.net)}</td><td>{format(row.price)}{row.price !== null && row.item && <small>{new Date(row.item.time).toLocaleString()}{Date.now() - row.item.time > 7_200_000 && ' · Stale'}</small>}</td>
              <td className={row.value === null ? '' : row.value >= 0 ? 'loot-gain' : 'loot-loss'}>{row.value === null ? 'Unpriced' : signed(row.value)}</td>
              <td><div className="loot-row-actions"><Button size="xs" variant="outline" disabled={!validStep} onClick={() => add(row.line, -step)}>−</Button>
                <Button size="xs" variant="outline" disabled={!validStep} onClick={() => add(row.line, step)}>+</Button></div></td>
            </tr>)}</tbody></table>
        </div> : <p>Click a favorite drop to begin this session.</p>}
        <details className="loot-report"><summary>View copyable report</summary><textarea readOnly rows={5} value={tallyReport(session, prices.items)} aria-label="Loot session report" /></details>
      </section>
      <p className="loot-footnote">Valuation uses actual cached Market estimates in this session’s league and currency. Missing prices stay explicit. Tallying and undo work offline.</p>
    </section>
  );
}
