import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Item, Point, Series } from '@legacy/market/model.ts';
import { Revision, format, useMarket, unitName } from './shared';
import { Maximize, ZoomIn, ZoomOut, ChevronLeft, ChevronRight } from '@/components/ui/icons';
import { HistoryPlot, changeLabel } from './HistoryPlot';
import { pathFor } from './chart-model';

const DAY = 86_400_000;
const windows = [1, 3, 7, 14, 30, 90] as const;
type WindowDays = (typeof windows)[number];

export function Spark({ item }: { item: Item }) {
  const points = (item.trend ?? []).map((value, i, all) => ({
    time: i,
    value: value == null ? null : value,
  }));
  const { path, coords } = pathFor(points, 112, 28, 3, 1);
  const end = coords.at(-1);
  const description =
    'Recent relative trend · ' +
    (item.pair ? 'pair with ' + item.pair : 'poe.ninja') +
    ' · undated samples';
  return end && coords.length > 1 ? (
    <svg
      className="market-spark"
      data-down={end.y > coords[0].y}
      viewBox="0 0 112 28"
      preserveAspectRatio="none"
      role="img"
      aria-label={description}
    >
      <title>{description}</title>
      <path d={path} />
      <circle cx={end.x} cy={end.y} r={2.2} fill="currentColor" />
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

// Isolated observations are comparable in size, but don't define a continuous path.
function SnapshotBars({
  points,
  unit,
  daily,
  activity,
}: {
  points: Point[];
  unit: string;
  daily: boolean;
  activity: boolean;
}) {
  const peak = Math.max(...points.map((point) => point.value ?? 0));
  const date = new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    ...(daily ? { timeZone: 'UTC' } : { hour: 'numeric', minute: '2-digit' }),
  });
  return (
    <div className="market-snapshots" data-multiple={points.length > 1}>
      <div className="market-snapshot-key">
        <span>
          {points.length === 1 ? 'One observation' : points.length + ' observations'}
          {daily && ' · UTC'}
        </span>
        <span>{unit}</span>
        {points.length > 1 && <span>Change</span>}
      </div>
      <ol aria-label="Recorded observations">
        {points.map(({ time, value }, index) => {
          const prev = points[index - 1]?.value;
          return (
            <li key={time}>
              <time dateTime={new Date(time).toISOString()} title={new Date(time).toLocaleString()}>
                {date.format(time)}
              </time>
              <span aria-hidden="true">
                <i style={{ width: (peak > 0 ? ((value ?? 0) / peak) * 100 : 0) + '%' }} />
              </span>
              <strong>{format(value)}</strong>
              {prev != null && prev > 0 && value != null && (
                <b className={value > prev ? 'gain' : value < prev ? 'loss' : ''}>
                  {changeLabel(value, prev)}
                </b>
              )}
            </li>
          );
        })}
      </ol>
      <p>
        {points.length === 1
          ? 'More observations are needed to show a trend.'
          : 'Change compares each ' +
            (activity ? 'activity reading' : 'price') +
            ' with the previous observation.'}
      </p>
    </div>
  );
}

export function Chart({
  item,
  league,
  onDetails,
  inspection = false,
  watchPeriod,
}: {
  item: Item;
  league: string;
  onDetails?: () => void;
  inspection?: boolean;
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
      ...rangeFor(days, customFrom, customTo, source === 'local' ? item.time : undefined),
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
  const unit = unitName(
    activity ? data?.activityUnit : source === 'ggg' ? item.primary : (data?.unit ?? item.primary),
  );
  function reset() {
    setPan(0);
    setZoom(1);
  }
  useEffect(reset, [params]);
  const count = Math.min(points.length, Math.max(2, Math.round(points.length / zoom)));
  const maxOffset = points.length - count;
  const offset = Math.min(pan, maxOffset);
  const shift = Math.max(1, Math.floor(count / 2));
  const filtered = useMemo(
    () => points.slice(points.length - offset - count, points.length - offset),
    [points, offset, count],
  );
  const step = data?.step || 3_600_000;
  const usable = filtered.filter((p) => p.value != null && Number.isFinite(p.value));
  const compact =
    zoom === 1 &&
    usable.length > 0 &&
    (usable.length <= 5 ||
      (usable.length <= 10 &&
        !usable.some((p, i) => i > 0 && p.time - usable[i - 1].time <= step * 1.5)));
  const label = item.name + ' in ' + unitName(item.primary);
  const metric = activity ? (item.listings != null ? 'Listings' : 'Volume') : 'Price history';
  const start = usable[0]?.value;
  const latest = usable.at(-1)?.value;
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (open) expanded.current?.showModal();
  }, [open]);
  const metricButtons = (
    <div className="market-range market-chart-mode" role="group" aria-label="Chart metric">
      <button aria-pressed={!activity} onClick={() => setActivity(false)}>
        Price
      </button>
      <button aria-pressed={activity} onClick={() => setActivity(true)}>
        {item.listings != null ? 'Listings' : 'Volume'}
      </button>
    </div>
  );
  const chart = (inDialog: boolean) => {
    const discrete = compact && inspection && !inDialog;
    return (
      <>
        <header className="market-chart-head">
          <div className="market-chart-title">
            <h2>
              {onDetails || inDialog ? (activity ? item.name + ' · ' + metric : label) : metric}
            </h2>
            {!discrete && start != null && latest != null && start > 0 && usable.length > 1 && (
              <strong className={latest < start ? 'loss' : latest > start ? 'gain' : ''}>
                {changeLabel(latest, start)} <small>{zoom > 1 ? 'in view' : 'over range'}</small>
              </strong>
            )}
            <p>
              {discrete ? '' : unit + ' · '}
              {data?.source || 'Local observations'}
              {data?.step && !discrete && (step === DAY ? ' · Daily' : ' · Hourly')}
            </p>
          </div>
          {inspection && !inDialog && metricButtons}
          <div className="market-chart-actions">
            {inDialog ? (
              <button type="button" onClick={() => expanded.current?.close()}>
                Close chart
              </button>
            ) : (
              !discrete && (
                <>
                  {onDetails && (
                    <button type="button" onClick={onDetails}>
                      Item details ↗
                    </button>
                  )}
                  <button type="button" onClick={() => setOpen(true)}>
                    <Maximize size={14} />
                    Expand chart
                  </button>
                </>
              )
            )}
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
              <button
                type="button"
                aria-pressed={source === 'ggg'}
                onClick={() => setSource('ggg')}
              >
                GGG history
              </button>
            </div>
          )}
          <div className="market-range market-periods" role="group" aria-label="Chart time range">
            {windows.map((window) => (
              <button
                key={window}
                type="button"
                aria-pressed={days === window}
                onClick={() => {
                  setDays(window);
                  setZoom(1);
                  setPan(0);
                }}
              >
                {window === 1 ? '24H' : window + 'D'}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={days === 'league'}
              onClick={() => setDays('league')}
            >
              League
            </button>
            <button
              type="button"
              aria-pressed={days === 'custom'}
              onClick={() => setDays('custom')}
            >
              Custom
            </button>
          </div>
          {(!inspection || inDialog) && metricButtons}
          {points.length > 1 && !discrete && (
            <div className="market-chart-tools" data-zoomed={zoom > 1}>
              <button
                disabled={offset === maxOffset}
                onClick={() => setPan(Math.min(maxOffset, offset + shift))}
                aria-label="Pan chart left"
                title="Show older observations"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                disabled={!offset}
                onClick={() => setPan(Math.max(0, offset - shift))}
                aria-label="Pan chart right"
                title="Show newer observations"
              >
                <ChevronRight size={16} />
              </button>
              <button
                disabled={count <= 2}
                onClick={() => setZoom((value) => value * 2)}
                aria-label="Zoom in"
                title="Zoom in"
              >
                <ZoomIn size={16} />
              </button>
              <button
                disabled={zoom === 1}
                onClick={() => {
                  setZoom((value) => Math.max(1, value / 2));
                  setPan(offset);
                }}
                aria-label="Zoom out"
                title="Zoom out"
              >
                <ZoomOut size={16} />
              </button>
              {zoom > 1 && <button onClick={reset}>Reset zoom</button>}
            </div>
          )}
        </div>
        {usable.length === 1 && !discrete && <p>Only one observation in this range.</p>}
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
            {discrete ? (
              <SnapshotBars points={usable} unit={unit} daily={step === DAY} activity={activity} />
            ) : (
              <HistoryPlot
                points={filtered}
                step={step}
                activity={activity}
                label={label + ' · ' + metric}
                unit={unit}
                source={data?.source}
              />
            )}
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
            {!discrete && (
              <>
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
                        usable.reduce((sum, point) => sum + (point.value as number), 0) /
                          usable.length,
                      )}
                    </b>
                  </span>
                  <span>
                    Samples <b>{usable.length}</b>
                  </span>
                </div>

                <div className="market-chart-foot">
                  <p className="market-chart-source">
                    {source === 'ggg' ? 'Executed Currency Exchange trades' : 'Local observations'}{' '}
                    · Gaps indicate missing data.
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
                </div>
              </>
            )}
          </>
        )}
      </>
    );
  };
  return (
    <section className="market-chart" aria-label={label + ' price history'}>
      {chart(false)}
      <dialog
        className="market-chart-dialog"
        ref={expanded}
        aria-label={'Expanded ' + label + ' chart'}
        onClose={() => setOpen(false)}
      >
        {open && chart(true)}
      </dialog>
    </section>
  );
}
