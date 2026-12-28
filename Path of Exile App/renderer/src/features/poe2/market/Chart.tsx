import { useContext, useMemo, useRef, useState } from 'react';
import type { Item, Point, Series } from '@legacy/market/model.ts';
import { Revision, format, useMarket, unitName } from './shared';
import { pathFor } from './chart-model';

const DAY = 86_400_000;
const windows = [1, 3, 7, 14, 30, 90] as const;
type WindowDays = (typeof windows)[number];

export function Spark({ item }: { item: Item }) {
  const points = (item.trend ?? []).map((value, i, all) => ({
    time: i,
    value: value == null ? null : value,
  }));
  const { path } = pathFor(points, 112, 28, 2, 1);
  const description =
    'Recent relative trend · ' +
    (item.pair ? 'pair with ' + item.pair : 'poe.ninja') +
    ' · undated samples';
  return path && points.filter((p) => p.value != null).length > 1 ? (
    <svg
      className="market-spark"
      viewBox="0 0 112 28"
      preserveAspectRatio="none"
      role="img"
      aria-label={description}
    >
      <title>{description}</title>
      <path d={path} />
    </svg>
  ) : (
    <span className="market-spark-empty" aria-label="No trend history">
      —
    </span>
  );
}

function recentRange(days: WindowDays, to: number) {
  return { from: String(Math.max(0, to - days * DAY)), to: String(to) };
}

function rangeFor(
  days: WindowDays | 'league' | 'custom',
  customFrom: string,
  customTo: string,
  to = Date.now(),
) {
  if (days === 'league') return { from: '0', to: String(to) };
  if (days === 'custom')
    return {
      from: String(new Date(customFrom).getTime()),
      to: String(new Date(customTo).getTime() + DAY - 1),
    };
  return recentRange(days, to);
}

// Provider trends have no timestamps. Use the same dated observations as the expanded chart.
export function WatchTrend({
  item,
  league,
  days,
}: {
  item: Item;
  league: string;
  days: WindowDays;
}) {
  const { data, loading, error } = useMarket<Series>('series', {
    league,
    type: item.type,
    id: item.id,
    quote: item.primary,
    ...recentRange(days, item.time),
    source: 'local',
  });
  const { path, coords } = pathFor(data?.points ?? [], 116, 30, 4, data?.step);
  if (coords.length < 2) {
    const reason = loading ? 'Loading history' : error || 'Not enough observations for this range';
    return (
      <span className="market-muted" title={reason} aria-label={reason}>
        —
      </span>
    );
  }
  const label =
    days + 'D price trend · ' + coords.length + ' observations in ' + unitName(item.primary);
  return (
    <svg className="watch-trend" viewBox="0 0 116 30" role="img" aria-label={label}>
      <title>{label}</title>
      <path d={path} />
      {coords.map(({ x, y, point }, index) => {
        const last = index === coords.length - 1;
        const gap = (data?.step ?? 0) * 1.5;
        const isolated =
          (!index || point.time - coords[index - 1].point.time > gap) &&
          (last || coords[index + 1].point.time - point.time > gap);
        return last || isolated ? <circle key={index} cx={x} cy={y} r={last ? 2.6 : 1.5} /> : null;
      })}
    </svg>
  );
}

export function Chart({
  item,
  league,
  onDetails,
  watchPeriod,
}: {
  item: Item;
  league: string;
  onDetails?: () => void;
  watchPeriod?: WindowDays;
}) {
  const [days, setDays] = useState<WindowDays | 'league' | 'custom'>(watchPeriod ?? 7);
  const [source, setSource] = useState<'local' | 'ggg'>('local');
  const [customFrom, setCustomFrom] = useState(() =>
    new Date(Date.now() - 7 * DAY).toISOString().slice(0, 10),
  );
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState(0);
  const expanded = useRef<HTMLDialogElement>(null);
  const revision = useContext(Revision);
  const [activity, setActivity] = useState(false);
  const params = useMemo(
    () => ({
      league,
      type: item.type,
      id: item.id,
      quote: item.primary,
      ...rangeFor(
        days,
        customFrom,
        customTo,
        watchPeriod && source === 'local' ? item.time : undefined,
      ),
      source,
    }),
    [
      customFrom,
      customTo,
      days,
      watchPeriod,
      item.id,
      item.primary,
      item.time,
      item.type,
      league,
      source,
      revision,
    ],
  );
  const { data, error, loading } = useMarket<Series>('series', params);
  const points = useMemo(
    () => (data?.points ?? []).map((p) => (activity ? { ...p, value: p.activity ?? null } : p)),
    [data, activity],
  );
  const unit = unitName(activity ? data?.activityUnit : data?.unit);
  const usable = points.filter((point) => point.value != null);
  const filtered = useMemo(() => {
    if (zoom === 1 || !points.length) return points;
    const end = Math.max(
      1,
      Math.min(points.length, points.length + Math.round(pan * points.length * 0.1)),
    );
    const count = Math.max(2, Math.round(points.length / zoom));
    return points.slice(Math.max(0, end - count), Math.max(0, end));
  }, [pan, points, zoom]);
  const step = data?.step === DAY ? DAY : 3600000;
  const { path, coords } = pathFor(filtered, 800, 220, 16, step);
  const visible = coords.map((c) => c.point.value as number);
  const [active, setActive] = useState<number | null>(null);

  const selected = active == null ? null : coords[active];
  const label = `${item.name} in ${unitName(item.primary)}`;
  const plot = (
    <div className="market-chart-plot">
      <svg
        viewBox="-74 0 884 240"
        preserveAspectRatio="none"
        role="img"
        aria-label={label + ' · ' + unit}
        tabIndex={0}
        onKeyDown={(e) => {
          if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
            e.preventDefault();
            setActive((i) =>
              Math.min(coords.length - 1, Math.max(0, (i ?? 0) + (e.key === 'ArrowLeft' ? -1 : 1))),
            );
          }
        }}
        onPointerMove={(e) => {
          const m = e.currentTarget.getScreenCTM();
          if (!m || !coords.length) return;
          const x = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()).x;
          setActive(
            coords.reduce(
              (best, c, i) => (Math.abs(c.x - x) < Math.abs(coords[best].x - x) ? i : best),
              0,
            ),
          );
        }}
        onPointerLeave={() => setActive(null)}
      >
        {visible.length > 0 &&
          [0, 1, 2, 3].map((n) => (
            <g key={n}>
              <line
                x1="16"
                x2="784"
                y1={16 + (n * 188) / 3}
                y2={16 + (n * 188) / 3}
                className="market-gridline"
              />
              <text x="8" y={20 + (n * 188) / 3} textAnchor="end" className="market-axis-label">
                {Math.max(...visible) === Math.min(...visible) && n !== 3
                  ? ''
                  : format(
                      Math.max(...visible) -
                        (n * (Math.max(...visible) - Math.min(...visible))) / 3,
                    )}
              </text>
            </g>
          ))}
        {coords.length > 0 &&
          [coords[0], coords.at(-1)!].map((c, i) => (
            <text
              key={i}
              x={i ? 784 : 16}
              y="230"
              textAnchor={i ? 'end' : 'start'}
              className="market-axis-label"
            >
              {new Date(c.point.time).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })}
            </text>
          ))}
        <path d={path} className="market-chart-line" />
        {coords.map((c, i) => (
          <circle
            key={i}
            cx={c.x}
            cy={c.y}
            r={coords.length > 200 ? 1 : 3}
            className="market-chart-point"
          />
        ))}
        {selected && (
          <g stroke="var(--rare)">
            <line x1={selected.x} x2={selected.x} y1={16} y2={204} />
            <line x1={16} x2={784} y1={selected.y} y2={selected.y} />
            <circle cx={selected.x} cy={selected.y} r="5" />
          </g>
        )}
      </svg>
      {selected && (
        <div className="market-chart-tooltip" aria-live="polite">
          {new Date(selected.point.time).toLocaleString()} · {format(selected.point.value)} {unit} ·{' '}
          {data?.source}
        </div>
      )}
    </div>
  );
  return (
    <section className="market-chart" aria-label={`${label} price history`}>
      <header className="market-chart-head">
        <div>
          <h2>{label}</h2>
          <p>
            {unit || `Price per ${unitName(item.primary)}`} · {data?.source || 'Local observations'}
          </p>
        </div>
        <div className="market-chart-actions">
          {onDetails && (
            <button type="button" className="market-expand" onClick={onDetails}>
              Item details ↗
            </button>
          )}
          <button
            type="button"
            className="market-expand"
            onClick={() => expanded.current?.showModal()}
          >
            Expand chart
          </button>
        </div>
      </header>
      <div className="market-chart-controls">
        {item.type === 'Currency' && item.id !== item.primary && (
          <div className="market-range" role="group" aria-label="History source">
            <button
              type="button"
              aria-pressed={source === 'local'}
              onClick={() => setSource('local')}
            >
              Local
            </button>
            <button type="button" aria-pressed={source === 'ggg'} onClick={() => setSource('ggg')}>
              GGG history
            </button>
          </div>
        )}
        <div className="market-range" role="group" aria-label="Chart time range">
          {windows.map((window) => (
            <button
              key={window}
              type="button"
              aria-pressed={days === window}
              onClick={() => {
                setDays(window);
                setZoom(1);
                setPan(0);
                setActive(null);
              }}
            >
              {window === 1 ? '24H' : window + 'D'}
            </button>
          ))}
          <button type="button" aria-pressed={days === 'league'} onClick={() => setDays('league')}>
            League
          </button>
          <button type="button" aria-pressed={days === 'custom'} onClick={() => setDays('custom')}>
            Custom
          </button>
        </div>
      </div>
      <div className="market-range market-chart-mode">
        <button aria-pressed={!activity} onClick={() => setActivity(false)}>
          Price
        </button>
        <button aria-pressed={activity} onClick={() => setActivity(true)}>
          {item.listings != null ? 'Listings' : 'Volume'}
        </button>
        <button
          onClick={() => {
            setZoom(1);
            setPan(0);
            setActive(null);
          }}
        >
          Reset zoom
        </button>
      </div>
      {usable.length === 1 && (
        <p>One observation so far. More can appear after the next hourly update.</p>
      )}
      {days === 'custom' && (
        <div className="market-custom-range">
          <label>
            From{' '}
            <input
              type="date"
              value={customFrom}
              onChange={(event) => setCustomFrom(event.target.value)}
            />
          </label>
          <label>
            To{' '}
            <input
              type="date"
              value={customTo}
              onChange={(event) => setCustomTo(event.target.value)}
            />
          </label>
        </div>
      )}
      {loading && (
        <p className="market-chart-note" role="status">
          Loading history…
        </p>
      )}
      {error && (
        <p className="market-chart-note" role="status">
          History unavailable: {error}
        </p>
      )}
      {!loading && !error && !usable.length && (
        <div className="market-chart-empty">
          <strong>No comparable observations</strong>
          <span>
            {source === 'ggg'
              ? 'This pair may be unmapped or absent from imported hours.'
              : 'New observations appear as hourly estimates are collected.'}
          </span>
        </div>
      )}
      {usable.length > 0 && (
        <>
          <div className="market-chart-tools">
            <button
              type="button"
              onClick={() => setZoom((value) => Math.min(8, value * 1.5))}
              aria-label="Zoom in"
            >
              ＋ Zoom
            </button>
            <button
              type="button"
              onClick={() => setZoom((value) => Math.max(1, value / 1.5))}
              aria-label="Zoom out"
            >
              − Zoom
            </button>
            <button
              type="button"
              onClick={() => setPan((value) => Math.max(-8, value - 1))}
              aria-label="Pan chart left"
            >
              ← Older
            </button>
            <button
              type="button"
              onClick={() => setPan((value) => Math.min(8, value + 1))}
              aria-label="Pan chart right"
            >
              Newer →
            </button>
          </div>
          {plot}
          {!activity && usable.some((p) => p.low != null && p.high != null) && (
            <details className="market-chart-data">
              <summary>Daily sampled ranges · {unit}</summary>
              <div className="market-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>UTC date</th>
                      <th>Low</th>
                      <th>High</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usable.map((p) => (
                      <tr key={p.time}>
                        <td>{new Date(p.time).toISOString().slice(0, 10)}</td>
                        <td>{format(p.low)}</td>
                        <td>{format(p.high)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
          <div className="market-chart-stats">
            <span>
              First <b>{format(usable[0]?.value)}</b>
            </span>
            <span>
              Latest <b>{format(usable.at(-1)?.value)}</b>
            </span>
            <span>
              Sampled low{' '}
              <b>
                {format(
                  Math.min(
                    ...usable.map((point) =>
                      !activity && point.low != null ? point.low : (point.value as number),
                    ),
                  ),
                )}
              </b>
            </span>
            <span>
              Sampled high{' '}
              <b>
                {format(
                  Math.max(
                    ...usable.map((point) =>
                      !activity && point.high != null ? point.high : (point.value as number),
                    ),
                  ),
                )}
              </b>
            </span>
            <span>
              Mean{' '}
              <b>
                {format(
                  usable.reduce((sum, point) => sum + (point.value as number), 0) / usable.length,
                )}
              </b>
            </span>
            <span>
              Samples <b>{usable.length}</b>
            </span>
          </div>
          <p className="market-chart-source">
            Available coverage only ·{' '}
            {source === 'ggg'
              ? 'GGG executed Currency Exchange history'
              : 'local market observations'}{' '}
            · no values are interpolated.{' '}
            {data?.step ? `Interval · ${step === DAY ? 'daily' : 'hourly'}` : ''}{' '}
            {item.fetched
              ? `Last item observation ${new Date(item.fetched).toLocaleString()}.`
              : ''}
          </p>
          <details className="market-chart-data">
            <summary>View observations ({usable.length})</summary>
            <div className="market-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">{activity ? 'Activity' : 'Price'}</th>
                  </tr>
                </thead>
                <tbody>
                  {usable.map((point, index) => (
                    <tr key={`${point.time}-${index}`}>
                      <td>{new Date(point.time).toLocaleString()}</td>
                      <td>
                        {format(point.value)} {unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
      <dialog className="market-chart-dialog" ref={expanded} aria-label={`Expanded ${label} chart`}>
        <button
          type="button"
          className="market-dialog-close"
          onClick={() => expanded.current?.close()}
        >
          Close chart
        </button>
        <h2>{label}</h2>
        <p>
          {unit || `Price per ${unitName(item.primary)}`} · {data?.source || 'Local observations'}
        </p>
        {plot}
        <p>Showing {usable.length} observations from the selected range.</p>
      </dialog>
    </section>
  );
}
