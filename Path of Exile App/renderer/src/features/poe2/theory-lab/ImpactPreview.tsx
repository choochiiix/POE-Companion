import { useMemo, useState } from 'react';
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
  const [section, setSection] = useState('Offence');
  const [onlyChanged, setOnlyChanged] = useState(false);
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
  const legalities = Object.entries(b.legality);
  const illegal = legalities.filter(([, status]) => status === 'illegal').length;
  const unknown = legalities.filter(([, status]) => status === 'unknown').length;
  const verifiedChanges = rows.filter(row => row.difference !== null && row.difference.delta !== 0).length;
  const comparableRows = rows.filter(row => row.difference !== null).length;

  return <section className="impact-preview" aria-label="Modeled experiment impact">
    <header className="impact-heading">
      <div><h3>Modeled impact</h3><p>Penalty {encounter.penalty}% · Enemy resistance {encounter.enemy}%</p></div>
      {comparableRows > 0 && <div className="impact-counter"><strong>{verifiedChanges}</strong><small>changes across {comparableRows} comparable metrics</small></div>}
    </header>
    <details className="impact-legality">
      <summary>Experiment legality · <span className={illegal ? 'impact-failed' : unknown ? 'impact-unknown' : 'impact-verified'}>{illegal ? illegal + ' failed' : unknown ? unknown + ' unverified domains' : 'Verified in supported domains'}</span>
        {b.result.diagnostics.length > 0 && <small> · {b.result.diagnostics.length} unresolved effects</small>}</summary>
      <div>{legalities.map(([domain, status]) => <span key={domain} className={'impact-legal-' + status}>{titleCase(domain)} · {status}</span>)}</div>
      <p>{b.result.reservation.overReserved === true ? 'Spirit reservation exceeds capacity.' : b.result.reservation.overReserved === false ? 'Known Spirit reservation is within capacity.' : 'Spirit reservation capacity is unresolved.'}</p>
    </details>
    {gate.reason && <p className="impact-context">{gate.reason}</p>}
    <div className="impact-tools">
      <div className="impact-tabs" aria-label="Metric category">{['All', 'Offence', 'Resources', 'Defences', 'Resistances'].map(name =>
        <button key={name} type="button" aria-pressed={name === section} onClick={() => setSection(name)}>{name}</button>)}</div>
      <label><input type="checkbox" checked={onlyChanged} onChange={event => setOnlyChanged(event.target.checked)}/> Verified changes only</label>
    </div>
    <p className="impact-context">Verified comparisons use matching calculation contexts. Provisional engine values are informative subtotals. They have no change indicator.</p>
    {!visible.length && <p role="status">No verified changes match this filter.</p>}
    <div className="impact-grid">
      {visible.map(({ metric, first, second, difference, reasons }) => {
        const max = difference && first.value !== null && second.value !== null && first.value >= 0 && second.value >= 0
          ? Math.max(first.value, second.value, 1) : null;
        const changed = difference && difference.delta !== 0;
        const delta = difference ? (difference.delta > 0 ? '+' : '') + fmt(difference.delta) +
          (metric.unit === 'percent' ? ' pp' : metric.unit === 'rate' ? '/s' : '') : '';
        return <article className={'impact-card' + (changed ? ' impact-card-changed' : '')} key={metric.id}>
          <header><h4>{metric.name}</h4><span className={difference ? 'impact-verified' : 'impact-unknown'}>
            {difference ? changed ? delta : 'No change' : 'Blocked'}
          </span></header>
          <div className="impact-card-values">
            {[first, second].map((entry, index) => <div key={index}>
              <small>{index ? 'Experiment' : 'Before'}</small>
              <strong>{formatMetric(metric, entry.value)}</strong>
              {!entry.verified && <small className="impact-unknown">{entry.value === null ? 'Unavailable' : 'Provisional'}</small>}
              {max !== null && entry.value !== null && <div className="impact-bar" aria-hidden="true"><span style={{ width: (100 * entry.value / max) + '%' }}/></div>}
            </div>)}
          </div>
          {!difference && <details className="impact-reasons">
            <summary>Why comparison is blocked</summary>
            {reasons.length ? <ul>{reasons.map(reason => <li key={reason}>{reason}</li>)}</ul> :
              <p>One or both modeled values are unavailable.</p>}
          </details>}
        </article>;
      })}
    </div>
  </section>;
}
