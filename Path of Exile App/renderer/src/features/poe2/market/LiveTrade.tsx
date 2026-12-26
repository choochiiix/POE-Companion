import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { poe2SnapshotVersion } from '../platform';
import type { TradeContextResult } from './trade-bridge';
import './live-trade.css';

type TradeMod = { id: string; text: string; min: number };
type ParsedItem = {
  base: string;
  name: string;
  rarity: string;
  mods: TradeMod[];
  unknown: string[];
};
type Offer = {
  id: string;
  amount: number | null;
  currency: string;
  indexed: string;
  name: string;
  base: string;
  mods: string[];
};
type SearchResult = { id: string; total: number; url: string; offers: Offer[] };
type SelectedMod = TradeMod & { selected: boolean; minimum: string };
type TradeSettings = { enabled: boolean; hotkey: string; league: string; error?: string };

async function tradeRequest<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/market/trade/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Market-Control': '1' },
    body: JSON.stringify(body),
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Trade request failed (' + response.status + ').');
  return data as T;
}

function officialTradeUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'www.pathofexile.com' &&
      url.pathname.startsWith('/trade2/') ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function normalizeHotkey(value: string): string | undefined {
  const parts = value.split('+').map((part) => part.trim().toLowerCase());
  const key = parts.pop();
  if (!key || !/^[a-z0-9]$/.test(key) || !parts.length ||
      parts.some((part) => !['ctrl', 'alt', 'shift'].includes(part)) ||
    new Set(parts).size !== parts.length || (parts.length === 1 && parts[0] === 'ctrl' && key === 'c')) return undefined;
  return [...['ctrl', 'alt', 'shift'].filter((part) => parts.includes(part))
    .map((part) => part[0].toUpperCase() + part.slice(1)), key.toUpperCase()].join('+');
}

function OverlayControl({ league }: { league: string }) {
  const [settings, setSettings] = useState<TradeSettings>();
  const saved = useRef<TradeSettings | undefined>(undefined);
  const [leagues, setLeagues] = useState<string[]>([]);
  const [loadingLeagues, setLoadingLeagues] = useState(false);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    window.companionTrade?.getSettings().then((value) => {
      if (active) {
        saved.current = value;
        setSettings({ ...value, league: value.league || league });
        if (value.error) setMessage(value.error);
      }
    }).catch(() => { if (active) setMessage('Unable to load overlay settings.'); });
    const unsubscribe = window.companionTrade?.onSettingsChanged?.((value) => {
      if (!active) return;
      saved.current = value;
      setSettings(value);
      setMessage(value.error || '');
    });
    return () => { active = false; unsubscribe?.(); };
  }, [league]);
  async function save(enabled: boolean) {
    if (!settings || saving) return;
    const hotkey = enabled ? normalizeHotkey(settings.hotkey) : (saved.current?.hotkey || 'Ctrl+D');
    if (!hotkey) {
      setMessage('Enter Ctrl, Alt or Shift plus one letter or digit, for example Ctrl+D. Ctrl+C is reserved for copying.');
      return;
    }
    if (enabled && !settings.league.trim()) {
      setMessage('Enter a league before enabling the overlay.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const next = await window.companionTrade!.configure({
        enabled, hotkey, league: enabled ? settings.league.trim() : (saved.current?.league || settings.league.trim()),
      });
      saved.current = next;
      setSettings(next);
      setMessage(next.error || (next.enabled === enabled
        ? (enabled ? 'Overlay enabled.' : 'Overlay disabled.')
        : 'Unable to enable the shortcut. It may already be in use.'));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Unable to save overlay settings.');
    } finally {
      setSaving(false);
    }
  }
  async function loadLeagues() {
    setLoadingLeagues(true);
    setMessage('');
    try {
      const data = await tradeRequest<{ leagues: string[] }>('leagues', {});
      setLeagues(data.leagues);
      if (data.leagues.length) setSettings((current) => current && !data.leagues.includes(current.league)
        ? { ...current, league: data.leagues[0] } : current);
      if (!data.leagues.length) setMessage('No leagues were returned by the official trade site.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Unable to load leagues.');
    } finally {
      setLoadingLeagues(false);
    }
  }
  return <section className="live-trade-panel live-trade-settings" aria-label="Desktop overlay settings">
    <h3>Desktop trade overlay</h3>
    <p>Hover over an English equipment item in the foreground PoE2 window and press your shortcut.</p>
    {settings && <>
      <div className="live-trade-fields">
        <label>Shortcut
          <input value={settings.hotkey} maxLength={40} disabled={saving}
            onChange={(event) => { setSettings({ ...settings, hotkey: event.target.value }); setMessage(''); }} />
        </label>
        <label>Overlay league
          {leagues.length ? <select value={settings.league} disabled={saving}
            onChange={(event) => { setSettings({ ...settings, league: event.target.value }); setMessage(''); }}>
            {leagues.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
          </select> : <input value={settings.league} maxLength={100} disabled={saving} placeholder="Enter league name"
            onChange={(event) => { setSettings({ ...settings, league: event.target.value }); setMessage(''); }} />}
        </label>
      </div>
      <Button variant="outline" size="sm" disabled={loadingLeagues} onClick={() => void loadLeagues()}>
        {loadingLeagues ? 'Loading leagues…' : 'Load overlay leagues'}
      </Button>
      <p className="live-trade-note">Use Ctrl, Alt or Shift with a letter or digit. Each manual press copies the hovered item once and replaces the clipboard. Searching offers is a separate action.</p>
      <div className="live-trade-actions">
        <Button disabled={saving} onClick={() => void save(true)}>{settings.enabled ? 'Save settings' : 'Enable overlay'}</Button>
        {settings.enabled && <Button variant="outline" disabled={saving} onClick={() => void save(false)}>Disable overlay</Button>}
      </div>
    </>}
    {message && <p role="status">{message}</p>}
  </section>;
}

function Offers({ result }: { result: SearchResult }) {
  const url = officialTradeUrl(result.url);
  return <section className="live-trade-panel" aria-label="Live search results">
    <header className="live-trade-results-heading">
      <h3>Live offers</h3>
      <span role="status">{result.total.toLocaleString()}{result.total === 10000 ? '+' : ''} matching listings</span>
      {url && <a href={url} target="_blank" rel="noreferrer">Open on official trade site ↗</a>}
    </header>
    {!result.offers.length && <p>No offers returned for these criteria.</p>}
    <div className="live-trade-offers">
      {result.offers.map((offer) => <article key={offer.id}>
        <header><strong>{offer.name || offer.base}</strong>
          <span>{offer.amount == null ? 'Price unavailable' : offer.amount + ' ' + offer.currency}</span>
        </header>
        {offer.name && offer.base && <p>{offer.base}</p>}
        {offer.indexed && <p>Indexed {Number.isNaN(Date.parse(offer.indexed)) ? offer.indexed : new Date(offer.indexed).toLocaleString()}</p>}
        {!!offer.mods.length && <details>
          <summary>Item modifiers ({offer.mods.length})</summary>
          <ul>{offer.mods.map((mod, index) => <li key={index}>{mod}</li>)}</ul>
        </details>}
      </article>)}
    </div>
  </section>;
}

export function LiveTrade({ league: initialLeague, capture, captureError }: {
  league: string;
  capture?: string;
  captureError?: string;
}) {
  const overlay = capture !== undefined;
  const [league, setLeague] = useState(initialLeague);
  const [paste, setPaste] = useState(capture ?? '');
  const [base, setBase] = useState('');
  const [name, setName] = useState('');
  const [rarity, setRarity] = useState('rare');
  const [mods, setMods] = useState<SelectedMod[]>([]);
  const [unknown, setUnknown] = useState<string[]>([]);
  const [busy, setBusy] = useState<'parse' | 'search' | 'leagues' | null>(null);
  const [leagues, setLeagues] = useState<string[]>([]);
  const [error, setError] = useState(captureError || '');
  const [result, setResult] = useState<SearchResult>();
  const [parsed, setParsed] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [context, setContext] = useState<TradeContextResult>();
  const [manualAmount, setManualAmount] = useState('');
  const [manualCurrency, setManualCurrency] = useState('Exalted Orb');

  useEffect(() => {
    if (!overlay || !window.companionTrade) return;
    let active = true;
    void window.companionTrade.getActiveContext().then((value) => { if (active) setContext(value); })
      .catch(() => { if (active) setContext({ available: false }); });
    return () => { active = false; };
  }, [overlay, capture]);

  function changed() {
    setResult(undefined);
    setError('');
  }
  function applyItem(item: ParsedItem) {
    setBase(item.base || '');
    setName(item.name || '');
    setRarity(item.rarity || 'rare');
    setMods(item.mods.map((mod) => ({ ...mod, selected: true, minimum: String(mod.min) })));
    setUnknown(item.unknown);
    setParsed(true);
  }
  useEffect(() => {
    if (captureError) setError(captureError);
  }, [captureError]);

  async function loadLeagues() {
    if (busy) return;
    setBusy('leagues');
    setError('');
    try {
      const data = await tradeRequest<{ leagues: string[] }>('leagues', {});
      setLeagues(data.leagues);
      if (data.leagues.length && !data.leagues.includes(league)) {
        setLeague(data.leagues[0]);
        changed();
      }
      if (!data.leagues.length) setError('No leagues were returned by the official trade site.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load leagues.');
    } finally {
      setBusy(null);
    }
  }
  async function parse() {
    if (!paste.trim() || busy) return;
    setBusy('parse');
    changed();
    try {
      applyItem(await tradeRequest<ParsedItem>('parse', { text: paste }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to parse item.');
    } finally {
      setBusy(null);
    }
  }
  function updateMod(index: number, patch: Partial<SelectedMod>) {
    changed();
    setMods((current) => current.map((mod, i) => i === index ? { ...mod, ...patch } : mod));
  }
  async function search() {
    if (busy || !league.trim() || !base.trim()) return;
    const selected = mods.filter((mod) => mod.selected);
    if (selected.some((mod) => !mod.minimum.trim() || !Number.isFinite(Number(mod.minimum)))) {
      setError('Enter a valid minimum for each selected modifier.');
      return;
    }
    setBusy('search');
    changed();
    try {
      const data = await tradeRequest<SearchResult>('search', {
        league: league.trim(), base: base.trim(), name: rarity === 'unique' ? name.trim() : '',
        rarity, mods: selected.map((mod) => ({ id: mod.id, min: Number(mod.minimum) })),
      });
      setResult(data);
      if (overlay) setFiltersOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to search live offers.');
    } finally {
      setBusy(null);
    }
  }
  async function searchCapturedItem() {
    if (!capture || busy) return;
    setBusy('parse');
    changed();
    try {
      const item = await tradeRequest<ParsedItem>('parse', { text: capture });
      applyItem(item);
      if (!league.trim() || !item.base) {
        setError('Set a league and base type before searching.');
        setFiltersOpen(true);
        return;
      }
      setBusy('search');
      const data = await tradeRequest<SearchResult>('search', {
        league: league.trim(), base: item.base, name: item.rarity === 'unique' ? item.name : '',
        rarity: item.rarity || 'rare', mods: item.mods.map(({ id, min }) => ({ id, min })),
      });
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to search live offers.');
      setFiltersOpen(true);
    } finally {
      setBusy(null);
    }
  }
  async function compareLocally() {
    if (!capture || !window.companionTrade) return;
    const fresh = await window.companionTrade.getActiveContext().catch(() => ({ available: false as const }));
    setContext(fresh);
    if (!fresh.available) {
      setError('Open the main window and select an active character before comparing locally.');
      return;
    }
    window.companionTrade.compareLocally({
      text: capture, league,
      context: { characterName: fresh.characterName, revision: fresh.revision },
      ...(manualAmount.trim() ? { manualOffer: { amount: manualAmount.trim(), currency: manualCurrency } } : {}),
    });
  }
  async function copyCriteria() {
    const value = `Path of Exile 2 · ${league}\nManual offer: ${manualAmount.trim() || '(not entered)'} ${manualAmount.trim() ? manualCurrency : ''}\n\n${capture || paste}`;
    try { await navigator.clipboard.writeText(value); setError('Criteria copied.'); }
    catch { setError('Clipboard access is unavailable. Select and copy the item text and offer manually.'); }
  }
  const quoteAge = result?.offers.map((offer) => Date.parse(offer.indexed)).filter(Number.isFinite)
    .reduce<number | undefined>((latest, value) => Math.max(latest ?? 0, value), undefined);
  const quoteAgeLabel = quoteAge === undefined ? 'not provided' : (() => {
    const minutes = Math.max(0, Math.floor((Date.now() - quoteAge) / 60_000));
    const age = minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} hr ago`;
    return `${age} · ${new Date(quoteAge).toLocaleString()}`;
  })();
  const selectedCount = mods.filter((mod) => mod.selected).length;
  const criteria = <section className="live-trade-panel">
    <h3>Search criteria</h3>
    <div className="live-trade-fields">
      <label>League
        {leagues.length ? <select id="live-trade-leagues" value={league} disabled={!!busy}
          onChange={(event) => { setLeague(event.target.value); changed(); }}>
          {leagues.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
        </select> : <input value={league} maxLength={100} disabled={!!busy} placeholder="Enter league name"
          onChange={(event) => { setLeague(event.target.value); changed(); }} />}
      </label>
      <Button variant="outline" size="sm" disabled={!!busy} onClick={() => void loadLeagues()}>
        {busy === 'leagues' ? 'Loading leagues…' : 'Load official leagues'}
      </Button>
      <label>Base type
        <input value={base} maxLength={150} disabled={!!busy} placeholder="Enter base type"
          onChange={(event) => { setBase(event.target.value); changed(); }} />
      </label>
      <label>Rarity
        <select value={rarity} disabled={!!busy} onChange={(event) => { setRarity(event.target.value); changed(); }}>
          {['normal', 'magic', 'rare', 'unique'].map((value) =>
            <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
        </select>
      </label>
      {rarity === 'unique' && <label>Unique name
        <input value={name} maxLength={150} disabled={!!busy}
          onChange={(event) => { setName(event.target.value); changed(); }} />
      </label>}
    </div>
    {!!mods.length && <fieldset className="live-trade-mods">
      <legend>Explicit modifiers</legend>
      <p>Select the modifiers to require and adjust their minimum values.</p>
      {mods.map((mod, index) => <div className="live-trade-mod" key={mod.id + ':' + index}>
        <label><input type="checkbox" checked={mod.selected} disabled={!!busy}
          onChange={(event) => updateMod(index, { selected: event.target.checked })} /><span>{mod.text}</span></label>
        <input type="number" step="any" aria-label={'Minimum for ' + mod.text}
          value={mod.minimum} disabled={!mod.selected || !!busy}
          onChange={(event) => updateMod(index, { minimum: event.target.value })} />
      </div>)}
    </fieldset>}
    {parsed && !mods.length && <p className="live-trade-note">No explicit modifiers matched.</p>}
    {parsed && !!unknown.length && <details className="live-trade-note">
      <summary>Unrecognized lines ({unknown.length})</summary>
      <ul>{unknown.map((line, index) => <li key={index}>{line}</li>)}</ul>
    </details>}
    {parsed && rarity === 'magic' && <p>Remove any affix names from the base type before searching.</p>}
    <p className="live-trade-note">Search sends the filters above to the official trade site even when background sync is offline. Your full pasted text stays local.</p>
    <Button disabled={!!busy || !league.trim() || !base.trim()} onClick={() => void search()}>
      {busy === 'search' ? 'Searching live offers…' : 'Search live offers'}
    </Button>
  </section>;

  return <section className="live-trade" aria-labelledby="live-trade-title">
    <header>
      <h2 id="live-trade-title">{overlay ? (base || 'Live equipment search') : 'Live equipment search'}</h2>
      {!overlay && <p>Find current instant-buyout offers on the official Path of Exile 2 trade site.</p>}
    </header>
    {!overlay && window.companionTrade && <OverlayControl league={initialLeague} />}
    {overlay ? <>
      {busy && <p role="status">{busy === 'parse' ? 'Reading copied item…' : busy === 'search' ? 'Searching live offers…' : 'Loading leagues…'}</p>}
      {error && <p className="live-trade-error" role="alert">{error}</p>}
      <p className="live-trade-note">League: {league || 'not set'} · Local data: {poe2SnapshotVersion} · {result ? `Live offer index age: ${quoteAgeLabel}` : 'No live quote requested'}</p>
      <p className="live-trade-note">Active character: {context?.available ? `${context.characterName} · revision ${context.revision}` : 'unavailable; open the main window to refresh'}</p>
      <div className="live-trade-fields">
        <label>Manual asking price
          <input value={manualAmount} inputMode="decimal" maxLength={30} placeholder="Optional" onChange={(event) => setManualAmount(event.target.value)} />
        </label>
        <label>Offer currency
          <input value={manualCurrency} maxLength={60} onChange={(event) => setManualCurrency(event.target.value)} />
        </label>
      </div>
      <div className="live-trade-actions">
        <Button variant="outline" onClick={() => void compareLocally()} disabled={!capture}>Compare locally</Button>
        <Button variant="outline" onClick={() => void copyCriteria()}>Copy criteria and item text</Button>
        <Button onClick={() => void searchCapturedItem()} disabled={!capture || !!busy || !league.trim()}>
          {busy === 'parse' || busy === 'search' ? 'Checking live offers…' : 'Check live offers'}
        </Button>
      </div>
      <p className="live-trade-note"><strong>Live request data:</strong> selected league, base, rarity, optional unique name and selected explicit modifier minimums. Full copied item text remains in this app.</p>
      {parsed && <p className="live-trade-note">{league} · {rarity} · {selectedCount} required {selectedCount === 1 ? 'modifier' : 'modifiers'}
        {!!unknown.length && ` · ${unknown.length} unrecognized ${unknown.length === 1 ? 'line' : 'lines'}`}</p>}
      <details className="live-trade-edit" open={filtersOpen} onToggle={(event) => setFiltersOpen(event.currentTarget.open)}>
        <summary>Edit search filters</summary>
        {criteria}
      </details>
      {result && <Offers result={result} />}
    </> : <>
      <div className="live-trade-grid">
        <section className="live-trade-panel">
          <h3>Item text</h3>
          <p>Copy an equipment item in game with Ctrl+C and paste its English text here.</p>
          <label>Item text
            <textarea value={paste} maxLength={16000} rows={9} disabled={!!busy}
              placeholder="Rarity: Rare&#10;Item name&#10;Base type"
              onChange={(event) => {
                setPaste(event.target.value); setParsed(false); setBase(''); setName(''); setMods([]); changed();
              }} />
          </label>
          <Button variant="outline" disabled={!paste.trim() || !!busy} onClick={() => void parse()}>
            {busy === 'parse' ? 'Reading item…' : 'Read item'}
          </Button>
          <p className="live-trade-note">Read item downloads the public modifier list and parses your text locally.</p>
        </section>
        {criteria}
      </div>
      {error && <p className="live-trade-error" role="alert">{error}</p>}
      {result && <Offers result={result} />}
    </>}
  </section>;
}
