import { useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import type { Poe2DamageType } from '../../../../../calculation-engine/poe2/model.ts';
import type { Build } from '../platform';
import type { Poe2CalculationData } from '../calculations-adapter';
import { encounterDamageTypes, parsePositive, runBreakpointSweep, type HitPoint, type Profile } from './model';
import './breakpoint.css';

const fmt = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 2 });
const labels = ['A', 'B'];
const W = 660, H = 258, L = 80, R = 24, T = 15, B = 42;
type Report = ReturnType<typeof runBreakpointSweep>;
type Props = {
  build: Build;
  data: Poe2CalculationData;
  profiles: Profile[];
  budget: number | null;
  enemy: number;
  encounter: Parameters<typeof runBreakpointSweep>[8];
  initialMax: number;
  sampleSizes: number[];
};

function number(point: HitPoint | undefined) {
  return !point ? '—' : point.taken !== null ? fmt(point.taken) :
    point.preview !== null ? fmt(point.preview) + ' provisional' : 'Unavailable';
}

export function BreakpointChart({ build, data, profiles, budget, enemy, encounter, initialMax, sampleSizes }: Props) {
  const [type, setType] = useState<Poe2DamageType>('physical');
  const [maximum, setMaximum] = useState(() => String(Math.min(1e9, Math.max(1000, initialMax * 2))));
  const [exposure, setExposure] = useState(() => String(sampleSizes[1] ?? 1000));
  const [pinned, setPinned] = useState<number>();
  const [selected, setSelected] = useState<number>();
  const [snapshot, setSnapshot] = useState<{ signature: string; report: Report }>();
  const [error, setError] = useState('');
  const maxRaw = parsePositive(maximum);
  const rawExposure = parsePositive(exposure);
  const valid = maxRaw !== null && maxRaw >= 1 && rawExposure !== null && rawExposure >= 1 && rawExposure <= maxRaw && budget !== null;
  const signatureFor = (raw: number | null) => JSON.stringify([type, maxRaw, raw, budget, profiles, build, encounter, enemy]);
  const signature = signatureFor(rawExposure);
  const report = snapshot?.signature === signature ? snapshot.report : undefined;
  const raws = report?.[0].points.map(point => point.raw) ?? [];
  const selectedRaw = selected !== undefined && raws.includes(selected) ? selected : rawExposure ?? 1;
  const selectedIndex = Math.max(0, raws.indexOf(selectedRaw));
  const limits = report?.flatMap(profile => profile.points.map(point => point.taken ?? point.preview).filter((value): value is number => value !== null)) ?? [];
  const hasVerified = report?.some(profile => profile.points.some(point => point.taken !== null));
  const yMax = Math.max(1, ...limits, hasVerified && budget !== null ? budget : 0);
  const x = (value: number) => L + (value - 1) / Math.max(1, (maxRaw ?? 2) - 1) * (W - L - R);
  const y = (value: number) => H - B - value / yMax * (H - T - B);
  const pointAt = (profile: Report[number], raw: number) => profile.points.find(point => point.raw === raw);
  function run() {
    if (!valid || maxRaw === null || rawExposure === null || budget === null) return;
    try {
      setSnapshot({ signature, report: runBreakpointSweep(build, data, profiles, type, maxRaw,
        [...sampleSizes, rawExposure, ...(pinned === undefined ? [] : [pinned])], budget, enemy, encounter) });
      setSelected(rawExposure);
      setError('');
    } catch (error) { setError(String(error)); setSnapshot(undefined); }
  }
  function useMeasuredExposure(raw: number) {
    if (!report || !raws.includes(raw)) return;
    setExposure(String(raw));
    setSelected(raw);
    setSnapshot({ signature: signatureFor(raw), report });
  }
  function setFromPointer(event: PointerEvent<SVGSVGElement>) {
    if (!raws.length) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const value = (event.clientX - bounds.left) / bounds.width * W;
    setSelected(raws.reduce((nearest, raw) => Math.abs(x(raw) - value) < Math.abs(x(nearest) - value) ? raw : nearest));
  }
  return <section className="encounter-breakpoint">
    <header><div><h3>Defense breakpoint chart</h3><p>Measure how selected landed-hit damage changes with raw exposure. The horizontal boundary uses your post-mitigation damage budget.</p></div>
      {budget !== null && <strong>{fmt(budget)} budget</strong>}</header>
    <div className="encounter-breakpoint-tools">
      <label>Damage type<SpringSelect value={type} onChange={event => setType(event.target.value as Poe2DamageType)}>
        {encounterDamageTypes.map(value => <option key={value} value={value}>{value}</option>)}
      </SpringSelect></label>
      <label>Chart upper raw hit<Input type="number" min={1} max={1e9} value={maximum} onChange={event => setMaximum(event.target.value)}/></label>
      <label>Current raw exposure<Input type="number" min={1} max={maxRaw ?? 1e9} value={exposure} onChange={event => setExposure(event.target.value)}/></label>
      <Button onClick={run} disabled={!valid}>Measure chart</Button>
    </div>
    {!valid && <p role="status" className="encounter-note">Enter a positive budget and exposure within a chart range of 1–1 billion damage.</p>}
    {error && <p role="alert">{error}</p>}
    {report ? <>
      <div className="encounter-breakpoint-chart">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={type + ' damage, measured raw exposure against supported post-mitigation damage'} onPointerDown={setFromPointer}>
          <rect x={L} y={T} width={W - L - R} height={H - T - B} className="encounter-chart-background"/>
          {[0, .25, .5, .75, 1].map(fraction => <g key={fraction}>
            <line x1={L} y1={y(yMax * fraction)} x2={W - R} y2={y(yMax * fraction)} className="encounter-chart-grid"/>
            <text x={L - 8} y={y(yMax * fraction) + 4} textAnchor="end">{fmt(yMax * fraction)}</text>
          </g>)}
          {[0, .25, .5, .75, 1].map(fraction => <g key={fraction}>
            <text x={L + fraction * (W - L - R)} y={H - B + 17} textAnchor="middle">{fmt(1 + ((maxRaw ?? 1) - 1) * fraction)}</text>
          </g>)}
          <text x={W / 2} y={H - 5} textAnchor="middle">Raw landed hit</text>
          {hasVerified && budget !== null && <g>
            <rect x={L} y={T} width={W - L - R} height={Math.max(0, y(budget) - T)} className="encounter-chart-limit-area"/>
            <line x1={L} y1={y(budget)} x2={W - R} y2={y(budget)} className="encounter-chart-budget"/>
            <text x={W - R - 5} y={Math.max(T + 12, y(budget) - 5)} textAnchor="end" className="encounter-chart-budget-label">Budget</text>
          </g>}
          {report.map((profile, index) => <g key={index} className={index ? 'encounter-chart-b' : 'encounter-chart-a'}>
            {profile.points.slice(1).map((point, i) => {
              const previous = profile.points[i];
              return point.taken !== null && previous.taken !== null ? <line key={point.raw}
                x1={x(previous.raw)} y1={y(previous.taken)} x2={x(point.raw)} y2={y(point.taken)} className="encounter-chart-line"/> : null;
            })}
            {profile.points.map(point => point.taken !== null || point.preview !== null ? <circle key={point.raw}
              cx={x(point.raw)} cy={y(point.taken ?? point.preview!)} r={point.raw === selectedRaw ? 5 : 2.8}
              className={point.taken === null ? 'encounter-chart-provisional' : 'encounter-chart-dot'}>
              <title>{labels[index]} · raw {fmt(point.raw)} · {number(point)}</title>
            </circle> : null)}
            {profile.breakpoint?.below !== undefined && profile.breakpoint.reached !== undefined && <path
              d={`M ${x(profile.breakpoint.below)} ${y(budget!)} V ${H - B} H ${x(profile.breakpoint.reached)} V ${y(budget!)}`}
              className="encounter-chart-breakpoint"/>}
          </g>)}
          <line x1={x(selectedRaw)} x2={x(selectedRaw)} y1={T} y2={H - B} className="encounter-chart-cursor"/>
          {pinned !== undefined && pinned <= (maxRaw ?? 0) && <line x1={x(pinned)} x2={x(pinned)} y1={T} y2={H - B} className="encounter-chart-pin"/>}
        </svg>
        <div className="encounter-breakpoint-legend"><span>● Condition A</span><span>● Condition B</span><span>○ Provisional subtotal</span>
          {hasVerified && <span>— Damage budget</span>}</div>
      </div>
      <label className="encounter-breakpoint-scrubber">Inspect measured raw hit · {fmt(raws[selectedIndex] ?? selectedRaw)}
        <input type="range" min={0} max={Math.max(0, raws.length - 1)} step={1} value={selectedIndex}
          aria-valuetext={fmt(raws[selectedIndex] ?? selectedRaw) + ' raw damage'}
          onChange={event => setSelected(raws[Number(event.target.value)])}/>
      </label>
      <div className="encounter-breakpoint-pin-actions">
        <Button variant="outline" size="sm" onClick={() => setPinned(raws[selectedIndex])}>Pin inspected exposure</Button>
        <Button variant="outline" size="sm" onClick={() => useMeasuredExposure(raws[selectedIndex])}>Set current exposure</Button>
        {pinned !== undefined && <><span>Pinned {fmt(pinned)}</span><Button variant="ghost" size="sm" onClick={() => {
          if (raws.includes(pinned)) setSelected(pinned); else setExposure(String(pinned));
        }}>Inspect pin</Button><Button variant="ghost" size="sm" onClick={() => setPinned(undefined)}>Clear</Button></>}
      </div>
      <div className="encounter-breakpoint-cards">
        {report.map((profile, index) => {
          const point = pointAt(profile, raws[selectedIndex]);
          const threshold = profile.breakpoint;
          return <article key={index}>
            <h4>Condition {labels[index]}</h4><small>Damage taken at inspected hit</small>
            <strong>{number(point)}</strong>
            {point?.taken !== null && point?.taken !== undefined && budget !== null && <span className={point.taken >= budget ? 'encounter-exceeded' : ''}>
              {fmt(Math.abs(budget - point.taken))} {point.taken >= budget ? 'over budget' : 'below budget'}</span>}
            <p>{!threshold ? 'Verified breakpoint unavailable.' : threshold.reached === undefined ? `Budget not reached through tested hit ${fmt(threshold.below!)}` :
              threshold.below === undefined ? `Budget already reached at the first measured hit (${fmt(threshold.reached)}).` :
                `Verified crossing bracket: ${fmt(threshold.below)} – ${fmt(threshold.reached)} raw damage.`}</p>
            <details><summary>Formula inputs and limitations</summary>
              <p>Armour: {profile.armour === null ? 'Unavailable' : fmt(profile.armour) + (profile.armourVerified ? ' verified' : ' provisional')}</p>
              {type !== 'physical' && <p>Effective {type} resistance: {profile.resistance === null ? 'Unavailable' : fmt(profile.resistance) + '%' + (profile.resistanceVerified ? ' verified' : ' provisional')}</p>}
              {point?.taken === null && <p>{point.reason}</p>}
              <p>Uses the engine's implemented armour, resistance and mitigation effects for this landed hit and explicit condition. Individual typed hits only. No avoidance, block chance, recovery, repeated attacks, resource allocation, Energy Shield routing or life-loss outcome is modeled by this chart.</p>
            </details>
          </article>;
        })}
      </div>
      <p className="encounter-note">Points are actual engine evaluations. Lines connect verified samples for readability. Crossing brackets are refined by additional verified engine evaluations and describe a measured damage-budget boundary only. Provisional dots do not participate in breakpoint detection.</p>
    </> : <p className="encounter-note">Measure the selected damage type to calculate an interactive exposure curve. Changed inputs require a fresh measurement.</p>}
  </section>;
}
