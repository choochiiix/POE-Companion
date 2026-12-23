import { useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import type { Poe2CalculationData } from '../calculations-adapter';
import { parseHitSizes, parsePositive, runMixedThreshold, scaleDamage, type DefensiveBuild, type DefensiveScenario, type Profile } from './model';
import './mixed-threshold.css';

type Props = {
  builds: DefensiveBuild[];
  scenarios: DefensiveScenario[];
  data: Poe2CalculationData;
  profile: Profile;
  enemy: number;
  encounter: Parameters<typeof runMixedThreshold>[6];
  budget: number | null;
};
type Result = ReturnType<typeof runMixedThreshold>;
const W = 760, H = 300, L = 76, T = 24, R = 32, B = 42;
const fmt = (value: number | null | undefined) => value == null ? '—' : value.toLocaleString(undefined, { maximumFractionDigits: 2 });

export function MixedThreshold({ builds, scenarios, data, profile, enemy, encounter, budget }: Props) {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [scenarioId, setScenarioId] = useState('');
  const [sizesText, setSizesText] = useState('250, 500, 1000, 2000, 4000, 8000');
  const [reference, setReference] = useState<'budget' | 'life' | 'energyShield' | 'none'>('budget');
  const [repeats, setRepeats] = useState('1');
  const [cursor, setCursor] = useState(0);
  const [snapshot, setSnapshot] = useState<{ signature: string; result: Result }>();
  const [error, setError] = useState('');
  const first = builds.find(entry => entry.id === a) ?? builds[0];
  const second = builds.find(entry => entry.id === b && entry.id !== first?.id) ?? builds.find(entry => entry.id !== first?.id);
  const scenario = scenarios.find(row => row.id === scenarioId) ?? scenarios[0];
  const sizes = parseHitSizes(sizesText);
  const valid = first && second && scenario && sizes;
  const signature = JSON.stringify([first, second, scenario, sizes, profile, enemy, encounter]);
  const result = snapshot?.signature === signature ? snapshot.result : undefined;
  const samples = result?.[0].points.map(point => point.raw) ?? [];
  const selected = samples[Math.min(Math.max(0, cursor), samples.length - 1)];
  const repeatCount = parsePositive(repeats, 100);
  const validRepeats = repeatCount !== null && Number.isInteger(repeatCount);
  const firstRaw = samples[0] ?? 0, lastRaw = samples.at(-1) ?? 1;
  const references = result?.map(column => reference === 'life' ? column.life.value :
    reference === 'energyShield' ? column.energyShield.value : reference === 'budget' ? budget : null) ?? [];
  const values = result?.flatMap(column => column.points.flatMap(point =>
    point.taken !== null ? [point.taken] : point.preview !== null ? [point.preview] : [])) ?? [];
  const upper = Math.max(1, lastRaw, ...values, ...references.filter((value): value is number => value !== null));
  const x = (raw: number) => L + (raw - firstRaw) / Math.max(1e-9, lastRaw - firstRaw) * (W - L - R);
  const y = (taken: number) => H - B - taken / upper * (H - T - B);
  const colors = ['var(--chart-1)', 'var(--chart-2)'];
  const mix = scenario && scaleDamage(scenario.damage, 100);
  function run() {
    if (!first || !second || !scenario || !sizes) return;
    try {
      const result = runMixedThreshold([first, second], data, profile, scenario.damage, sizes, enemy, encounter);
      setSnapshot({ signature, result });
      setCursor(Math.min(2, sizes.length - 1));
      setError('');
    } catch (error) { setError(String(error)); setSnapshot(undefined); }
  }
  function inspect(event: PointerEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const position = (event.clientX - bounds.left) / bounds.width * W;
    if (!samples.length) return;
    setCursor(samples.reduce((nearest, raw, index) =>
      Math.abs(x(raw) - position) < Math.abs(x(samples[nearest]) - position) ? index : nearest, 0));
  }
  return <details className="mixed-threshold">
    <summary>Open mixed-hit threshold explorer</summary>
    <div className="mixed-threshold-content">
      <header><div><h4>Mixed-hit response</h4><p>Scale an authored composition across exact raw hit sizes, measuring two selected setups independently.</p></div></header>
      <div className="mixed-threshold-controls">
        <label>Curve A<SpringSelect value={first?.id ?? ''} onChange={event => setA(event.target.value)}>
          {builds.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</SpringSelect></label>
        <label>Curve B<SpringSelect value={second?.id ?? ''} onChange={event => setB(event.target.value)}>
          {builds.filter(entry => entry.id !== first?.id).map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</SpringSelect></label>
        <label>Authored hit composition<SpringSelect value={scenario?.id ?? ''} onChange={event => setScenarioId(event.target.value)}>
          {scenarios.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</SpringSelect></label>
        <label>Pool/reference line<SpringSelect value={reference} onChange={event => setReference(event.target.value as typeof reference)}>
          <option value="budget">Shared damage budget</option><option value="life">Verified Life only</option>
          <option value="energyShield">Verified Energy Shield only</option><option value="none">Hide reference</option></SpringSelect></label>
        <label className="mixed-threshold-sizes">Raw hit sizes (2–24 distinct)<Input value={sizesText}
          aria-invalid={!sizes} onChange={event => setSizesText(event.target.value)}/></label>
        <label>Identical hit count<Input type="number" min={1} max={100} step={1} value={repeats}
          aria-invalid={!validRepeats} onChange={event => setRepeats(event.target.value)}/></label>
      </div>
      {mix && <div className="mixed-threshold-mix">{Object.entries(mix).map(([type,value]) =>
        <span key={type}><b>{fmt(value)}%</b> {type}</span>)}</div>}
      <div className="mixed-threshold-actions"><Button onClick={run} disabled={!valid}>Measure curves</Button>
        <small role="status">{!valid ? 'Choose two builds, a valid authored composition and distinct positive hit sizes.' :
          result ? 'Measurements match current inputs.' : 'Run on request. No values are interpolated for missing samples.'}</small></div>
      {error && <p role="alert">{error}</p>}
      {result && <>
        <div className="mixed-threshold-plot">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Independent per-hit damage versus raw mixed hit size; use the keyboard slider to inspect exact points" onPointerDown={inspect}>
            <rect x={L} y={T} width={W - L - R} height={H-T-B} className="mixed-chart-bg"/>
            {[0,.25,.5,.75,1].map(tick => <g key={tick}><line x1={L} x2={W-R} y1={y(upper*tick)} y2={y(upper*tick)} className="mixed-chart-grid"/>
              <text x={L-7} y={y(upper*tick)+4} textAnchor="end">{fmt(upper*tick)}</text></g>)}
            {[0,.25,.5,.75,1].map(tick => <text key={tick} x={x(firstRaw+(lastRaw-firstRaw)*tick)} y={H-B+17} textAnchor="middle">{fmt(firstRaw+(lastRaw-firstRaw)*tick)}</text>)}
            <text x={W/2} y={H-6} textAnchor="middle">Raw mixed damage per landed hit</text>
            <path d={`M${x(firstRaw)},${y(firstRaw)} L${x(lastRaw)},${y(lastRaw)}`} className="mixed-chart-raw"/>
            {result.map((column,index) => <g key={column.entry.id} style={{ color: colors[index] }}>
              {references[index] !== null && references[index] !== undefined && (reference !== 'budget' || index === 0) && <line x1={L} x2={W-R} y1={y(references[index]!)} y2={y(references[index]!)} className={reference === 'budget' ? 'mixed-chart-budget' : 'mixed-chart-pool'}/>}
              {column.points.slice(1).map((point,i) => {
                const previous = column.points[i];
                const verified = point.taken !== null && previous.taken !== null;
                const provisional = point.taken === null && previous.taken === null && point.preview !== null && previous.preview !== null;
                return verified || provisional ? <line key={point.raw} x1={x(previous.raw)} y1={y(previous.taken ?? previous.preview!)}
                  x2={x(point.raw)} y2={y(point.taken ?? point.preview!)} className={'mixed-chart-line' + (provisional ? ' provisional' : '')}/> : null;
              })}
              {column.points.map(point => point.taken === null && point.preview === null ? null : <circle key={point.raw}
                cx={x(point.raw)} cy={y(point.taken ?? point.preview!)} r={point.raw === selected ? 5 : 3}
                className={'mixed-chart-point' + (point.taken === null ? ' provisional' : '')}>
                <title>{column.entry.name} · {fmt(point.raw)} raw · {fmt(point.taken ?? point.preview)} {point.taken === null ? 'provisional' : 'verified'}</title>
              </circle>)}
            </g>)}
            {selected !== undefined && <line x1={x(selected)} x2={x(selected)} y1={T} y2={H-B} className="mixed-chart-cursor"/>}
          </svg>
          <div className="mixed-threshold-legend"><span style={{ color: colors[0] }}>● {result[0].entry.name}</span>
            <span style={{ color: colors[1] }}>● {result[1].entry.name}</span><span>– – Raw hit</span><span>○ Provisional</span>
            {reference !== 'none' && <span>· · {reference === 'budget' ? 'Shared budget' : reference === 'life' ? 'Verified Life' : 'Verified Energy Shield'}</span>}
          </div>
        </div>
        <label className="mixed-threshold-inspect">Inspect measured hit · {fmt(selected)}
          <input type="range" min={0} max={Math.max(0,samples.length-1)} step={1} value={Math.min(cursor,samples.length-1)}
            aria-valuetext={fmt(selected) + ' raw damage'} onChange={event => setCursor(Number(event.target.value))}/>
        </label>
        <div className="mixed-threshold-readout">
          {result.map((column,index) => {
            const point = column.points.find(point => point.raw === selected);
            const recorded = point?.taken !== null && point?.taken !== undefined;
            const provisional = !recorded && point?.preview !== null && point?.preview !== undefined;
            const actual = recorded ? point?.taken : provisional ? point?.preview : null;
            const ref = references[index];
            return <article key={column.entry.id} style={{ borderInlineStartColor: colors[index] }}>
              <h5>{column.entry.name}</h5><small>Modeled damage per landed hit</small>
              <strong>{fmt(actual)}</strong><span className={recorded ? 'mixed-threshold-verified' : 'mixed-threshold-provisional'}>{recorded ? 'Verified' : provisional ? 'Provisional subtotal' : 'Unavailable'}</span>
              {recorded && point && <p>{fmt((1 - point.taken! / point.raw) * 100)}% modeled reduction at this hit.</p>}
              {reference !== 'none' && <p>{ref == null ? 'Selected reference unavailable' : 'Standalone reference ' + fmt(ref)}</p>}
              {validRepeats && repeatCount! > 1 && <p>{recorded ? fmt(point!.taken! * repeatCount!) + ' damage subtotal for ' + repeatCount + ' identical landed hits' :
                'Identical-hit subtotal withheld without verified per-hit damage.'}</p>}
              {point?.byType && <details><summary>Verified damage by type</summary>{Object.entries(point.byType).filter(([, value]) => value.raw > 0)
                .map(([type,value]) => <p key={type}>{type} · {fmt(value.raw)} → {fmt(value.afterDefences)}</p>)}</details>}
              {!recorded && <details><summary>Missing calculation evidence</summary><p>{point?.reason ?? 'No measured result.'}</p></details>}
              {reference === 'life' && column.life.value === null && <details><summary>Life verification</summary><p>{column.life.reason}</p></details>}
              {reference === 'energyShield' && column.energyShield.value === null && <details><summary>Energy Shield verification</summary><p>{column.energyShield.reason}</p></details>}
            </article>;
          })}
        </div>
        <div className="mixed-threshold-points"><details><summary>All measured hit values</summary><table>
          <thead><tr><th>Raw</th>{result.map(column => <th key={column.entry.id}>{column.entry.name}</th>)}</tr></thead><tbody>
            {samples.map((raw,index) => <tr key={raw}><th><button type="button" onClick={() => setCursor(index)}>{fmt(raw)}</button></th>
              {result.map(column => {
                const point = column.points[index];
                return <td key={column.entry.id}>{point.taken !== null ? fmt(point.taken) + ' · verified' : point.preview !== null ? fmt(point.preview) + ' · provisional' : 'Unavailable'}</td>;
              })}
            </tr>)}</tbody></table></details></div>
        <p className="mixed-threshold-note">Raw line is the input, not a modeled result. Curves connect exact measured values with gaps where evidence is missing. Pool lines are standalone verified resources, without damage allocation. The repeat subtotal, when requested, is arithmetic on identical verified hits; no changing Armour, state, avoidance, recovery, resource depletion, or survival is simulated.</p>
      </>}
    </div>
  </details>;
}
