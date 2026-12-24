import { useEffect, useState } from 'react';
import type { Item, Results } from '@legacy/market/model.ts';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { readSave } from '@/adapters/storage';
import { GuardedMarketStore, marketStorage } from './guarded-store';
import { parseAmount, positionFromItem, positionKey } from './portfolio-model';
import { frozenEstimate, mappingGroups, mappingStrategies, MAX_LINES, MAX_RUNS, measureRun, parseDelta, parseMappingSave } from './mapping-model';
import type { MappingLine, MappingRun, MappingSave } from './mapping-model';
import { Art, format, unitName, useMarket } from './shared';
import './portfolio.css';
import './mapping.css';

type Props = { league: string; quote: string };
const KEY = 'poe-companion:mapping-log:v1';
const canonical = (value: unknown) => JSON.stringify(value, (_key, row: unknown) =>
  row && typeof row === 'object' && !Array.isArray(row)
    ? Object.fromEntries(Object.entries(row).sort(([a], [b]) => a.localeCompare(b))) : row);
const signed = (value: number | null) => value === null ? '—' : (value > 0 ? '+' : '') + format(value);
const tone = (value: number | null) => value === null || value === 0 ? '' : value > 0 ? 'gain' : 'loss';
const duration = (elapsed: number) => {
  const seconds = Math.floor(elapsed / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0')).join(':');
};

export function MappingLog({ league, quote }: Props) {
  const [store] = useState(() => new GuardedMarketStore(marketStorage, KEY, value => {
    const parsed = parseMappingSave(value);
    if (value !== null && canonical(parsed) !== canonical(value)) throw new Error('Unreadable mapping log');
    return parsed;
  }, () => readSave(KEY, parseMappingSave)));
  const [save, setSave] = useState(() => store.value);
  const [conflict, setConflict] = useState(() => store.sessionOnly);
  const [notice, setNotice] = useState('');
  const [storageNotice, setStorageNotice] = useState(() => store.sessionOnly ? 'Storage unavailable or unreadable. Changes last for this session.' : '');
  const [now, setNow] = useState(Date.now());
  const [expanded, setExpanded] = useState('');
  const active = save.active;
  const [repeat, setRepeat] = useState<{ run: MappingRun; revision: number }>();

  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active?.started]);

  function persist(next: MappingSave) {
    const validated = parseMappingSave(next);
    if (validated.runs.length !== next.runs.length || validated.active?.id !== next.active?.id) {
      setNotice('The run could not be saved. Check the entered amounts.');
      return false;
    }
    const result = store.write(validated);
    if (result === 'conflict') {
      setConflict(true);
      setStorageNotice('Mapping log changed elsewhere. Reload it before saving; your current view remains available for export.');
      return false;
    }
    setSave(validated);
    if (result === 'session') setConflict(true);
    setStorageNotice(result === 'session' ? 'Storage unavailable or unreadable. Changes last for this session.' : '');
    return true;
  }

  function start(name: string, runLeague: string, denomination: string, cost: number | null) {
    const started = Date.now();
    setNow(started);
    if (!persist({ ...save, active: {
      id: crypto.randomUUID(), name, league: runLeague, quote: denomination,
      started, ended: null, entryCost: cost, lines: [],
    } })) return;
    setRepeat(undefined);
    setNotice('Run started.');
  }

  function repeatSetup(run: MappingRun) {
    if (active || save.runs.length >= MAX_RUNS) return;
    setRepeat((previous) => ({ run, revision: (previous?.revision || 0) + 1 }));
    setNotice('Previous setup copied. Review entry cost before starting.');
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.mapping-start input')?.focus());
  }

  function finish() {
    if (!active || save.runs.length >= MAX_RUNS) return;
    const ended = Math.max(active.started, Date.now());
    if (!persist({ version: 1, active: null, runs: [{ ...active, ended }, ...save.runs] })) return;
    setExpanded(active.id);
    setNotice('Run recorded with frozen item values.');
  }

  function exportLog() {
    const data = URL.createObjectURL(new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = data;
    link.download = 'poe2-mapping-log.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(data), 1000);
  }

  const updateActive = (run: MappingRun) => persist({ ...save, active: run });
  return (
    <section className="market-portfolio mapping-log" aria-label="Mapping profit log">
      <header className="portfolio-heading">
        <div>
          <h2>Mapping profit log</h2>
          <p>Track map sessions, account for loot and consumed items, and compare earned value per hour.</p>
        </div>
        <Button size="sm" variant="outline" disabled={!active && !save.runs.length} onClick={exportLog}>Export JSON</Button>
      </header>
      {active ? (
        <ActiveRun key={active.id} run={active} now={now} marketLeague={league}
          onUpdate={updateActive} onFinish={finish} />
      ) : (
        <StartForm key={JSON.stringify([league, quote, repeat?.revision])} league={league} quote={quote} template={repeat?.run} disabled={save.runs.length >= MAX_RUNS}
          onStart={start} />
      )}
      {notice && <p className="portfolio-observations" role="status">{notice}</p>}
      {storageNotice && <p className="portfolio-observations" role="status">{storageNotice}</p>}
      {conflict && <Button variant="outline" size="sm" onClick={() => {
        if (!store.reload()) { setStorageNotice('Could not reload the saved mapping log. Your current view is still available for export.'); return; }
        setSave(store.value); setConflict(false); setStorageNotice('Loaded the latest mapping log.');
      }}>Reload saved mapping log</Button>}
      <section className="portfolio-panel">
        <header className="portfolio-section-head">
          <h3>Recorded performance</h3><small>{save.runs.length}/{MAX_RUNS} runs</small>
        </header>
        {!save.runs.length ? <p>Finish a run to see its profit and hourly result.</p> : (
          <>
            <div className="mapping-groups">
              {mappingGroups(save.runs).map((group) => (
                <article key={JSON.stringify([group.league, group.quote])} className="mapping-group">
                  <div>{group.league} · {unitName(group.quote)}</div>
                  <strong className={tone(group.perHour)}>{signed(group.perHour)} / hr</strong>
                  <span>{signed(group.profit)} total · {duration(group.totalElapsed)} logged</span>
                  <small>{group.complete}/{group.count} runs fully valued · {group.unknown} unknown amounts</small>
                </article>
              ))}
            </div>
            <StrategyPlanner runs={save.runs} disabled={!!active || save.runs.length >= MAX_RUNS} onRepeat={repeatSetup} />
            <div className="mapping-run-list">
              {save.runs.map((run) => {
                const result = measureRun(run);
                return (
                  <article key={run.id} className="mapping-record">
                    <button type="button" className="mapping-record-button" aria-expanded={run.id === expanded}
                      onClick={() => setExpanded(expanded === run.id ? '' : run.id)}>
                      <span><strong>{run.name}</strong><small>{new Date(run.started).toLocaleString()} · {run.league}</small></span>
                      <span>{duration(result.elapsed)}<small>Elapsed</small></span>
                      <span className={tone(result.profit)}>{signed(result.profit)}<small>{unitName(run.quote)}</small></span>
                      <span className={tone(result.perHour)}>{signed(result.perHour)}<small>per hour</small></span>
                      <span>{run.id === expanded ? '▾' : '▸'}</span>
                    </button>
                    {run.id === expanded && (
                      <div className="mapping-record-details">
                        <p>Known loot {format(result.knownLoot)} · Consumed {format(result.knownConsumed)} · Entry {format(run.entryCost)}
                          {' · '}{result.unknown} unpriced deltas</p>
                        <Button size="sm" variant="outline" disabled={!!active || save.runs.length >= MAX_RUNS} onClick={() => repeatSetup(run)}>Repeat setup</Button>
                        <LineTable lines={run.lines} />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>
      <p className="portfolio-footnote">Elapsed time uses wall-clock time, including periods away from the app. Profit subtracts entry costs and consumed item values. Hourly group totals use complete runs only, weighted by their elapsed time. Cached estimates are frozen at entry.</p>
    </section>
  );
}

function StartForm({ league, quote, template, disabled, onStart }: Props & {
  template?: MappingRun; disabled: boolean; onStart: (name: string, league: string, quote: string, cost: number | null) => void;
}) {
  const [name, setName] = useState(template?.name || '');
  const [runLeague, setLeague] = useState(template?.league || league || 'Manual');
  const [currency, setCurrency] = useState(template?.quote || quote || '');
  const [cost, setCost] = useState(template?.entryCost != null ? String(template.entryCost) : '');
  const parsedCost = parseAmount(cost);
  const valid = name.trim() && runLeague.trim() && currency.trim() && (!cost.trim() || parsedCost !== null);
  return (
    <form className="portfolio-panel mapping-start" onSubmit={(event) => {
      event.preventDefault();
      if (valid) onStart(name.trim(), runLeague.trim(), currency.trim(), parsedCost);
    }}>
      <h3>{template ? 'Repeat mapping setup' : 'New mapping run'}</h3>
      <div className="mapping-start-fields portfolio-editor-grid">
        <label>Map / strategy<input value={name} maxLength={120} placeholder="T15 waystone, breach…" onChange={(e) => setName(e.target.value)} /></label>
        <label>League<input value={runLeague} maxLength={100} onChange={(e) => setLeague(e.target.value)} /></label>
        <label>Accounting currency<input value={currency} maxLength={100} placeholder="e.g. exalted-orb" onChange={(e) => setCurrency(e.target.value)} /></label>
        <label>Entry cost<input value={cost} inputMode="decimal" placeholder="Unknown (0 if free)" onChange={(e) => setCost(e.target.value)} /></label>
      </div>
      <Button type="submit" size="sm" disabled={disabled || !valid}>Start run</Button>
      {disabled && <p>Log capacity reached. Export completed runs to preserve a copy.</p>}
    </form>
  );
}

function ActiveRun({ run, now, marketLeague, onUpdate, onFinish }: {
  run: MappingRun; now: number; marketLeague: string; onUpdate: (run: MappingRun) => boolean; onFinish: () => void;
}) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Item>();
  const [entryCost, setEntryCost] = useState(run.entryCost === null ? '' : String(run.entryCost));
  const parsedCost = parseAmount(entryCost);
  const validCost = !entryCost.trim() || parsedCost !== null;
  const costUncommitted = parsedCost !== run.entryCost || !validCost;
  const result = measureRun(run, now);
  const cacheAvailable = !!marketLeague && marketLeague === run.league;
  const search = useMarket<Results>(cacheAvailable && query.trim() ? 'overview' : '', {
    league: marketLeague, quote: run.quote, q: query.trim(), sort: 'volume', dir: 'desc', limit: '12',
  });
  function add(line: MappingLine) {
    if (run.lines.length >= MAX_LINES) return false;
    if (!onUpdate({ ...run, lines: [...run.lines, line] })) return false;
    setPicked(undefined);
    setQuery('');
    return true;
  }
  return (
    <>
      <section className="portfolio-panel mapping-active">
        <header className="portfolio-section-head">
          <div><h3>{run.name}</h3><small>{run.league} · {unitName(run.quote)} · Active run</small></div>
          <strong className="mapping-clock">{duration(result.elapsed)}</strong>
          <Button size="sm" onClick={onFinish} disabled={costUncommitted}>Stop &amp; record</Button>
        </header>
        <div className="portfolio-metrics">
          <div><span>Known loot</span><strong>{format(result.knownLoot)}</strong><small>{result.unknown} unpriced deltas</small></div>
          <div><span>Known consumed</span><strong>{format(result.knownConsumed)}</strong><small>From negative item deltas</small></div>
          <div><span>Projected profit</span><strong className={tone(result.profit)}>{signed(result.profit)}</strong><small>After entry cost</small></div>
          <div><span>Projected / hour</span><strong className={tone(result.perHour)}>{signed(result.perHour)}</strong><small>{run.entryCost === null ? 'Entry cost unknown' : 'Using elapsed time'}</small></div>
        </div>
      </section>
      <div className="portfolio-workbench">
        <section className="portfolio-panel">
          <h3>Record item delta</h3>
          <p>Enter positive loot quantities and negative consumed quantities. Cache prices are captured at entry, with their observation times.</p>
          {cacheAvailable ? (
            <>
              <input className="portfolio-search" type="search" aria-label="Find mapping loot" placeholder="Find cached item"
                value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)} />
              {query.trim() && (
                <div className="portfolio-results">
                  {search.loading && <p>Searching cache…</p>}
                  {search.error && <p role="alert">{search.error}</p>}
                  {!search.loading && !search.error && !search.data?.items.length && <p>No cached matches. Enter an item manually below.</p>}
                  {search.data?.items.map((item) => (
                    <button type="button" key={positionKey(item)} onClick={() => setPicked(item)}>
                      <Art item={item} size={28} /><span>{positionFromItem(item).name}<small>{item.type}</small></span>
                      <strong>{format(item.price)}</strong>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : <p>Manual entries are available. Select the matching Market league for cache search.</p>}
          {picked && <Button size="xs" variant="ghost" onClick={() => setPicked(undefined)}>Enter a different manual item</Button>}
          <LineForm key={picked ? positionKey(picked) : 'manual'} item={picked} quote={run.quote}
            disabled={run.lines.length >= MAX_LINES} onAdd={add} />
        </section>
        <section className="portfolio-panel">
          <h3>Entry cost</h3>
          <p>Use this for maps, tablets and other fixed expenses. Record consumed loot as negative deltas if it is not included here.</p>
          <form className="mapping-entry-cost" onSubmit={(event) => {
            event.preventDefault();
            if (validCost) onUpdate({ ...run, entryCost: parsedCost });
          }}>
            <label>{unitName(run.quote)}
              <input value={entryCost} placeholder="Unknown" inputMode="decimal" onChange={(e) => setEntryCost(e.target.value)} />
            </label>
            <Button type="submit" size="sm" variant="outline" disabled={!validCost || !costUncommitted}>Save cost</Button>
          </form>
          {costUncommitted && <small>Save the entry cost before stopping the run.</small>}
          <p>Unknown values remain explicit and prevent a complete profit calculation. A manual price of 0 is an explicit zero-value estimate.</p>
        </section>
      </div>
      <section className="portfolio-panel">
        <h3>Run ledger <small>{run.lines.length}/{MAX_LINES}</small></h3>
        <LineTable lines={run.lines} onRemove={(key) => onUpdate({ ...run, lines: run.lines.filter((line) => line.key !== key) })} />
      </section>
    </>
  );
}

function LineForm({ item, quote, disabled, onAdd }: {
  item?: Item; quote: string; disabled: boolean; onAdd: (line: MappingLine) => boolean;
}) {
  const cached = item ? frozenEstimate(item, quote) : { source: 'unknown' as const, price: null, observed: null };
  const [name, setName] = useState(item ? positionFromItem(item).name : '');
  const [quantity, setQuantity] = useState('1');
  const [mode, setMode] = useState(item ? cached.source : 'manual');
  const [price, setPrice] = useState('');
  const delta = parseDelta(quantity);
  const manual = parseAmount(price);
  const valid = name.trim() && delta !== null && (mode !== 'manual' || manual !== null) &&
    (mode !== 'cache' || cached.price !== null);
  return (
    <form className="portfolio-editor" onSubmit={(event) => {
      event.preventDefault();
      if (!valid || delta === null) return;
      const estimate = mode === 'cache' ? cached : mode === 'manual'
        ? { price: manual, source: 'manual' as const, observed: null }
        : { price: null, source: 'unknown' as const, observed: null };
      if (!onAdd({ key: crypto.randomUUID(), name: name.trim(), quantity: delta, ...estimate,
        itemId: item?.id, itemType: item?.type })) return;
      if (!item) { setName(''); setQuantity('1'); setPrice(''); }
    }}>
      <div className="portfolio-editor-grid">
        <label>Item name<input value={name} readOnly={!!item} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
        <label>Quantity delta<input value={quantity} inputMode="numeric" onChange={(e) => setQuantity(e.target.value)} /></label>
        <label>Valuation
          <SpringSelect value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
            {cached.price !== null && <option value="cache">Frozen cache estimate</option>}
            <option value="manual">Manual unit value</option>
            <option value="unknown">Unknown</option>
          </SpringSelect>
        </label>
        {mode === 'manual' && <label>Value per item<input value={price} inputMode="decimal" placeholder={unitName(quote)} onChange={(e) => setPrice(e.target.value)} /></label>}
        {mode === 'cache' && <label>Frozen unit value<strong>{format(cached.price)} {unitName(quote)}</strong>
          <small>{cached.observed && new Date(cached.observed).toLocaleString()}</small></label>}
      </div>
      <Button type="submit" size="sm" disabled={!valid || disabled}>Add delta</Button>
    </form>
  );
}

function LineTable({ lines, onRemove }: { lines: MappingLine[]; onRemove?: (key: string) => void }) {
  return lines.length ? (
    <div className="market-table-wrap mapping-table-wrap">
      <table className="portfolio-table mapping-table">
        <thead><tr><th>Item</th><th>Quantity Δ</th><th>Unit value</th><th>Net value</th><th>Source</th>{onRemove && <th>Actions</th>}</tr></thead>
        <tbody>{lines.map((line) => (
          <tr key={line.key}>
            <td>{line.name}</td><td>{signed(line.quantity)}</td><td>{format(line.price)}</td>
            <td className={tone(line.price === null ? null : line.price * line.quantity)}>{signed(line.price === null ? null : line.price * line.quantity)}</td>
            <td>{line.source === 'cache' ? 'Frozen cache' : line.source === 'manual' ? 'Manual' : 'Unknown'}
              {line.observed !== null && <small>{new Date(line.observed).toLocaleString()}{Date.now() - line.observed > 7_200_000 && ' · older than 2h'}</small>}</td>
            {onRemove && <td><Button size="xs" variant="ghost" aria-label={'Remove ' + line.name} onClick={() => onRemove(line.key)}>Remove</Button></td>}
          </tr>
        ))}</tbody>
      </table>
    </div>
  ) : <p>No item deltas recorded.</p>;
}

function StrategyPlanner({ runs, disabled, onRepeat }: {
  runs: MappingRun[]; disabled: boolean; onRepeat: (run: MappingRun) => void;
}) {
  const [windowSize, setWindowSize] = useState(5);
  const strategies = mappingStrategies(runs, windowSize);
  const scopes = [...new Set(strategies.map((row) => JSON.stringify([row.league, row.quote])))];
  const bound = (value: number | null) => value === null ? '—' : duration(value);
  const percent = (value: number | null) => value === null ? '—' : signed(value) + '%';
  return (
    <section className="mapping-strategies" aria-label="Mapping strategy planner">
      <header className="portfolio-section-head">
        <div><h3>Strategy planner</h3><small>Compare repeated map / strategy labels using recorded runs.</small></div>
        <label className="mapping-strategy-window">
          Rolling window
          <SpringSelect aria-label="Rolling strategy window" value={String(windowSize)} onChange={(event) => setWindowSize(Number(event.target.value))}>
            <option value="3">Last 3 runs</option>
            <option value="5">Last 5 runs</option>
            <option value="10">Last 10 runs</option>
            <option value={String(MAX_RUNS)}>All runs</option>
          </SpringSelect>
        </label>
      </header>
      {scopes.map((scope) => {
        const scoped = strategies.filter((row) => JSON.stringify([row.league, row.quote]) === scope)
          .sort((a, b) => (b.rollingPerHour ?? -Infinity) - (a.rollingPerHour ?? -Infinity) || a.label.localeCompare(b.label));
        const { league, quote } = scoped[0];
        return (
          <section className="mapping-strategy-scope" key={scope}>
            <h4>{league} · {unitName(quote)}</h4>
            <div className="mapping-strategy-table-wrap">
              <table className="portfolio-table mapping-strategy-table">
                <thead><tr>
                  <th>Strategy</th><th>Rolling / hr</th><th>Profit / run</th>
                  <th>ROI</th><th>Break-even entry</th><th>Run duration</th><th>Setup</th>
                </tr></thead>
                <tbody>{scoped.map((row) => (
                  <tr key={row.key}>
                    <td><strong>{row.label}</strong><small>{row.complete}/{row.runs} fully valued · {row.profitable}/{row.complete} profitable</small></td>
                    <td><strong className={tone(row.rollingPerHour)}>{signed(row.rollingPerHour)}</strong>
                      <small>{row.rollingComplete}/{row.rollingCount} timed, priced</small>
                      <small>All-time median {signed(row.hourly.median)} · n={row.hourly.count}</small><small>{signed(row.hourly.low)} to {signed(row.hourly.high)}</small>
                    </td>
                    <td><strong className={tone(row.profit.median)}>{signed(row.profit.median)} median</strong>
                      <small>Worst {signed(row.profit.low)} · Best {signed(row.profit.high)}</small>
                      <small>n={row.profit.count}</small></td>
                    <td><strong className={tone(row.returns.median)}>{percent(row.returns.median)} median</strong>
                      <small>{percent(row.returns.low)} to {percent(row.returns.high)}</small><small>n={row.returns.count}</small></td>
                    <td><strong className={tone(row.breakEven.median)}>{signed(row.breakEven.median)} median</strong>
                      <small>{signed(row.breakEven.low)} to {signed(row.breakEven.high)}</small>
                      <small>n={row.breakEven.count}</small></td>
                    <td><strong>{bound(row.duration.median)}</strong>
                      <small>{bound(row.duration.low)} to {bound(row.duration.high)}</small>
                      <small>n={row.duration.count}</small></td>
                    <td><Button size="xs" variant="outline" disabled={disabled} onClick={() => onRepeat(row.latest)}>Repeat latest</Button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </section>
        );
      })}
      <p className="portfolio-footnote">Rolling rate uses total profit divided by elapsed time for fully valued runs inside the selected recent window. Break-even entry is priced loot minus consumed materials, before the fixed entry cost. ROI divides profit by total known entry and consumed costs when positive. Unknown values are excluded with sample counts shown.</p>
    </section>
  );
}
