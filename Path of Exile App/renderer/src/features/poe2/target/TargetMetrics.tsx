import { useMemo, useState } from 'react';
import type { Build } from '../platform';
import { useCalculationData, fmt } from '../Comparison';
import { useLab } from '../intelligence/lab';
import { compareColumns } from '../studio/comparison-board-model';
import './metrics.css';

const groups = ['Overview', 'Offence', 'Resources', 'Defences', 'Resistances'] as const;
const featured = new Set(['offence.dps', 'offence.averageHit', 'resources.life', 'resources.mana',
  'resources.armour', 'resources.evasion', 'resources.energyShield', 'resistances.fire', 'resistances.cold',
  'resistances.lightning', 'resistances.chaos']);
const number = (value: number | null, suffix: string) => value === null ? '—' : fmt(value) + suffix;

export function TargetMetrics({ current, target }: { current: Build; target: Build }) {
  const { encounter } = useLab();
  const { data, error } = useCalculationData();
  const [group, setGroup] = useState<(typeof groups)[number]>('Overview');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const valid = Number.isFinite(encounter.penalty) && encounter.penalty >= -200 && encounter.penalty <= 0 &&
    Number.isFinite(encounter.enemy) && Math.abs(encounter.enemy) <= 100;
  const comparison = useMemo(() => valid && data ? compareColumns([
    { id: 'current', name: 'Current', build: current }, { id: 'target', name: 'Target', build: target },
  ], data, encounter) : undefined, [current, target, data, encounter, valid]);
  const comparable = comparison?.rows.filter(row => row.cells[1]?.difference !== null) ?? [];
  const equal = comparable.filter(row => row.cells[1].difference?.delta === 0).length;
  const rows = comparison?.rows.filter(row => (group === 'Overview' ? featured.has(row.metric.id) : row.metric.group === group) &&
    (!verifiedOnly || row.cells[1].difference !== null)) ?? [];

  return <section className="target-metrics" aria-label="Target build calculation progress">
    <header className="target-metrics-header">
      <div><h3>Modeled target progress</h3>
        <p>Campaign penalty {encounter.penalty}% · enemy resistances {encounter.enemy}% · independent calculation engine</p></div>
      {comparison && <div className="target-metrics-summary">
        <div><strong>{comparable.length}/{comparison.rows.length}</strong><small>Comparable</small></div>
        <div><strong>{equal}</strong><small>Exact matches</small></div>
      </div>}
    </header>
    {!comparison ? <p role="status">{error || (!valid ? 'Enter valid encounter settings in Calculations.' : 'Loading pinned calculation data…')}</p> : <>
      <div className="target-metrics-identities">
        {comparison.columns.map((column, index) => <div key={column.entry.id}>
          <small>{index === 0 ? 'Current build' : 'Target build'}</small>
          <strong>{column.evaluation?.result.offence?.skillName ?? String(column.entry.build.ascendancy || column.entry.build.className || 'Unknown class')}</strong>
          <span>Level {String(column.entry.build.level ?? '—')} · Set {column.evaluation?.input.weaponSet ?? String(column.entry.build.weaponSet ?? 1)}</span>
          {column.error ? <span className="target-metrics-warning">Calculation unavailable</span> :
            <span>{Object.values(column.evaluation?.legality ?? {}).filter(status => status !== 'verified').length} legality domains unresolved or failed</span>}
        </div>)}
      </div>
      {comparison.columns[1].gate?.reason && <p className="target-metrics-warning">{comparison.columns[1].gate.reason}</p>}
      <div className="target-metrics-controls">
        <div className="target-metrics-tabs" role="group" aria-label="Metric category">{groups.map(name =>
          <button key={name} type="button" aria-pressed={name === group} onClick={() => setGroup(name)}>{name}</button>)}</div>
        <label><input type="checkbox" checked={verifiedOnly} onChange={event => setVerifiedOnly(event.target.checked)}/> Comparable only</label>
      </div>
      <p className="target-metrics-caption">Each comparable metric shows current and target values on a common scale. The gap is target minus current. Provisional or incompatible contexts have no gap.</p>
      <div className="target-metrics-grid">
        {rows.map(({ metric, cells }) => {
          const [a, b] = cells;
          const gap = b.difference;
          const suffix = metric.percent ? '%' : metric.suffix ?? '';
          // Signed range prevents negative resistance or reductions from being
          // represented as impossible negative bar widths.
          const min = gap && a.value !== null && b.value !== null ? Math.min(0, a.value, b.value) : 0;
          const max = gap && a.value !== null && b.value !== null ? Math.max(0, a.value, b.value) : 0;
          const span = Math.max(1, max - min);
          const zero = -min / span * 100;
          const scale = (amount: number) => (amount - min) / span * 100;
          const ratio = (amount: number) => Math.abs(scale(amount) - zero);
          const positive = gap && gap.delta > 0 ? '+' : '';
          return <article className="target-metric" key={metric.id}>
            <header><h4>{metric.name}</h4>
              <span className={gap ? 'target-metric-gap' : 'target-metrics-warning'}>{gap ?
                gap.delta === 0 ? 'Matches' : positive + fmt(gap.delta) + (metric.percent ? ' pp' : metric.suffix ?? '') + ' gap'
                : 'Blocked'}</span></header>
            <div className="target-metric-values">{cells.map((cell, index) => <div key={index}>
              <small>{index ? 'Target' : 'Current'}</small>
              <strong>{number(cell.value, suffix)}</strong>
              {cell.value !== null && !cell.verified && <small className="target-metrics-warning">Provisional</small>}
              {cell.value === null && <small>Unavailable</small>}
              {gap && cell.value !== null && <div className="target-metric-track" aria-hidden="true">
                <span className={index ? 'target' : 'current'} style={{ left: Math.min(zero, scale(cell.value)) + '%', width: ratio(cell.value) + '%' }}/>
                <i style={{ left: zero + '%' }}/>
              </div>}
            </div>)}</div>
            {!gap && <details className="target-metrics-reason">
              <summary>Why blocked?</summary>
              {b.reasons.map(reason => <p key={reason}>{reason}</p>)}
            </details>}
          </article>;
        })}
      </div>
      {rows.length === 0 && <p role="status">No comparable metrics in this category.</p>}
    </>}
  </section>;
}
