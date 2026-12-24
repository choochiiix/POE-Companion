import { useEffect, useRef, useState } from 'react';
import type { Item, Results, Status } from '@legacy/market/model.ts';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { Coins, RotateCcw, SearchIcon } from '@/components/ui/icons';
import { fetchJson } from '@/adapters/api';
import type { Sources } from '../canvas/types';
import { format, read, unitName } from '../market/shared';
import { createNoteBasket, openNoteBasket } from '../market/notes-basket';
import type { NoteBasketEntry } from '../market/notes-basket-model';
import type { Note } from './types';
import { priceKey, priceLinks, priceSubtotal, resolvePriceIdentity, resolvePriceMatch, validQuantity } from './price-check-model';
import type { CurrencyIdentity, PriceMatch } from './price-check-model';
import './price-check.css';

type Props = { note: Note; data: Sources };

function currencyRows(value: unknown): CurrencyIdentity[] {
  if (!value || typeof value !== 'object' || !Array.isArray((value as { currencies?: unknown }).currencies)) return [];
  return (value as { currencies: CurrencyIdentity[] }).currencies.filter((row) =>
    row && typeof row.id === 'string' && typeof row.name === 'string' && typeof row.category === 'string');
}

function openMarketSearch() {
  location.hash = 'market';
  const focus = (attempt: number) => {
    const node = document.querySelector<HTMLInputElement>('.poe2-page:not([hidden]) input[aria-label="Search market"]');
    if (node) node.focus();
    else if (attempt < 20) window.setTimeout(() => focus(attempt + 1), 100);
  };
  requestAnimationFrame(() => focus(0));
}

export function PriceCheck({ note, data }: Props) {
  const links = priceLinks(note.links);
  const [selected, setSelected] = useState<string[]>([]);
  const [quantities, setQuantities] = useState(new Map<string, string>());
  const [status, setStatus] = useState<Status>();
  const [league, setLeague] = useState('');
  const [quote, setQuote] = useState('');
  const [rates, setRates] = useState<Item[]>([]);
  const [currencies, setCurrencies] = useState<CurrencyIdentity[]>([]);
  const [matches, setMatches] = useState(new Map<string, PriceMatch>());
  const [message, setMessage] = useState('');
  const [basketName, setBasketName] = useState('');
  const [basketError, setBasketError] = useState('');
  const [created, setCreated] = useState<ReturnType<typeof createNoteBasket>>();
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController | undefined>(undefined);
  const chosen = links.filter((link) => selected.includes(priceKey(link)));
  const units = [...new Set([...rates.map((item) => item.primary),
    ...rates.filter((item) => /^(Exalted|Divine|Chaos) Orb$/i.test(item.name)).map((item) => item.id),
    ...(quote ? [quote] : [])])].filter(Boolean);
  const summaries = priceSubtotal(chosen.map((link) => ({
    quote, match: matches.get(priceKey(link)), quantity: validQuantity(quantities.get(priceKey(link)) ?? '1'),
  })));
  const eligible = chosen.flatMap((link): NoteBasketEntry[] => {
    const identity = resolvePriceIdentity(link, data.catalog?.uniques || [], currencies);
    const item = matches.get(priceKey(link))?.item;
    const quantity = validQuantity(quantities.get(priceKey(link)) ?? '1');
    if (!identity || identity.ambiguous || !item || item.primary !== quote || quantity === null ||
      (link.kind !== 'unique' && link.kind !== 'currency')) return [];
    return [{ item, canonicalName: identity.name, quantity, source: { noteId: note.id, kind: link.kind, sourceId: link.sourceId } }];
  });
  const duplicates = new Set(eligible.map((entry) => JSON.stringify([entry.item.type, entry.item.id]))).size !== eligible.length;
  const canCreate = !!league && !!quote && !!basketName.trim() && chosen.length > 0 && eligible.length === chosen.length && !duplicates;

  useEffect(() => {
    request.current?.abort();
    setLoading(false); setSelected([]); setQuantities(new Map()); setMatches(new Map()); setMessage('');
    setBasketName(note.title.slice(0, 100).replace(/[\uD800-\uDBFF]$/, '') + ' · Shopping');
    setBasketError(''); setCreated(undefined);
    return () => request.current?.abort();
  }, [note.id]);

  function createBasket() {
    if (!canCreate || loading) return;
    try {
      setBasketError('');
      const next = createNoteBasket(league, quote, basketName, eligible);
      setCreated(next);
    } catch (failure) {
      setBasketError(failure instanceof Error ? failure.message : 'Could not create the shopping basket.');
    }
  }

  function invalidate() {
    request.current?.abort();
    setMatches(new Map()); setLoading(false); setMessage('');
  }

  async function checkPrices() {
    if (!chosen.length || loading) return;
    const controller = new AbortController();
    request.current?.abort();
    request.current = controller;
    setLoading(true);
    setMessage('Reading local Market cache…');
    setMatches(new Map());
    try {
      const currentStatus = await read<Status>('status', { signal: controller.signal });
      if (controller.signal.aborted) return;
      setStatus(currentStatus);
      const selectedLeague = league || currentStatus.league;
      if (!selectedLeague || !currentStatus.leagues.some((entry) => entry.id === selectedLeague)) {
        setMessage('No matching cached league.'); return;
      }
      const currentRates = await read<Item[]>('rates?' + new URLSearchParams({ league: selectedLeague }), { signal: controller.signal });
      if (controller.signal.aborted) return;
      setRates(currentRates);
      setLeague(selectedLeague);
      const selectedQuote = currentRates.some((item) => item.id === quote || item.primary === quote) ? quote :
        currentRates.find((item) => item.name === 'Exalted Orb' && item.price != null)?.id || currentRates[0]?.primary || '';
      setQuote(selectedQuote);
      const sourceCurrencies = chosen.some((link) => link.kind === 'currency')
        ? currencyRows(await fetchJson<unknown>('/poe2/currency/catalog.json').catch(() => null)) : currencies;
      if (controller.signal.aborted) return;
      setCurrencies(sourceCurrencies);
      if (!selectedQuote) { setMessage('No comparable cached currency rates.'); return; }
      const exchangeTypes = new Set(currentStatus.categories.filter((entry) => entry.feed === 'exchange').map((entry) => entry.type));
      const queue = [...chosen];
      const result = new Map<string, PriceMatch>();
      async function worker() {
        while (queue.length && !controller.signal.aborted) {
          const link = queue.shift()!;
          const identity = resolvePriceIdentity(link, data.catalog?.uniques || [], sourceCurrencies);
          if (!identity || identity.ambiguous) {
            result.set(priceKey(link), { reason: identity ? 'Local identity is ambiguous' : 'Local source identity unavailable' });
            continue;
          }
          try {
            const rows = await read<Results>('overview?' + new URLSearchParams({
              league: selectedLeague, quote: selectedQuote, q: identity.name, limit: '100',
            }), { signal: controller.signal });
            result.set(priceKey(link), resolvePriceMatch(identity, rows, selectedQuote, exchangeTypes));
          } catch { if (!controller.signal.aborted) result.set(priceKey(link), { reason: 'Cache request unavailable' }); }
        }
      }
      await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker));
      if (!controller.signal.aborted) {
        setMatches(result);
        setMessage('Cached estimates checked. Unknown identities remain unpriced.');
      }
    } catch {
      if (!controller.signal.aborted) setMessage('Local Market cache unavailable.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  if (!links.length) return null;
  return (
    <details className="notes-price-check">
      <summary><Coins size={15} aria-hidden="true"/> Price check <small>{links.length} refs</small></summary>
      <div className="notes-price-body">
        <p>Select linked items and quantities to check their cached Market estimates.</p>
        <div className="notes-price-controls">
          <label>League
            <SpringSelect value={league} disabled={loading || !status?.leagues.length} onChange={(event) => {
              invalidate(); setLeague(event.target.value); setQuote(''); setRates([]);
            }}>
              {!league && <option value="">Check cache first</option>}
              {status?.leagues.map((entry) => <option key={entry.id} value={entry.id}>{entry.id}</option>)}
            </SpringSelect>
          </label>
          <label>Currency
            <SpringSelect value={quote} disabled={loading || !units.length} onChange={(event) => { invalidate(); setQuote(event.target.value); }}>
              {!quote && <option value="">No rates</option>}
              {units.map((unit) => <option key={unit} value={unit}>{unitName(unit)}</option>)}
            </SpringSelect>
          </label>
        </div>
        <div className="notes-price-rows">
          {links.map((link) => {
            const key = priceKey(link);
            const identity = resolvePriceIdentity(link, data.catalog?.uniques || [], currencies);
            const checked = selected.includes(key);
            const quantity = validQuantity(quantities.get(key) ?? '1');
            const match = matches.get(key);
            return <article key={key} className="notes-price-row">
              <label className="notes-price-select">
                <input type="checkbox" checked={checked} disabled={loading} onChange={(event) => setSelected((previous) =>
                  event.target.checked ? [...previous, key] : previous.filter((id) => id !== key))} />
                <span><strong>{identity?.name || link.title}</strong><small>{link.kind === 'unique' ? identity?.baseType || 'Unique' : 'Currency'}</small></span>
              </label>
              {checked && <div className="notes-price-detail">
                <label>Qty<input inputMode="numeric" value={quantities.get(key) ?? '1'} aria-label={'Quantity of ' + link.title}
                  onChange={(event) => setQuantities((previous) => new Map(previous).set(key, event.target.value))} /></label>
                <div><strong>{match?.item && quantity !== null ? format(match.item.price) + ' ' + unitName(match.item.primary) + ' each' : '—'}</strong>
                  <small>{match?.item ? new Date(match.item.time).toLocaleString() + (Date.now() - match.item.time > 7_200_000 ? ' · Stale' : '') :
                    match?.reason || 'Check cache'}</small>
                  {match?.item && link.kind === 'unique' && match.item.corrupted === undefined && <small>Generic quote · corruption unreported</small>}
                  {quantity === null && <small>Enter a positive whole quantity.</small>}
                </div>
                {identity && !identity.ambiguous && <Button type="button" size="icon-xs" variant="ghost" aria-label={'Open Market search for ' + identity.name}
                  title={'Search Market for ' + identity.name} onClick={openMarketSearch}><SearchIcon size={14} /></Button>}
              </div>}
            </article>;
          })}
        </div>
        <Button size="sm" variant="outline" disabled={!chosen.length || loading} onClick={checkPrices}>
          <RotateCcw size={15}/> {loading ? 'Checking…' : 'Check ' + chosen.length + ' cached refs'}
        </Button>
        {summaries.map((row) => <div className="notes-price-total" key={row.quote}>
          <span>{row.priced === row.selected ? 'Estimated subtotal' : 'Known subtotal'}</span>
          <strong>{row.quote ? format(row.total) + ' ' + unitName(row.quote) : '—'}</strong>
          <small>{row.priced}/{row.selected} references priced</small>
        </div>)}
        {!!chosen.length && <section className="notes-price-basket">
          <h4>New shopping basket</h4>
          <label>Basket name<input maxLength={120} value={basketName} onChange={(event) => {
            setBasketName(event.target.value); setBasketError('');
          }}/></label>
          <small>{eligible.length}/{chosen.length} selected refs have exact scoped prices.{duplicates && ' Duplicate Market identities must be selected only once.'}</small>
          <small>{league ? league + ' · ' + unitName(quote) : 'Choose a cached league and currency.'} · Creates a separate basket.</small>
          <Button size="sm" disabled={!canCreate || loading} onClick={createBasket}>Create fresh basket</Button>
          {basketError && <p role="alert" className="notes-price-basket-error">{basketError}</p>}
          {created && <div className="notes-price-created">
            <strong>{created.name} created</strong><small>{created.league}{created.warning && ' · ' + created.warning}</small>
            <Button size="sm" variant="outline" onClick={() => openNoteBasket(created)}>Open shopping basket</Button>
          </div>}
        </section>}
        {message && <p role="status">{message}</p>}
        <small className="notes-price-footnote">Exact name, source type and unique variant only. Cached prices are indicative and may be stale.</small>
      </div>
    </details>
  );
}
