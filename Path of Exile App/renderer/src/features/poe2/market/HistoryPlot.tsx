import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Point } from '@legacy/market/model.ts';
import { plottedHistory } from './history-plot';
import { format } from './shared';

const day = 86_400_000;
const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export function changeLabel(now: number, first: number) {
  if (first <= 0) return '';
  const percent = (now / first - 1) * 100;
  return (percent >= 0.1 ? '+' : '') + format(percent) + '%';
}

export function HistoryPlot({
  points,
  step,
  activity,
  label,
  unit,
  source,
}: {
  points: Point[];
  step: number;
  activity: boolean;
  label: string;
  unit: string;
  source?: string;
}) {
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [[width, height], resize] = useState([0, 0]);
  const [active, select] = useState<number | null>(null);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([box]) => {
      resize([box.contentRect.width, box.contentRect.height]);
    });
    observer.observe(svg.current!);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => select(null), [points]);
  const graph = useMemo(
    () => (width && height ? plottedHistory(points, width, height, step, activity) : undefined),
    [points, width, height, step, activity],
  );
  const coords = graph?.coords ?? [];
  const first = coords[0],
    last = coords.at(-1);
  const current = active == null ? undefined : coords[active];
  const color = activity
    ? 'var(--brass)'
    : last && last.value < first.value
      ? 'var(--loss)'
      : 'var(--accent)';
  const period = graph ? graph.to - graph.from : 0;
  function inspect(x: number) {
    if (!graph || graph.gaps.some((gap) => x > gap.from + 5 && x < gap.to - 5)) {
      select(null);
      return;
    }
    select(
      coords.reduce(
        (best, p, i) => (Math.abs(p.x - x) < Math.abs(coords[best].x - x) ? i : best),
        0,
      ),
    );
  }
  return (
    <div className="market-chart-plot">
      <svg
        ref={svg}
        tabIndex={0}
        role="img"
        color={color}
        aria-label={label + ' · ' + unit + '. Use left and right arrows to inspect observations.'}
        onKeyDown={(event) => {
          const end = coords.length - 1;
          switch (event.key) {
            case 'Home':
              select(0);
              break;
            case 'End':
              select(end);
              break;
            case 'ArrowLeft':
              select((i) => Math.max(0, (i ?? end + 1) - 1));
              break;
            case 'ArrowRight':
              select((i) => Math.min(end, (i ?? -1) + 1));
              break;
            case 'Escape':
              select(null);
              return;
            default:
              return;
          }
          event.preventDefault();
        }}
        onPointerMove={(e) => inspect(e.clientX - e.currentTarget.getBoundingClientRect().left)}
        onPointerDown={(e) => inspect(e.clientX - e.currentTarget.getBoundingClientRect().left)}
        onPointerLeave={(e) => {
          if (e.pointerType !== 'touch') select(null);
        }}
        onBlur={() => select(null)}
      >
        {graph && last && (
          <>
            <defs>
              <linearGradient
                id={id}
                x1="0"
                x2="0"
                y1={graph.top}
                y2={graph.bottom}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor={color} stopOpacity=".32" />
                <stop offset="100%" stopColor={color} stopOpacity=".012" />
              </linearGradient>
            </defs>
            {graph.ticks.map((t) => (
              <g key={t.value}>
                <line
                  x1={graph.left}
                  x2={graph.right}
                  y1={t.y}
                  y2={t.y}
                  className="market-gridline"
                />
                <text x={graph.left - 10} y={t.y + 4} textAnchor="end">
                  {format(t.value)}
                  {graph.relative ? '%' : ''}
                </text>
              </g>
            ))}
            {graph.labels.map(({ time, x }, i, all) => (
              <text
                key={time}
                x={x}
                y={height - 6}
                textAnchor={
                  all.length === 1
                    ? 'middle'
                    : i === 0
                      ? 'start'
                      : i === all.length - 1
                        ? 'end'
                        : 'middle'
                }
              >
                {period <= day && period > 0 ? clock.format(time) : date.format(time)}
              </text>
            ))}
            {graph.gaps.map(
              (gap) =>
                gap.to - gap.from > 115 && (
                  <text
                    key={gap.from}
                    x={(gap.from + gap.to) / 2}
                    y={graph.top + 20}
                    textAnchor="middle"
                  >
                    No observations
                  </text>
                ),
            )}
            {activity ? (
              coords.map((p) => (
                <line
                  key={p.index}
                  x1={p.x}
                  x2={p.x}
                  y1={graph.bottom}
                  y2={p.y}
                  stroke={color}
                  opacity={current === p ? 1 : 0.72}
                  strokeWidth={Math.max(
                    1,
                    Math.min(16, (((graph.right - graph.left) * step) / (period || step)) * 0.72),
                  )}
                />
              ))
            ) : (
              <>
                {graph.paths.map(({ path, first: a, last: b, count }) =>
                  count === 1 ? (
                    <circle key={a.index} cx={a.x} cy={a.y} r={3} fill={color} />
                  ) : (
                    <g key={a.index}>
                      <path
                        d={path + ' V' + graph.bottom + ' H' + a.x + ' Z'}
                        fill={'url(#' + id + ')'}
                      />
                      <path
                        d={path}
                        fill="none"
                        stroke={color}
                        strokeWidth="2.2"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    </g>
                  ),
                )}
                <circle cx={last.x} cy={last.y} r={8} fill={color} opacity=".16" />
                <circle cx={last.x} cy={last.y} r={3.6} fill={color} />
              </>
            )}
            {current && (
              <g stroke={color}>
                <path
                  d={
                    'M' +
                    current.x +
                    ' ' +
                    graph.bottom +
                    ' V' +
                    graph.top +
                    ' M' +
                    graph.left +
                    ' ' +
                    current.y +
                    ' H' +
                    graph.right
                  }
                  strokeDasharray="3 4"
                  opacity=".75"
                  fill="none"
                />
                <circle cx={current.x} cy={current.y} r="5" strokeWidth="2" fill="var(--panel)" />
              </g>
            )}
          </>
        )}
      </svg>
      {graph?.relative && (
        <span className="market-chart-relative">Change from the first price in view</span>
      )}
      {current && (
        <div
          className="market-chart-tooltip"
          role="status"
          style={current.x > width / 2 ? { left: 6 } : { right: 6 }}
        >
          <time>{new Date(current.time).toLocaleString()}</time>
          <strong>
            {format(current.value)} {unit}
          </strong>
          {first.value > 0 && <span>{changeLabel(current.value, first.value)} from start</span>}
          <small>{source}</small>
        </div>
      )}
    </div>
  );
}
