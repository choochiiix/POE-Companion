import { Fragment, useMemo, useState } from 'react';
import type { Poe2CalculationResult } from '../../../../../calculation-engine/poe2/model.ts';
import { useCalculationData, fmt } from '../Comparison';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility, shift } from '../evaluation';
import { useLab } from '../intelligence/lab';
import type { Build } from '../platform';
import './impact.css';

type Evaluation = ReturnType<typeof evaluateBuild>;
type Metric = {
  id: string;
  name: string;
  group: string;
  read: (result: Poe2CalculationResult) => number | null | undefined;
  unit?: 'percent' | 'rate';
};
const metrics: Metric[] = [
  { id: 'offence.dps', name: 'Hit DPS', group: 'Offence', read: result => result.offence?.dps },
  { id: 'offence.averageHit', name: 'Average hit', group: 'Offence', read: result => result.offence?.averageHit },
  { id: 'offence.rate', name: 'Activation rate', group: 'Offence', read: result => result.offence?.rate, unit: 'rate' },
  { id: 'skillManaCost', name: 'Upfront Mana cost', group: 'Offence', read: result => result.skillManaCost.value },
  { id: 'offence.criticalChance', name: 'Critical chance', group: 'Offence', read: result => result.offence?.criticalChance, unit: 'percent' },
  { id: 'defences.outgoingChanceToHit', name: 'Chance to hit', group: 'Offence', read: result => result.defences.outgoingChanceToHit.value, unit: 'percent' },
  { id: 'resources.life', name: 'Life', group: 'Resources', read: result => result.resources.life.value },
  { id: 'resources.mana', name: 'Mana', group: 'Resources', read: result => result.resources.mana.value },
  { id: 'resources.spirit', name: 'Spirit', group: 'Resources', read: result => result.resources.spirit.value },
  { id: 'reservation.remaining', name: 'Unreserved Spirit', group: 'Resources', read: result => result.reservation.remaining.value },
  { id: 'resources.armour', name: 'Armour', group: 'Defences', read: result => result.resources.armour.value },
  { id: 'resources.evasion', name: 'Evasion', group: 'Defences', read: result => result.resources.evasion.value },
  { id: 'resources.energyShield', name: 'Energy Shield', group: 'Defences', read: result => result.resources.energyShield.value },
  { id: 'defences.chanceToEvadeIncomingHit', name: 'Chance to evade incoming hit', group: 'Defences', read: result => result.defences.chanceToEvadeIncomingHit.value, unit: 'percent' },
  ...(['fire', 'cold', 'lightning', 'chaos'] as const).map((type): Metric => ({
    id: 'resistances.' + type, name: type[0].toUpperCase() + type.slice(1) + ' resistance', group: 'Resistances',
    read: result => result.resistances[type].effective, unit: 'percent',
  })),
];

function evaluationValue(evaluation: Evaluation, metric: Metric) {
  const amount = metric.read(evaluation.result);
  const value = typeof amount === 'number' && Number.isFinite(amount) ? amount : null;
  const eligibility = evaluateBuildMetricEligibility(evaluation, metric.id);
  return { value, eligibility, verified: eligibility.status === 'eligible' && value !== null };
}

function formatMetric(metric: Metric, value: number | null) {
  return value === null ? '—' : fmt(value) + (metric.unit === 'percent' ? '%' : metric.unit === 'rate' ? '/s' : '');
}

function titleCase(value: string) {
  return value.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, char => char.toUpperCase());
}

export function ImpactPreview({ before, after }: { before: Build; after: Build }) {
  const { encounter } = useLab();
  const { data, error } = useCalculationData();
  const [section, setSection] = useState('All');
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [openMetric, setOpenMetric] = useState<string>();
  const valid = Number.isFinite(encounter.penalty) && encounter.penalty >= -200 && encounter.penalty <= 0 &&
    Number.isFinite(encounter.enemy) && encounter.enemy >= -100 && encounter.enemy <= 100;
  const pair = useMemo(() => {
    if (!data || !valid) return undefined;
    try {
      const a = evaluateBuild(before, data, encounter.penalty, encounter.enemy, undefined, encounter);
      const b = evaluateBuild(after, data, encounter.penalty, encounter.enemy, undefined, encounter);
      return { a, b, gate: comparisonGate(before, after, a, b, valid) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }, [data, before, after, valid, encounter]);

  if (!pair || 'error' in pair) return <section className="impact-preview" aria-label="Modeled experiment impact">
    <h3>Modeled impact</h3>
    <p role="status">{pair && 'error' in pair ? pair.error : error || (!valid ? 'Enter valid encounter settings in Calculations.' : 'Loading pinned calculation data…')}</p>
  </section>;

  const { a, b, gate } = pair;
  const rows = metrics.map(metric => {
    const first = evaluationValue(a, metric);
    const second = evaluationValue(b, metric);
    const comparable = first.verified && second.verified && gate.canCompareMetric(metric.id);
    const difference = comparable ? shift(first.value, second.value, metric.unit === 'percent') : null;
    const reasons = !difference ? [...new Set([
      ...(!first.verified ? first.eligibility.reasons.map(reason => 'Before: ' + reason) : []),
      ...(!second.verified ? second.eligibility.reasons.map(reason => 'Experiment: ' + reason) : []),
      ...(first.verified && second.verified && !comparable ? [gate.reason ?? 'The metric comparison context is not established.'] : []),
    ])] : [];
    return { metric, first, second, difference, reasons };
  });
  const visible = rows.filter(row => (section === 'All' || row.metric.group === section) &&
    (!onlyChanged || row.difference !== null && row.difference.delta !== 0));
  const displayed = visible.filter(row => row.first.value !== null || row.second.value !== null || row.difference)
    .sort((left, right) => Number(!!right.difference?.delta) - Number(!!left.difference?.delta) ||
      Number(!!right.difference) - Number(!!left.difference));
  const unavailable = visible.filter(row => row.first.value === null && row.second.value === null);
  const legalities = Object.entries(b.legality);
  const illegal = legalities.filter(([, status]) => status === 'illegal').length;
  const unknown = legalities.filter(([, status]) => status === 'unknown').length;
  const verifiedChanges = rows.filter(row => row.difference !== null && row.difference.delta !== 0).length;
  const comparableRows = rows.filter(row => row.difference !== null).length;
  const previewValues = displayed.some(row => [row.first, row.second].some(entry => entry.value !== null && !entry.verified));

  function rowsTable(items: typeof rows) {
    return <table className="impact-table">
      <thead><tr><th scope="col">Metric</th><th scope="col">Before</th><th scope="col">Trial</th><th scope="col">Change</th></tr></thead>
      <tbody>{items.map(({ metric, first, second, difference, reasons }) => {
        const changed = difference !== null && difference.delta !== 0;
        const delta = difference ? (difference.delta > 0 ? '+' : '') + fmt(difference.delta) +
          (metric.unit === 'percent' ? ' pp' : metric.unit === 'rate' ? '/s' : '') : '';
        const maximum = difference && first.value !== null && second.value !== null &&
          first.value >= 0 && second.value >= 0 ? Math.max(first.value, second.value, 1) : null;
        const expanded = openMetric === metric.id;
        return <Fragment key={metric.id}>
          <tr className={changed ? 'impact-row-changed' : ''}>
            <th scope="row">{metric.name}</th>
            {[first, second].map((entry, index) => <td key={index}>
              <span className="impact-amount">{formatMetric(metric, entry.value)}{entry.value !== null && !entry.verified &&
                <small className="impact-preview-mark" title="Provisional engine value"> *</small>}</span>
              {maximum !== null && entry.value !== null && <span className="impact-bar" aria-hidden="true">
                <i style={{ width: (entry.value / maximum * 100) + '%' }}/></span>}
            </td>)}
            <td>{difference ? <span className={changed ? 'impact-delta' : 'impact-no-delta'}>{changed ? delta : '—'}</span> :
              <button type="button" className="impact-why" aria-expanded={expanded} aria-label={'Why ' + metric.name + ' comparison is unavailable'}
                onClick={() => setOpenMetric(expanded ? undefined : metric.id)}>Why?</button>}</td>
          </tr>
          {expanded && !difference && <tr className="impact-reason-row"><td colSpan={4}>
            {reasons.length ? <ul>{reasons.map(reason => <li key={reason}>{reason}</li>)}</ul> :
              <p>One or both modeled values are unavailable.</p>}
          </td></tr>}
        </Fragment>;
      })}</tbody>
    </table>;
  }

  return <section className="impact-preview" aria-label="Modeled experiment impact">
    <header className="impact-heading">
      <div><h3>Trial impact</h3>
        <p>{comparableRows ? verifiedChanges + ' verified changes · ' + comparableRows + ' comparable metrics' : 'No comparable metrics in this setup'}</p></div>
      <details className="impact-legality">
        <summary className={illegal ? 'impact-failed' : ''}>{illegal ? illegal + ' failed checks' : unknown ? unknown + ' pending checks' : 'Checks verified'}</summary>
        <div>{legalities.map(([domain, status]) => <span key={domain} className={'impact-legal-' + status}>{titleCase(domain)} · {status}</span>)}</div>
        <p>{b.result.diagnostics.length} unresolved effects · {b.result.reservation.overReserved === true ? 'Spirit reservation exceeds capacity.' :
          b.result.reservation.overReserved === false ? 'Known Spirit reservation is within capacity.' : 'Spirit reservation capacity is unresolved.'}</p>
        <p>Shared encounter: penalty {encounter.penalty}% · enemy resistance {encounter.enemy}%.</p>
        {gate.reason && <p>{gate.reason}</p>}
      </details>
    </header>
    <div className="impact-tools">
      <div className="impact-tabs" role="group" aria-label="Metric category">{['All', 'Offence', 'Resources', 'Defences', 'Resistances'].map(name =>
        <button key={name} type="button" aria-pressed={name === section} onClick={() => { setSection(name); setOpenMetric(undefined); }}>{name}</button>)}</div>
      <button type="button" className="impact-change-filter" aria-pressed={onlyChanged} onClick={() => setOnlyChanged(value => !value)}>Changes only</button>
    </div>
    {displayed.length > 0 ? rowsTable(displayed) :
      <p className="impact-empty" role="status">{onlyChanged ? 'No verified changes match this filter.' : 'No available values in this category.'}</p>}
    {previewValues && <p className="impact-legend">* Provisional value. Change unavailable.</p>}
    {unavailable.length > 0 && <details className="impact-unavailable">
      <summary>{unavailable.length} unavailable {unavailable.length === 1 ? 'metric' : 'metrics'}</summary>
      {rowsTable(unavailable)}
    </details>}
    <details className="impact-method"><summary>How comparisons work</summary>
      <p>Independent Companion calculations. A change appears only when both values and their matching contexts pass the metric-specific comparison gate. Provisional values are incomplete modeled subtotals. The table shows unavailable effects without inventing a change.</p>
    </details>
  </section>;
}