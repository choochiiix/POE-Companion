import { useContext, useEffect, useState } from 'react';
import type { Item, Results } from '@legacy/market/model.ts';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { readSave } from '@/adapters/storage';
import { GuardedMarketStore, marketStorage } from './guarded-store';
import {
  MAX_POSITIONS, parseAmount, parsePortfolio, positionFromItem, positionKey, summarizePortfolio,
} from './portfolio-model';
import type { PortfolioSave, Position } from './portfolio-model';
import { Art, format, read, Revision, unitName, useMarket } from './shared';
import './portfolio.css';

type Props = {
  league: string;
  quote: string;
  fromDetail?: Item;
  onConsumeDetail: () => void;
  open: (item: Item) => void;
  onShop: (item: Item) => void;
  onJournal: (item?: Item) => void;
};

export function usePortfolioQuotes(league: string, quote: string, positions: Pick<Position, 'id' | 'type'>[]) {
  const revision = useContext(Revision);
  const identities = JSON.stringify(positions.map(({ type, id }) => ({ type, id })));
  const [snapshot, setSnapshot] = useState<{ key: string; items: Map<string, Item | null>; errors: number }>();
  const key = JSON.stringify([league, quote, identities, revision]);
  useEffect(() => {
    if (!quote) return;
    const controller = new AbortController();
    const queue = JSON.parse(identities) as Pick<Position, 'type' | 'id'>[];
    const items = new Map<string, Item | null>();
    let errors = 0;
    async function worker() {
      while (queue.length && !controller.signal.aborted) {
        const position = queue.shift()!;
        try {
          const item = await read<Item | null>('item?' + new URLSearchParams({
            league, quote, type: position.type, id: position.id,
          }), { signal: controller.signal });
          items.set(positionKey(position), item);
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
  return snapshot?.key === key ? snapshot : {
    items: new Map<string, Item | null>(), errors: 0, loading: !!quote && !!positions.length,
  };
}

const signed = (value: number | null) => value == null ? '—' : (value > 0 ? '+' : '') + format(value);
const tone = (value: number | null) => value == null || value === 0 ? '' : value > 0 ? 'gain' : 'loss';

export function Portfolio(props: Props) {
  return <PortfolioSession key={props.league} {...props}/>;
}

function PortfolioSession({ league, quote, fromDetail, onConsumeDetail, open, onShop, onJournal }: Props) {
  const storageKey = 'poe-companion:market-portfolio:v1:' + encodeURIComponent(league);
  const [store] = useState(() => new GuardedMarketStore(marketStorage, storageKey,
    (value) => {
      const parsed = parsePortfolio(value, league);
      if (value !== null && !parsed) throw new Error('Unreadable portfolio');
      return parsed;
    }, () => readSave<PortfolioSave | null>(storageKey, (value) => parsePortfolio(value, league))));
  const [save, setSave] = useState(() => store.value);
  const [conflict, setConflict] = useState(() => store.sessionOnly);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Position>();
  const [message, setMessage] = useState('');
  const [storageMessage, setStorageMessage] = useState(() => store.sessionOnly ? 'Storage unavailable or unreadable. Changes last for this session.' : '');
  const [importText, setImportText] = useState('');
  const [mode, setMode] = useState('all');
  const denomination = save?.quote || quote;
  const positions = save?.positions || [];
  const estimates = usePortfolioQuotes(league, denomination, positions);
  const summary = summarizePortfolio(positions, estimates.items, denomination);
  const loading = 'loading' in estimates && estimates.loading;
  const search = useMarket<Results>(query.trim() && denomination ? 'overview' : '', {
    league, quote: denomination, q: query.trim(), sort: 'volume', dir: 'desc', limit: '12',
  });

  useEffect(() => {
    if (!fromDetail) return;
    const next = positions.find((position) => positionKey(position) === positionKey(fromDetail)) ||
      positionFromItem(fromDetail);
    setEditing(next);
    onConsumeDetail();
  }, [fromDetail]);

  function persist(next: PortfolioSave) {
    const result = store.write(next);
    if (result === 'conflict') {
      setConflict(true);
      setStorageMessage('Portfolio changed elsewhere. Reload it before saving; your current view remains available for export.');
      return false;
    }
    setSave(next);
    if (result === 'session') setConflict(true);
    setStorageMessage(result === 'session' ? 'Storage unavailable or unreadable. Changes last for this session.' : '');
    return true;
  }

  function update(position: Position) {
    const key = positionKey(position);
    const next = positions.some((entry) => positionKey(entry) === key)
      ? positions.map((entry) => positionKey(entry) === key ? position : entry)
      : [...positions, position];
    const validated = parsePortfolio({ version: 1, league, quote: denomination, positions: next }, league);
    if (!validated) {
      setMessage('Position could not be saved. Check the denomination, amounts and 100-position limit.');
      return;
    }
    if (!persist(validated)) return;
    setEditing(undefined);
    setQuery('');
    setMessage('Position saved.');
  }

  function remove(position: Position) {
    if (!save) return;
    if (!persist({ ...save, positions: positions.filter((entry) => positionKey(entry) !== positionKey(position)) })) return;
    if (editing && positionKey(editing) === positionKey(position)) setEditing(undefined);
    setMessage('Position removed.');
  }

  function pick(item: Item) {
    setEditing(positions.find((position) => positionKey(position) === positionKey(item)) || positionFromItem(item));
    setMessage('');
  }

  function exportPortfolio() {
    if (!save) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'poe2-portfolio.json';
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function importPortfolio() {
    try {
      if (importText.length > 200000) throw new Error('Import is too large.');
      const incoming = parsePortfolio(JSON.parse(importText), league);
      if (!incoming) throw new Error('Invalid portfolio JSON or a different league.');
      if (save && incoming.quote !== save.quote) throw new Error('Portfolio currency differs from this file.');
      const combined = [...positions, ...incoming.positions];
      const validated = parsePortfolio({ ...incoming, positions: combined }, league);
      if (!validated) throw new Error('Import contains duplicate items or exceeds the 100-position limit.');
      if (!persist(validated)) return;
      setImportText('');
      setMessage('Portfolio imported.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Import failed.');
    }
  }

  const rows = summary.rows.filter((row) =>
    mode === 'held' ? row.position.quantity > 0 :
    mode === 'watch' ? row.position.target != null : mode === 'alerts' ? row.targetMet : true);
  const unit = unitName(denomination);

  return (
    <section className="market-portfolio" aria-label="Market portfolio">
      <header className="portfolio-heading">
        <div>
          <h2>Portfolio</h2>
          <p>{league} · {unit} · Local prices and watch targets</p>
        </div>
        <div className="portfolio-row-actions"><Button size="sm" variant="outline" onClick={() => onJournal()}>Trade journal</Button>
          <Button size="sm" variant="outline" onClick={exportPortfolio} disabled={!save}>Export JSON</Button></div>
      </header>
      <div className="portfolio-metrics">
        <div>
          <span>Estimated holding value</span>
          <strong>{format(summary.value)}</strong>
          <small>{summary.priced}/{summary.held} positions priced · {unit}</small>
        </div>
        <div>
          <span>Unrealized gain/loss</span>
          <strong className={tone(summary.pnl)}>{signed(summary.pnl)}</strong>
          <small>{summary.comparable}/{summary.held} with comparable cost · {unit}</small>
        </div>
        <div>
          <span>Matched cost basis</span>
          <strong>{format(summary.basis)}</strong>
          <small>{summary.basis && summary.pnl != null ? signed(summary.pnl / summary.basis * 100) + '% return' : 'Enter per-item acquisition costs'}</small>
        </div>
        <div>
          <span>Targets met</span>
          <strong className={summary.alerts.length ? 'gain' : ''}>{summary.alerts.length}</strong>
          <small>{summary.alerts.filter((row) => row.stale).length} based on stale observations</small>
        </div>
      </div>
      <p className="portfolio-observations" role="status">
        {loading ? 'Reading cached estimates…' :
          summary.held > summary.priced ? 'Partial valuation. Some holdings have no comparable cached price.' :
          summary.stale ? `${summary.stale} priced positions have observations older than 2 hours.` :
          'Values use the latest available local observations.'}
        {!loading && estimates.errors > 0 && ` ${estimates.errors} item requests failed.`}
        {' '}Targets are checked when this view reads the cache.
      </p>
      <div className="portfolio-workbench">
        <section className="portfolio-panel">
          <h3>Add or track a market item</h3>
          <p>Use zero quantity for a watch-only position. Acquisition costs and targets use {unit} per item.</p>
          <input className="portfolio-search" type="search" value={query} maxLength={100}
            disabled={!denomination} placeholder="Find in cached market items"
            aria-label="Find items for portfolio" onChange={(e) => setQuery(e.target.value)} />
          {query.trim() && denomination && (
            <div className="portfolio-results">
              {search.loading && <p>Searching cache…</p>}
              {search.error && <p role="alert">{search.error}</p>}
              {!search.loading && !search.error && !search.data?.items.length && <p>No matching cached items.</p>}
              {search.data?.items.map((item) => (
                <button type="button" key={positionKey(item)} onClick={() => pick(item)}>
                  <Art item={item} size={29} />
                  <span>{positionFromItem(item).name}<small>{item.type}</small></span>
                  <strong>{format(item.price)}</strong>
                </button>
              ))}
            </div>
          )}
          {!denomination && <p>Wait for cached currency rates or import an existing portfolio.</p>}
          {editing && (
            <PositionEditor key={positionKey(editing)} position={editing} unit={unit} onSave={update}
              onCancel={() => setEditing(undefined)} />
          )}
          <details className="portfolio-import">
            <summary>Import or bulk entry (JSON)</summary>
            <p>Paste an exported portfolio for this league. New items will be added to the existing portfolio.</p>
            <textarea rows={5} value={importText} maxLength={200000} aria-label="Portfolio JSON"
              placeholder='{"version":1,"league":"…","quote":"…","positions":[…]}'
              onChange={(e) => setImportText(e.target.value)} />
            <Button size="sm" variant="outline" disabled={!importText.trim()} onClick={importPortfolio}>Import JSON</Button>
          </details>
          {message && <p role="status">{message}</p>}
          {storageMessage && <p role="status">{storageMessage}</p>}
          {conflict && <Button variant="outline" size="sm" onClick={() => {
            if (!store.reload()) { setStorageMessage('Could not reload the saved portfolio. Your current view is still available for export.'); return; }
            setSave(store.value); setEditing(undefined); setConflict(false); setStorageMessage('Loaded the latest portfolio.');
          }}>Reload saved portfolio</Button>}
        </section>
        <section className="portfolio-panel">
          <header className="portfolio-section-head">
            <h3>Exposure</h3><small>Share of priced holdings</small>
          </header>
          {summary.value && summary.allocation.length ? (
            <div className="portfolio-allocation">
              {summary.allocation.map((row) => {
                const percent = (row.value ?? 0) / summary.value! * 100;
                return (
                  <div key={positionKey(row.position)}>
                    <div><span>{row.position.name}</span><strong>{format(percent)}%</strong></div>
                    <div className="portfolio-track" aria-hidden="true"><span style={{ width: percent + '%' }} /></div>
                  </div>
                );
              })}
            </div>
          ) : <p>No priced holdings to allocate yet.</p>}
          {!!summary.alerts.length && (
            <div className="portfolio-alerts">
              <h3>Price alerts</h3>
              {summary.alerts.map((row) => (
                <p key={positionKey(row.position)}>
                  <strong>{row.position.name}</strong> · {format(row.price)} {unit}
                  {' '}{row.position.direction === 'above' ? '≥' : '≤'} {format(row.position.target)}
                  {row.stale && ' · stale'}
                </p>
              ))}
            </div>
          )}
        </section>
      </div>
      <section className="portfolio-panel portfolio-positions">
        <header className="portfolio-section-head">
          <h3>Positions <small>{positions.length}/{MAX_POSITIONS}</small></h3>
          <SpringSelect aria-label="Filter portfolio" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="all">All positions</option>
            <option value="held">Holdings</option>
            <option value="watch">Price targets</option>
            <option value="alerts">Targets met</option>
          </SpringSelect>
        </header>
        {rows.length ? (
          <div className="market-table-wrap">
            <table className="portfolio-table">
              <thead><tr>
                <th>Item</th><th>Qty</th><th>Cost/item</th><th>Estimate/item</th>
                <th>Value</th><th>Gain/loss</th><th>Target/item</th><th>Actions</th>
              </tr></thead>
              <tbody>{rows.map((row) => (
                <tr key={positionKey(row.position)}>
                  <td>
                    <span className="portfolio-item">
                      {row.item && <Art item={row.item} size={32} />}
                      <span><strong>{row.position.name}</strong><small>{row.position.type}</small></span>
                    </span>
                  </td>
                  <td>{format(row.position.quantity)}</td>
                  <td>{format(row.position.cost)}</td>
                  <td>{format(row.price)}
                    {row.price != null && row.item && <small>{new Date(row.item.time).toLocaleString()}{row.stale && ' · Stale'}</small>}
                  </td>
                  <td>{format(row.value)}</td>
                  <td className={tone(row.pnl)}>{signed(row.pnl)}</td>
                  <td>{row.position.target == null ? '—' : <span className={row.targetMet ? 'gain' : ''}>
                    {row.position.direction === 'above' ? '≥' : '≤'} {format(row.position.target)}
                    {row.targetMet && <small>Met{row.stale && ' · stale'}</small>}
                  </span>}</td>
                  <td>
                    <div className="portfolio-row-actions">
                      <Button type="button" size="xs" variant="outline" onClick={() => setEditing(row.position)}>Edit</Button>
                      {row.item && <Button type="button" size="xs" variant="ghost" onClick={() => open(row.item!)}>Chart</Button>}
                      {row.item && <Button type="button" size="xs" variant="ghost" onClick={() => onShop(row.item!)}>Shop</Button>}
                      {row.item && <Button type="button" size="xs" variant="ghost" onClick={() => onJournal(row.item!)}>Trade</Button>}
                      <Button type="button" size="xs" variant="ghost" aria-label={'Remove ' + row.position.name} onClick={() => remove(row.position)}>Remove</Button>
                    </div>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p>{positions.length ? 'No positions match this filter.' : 'Your portfolio is empty. Find an item in the cache or open any Market item and choose Track in portfolio.'}</p>}
      </section>
      <p className="portfolio-footnote">Price estimates are indicative. P&L reflects entered average acquisition cost and excludes trade costs. Holdings and targets are stored per league in their original denomination.</p>
    </section>
  );
}

function PositionEditor({ position, unit, onSave, onCancel }: {
  position: Position; unit: string; onSave: (position: Position) => void; onCancel: () => void;
}) {
  const [quantity, setQuantity] = useState(String(position.quantity));
  const [cost, setCost] = useState(position.cost == null ? '' : String(position.cost));
  const [target, setTarget] = useState(position.target == null ? '' : String(position.target));
  const [direction, setDirection] = useState(position.direction);
  const amounts = { quantity: parseAmount(quantity, true), cost: parseAmount(cost), target: parseAmount(target) };
  const valid = unit !== '—' && amounts.quantity != null && (!cost.trim() || amounts.cost != null) &&
    (!target.trim() || amounts.target != null);
  return (
    <form className="portfolio-editor" onSubmit={(event) => {
      event.preventDefault();
      if (valid && amounts.quantity != null) onSave({ ...position, ...amounts, quantity: amounts.quantity, direction });
    }}>
      <h4>{position.name}</h4>
      <div className="portfolio-editor-grid">
        <label>Quantity<input inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value)} /></label>
        <label>Cost per item<input inputMode="decimal" value={cost} placeholder="Unknown" onChange={(e) => setCost(e.target.value)} /></label>
        <label>Target per item<input inputMode="decimal" value={target} placeholder="No target" onChange={(e) => setTarget(e.target.value)} /></label>
        <label>Target triggers
          <SpringSelect value={direction} onChange={(e) => setDirection(e.target.value === 'below' ? 'below' : 'above')}>
            <option value="above">At or above</option><option value="below">At or below</option>
          </SpringSelect>
        </label>
      </div>
      <p>{unit} per item · Whole-number quantity</p>
      <div className="portfolio-row-actions">
        <Button type="submit" size="sm" disabled={!valid}>Save position</Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
