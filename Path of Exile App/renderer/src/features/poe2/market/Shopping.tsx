import { useEffect, useState } from 'react';
import type { Item, Results } from '@legacy/market/model.ts';
import { Button } from '@/components/ui/button';
import { ChevronUp, ChevronDown } from '@/components/ui/icons';
import { SpringSelect } from '@/components/ui/spring-select';
import { readSave, writeSave } from '@/adapters/storage';
import { useLab } from '../intelligence/lab';
import { parseAmount, positionKey } from './portfolio-model';
import { usePortfolioQuotes } from './Portfolio';
import { ceilingTotals, lineFromItem, MAX_BASKETS, MAX_LIST_ITEMS, measureBasket, shoppingText, shortlistQuote, validateShopping } from './shopping-model';
import type { Basket, BasketLine, ShoppingSave } from './shopping-model';
import { Art, format, unitName, useMarket } from './shared';
import './portfolio.css';
import './shopping.css';

type Props = { league: string; quote: string; fromDetail?: Item; onConsumeDetail: () => void; requestedBasketId?: string; onConsumeBasket?: () => void };
const signed = (value: number | null) => value === null ? '—' : (value > 0 ? '+' : '') + format(value);

export function Shopping({ league, quote, fromDetail, onConsumeDetail, requestedBasketId, onConsumeBasket }: Props) {
  const lab = useLab();
  const buildName = lab.entries.find((entry) => entry.id === lab.id)?.name || '';
  const storageKey = 'poe-companion:market-shopping:v1:' + encodeURIComponent(league);
  const [save, setSave] = useState(() => {
    const saved = readSave(storageKey, (value) => validateShopping(value, league));
    return requestedBasketId && saved.baskets.some((entry) => entry.id === requestedBasketId)
      ? { ...saved, selectedId: requestedBasketId } : saved;
  });
  const [newName, setNewName] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<BasketLine>();
  const [pendingItem, setPendingItem] = useState<Item>();
  const [filter, setFilter] = useState('all');
  const [notice, setNotice] = useState('');
  const [storageNotice, setStorageNotice] = useState('');
  const basket = save.baskets.find((entry) => entry.id === save.selectedId);
  const estimates = usePortfolioQuotes(league, basket?.quote || '', basket?.lines || []);
  const summary = basket ? measureBasket(basket, estimates.items) : undefined;
  const loading = 'loading' in estimates && estimates.loading;
  const search = useMarket<Results>(basket && query.trim() ? 'overview' : '', {
    league, quote: basket?.quote || '', q: query.trim(), sort: 'volume', dir: 'desc', limit: '12',
  });

  useEffect(() => {
    if (!fromDetail) return;
    addItem(fromDetail);
    onConsumeDetail();
  }, [fromDetail]);

  useEffect(() => {
    if (!requestedBasketId) return;
    setNotice(basket?.id === requestedBasketId ? 'Opened shopping basket from Notes.' : 'The requested basket is no longer available.');
    onConsumeBasket?.();
  }, [requestedBasketId]);

  useEffect(() => {
    const changed = (event: Event) => {
      if (!(event instanceof CustomEvent) || event.detail?.league !== league) return;
      const latest = readSave(storageKey, (value) => validateShopping(value, league));
      setSave((previous) => ({
        ...latest,
        selectedId: latest.baskets.some((entry) => entry.id === previous.selectedId) ? previous.selectedId : latest.selectedId,
      }));
      setNotice('A fresh basket was added from Notes.');
    };
    window.addEventListener('poe-companion:shopping-basket-created', changed);
    return () => window.removeEventListener('poe-companion:shopping-basket-created', changed);
  }, [league, storageKey]);

  function persist(next: ShoppingSave) {
    const latest = readSave(storageKey, (value) => validateShopping(value, league));
    if (JSON.stringify(latest.baskets) !== JSON.stringify(save.baskets)) {
      setSave(latest);
      setEditing(undefined);
      setNotice('Basket records changed elsewhere. Review the updated list and retry your edit.');
      return false;
    }
    const validated = validateShopping(next, league);
    if (validated.baskets.length !== next.baskets.length) {
      setNotice('Could not save basket. Check quantities and limits.');
      return false;
    }
    setSave(validated);
    setStorageNotice(writeSave(storageKey, validated));
    return true;
  }

  function createBasket() {
    if (!newName.trim() || !quote || save.baskets.length >= MAX_BASKETS) return;
    const line = pendingItem ? lineFromItem(pendingItem, quote) : undefined;
    const next: Basket = { id: crypto.randomUUID(), name: newName.trim(), quote, budget: null, lines: line ? [line] : [] };
    if (!persist({ ...save, selectedId: next.id, baskets: [...save.baskets, next] })) return;
    setNewName('');
    setPendingItem(undefined);
    setEditing(line);
    setFilter('all');
    setNotice('Basket created.');
  }

  function updateBasket(next: Basket) {
    return persist({ ...save, baskets: save.baskets.map((entry) => entry.id === next.id ? next : entry) });
  }

  function addItem(item: Item) {
    if (!basket) {
      setPendingItem(item);
      setEditing(lineFromItem(item, quote));
      setNotice('Create a basket to add this item.');
      return;
    }
    const existing = basket.lines.find((line) => positionKey(line) === positionKey(item));
    if (existing) {
      setEditing(existing);
      setNotice('Already in ' + basket.name + '. Adjust its quantities below.');
      setFilter('all');
      return;
    }
    if (basket.lines.length >= MAX_LIST_ITEMS) { setNotice('Basket item limit reached.'); return; }
    const line = lineFromItem(item, basket.quote);
    if (!updateBasket({ ...basket, lines: [...basket.lines, line] })) return;
    setEditing(line);
    setQuery('');
    setFilter('all');
    setNotice('Added to ' + basket.name + '. Set your buy ceiling and quantity.');
  }

  function captureBaselines() {
    if (!basket) return;
    let captured = 0;
    const lines = basket.lines.map((line) => {
      if (line.snapshot || line.filled === line.quantity) return line;
      const snapshot = shortlistQuote(line, estimates.items.get(positionKey(line)), basket.quote);
      if (!snapshot) return line;
      captured++;
      return { ...line, snapshot };
    });
    if (!updateBasket({ ...basket, lines })) return;
    setNotice(captured + ' missing baselines captured from available cached observations.');
  }

  function moveLine(line: BasketLine, direction: -1 | 1) {
    if (!basket) return;
    const index = basket.lines.findIndex((entry) => positionKey(entry) === positionKey(line));
    if (index < 0 || index + direction < 0 || index + direction >= basket.lines.length) return;
    const lines = [...basket.lines];
    [lines[index], lines[index + direction]] = [lines[index + direction], lines[index]];
    if (!updateBasket({ ...basket, lines })) return;
  }

  function updateLine(line: BasketLine) {
    if (!basket) return;
    const existing = basket.lines.find((entry) => positionKey(entry) === positionKey(line));
    const exists = !!existing;
    if (!exists && basket.lines.length >= MAX_LIST_ITEMS) { setNotice('Basket item limit reached.'); return; }
    const merged = existing ? { ...line, snapshot: existing.snapshot || line.snapshot, addedAt: existing.addedAt || line.addedAt,
      source: existing.source || line.source } : line;
    const lines = exists ? basket.lines.map((entry) => positionKey(entry) === positionKey(line) ? merged : entry)
      : [...basket.lines, line];
    if (!updateBasket({ ...basket, lines })) return;
    setEditing(undefined);
    setQuery('');
    setNotice('Shopping item saved.');
  }

  async function copyList() {
    if (!basket) return;
    try {
      await navigator.clipboard.writeText(shoppingText(basket, league));
      setNotice('Remaining shopping list copied.');
    } catch { setNotice('Clipboard unavailable. Select and copy the list in the text box below.'); }
  }

  const unit = unitName(basket?.quote);
  const meterValue = summary?.knownEstimate ?? 0;
  const meter = basket?.budget == null ? null : basket.budget === 0 ? (meterValue > 0 ? 100 : 0) : Math.min(100, meterValue / basket.budget * 100);
  const visibleRows = summary?.rows.filter((row) => filter === 'queue' ? row.planned > 0 :
    filter === 'above' ? row.remaining > 0 && row.unitGap !== null && row.unitGap > 0 :
      filter === 'unknown' ? row.remaining > 0 && (row.price === null || row.stale) :
        filter === 'filled' ? row.remaining === 0 : true) || [];
  return (
    <section className="market-portfolio shopping-planner" aria-label="Purchase planner">
      <header className="portfolio-heading">
        <div><h2>Purchase planner</h2><p>Named build shopping baskets · {league}</p></div>
        <Button size="sm" variant="outline" disabled={!summary?.pending} onClick={copyList}>Copy shopping list</Button>
      </header>
      <div className="shopping-basket-tools portfolio-panel">
        {save.baskets.length > 0 && (
          <label>Shopping basket
            <SpringSelect value={basket?.id || ''} onChange={(event) => {
              persist({ ...save, selectedId: event.target.value }); setEditing(undefined); setQuery(''); setFilter('all'); setPendingItem(undefined);
            }}>
              {save.baskets.map((entry) => <option value={entry.id} key={entry.id}>{entry.name} · {unitName(entry.quote)}</option>)}
            </SpringSelect>
          </label>
        )}
        <form onSubmit={(event) => { event.preventDefault(); createBasket(); }} className="shopping-new-basket">
          <label>New basket name
            <input value={newName} maxLength={120} placeholder="Build upgrade list"
              onChange={(event) => setNewName(event.target.value)} />
          </label>
          {buildName && <Button size="xs" type="button" variant="ghost" onClick={() => setNewName(buildName.slice(0, 120))}>Use build name</Button>}
          <Button size="sm" type="submit" disabled={!newName.trim() || !quote || save.baskets.length >= MAX_BASKETS}>Create in {unitName(quote)}</Button>
        </form>
      </div>
      {notice && <p className="portfolio-observations" role="status">{notice}</p>}
      {storageNotice && <p className="portfolio-observations" role="status">{storageNotice}</p>}
      {!!save.baskets.length && <section className="shopping-currency-totals">
        {ceilingTotals(save.baskets).map((group) => (
          <span key={group.quote}><strong>{format(group.known)} {unitName(group.quote)}</strong>
            <small>{league} · {group.capped}/{group.pending} lines capped across baskets</small></span>
        ))}
      </section>}
      {basket && summary ? (
        <>
          <div className="portfolio-metrics">
            <div><span>Remaining cash budget</span><strong>{format(basket.budget)}</strong><small>{unit}</small></div>
            <div><span>Cached remaining cost</span><strong>{format(summary.estimate)}</strong>
              <small>{summary.priced}/{summary.pending} priced · known {format(summary.knownEstimate)} {unit}</small></div>
            <div><span>Remaining ceiling cost</span><strong>{format(summary.ceiling)}</strong>
              <small>{summary.capped}/{summary.pending} capped · known {format(summary.knownCeiling)} {unit}</small></div>
            <div><span>Budget surplus / shortfall</span>
              <strong className={summary.budgetGap == null ? '' : summary.budgetGap >= 0 ? 'gain' : 'loss'}>{signed(summary.budgetGap)}</strong>
              <small>{summary.remainingUnits} units remaining</small></div>
          </div>
          <section className="shopping-insights" aria-label="Basket affordability and price tracking">
            <div><span>Budget queue</span><strong>{summary.plannedUnits} units · {format(summary.plannedCost)} {unit}</strong>
              <small>{summary.availableBudget === null ? 'Set your cash budget' : format(summary.availableBudget) + ' left after queue'}</small></div>
            <div><span>Since shortlist baseline</span>
              <strong className={summary.compared && summary.knownChange > 0 ? 'loss' : summary.compared && summary.knownChange < 0 ? 'gain' : ''}>
                {summary.compared ? signed(summary.knownChange) : '—'} {unit}</strong>
              <small>{summary.compared}/{summary.pending} comparable remaining lines</small></div>
            <div><span>Price observation coverage</span><strong>{summary.priced}/{summary.pending} priced · {summary.stale} stale</strong>
              <small>{summary.earliest ? new Date(summary.earliest).toLocaleDateString() + ' – ' + new Date(summary.latest!).toLocaleDateString() : 'No comparable observations'}</small></div>
          </section>
          <p className="portfolio-observations">Budget queue follows basket order. Only fresh prices at or below the entered buy ceiling qualify; it never places trades.</p>
          {meter !== null && <section className="portfolio-panel shopping-meter">
            <header><strong>Budget used by {summary.estimate === null ? 'known prices' : 'remaining items'}</strong><span>{format(meterValue)} / {format(basket.budget)} {unit}</span></header>
            <div className="portfolio-track" role="meter" aria-label="Known projected budget utilization" aria-valuemin={0}
              aria-valuemax={100} aria-valuenow={meter}><span style={{ width: meter + '%' }} className={meterValue > basket.budget! ? 'over' : ''} /></div>
            {summary.estimate === null && <small>Partial coverage. Additional unpriced costs may increase the total.</small>}
          </section>}
          <div className="portfolio-workbench">
            <section className="portfolio-panel">
              <h3>Add a cached item</h3>
              <input type="search" className="portfolio-search" value={query} maxLength={100}
                aria-label="Find items for purchase plan" placeholder="Search cached market items" onChange={(event) => setQuery(event.target.value)} />
              {query.trim() && <div className="portfolio-results">
                {search.loading && <p>Searching cache…</p>}
                {search.error && <p>{search.error}</p>}
                {!search.loading && !search.error && !search.data?.items.length && <p>No cached matches.</p>}
                {search.data?.items.map((item) => <button key={positionKey(item)} type="button"
                  onClick={() => addItem(item)}>
                  <Art item={item} size={28} /><span>{lineFromItem(item).name}<small>{item.type}</small></span>
                  <strong>{format(item.price)}</strong></button>)}
              </div>}
              {editing && <BasketEditor key={basket.id + positionKey(editing)} line={editing} unit={unit}
                onSave={updateLine} onCancel={() => setEditing(undefined)} />}
            </section>
            <section className="portfolio-panel">
              <h3>Basket settings</h3>
              <BasketSettings key={basket.id} basket={basket} onSave={updateBasket} />
              {!basket.lines.length && <Button size="sm" variant="ghost" onClick={() => persist({ ...save, selectedId: '',
                baskets: save.baskets.filter((entry) => entry.id !== basket.id) })}>Remove empty basket</Button>}
              <p>All values remain in {unit}. The global Market denomination can be changed without changing this basket's accounting currency.</p>
            </section>
          </div>
          <section className="portfolio-panel">
            <header className="portfolio-section-head shopping-ledger-head">
              <h3>{basket.name} <small>{basket.lines.length}/{MAX_LIST_ITEMS} items</small></h3>
              <div>
                <Button size="xs" variant="outline" disabled={!summary.rows.some((row) => row.remaining > 0 && row.price !== null && !row.baseline)}
                  onClick={captureBaselines}>Capture missing baselines</Button>
                <SpringSelect aria-label="Filter shopping basket" value={filter} onChange={(event) => setFilter(event.target.value)}>
                  <option value="all">All items</option><option value="queue">Budget queue</option>
                  <option value="above">Above target</option><option value="unknown">Missing / stale price</option><option value="filled">Acquired</option>
                </SpringSelect>
              </div>
            </header>
            {loading && <p role="status">Reading local price observations…</p>}
            {!loading && estimates.errors > 0 && <p role="status">{estimates.errors} cached item requests failed.</p>}
            {basket.lines.length ? <div className="market-table-wrap shopping-table-wrap">
              <table className="portfolio-table shopping-table">
                <thead><tr><th>Item</th><th>Owned / qty</th><th>Ceiling / unit</th><th>Cached / unit</th><th>Shortlist / move</th><th>Remaining est.</th><th>Budget queue</th><th>Actions</th></tr></thead>
                <tbody>{visibleRows.map((row) => (
                  <tr key={positionKey(row.line)}>
                    <td><span className="portfolio-item">{row.item && <Art item={row.item} size={28} />}<span>{row.line.name}<small>{row.line.type}</small>
                      {row.line.source && <small title={'Note ' + row.line.source.noteId + ' · ' + row.line.source.kind + ' · ' + row.line.source.sourceId}>Linked from Notes</small>}</span></span></td>
                    <td>{format(row.line.filled)} / {format(row.line.quantity)}<small>{format(row.remaining)} left</small></td>
                    <td>{format(row.line.ceiling)}
                      {row.unitGap !== null && <small className={row.unitGap > 0 ? 'loss' : 'gain'}>{signed(row.unitGap)} {row.unitGap > 0 ? 'above' : row.unitGap < 0 ? 'below' : 'at'} target</small>}</td>
                    <td>{format(row.price)}{row.price != null && row.item && <small>{new Date(row.item.time).toLocaleString()}{row.stale && ' · Stale'}</small>}</td>
                    <td>{format(row.baseline?.price)}{row.baseline && <small>{new Date(row.baseline.observed).toLocaleDateString()}</small>}
                      {row.changePercent !== null && <small className={row.changePercent > 0 ? 'loss' : row.changePercent < 0 ? 'gain' : ''}>{signed(row.changePercent)}%</small>}</td>
                    <td>{format(row.estimated)}{row.budgetFit !== null && row.remaining > 0 &&
                      <small className={row.budgetFit ? 'gain' : 'loss'}>{row.budgetFit ? 'Fits cash alone' : 'Above cash budget'}</small>}</td>
                    <td><strong className={row.planned > 0 ? 'gain' : ''}>{row.planned > 0 ? row.planned + ' / ' + row.remaining : '—'}</strong><small>{row.reason}</small></td>
                    <td><div className="portfolio-row-actions">
                      <Button size="icon-xs" variant="ghost" aria-label={'Prioritize ' + row.line.name} title="Move earlier in budget queue"
                        disabled={basket.lines.indexOf(row.line) === 0} onClick={() => moveLine(row.line, -1)}><ChevronUp size={14}/></Button>
                      <Button size="icon-xs" variant="ghost" aria-label={'Deprioritize ' + row.line.name} title="Move later in budget queue"
                        disabled={basket.lines.indexOf(row.line) === basket.lines.length - 1} onClick={() => moveLine(row.line, 1)}><ChevronDown size={14}/></Button>
                      <Button size="xs" variant="outline" onClick={() => setEditing(row.line)}>Edit</Button>
                      {row.remaining > 0 && <Button size="xs" variant="ghost" onClick={() => updateLine({ ...row.line, filled: row.line.quantity })}>Filled</Button>}
                      <Button size="xs" variant="ghost" aria-label={'Remove ' + row.line.name} onClick={() => {
                        updateBasket({ ...basket, lines: basket.lines.filter((line) => positionKey(line) !== positionKey(row.line)) });
                        if (editing && positionKey(editing) === positionKey(row.line)) setEditing(undefined);
                      }}>Remove</Button>
                    </div></td>
                  </tr>
                ))}{!visibleRows.length && <tr><td colSpan={8}>No items match this filter.</td></tr>}</tbody>
              </table>
            </div> : <p>Search cached items, or choose Add to shopping basket on a Market detail page.</p>}
            <details className="portfolio-import"><summary>View copyable shopping list</summary>
              <textarea aria-label="Remaining shopping list" rows={Math.min(9, basket.lines.length + 1)} value={shoppingText(basket, league)} readOnly /></details>
          </section>
        </>
      ) : <section className="portfolio-panel">
        <h3>Create a named purchase basket</h3>
        <p>{quote ? 'Choose a name and create your basket using the selected Market currency.' : 'A cached accounting currency is needed to create a basket.'}</p>
        {editing && <p>Pending item · {editing.name}</p>}
      </section>}
      <p className="portfolio-footnote">Budget is the cash you currently have available for remaining items. Cached price estimates are indicative and may be stale. Currency totals stay separate, and shopping plans are local to the selected league.</p>
    </section>
  );
}

function BasketSettings({ basket, onSave }: { basket: Basket; onSave: (basket: Basket) => void }) {
  const [name, setName] = useState(basket.name);
  const [budget, setBudget] = useState(basket.budget === null ? '' : String(basket.budget));
  const amount = parseAmount(budget);
  return <form className="portfolio-editor" onSubmit={(event) => {
    event.preventDefault();
    if (name.trim() && (!budget.trim() || amount !== null)) onSave({ ...basket, name: name.trim(), budget: amount });
  }}>
    <div className="portfolio-editor-grid">
      <label>Name<input value={name} maxLength={120} onChange={(event) => setName(event.target.value)} /></label>
      <label>Available budget<input value={budget} inputMode="decimal" placeholder="Unknown" onChange={(event) => setBudget(event.target.value)} /></label>
    </div>
    <Button size="sm" type="submit" disabled={!name.trim() || (!!budget.trim() && amount === null)}>Save settings</Button>
  </form>;
}

function BasketEditor({ line, unit, onSave, onCancel }: { line: BasketLine; unit: string; onSave: (line: BasketLine) => void; onCancel: () => void }) {
  const [quantity, setQuantity] = useState(String(line.quantity));
  const [filled, setFilled] = useState(String(line.filled));
  const [ceiling, setCeiling] = useState(line.ceiling === null ? '' : String(line.ceiling));
  const desired = parseAmount(quantity, true);
  const acquired = parseAmount(filled, true);
  const cap = parseAmount(ceiling);
  const valid = desired !== null && desired > 0 && acquired !== null && acquired <= desired && (!ceiling.trim() || cap !== null);
  return <form className="portfolio-editor" onSubmit={(event) => {
    event.preventDefault();
    if (valid && desired !== null && acquired !== null) onSave({ ...line, quantity: desired, filled: acquired, ceiling: cap });
  }}>
    <h4>{line.name}</h4>
    <div className="portfolio-editor-grid">
      <label>Desired quantity<input inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
      <label>Already acquired<input inputMode="numeric" value={filled} onChange={(event) => setFilled(event.target.value)} /></label>
      <label>Buy ceiling / item<input inputMode="decimal" value={ceiling} placeholder="No ceiling" onChange={(event) => setCeiling(event.target.value)} /></label>
    </div>
    <p>Ceiling uses {unit} per item.</p>
    <div className="portfolio-row-actions"><Button type="submit" size="sm" disabled={!valid}>Save item</Button><Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancel</Button></div>
  </form>;
}
