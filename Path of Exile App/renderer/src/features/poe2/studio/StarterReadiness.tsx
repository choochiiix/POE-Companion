import { useState } from 'react';
import type { Evaluation } from '../encounter-lab/breakdown-model';
import { metricBlockers, metricReading } from '../metric-evidence';
import { MetricEvidence } from '../MetricEvidence';
import { evaluateBuildMetricEligibility } from '../evaluation';
import { fmt } from '../Comparison';

const metrics = ['resources.life', 'resistances.cold', 'reservation.remaining', 'offence.averageHit', 'offence.dps'];
const labels = { passive: 'Passive', ascendancy: 'Ascendancy', weaponSet1: 'Weapon set 1',
  weaponSet2: 'Weapon set 2', weaponSet3: 'Weapon set 3' };

function ReadinessRow({ id, evaluation }: { id: string; evaluation: Evaluation }) {
  const [open, setOpen] = useState(false);
  const value = metricReading(evaluation, id);
  const status = evaluateBuildMetricEligibility(evaluation, id).status;
  const primary = metricBlockers(evaluation, id)[0];
  const title = status === 'eligible' ? 'Evidence verified' : status === 'rejected' ? 'Configuration rejected'
    : primary?.category === 'mechanic' ? 'Engine limitation' : primary?.category === 'mapping' ? 'Incomplete mapping' : 'Missing input';
  return <li data-metric={id} data-state={status}>
    <span><strong>{value.label}</strong><small>{title}</small></span>
    <b>{value.value === null ? 'Unavailable' : fmt(value.value) + (value.unit ?? '')}</b>
    <details onToggle={event => setOpen(event.currentTarget.open)}>
      <summary aria-label={'Explain ' + value.label}>{primary?.message ?? 'Show calculation'}</summary>
      {open && <MetricEvidence evaluation={evaluation} metricId={id}/>}
    </details>
  </li>;
}

export function StarterReadiness({ evaluation }: { evaluation: Evaluation | null }) {
  if (!evaluation) return <section className="studio-surface studio-readiness">
    <h2>Build readiness</h2><p role="status">Validation unavailable. Review the character and saved inputs.</p>
  </section>;
  const progression = evaluation.context.progression;
  const passive = progression?.budgets.passive;
  const allowance = passive?.earnedLowerBound;
  const remaining = allowance !== undefined && passive?.allocated != null ? allowance - passive.allocated : undefined;
  const ids = evaluation.input.effectWindow?.id === 'ContagionPlayer' ? [...metrics,'offence.dotPerSecond'] : metrics;
  return <section className="studio-surface studio-readiness" aria-label="Build readiness">
    <div className="studio-section-title"><h2>Build readiness</h2>
      <span>Independent engine · {evaluation.context.patch ?? 'partial coverage'}</span></div>
    <p>Unconfirmed values are subtotals. Expand a result to check its inputs.</p>
    <details className="studio-budget-summary">
      <summary>Passive points · {allowance === undefined ? 'level allowance unknown' :
        allowance + ' from levels · ' + passive?.allocated + ' allocated'} · {evaluation.legality.passives}</summary>
      {remaining !== undefined && <p>{remaining < 0 ? -remaining + ' beyond level allowance' :
        remaining + ' unspent from levels'}. Quest points and exact totals require separate evidence.</p>}
      <dl>{progression && Object.values(progression.budgets).map(b =>
        <div key={b.id}><dt>{labels[b.id]}</dt>
          <dd>Earned {b.exactEarned ?? (b.earnedLowerBound === undefined ? 'unknown' : 'at least ' + b.earnedLowerBound)}</dd>
          <dd>Allocated {b.allocated ?? 'unknown'}</dd>
          {b.planningAssumption !== undefined && <dd>Manual plan {b.planningAssumption}</dd>}
        </div>)}</dl>
    </details>
    <ul>{ids.map(id => <ReadinessRow key={id} id={id} evaluation={evaluation}/>)}</ul>
  </section>;
}
