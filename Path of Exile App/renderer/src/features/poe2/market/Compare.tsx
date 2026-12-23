import { useContext, useEffect, useMemo, useState } from 'react';
import type { Item, Results, Series } from '@legacy/market/model.ts';
import { Button } from '@/components/ui/button';
import { compareKey, alignCompare, comparePath, compareValue, COMPARE_LIMIT, HOUR, pinFromItem } from './compare-model';
import type { ComparePin } from './compare-model';
import { format, read, Revision, unitName, useMarket } from './shared';
import './compare.css';

type Props = {
  league: string;
  quote: string;
  pins: ComparePin[];
  add: (item: Item) => void;
  remove: (pin: ComparePin) => void;
  notice: string;
};
type Mode = 'percent' | 'price';
const DAYS = [1, 7, 14, 30, 90];
const COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--fire)'];
const DASHES = ['none', '8 4', '3 3', '10 4 2 4', '2 5'];
const LEFT = 79, RIGHT = 920, TOP = 22, BOTTOM = 262;

function useComparisonData(league: string, quote: string, pins: ComparePin[], days: number) {
  const revision = useContext(Revision);
  const identities = JSON.stringify(pins.map(({ type, id }) => ({ type, id })));
  const key = JSON.stringify([league, quote, identities, days, revision]);
  const [snapshot, setSnapshot] = useState<{ key: string; series: Map<string, Series>; errors: Map<string, string> }>();
  useEffect(() => {
    if (!league || !quote || !pins.length) return;
    const controller = new AbortController();
    const to = Date.now();
    const from = to - days * 24 * HOUR;
    const queue = JSON.parse(identities) as Pick<ComparePin, 'type' | 'id'>[];
    const series = new Map<string, Series>();
    const errors = new Map<string, string>();
    void Promise.all(queue.map(async (pin) => {
      try {
        const data = await read<Series>('series?' + new URLSearchParams({
          league, quote, type: pin.type, id: pin.id, source: 'local', from: String(from), to: String(to),
        }), { signal: controller.signal });
        series.set(compareKey(pin), data);
      } catch (error) {
        if (!controller.signal.aborted) errors.set(compareKey(pin), error instanceof Error ? error.message : 'Unavailable');
      }
    })).then(() => {
      if (!controller.signal.aborted) setSnapshot({ key, series, errors });
    });
    return () => controller.abort();
  }, [key]);
  return snapshot?.key === key ? { ...snapshot, loading: false } : {
    series: new Map<string, Series>(), errors: new Map<string, string>(), loading: !!league && !!quote && !!pins.length,
  };
}

export function Compare({ league, quote, pins, add, remove, notice }: Props) {
  const [days, setDays] = useState(7);
  const [mode, setMode] = useState<Mode>('percent');
  const [query, setQuery] = useState('');
  const [activeTime, setTime] = useState<number>();
  const search = useMarket<Results>(query.trim() ? 'overview' : '', {
    league, quote, q: query.trim(), sort: 'volume', dir: 'desc', limit: '12',
  });
  const data = useComparisonData(league, quote, pins, days);
  const alignment = useMemo(() => alignCompare(pins, data.series, quote), [pins, data.series, quote]);
  const { aligned, baseline, matched } = alignment;
  const visible = aligned.filter((bucket) => mode === 'price' || (baseline && bucket.time >= baseline.time));
  const series = pins.map((pin, index) => {
    const key = compareKey(pin);
    const values = visible.map((bucket) => ({ time: bucket.time, value: compareValue(bucket, key, mode, baseline) }));
    const nonempty = values.filter((entry) => entry.value !== null);
    return { pin, key, color: COLORS[index], dash: DASHES[index], values, nonempty };
  });
  const values = series.flatMap((entry) => entry.nonempty.map((point) => point.value!));
  const canPlot = pins.length >= 2 && !!values.length && !!visible.length;
  const low = values.length ? Math.min(...values) : 0;
  const high = values.length ? Math.max(...values) : 1;
  const pad = high === low ? Math.max(Math.abs(high) * .05, 1) : (high - low) * .05;
  const minY = mode === 'price' ? Math.max(0, low - pad) : low - pad;
  const maxY = high + pad;
  const first = visible[0]?.time ?? 0;
  const last = visible.at(-1)?.time ?? first;
  const x = (time: number) => leftRight(time, first, last);
  const y = (value: number) => BOTTOM - (value - minY) / (maxY - minY) * (BOTTOM - TOP);
  const selected = activeTime === undefined ? undefined : visible.find((bucket) => bucket.time === activeTime);
  const unit = mode === 'percent' ? '%' : unitName(quote);
  const display = (value: number | null) =>
    value === null ? '—' : mode === 'percent' ? (value > 0 ? '+' : '') + format(value) + '%' : format(value);

  return (
    <section className="market-compare" aria-label="Market chart comparison">
      <header className="compare-heading">
        <div><h2>Compare price history</h2><p>{league} · {unitName(quote)} · {pins.length}/{COMPARE_LIMIT} pinned</p></div>
      </header>
      <div className="compare-builder">
        <div className="compare-pins">
          {pins.map((pin, index) => (
            <div key={compareKey(pin)} className="compare-pin">
              <i style={{ background: COLORS[index] }} aria-hidden="true" />
              <span><strong>{pin.name}</strong><small>{pin.type}</small></span>
              <Button size="icon-xs" variant="ghost" aria-label={'Remove ' + pin.name}
                title="Remove pin" onClick={() => remove(pin)}>×</Button>
            </div>
          ))}
          {!pins.length && <p>Pin items from a Market detail page or search the cached listings.</p>}
        </div>
        <div className="compare-search">
          <input type="search" value={query} placeholder="Add a market item" aria-label="Find items to compare"
            maxLength={100} onChange={(event) => setQuery(event.target.value)} />
          {query.trim() && (
            <div className="compare-search-results">
              {search.loading && <p>Searching cache…</p>}
              {search.error && <p>{search.error}</p>}
              {!search.loading && !search.error && !search.data?.items.length && <p>No cached matches.</p>}
              {search.data?.items.map((item) => {
                const found = pins.some((pin) => compareKey(pin) === compareKey(item));
                return <div key={compareKey(item)}><span>{pinFromItem(item).name}<small>{item.type}</small></span>
                  <Button size="xs" variant="outline" disabled={found || pins.length >= COMPARE_LIMIT}
                    onClick={() => add(item)}>{found ? 'Pinned' : 'Pin'}</Button></div>;
              })}
            </div>
          )}
        </div>
      </div>
      {notice && <p className="compare-note" role="status">{notice}</p>}
      <div className="compare-toolbar">
        <div className="market-range" role="group" aria-label="Compare valuation mode">
          <button type="button" aria-pressed={mode === 'percent'} onClick={() => { setMode('percent'); setTime(undefined); }}>Percent change</button>
          <button type="button" aria-pressed={mode === 'price'} onClick={() => { setMode('price'); setTime(undefined); }}>Exact price</button>
        </div>
        <div className="market-range" role="group" aria-label="Compare chart range">
          {DAYS.map((day) => <button key={day} type="button" aria-pressed={days === day}
            onClick={() => { setDays(day); setTime(undefined); }}>{day === 1 ? '24H' : day + 'D'}</button>)}
        </div>
        <small>{data.loading ? 'Reading cache…' : matched + ' shared observation hours'}</small>
      </div>
      {!quote && <p className="compare-note" role="status">A comparable cached currency is required for chart prices.</p>}
      {pins.length < 2 && <p className="compare-note">Pin at least two items to compare their price histories.</p>}
      {pins.length >= 2 && !data.loading && mode === 'percent' && !baseline && (
        <p className="compare-note">No hour has a valid estimate for every pinned item. Choose exact price to inspect available observations.</p>
      )}
      {pins.length >= 2 && mode === 'price' && !data.loading && !values.length && <p className="compare-note">No comparable cached price observations in this range.</p>}
      {canPlot && (
        <div className="compare-plot">
          <svg viewBox="0 0 940 300" role="img" tabIndex={0}
            aria-label={'Comparison chart in ' + unit + '. Use left and right arrows, Home and End to inspect observation hours.'}
            onKeyDown={(event) => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
              event.preventDefault();
              const index = visible.findIndex((bucket) => bucket.time === activeTime);
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? visible.length - 1 :
                index < 0 ? 0 : Math.max(0, Math.min(visible.length - 1, index + (event.key === 'ArrowRight' ? 1 : -1)));
              setTime(visible[next].time);
            }}
            onPointerMove={(event) => {
              const matrix = event.currentTarget.getScreenCTM();
              if (!matrix) return;
              const cursor = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()).x;
              const nearest = visible.reduce((best, bucket) => Math.abs(x(bucket.time) - cursor) < Math.abs(x(best.time) - cursor) ? bucket : best);
              setTime(nearest.time);
            }}>
            {[0, 1, 2, 3, 4].map((index) => {
              const value = maxY - index / 4 * (maxY - minY);
              return <g key={index}>
                <line className="compare-grid" x1={LEFT} x2={RIGHT} y1={y(value)} y2={y(value)} />
                <text className="compare-axis" x={LEFT - 8} y={y(value) + 4} textAnchor="end">{format(value)}{mode === 'percent' && '%'}</text>
              </g>;
            })}
            {mode === 'percent' && minY <= 0 && maxY >= 0 && <line className="compare-zero" x1={LEFT} x2={RIGHT} y1={y(0)} y2={y(0)} />}
            {[first, first + (last - first) / 2, last].filter((time, index, dates) => dates.indexOf(time) === index)
              .map((time, index, all) => <text key={time} className="compare-axis" x={x(time)} y={BOTTOM + 23}
                textAnchor={all.length === 1 ? 'middle' : index === 0 ? 'start' : index === all.length - 1 ? 'end' : 'middle'}>
                {days === 1 ? new Date(time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
              </text>)}
            {series.map((entry) => <g key={entry.key} style={{ color: entry.color }}>
              <path d={comparePath(entry.values, x, y)} strokeDasharray={entry.dash} className="compare-series-line" />
              {entry.nonempty.filter((point, index, all) => all.length < 65 ||
                (all[index - 1]?.time !== point.time - HOUR && all[index + 1]?.time !== point.time + HOUR)).map((point) => (
                <circle key={point.time} cx={x(point.time)} cy={y(point.value!)} r="2.8" className="compare-series-dot" />
              ))}
            </g>)}
            {selected && <g>
              <line className="compare-cursor" x1={x(selected.time)} x2={x(selected.time)} y1={TOP} y2={BOTTOM} />
              {series.map((entry) => {
                const value = compareValue(selected, entry.key, mode, baseline);
                return value === null ? null : <circle key={entry.key} cx={x(selected.time)} cy={y(value)} r="5"
                  fill={entry.color} stroke="var(--market-bg)" strokeWidth="2" />;
              })}
            </g>}
          </svg>
          <div className="compare-inspection" aria-live="polite">
            <strong>{selected ? new Date(selected.time).toLocaleString() + ' (hour)' : 'Inspect an observation hour'}</strong>
            {selected && series.map((entry) => {
              const observation = selected.observations.get(entry.key);
              return <span key={entry.key}><i style={{ background: entry.color }} />
                <b>{entry.pin.name}</b> {display(compareValue(selected, entry.key, mode, baseline))}
                {observation && <small>{format(observation.price)} {unitName(quote)} · {new Date(observation.time).toLocaleTimeString()}</small>}
              </span>;
            })}
            {!selected && <small>Hover over the chart or focus it and use arrow keys.</small>}
          </div>
        </div>
      )}
      <div className="compare-legend">
        {series.map((entry) => <article key={entry.key}>
          <header><i style={{ background: entry.color }} /><strong>{entry.pin.name}</strong></header>
          <div className="compare-legend-value">{display(entry.nonempty.at(-1)?.value ?? null)}</div>
          <small>{entry.nonempty.length} observations{entry.nonempty.length ? ' · latest ' + new Date(entry.nonempty.at(-1)!.time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''}</small>
          {data.errors.has(entry.key) && <small>{data.errors.get(entry.key)}</small>}
        </article>)}
      </div>
      <p className="compare-note">{mode === 'percent' && baseline ? 'Baseline: ' + new Date(baseline.time).toLocaleString() + ' (first hourly bucket shared by every pinned item). ' : ''}
        Comparisons use the latest actual local observation in each matching UTC hourly bucket and a single accounting currency. Missing observations leave gaps.</p>
    </section>
  );
}

function leftRight(time: number, first: number, last: number) {
  return first === last ? (LEFT + RIGHT) / 2 : LEFT + (time - first) / (last - first) * (RIGHT - LEFT);
}
