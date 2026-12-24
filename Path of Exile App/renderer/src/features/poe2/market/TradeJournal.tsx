import { useEffect, useRef, useState } from 'react';
import type { Item } from '@legacy/market/model.ts';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { Copy, Undo2 } from '@/components/ui/icons';
import { readSave, writeSave } from '@/adapters/storage';
import { parsePortfolio, parseAmount } from './portfolio-model';
import { validateShopping } from './shopping-model';
import { validatePins } from './compare-model';
import { format, unitName } from './shared';
import { emptyJournal, journalItemKey, journalReport, MAX_JOURNAL_SESSIONS, MAX_TRADES, putTrade, undoTrade, validateJournal } from './trade-journal-model';
import type { JournalItem, JournalSave, JournalSession, Trade } from './trade-journal-model';
import './portfolio.css';
import './trade-journal.css';

type Props = { league: string; quote: string; fromDetail?: Item; onConsumeDetail: () => void; onBack: () => void };
const signed = (value: number | null) => value === null ? '—' : (value > 0 ? '+' : '') + format(value);
const tone = (value: number | null) => value === null || value === 0 ? '' : value > 0 ? 'gain' : 'loss';

function readCurrent(key: string, league: string) {
  const raw = readSave<unknown>(key, (value) => value);
  if (raw === null) {
    let durable: string | null = null;
    try { durable = localStorage.getItem(key); } catch { /* Session-only storage is supported. */ }
    if (durable !== null) return { saved: null, invalid: true };
    return { saved: null, invalid: false };
  }
  const saved = validateJournal(raw, league);
  return { saved, invalid: !saved };
}

export function TradeJournal({ league, quote, fromDetail, onConsumeDetail, onBack }: Props) {
  const key = 'poe-companion:market-trade-journal:v1:' + encodeURIComponent(league);
  const [loaded] = useState(() => readCurrent(key, league));
  const previousSave = useRef(loaded.saved);
  const [save, setSave] = useState<JournalSave>(() => {
    const initial = loaded.saved || emptyJournal(league);
    if (initial.sessions.length || loaded.invalid) return initial;
    const session = { id: crypto.randomUUID(), name: 'Trade session', trades: [], undo: null };
    return { ...initial, sessions: [session], selectedId: session.id };
  });
  const [name, setName] = useState('');
  const [incoming, setIncoming] = useState<JournalItem>();
  const [editing, setEditing] = useState<Trade>();
  const [message, setMessage] = useState(loaded.invalid ? 'Saved trade journal is invalid and has been preserved.' : '');
  const [storageMessage, setStorageMessage] = useState('');
  const [copied, setCopied] = useState('');
  const session = save.sessions.find((entry) => entry.id === save.selectedId);
  const portfolio = readSave('poe-companion:market-portfolio:v1:' + encodeURIComponent(league), (value) => parsePortfolio(value, league));
  const shopping = readSave('poe-companion:market-shopping:v1:' + encodeURIComponent(league), (value) => validateShopping(value, league));
  const pins = readSave('poe-companion:market-compare:v1:' + encodeURIComponent(league), validatePins);
  const candidates = [...(portfolio?.positions || []), ...shopping.baskets.flatMap((basket) => basket.lines), ...pins,
    ...save.sessions.flatMap((entry) => entry.trades.map((trade) => trade.item)), ...(incoming ? [incoming] : [])];
  const items = [...new Map(candidates.map(({ id, type, name }) => [journalItemKey({ id, type, name }), { id, type, name }])).values()]
    .sort((a, b) => a.name.localeCompare(b.name));
  const report = journalReport(session?.trades || []);

  useEffect(() => {
    if (!fromDetail) return;
    setIncoming({ id: fromDetail.id, type: fromDetail.type, name: [fromDetail.name, fromDetail.variant, fromDetail.corrupted ? 'Corrupted' : ''].filter(Boolean).join(' · ') });
    setEditing(undefined);
    onConsumeDetail();
  }, [fromDetail]);

  function persist(next: JournalSave) {
    const latest = readCurrent(key, league);
    if (loaded.invalid || latest.invalid || JSON.stringify(latest.saved) !== JSON.stringify(previousSave.current)) {
      setMessage('Trade journal changed or is unavailable. Reopen it before saving; existing records were preserved.');
      return false;
    }
    const validated = validateJournal(next, league);
    if (!validated) { setMessage('Check the entered values and session limits.'); return false; }
    previousSave.current = validated;
    setSave(validated);
    setStorageMessage(writeSave(key, validated));
    return true;
  }
  function updateSession(next: JournalSession) {
    return persist({ ...save, sessions: save.sessions.map((entry) => entry.id === next.id ? next : entry) });
  }
  function createSession() {
    if (!name.trim() || save.sessions.length >= MAX_JOURNAL_SESSIONS || loaded.invalid) return;
    if (save.sessions.some((entry) => entry.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase())) {
      setMessage('Choose a distinct session name.'); return;
    }
    const next = { id: crypto.randomUUID(), name: name.trim(), trades: [], undo: null };
    if (persist({ ...save, selectedId: next.id, sessions: [...save.sessions, next] })) {
      setName(''); setEditing(undefined); setMessage('New trade session created.');
    }
  }
  function record(trade: Trade) {
    if (!session) return;
    const next = putTrade(session, trade);
    if (!next) { setMessage('Trade is invalid or the record limit was reached.'); return; }
    if (updateSession(next)) { setMessage(editing ? 'Trade corrected.' : 'Trade recorded.'); setEditing(undefined); }
  }
  function undo() {
    if (session?.undo && updateSession(undoTrade(session))) { setEditing(undefined); setMessage('Last change undone.'); }
  }
  async function copyReport() {
    if (!session) return;
    const text = [session.name + ' · ' + league,
      ...report.groups.map((group) => `${unitName(group.quote)}: realized ${signed(group.matched ? group.realized : null)}, outstanding basis ${format(group.basis)}, unmatched sale units ${group.unmatched}`),
      ...report.positions.map((row) => `${row.item.name} · ${unitName(row.quote)} | realized ${signed(row.matched ? row.realized : null)} | ${row.outstanding} outstanding · basis ${format(row.basis)} | unmatched ${row.unmatched}`),
    ].join('\n');
    try { await navigator.clipboard.writeText(text); setMessage('Session P&L copied.'); }
    catch { setCopied(text); setMessage('Clipboard unavailable. Select the report below.'); }
  }

  return <section className="market-portfolio trade-journal" aria-label="Portfolio trade journal">
    <header className="portfolio-heading">
      <div><h2>Portfolio P&amp;L</h2><p>{league} · Recorded trades · FIFO cost basis</p></div>
      <Button size="sm" variant="ghost" onClick={onBack}>← Portfolio</Button>
      <Button size="sm" variant="outline" disabled={!session?.trades.length} onClick={copyReport}><Copy size={14}/> Copy report</Button>
    </header>
    <section className="portfolio-panel journal-context">
      {session && <label>Trade session
        <SpringSelect value={session.id} onChange={(event) => {
          if (persist({ ...save, selectedId: event.target.value })) setEditing(undefined);
        }}>{save.sessions.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</SpringSelect>
      </label>}
      <form onSubmit={(event) => { event.preventDefault(); createSession(); }}>
        <label>New session<input value={name} placeholder="Name trading session" maxLength={120} onChange={(event) => setName(event.target.value)} /></label>
        <Button size="sm" type="submit" disabled={!name.trim() || loaded.invalid || save.sessions.length >= MAX_JOURNAL_SESSIONS}>Create</Button>
      </form>
    </section>
    {(message || storageMessage) && <p role="status" className="portfolio-observations">{message} {storageMessage}</p>}
    {!!copied && <textarea className="journal-copy" aria-label="Copyable P&L report" rows={5} readOnly value={copied}/>}
    {report.groups.length ? <div className="journal-groups">
      {report.groups.map((group) => <article className="journal-group" key={group.quote}>
        <header><strong>{unitName(group.quote)}</strong><small>{group.records} recorded trades</small></header>
        <div className="journal-metrics">
          <div><span>Realized on matched sales</span><strong className={tone(group.matched ? group.realized : null)}>{signed(group.matched ? group.realized : null)}</strong><MiniLine values={group.timeline.map((entry) => entry.realized)} label="Cumulative recorded realized profit"/></div>
          <div><span>Outstanding basis</span><strong>{format(group.basis)}</strong><MiniLine values={group.timeline.map((entry) => entry.basis)} label="Recorded outstanding cost basis"/></div>
        </div>
        <div className="journal-coverage"><span>{group.matched} sold units matched</span><span>{group.outstanding} units outstanding</span>
          <span className={group.unmatched ? 'loss' : ''}>{group.unmatched} unmatched sale units</span></div>
        {!!group.unmatched && <p>{format(group.unmatchedProceeds)} sale proceeds excluded from realized results because recorded basis is missing.</p>}
      </article>)}
    </div> : <section className="portfolio-panel"><h3>No recorded activity</h3><p>Record manual buys and sells to establish a cost basis and realized results.</p></section>}
    {session && <section className="portfolio-panel journal-entry">
      <header className="portfolio-section-head"><h3>{editing ? 'Correct recorded trade' : 'Record trade'}</h3>
        <div><small>{session.trades.length}/{MAX_TRADES} records</small>{' '}
          <Button size="sm" variant="ghost" disabled={!session.undo || loaded.invalid} onClick={undo}><Undo2 size={15}/> Undo last</Button></div>
      </header>
      {items.length ? <TradeEditor key={JSON.stringify([session.id, editing?.id, incoming?.id])}
        items={items} existing={editing} preferred={incoming} quote={quote}
        disabled={loaded.invalid || (!editing && session.trades.length >= MAX_TRADES)} onSave={record} onCancel={() => setEditing(undefined)}/>
        : <p>Track an exact Market item in Portfolio, Shopping or Compare, or use Record trade on an item detail page.</p>}
    </section>}
    {!!report.positions.length && <section className="portfolio-panel">
      <h3>Recorded positions</h3>
      <div className="market-table-wrap journal-table-wrap"><table className="portfolio-table journal-table">
        <thead><tr><th>Item</th><th>Currency</th><th>Matched sold</th><th>Realized P&amp;L</th><th>Outstanding qty</th><th>Outstanding basis</th><th>Unmatched sold</th></tr></thead>
        <tbody>{report.positions.map((row) => <tr key={JSON.stringify([journalItemKey(row.item), row.quote])}>
          <td>{row.item.name}<small>{row.item.type}</small></td><td>{unitName(row.quote)}</td><td>{format(row.matched)}</td>
          <td className={tone(row.matched ? row.realized : null)}>{signed(row.matched ? row.realized : null)}</td>
          <td>{format(row.outstanding)}</td><td>{format(row.basis)}</td><td>{format(row.unmatched)}
            {!!row.unmatched && <small>{format(row.unmatchedProceeds)} proceeds excluded</small>}</td>
        </tr>)}</tbody>
      </table></div>
    </section>}
    {!!session?.trades.length && <section className="portfolio-panel">
      <h3>Transactions</h3>
      <div className="market-table-wrap journal-table-wrap"><table className="portfolio-table journal-table">
        <thead><tr><th>Recorded time</th><th>Item</th><th>Side</th><th>Qty</th><th>Unit value</th><th>Total</th><th>Realized</th><th>Action</th></tr></thead>
        <tbody>{[...session.trades].sort((a,b) => b.time - a.time).map((trade) => {
          const result = report.byTrade.get(trade.id);
          return <tr key={trade.id}>
            <td>{new Date(trade.time).toLocaleString()}</td><td>{trade.item.name}</td>
            <td className={trade.side === 'buy' ? 'loss' : 'gain'}>{trade.side === 'buy' ? 'Buy' : 'Sell'}</td>
            <td>{format(trade.quantity)}</td><td>{format(trade.unitPrice)}<small>{unitName(trade.quote)}</small></td>
            <td>{format(trade.quantity * trade.unitPrice)}</td><td className={tone(result?.realized ?? null)}>{signed(result?.realized ?? null)}
              {!!result?.unmatched && <small>{result.unmatched} unmatched</small>}</td>
            <td><Button size="xs" variant="outline" disabled={loaded.invalid} onClick={() => setEditing(trade)}>Correct</Button></td>
          </tr>;
        })}</tbody>
      </table></div>
    </section>}
    <p className="portfolio-footnote"> FIFO matches only earlier recorded purchases for the same exact item and currency within this league and session. Unmatched sales have unknown basis. Outstanding basis is recorded purchase cost, and no market valuation or currency conversion is inferred. </p>
  </section>;
}

function TradeEditor({ items, existing, preferred, quote, disabled, onSave, onCancel }: {
  items: JournalItem[]; existing?: Trade; preferred?: JournalItem; quote: string; disabled: boolean;
  onSave: (trade: Trade) => void; onCancel: () => void;
}) {
  const [itemKey, setItemKey] = useState(journalItemKey(existing?.item || preferred || items[0]));
  const [side, setSide] = useState<'buy' | 'sell'>(existing?.side || 'buy');
  const [quantity, setQuantity] = useState(String(existing?.quantity ?? 1));
  const [price, setPrice] = useState(existing ? String(existing.unitPrice) : '');
  const [unit, setUnit] = useState(existing?.quote || quote);
  const initialTime = new Date(existing?.time || Date.now());
  const [time, setTime] = useState(new Date(initialTime.getTime() - initialTime.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
  const item = items.find((entry) => journalItemKey(entry) === itemKey);
  const qty = parseAmount(quantity, true);
  const value = parseAmount(price);
  const timestamp = new Date(time).getTime();
  const valid = !!item && qty !== null && qty > 0 && value !== null && unit.trim() && Number.isFinite(timestamp) && timestamp > 0 && timestamp <= 253402300799999;
  return <form className="journal-editor" onSubmit={(event) => {
    event.preventDefault();
    if (valid && item && qty !== null && value !== null) onSave({
      id: existing?.id || crypto.randomUUID(), item, side, quantity: qty, unitPrice: value, quote: unit.trim(), time: timestamp,
    });
  }}>
    <label>Exact item
      <SpringSelect value={itemKey} onChange={(event) => setItemKey(event.target.value)}>
        {items.map((entry) => <option key={journalItemKey(entry)} value={journalItemKey(entry)}>{entry.name} · {entry.type}</option>)}
      </SpringSelect>
    </label>
    <label>Side<SpringSelect value={side} onChange={(event) => setSide(event.target.value === 'sell' ? 'sell' : 'buy')}>
      <option value="buy">Purchase</option><option value="sell">Sale</option>
    </SpringSelect></label>
    <label>Quantity<input inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
    <label>Paid / received per item<input inputMode="decimal" value={price} placeholder="Actual unit value" onChange={(event) => setPrice(event.target.value)} /></label>
    <label>Accounting currency<input value={unit} maxLength={120} placeholder="e.g. exalted-orb" list="trade-unit-options" onChange={(event) => setUnit(event.target.value)} />
      <datalist id="trade-unit-options">{[...new Set([quote, 'exalted-orb', 'divine-orb', 'chaos-orb'])].filter(Boolean).map((option) => <option value={option} key={option} />)}</datalist>
    </label>
    <label>Trade date and time<input type="datetime-local" value={time} onChange={(event) => setTime(event.target.value)} /></label>
    <div className="journal-entry-actions">
      <span>{qty !== null && value !== null ? format(qty * value) + ' ' + unitName(unit) + ' total' : 'Enter the actual negotiated value.'}</span>
      <Button type="submit" size="sm" disabled={disabled || !valid}>{existing ? 'Save correction' : 'Record trade'}</Button>
      {existing && <Button size="sm" type="button" variant="ghost" onClick={onCancel}>Cancel</Button>}
    </div>
  </form>;
}

function MiniLine({ values, label }: { values: number[]; label: string }) {
  const low = Math.min(0, ...values), high = Math.max(0, ...values);
  const span = high - low || 1;
  const x = (index: number) => values.length === 1 ? 74 : 3 + index / (values.length - 1) * 142;
  const y = (value: number) => 27 - (value - low) / span * 24;
  const path = values.map((value, index) => index ? 'H ' + x(index) + ' V ' + y(value) : 'M ' + x(0) + ' ' + y(value)).join(' ');
  const last = values.at(-1);
  return <svg className="journal-spark" viewBox="0 0 148 30" preserveAspectRatio="none" role="img" aria-label={label}>
    <title>{label} · recorded trade sequence</title>
    <line x1="3" x2="145" y1={y(0)} y2={y(0)} className="journal-spark-zero"/>
    <path d={path}/>{last !== undefined && <circle cx={x(values.length - 1)} cy={y(last)} r="2"/>}
  </svg>;
}
