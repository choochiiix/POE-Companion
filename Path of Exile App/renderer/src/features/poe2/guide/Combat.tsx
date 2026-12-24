import { useMemo } from 'react';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation';
import { supportContextConditions } from '../support-combat-context';
import { fmt } from '../Comparison';
import type { GuideContext } from './types';
import './combat-guide.css';

type Evaluation = ReturnType<typeof evaluateBuild>;
type Metric = {
  id: string;
  label: string;
  value: number | null | undefined;
  unit?: string;
};

function metricState(evaluation: Evaluation, metric: Metric) {
  const eligibility = evaluateBuildMetricEligibility(evaluation, metric.id);
  const validity = evaluation.result.validity[metric.id];
  const available = typeof metric.value === 'number' && Number.isFinite(metric.value) && validity?.status !== 'illegal';
  const verified = available && eligibility.status === 'eligible';
  return { ...metric, status: verified ? 'Verified' : available ? 'Provisional' : 'Unavailable',
    amount: available ? fmt(metric.value) + (metric.unit ?? '') : '—',
    reasons: [...new Set([...(validity?.reasons ?? []), ...eligibility.reasons])] };
}

function MetricGrid({ evaluation, metrics }: { evaluation: Evaluation; metrics: Metric[] }) {
  return <dl className="guide-combat-metrics">{metrics.map(metric => {
    const state = metricState(evaluation, metric);
    return <div key={state.id} data-status={state.status}>
      <dt>{state.label}</dt><dd className="guide-combat-value">{state.amount}</dd>
      <dd className="guide-combat-status">{state.status}</dd>
    </div>;
  })}</dl>;
}
const humanize = (value: string) => value.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, char => char.toUpperCase());
const conditionLabels = new Map<string, string>(supportContextConditions);

export function Combat({ build, data, encounter }: GuideContext) {
  const calculation = useMemo(() => {
    try {
      if (!Number.isFinite(encounter.penalty) || encounter.penalty < -200 || encounter.penalty > 0 ||
        !Number.isFinite(encounter.enemy) || encounter.enemy < -100 || encounter.enemy > 100)
        return { error: 'Encounter resistance inputs are invalid.' };
      return { evaluation: evaluateBuild(build, data, encounter.penalty, encounter.enemy, undefined, encounter) };
    } catch (error) { return { error: error instanceof Error ? error.message : String(error) }; }
  }, [build, data, encounter]);
  if (!calculation.evaluation) return <section className="guide-combat" aria-label="Combat model results">
    <div className="guide-combat-banner"><strong>Combat calculation unavailable</strong><p>{calculation.error}</p></div>
  </section>;
  const evaluation = calculation.evaluation;
  const { result, input } = evaluation;
  const offence = result.offence;
  const summary: Metric[] = [
    { id: 'offence.dps', label: 'Hit DPS', value: offence?.dps },
    { id: 'offence.averageHit', label: 'Expected average hit', value: offence?.averageHit },
    { id: 'resources.life', label: 'Maximum Life', value: result.resources.life.value },
    { id: 'resources.armour', label: 'Armour', value: result.resources.armour.value },
  ];
  const resources: Metric[] = [
    { id: 'resources.mana', label: 'Maximum Mana', value: result.resources.mana.value },
    { id: 'resources.energyShield', label: 'Energy Shield', value: result.resources.energyShield.value },
    { id: 'resources.evasion', label: 'Evasion', value: result.resources.evasion.value },
    { id: 'resources.spirit', label: 'Spirit capacity', value: result.resources.spirit.value },
    { id: 'reservation.used', label: 'Reserved Spirit', value: result.reservation.used.value },
    { id: 'reservation.remaining', label: 'Unreserved Spirit', value: result.reservation.remaining.value },
    { id: 'defences.playerAccuracy', label: 'Player Accuracy', value: result.defences.playerAccuracy.value },
    { id: 'defences.chanceToEvadeIncomingHit', label: 'Incoming evade chance', value: result.defences.chanceToEvadeIncomingHit.value, unit: '%' },
  ];
  const offensive: Metric[] = [
    { id: 'offence.rate', label: 'Activation rate', value: offence?.rate, unit: '/s' },
    { id: 'defences.outgoingChanceToHit', label: 'Outgoing chance to hit', value: result.defences.outgoingChanceToHit.value, unit: '%' },
    { id: 'offence.criticalChance', label: 'Critical chance', value: offence?.criticalChance, unit: '%' },
    { id: 'skillManaCost', label: 'Upfront Mana cost', value: result.skillManaCost.value },
  ];
  const resistanceMetrics: Metric[] = Object.entries(result.resistances).map(([key, value]) => ({
    id: 'resistances.' + key, label: humanize(key) + ' resistance', value: value.effective, unit: '%',
  }));
  const states = [...summary, ...resources, ...offensive, ...resistanceMetrics].map(metric => metricState(evaluation, metric));
  const verifiedCount = states.filter(metric => metric.status === 'Verified').length;
  const hitVerified = metricState(evaluation, summary[1]).status === 'Verified';
  const conditions = [
    ...Object.entries(input.conditions ?? {}).map(([, value]) => String(value)),
    ...(encounter.targetInCullingRange === undefined ? [] : ['Target in Culling range: ' + (encounter.targetInCullingRange ? 'Yes' : 'No')]),
    ...(encounter.noOtherTargets === undefined ? [] : ['No other targets to chain: ' + (encounter.noOtherTargets ? 'Yes' : 'No')]),
    ...Object.entries(encounter.supportCombat ?? {}).map(([key, value]) => (conditionLabels.get(key) ?? humanize(key)) + ': ' +
      (typeof value === 'boolean' ? value ? 'Yes' : 'No' : fmt(value))),
  ];
  const reasons = new Map<string, string[]>();
  for (const state of states.filter(state => state.status !== 'Verified')) {
    for (const reason of state.reasons) {
      const labels = reasons.get(reason) ?? [];
      reasons.set(reason, [...labels, state.label]);
    }
  }
  const reasonRows = [...reasons.entries()];
  const skillName = offence?.skillName ?? input.skill?.id ?? 'No modeled skill';
  const patch = data.patch ?? data.snapshotId ?? 'Pinned local snapshot';
  const eligibilityState = Object.values(evaluation.legality);
  return <section className="guide-combat" aria-label="Combat model results">
    <div className="guide-combat-banner">
      <div><small>Independent Companion model · {patch}</small><h3>{skillName}</h3>
        <p>{input.skill?.kind ? humanize(input.skill.kind) + ' · ' : ''}Weapon set {input.weaponSet ?? 1} · Skill part {evaluation.context.skillPart ?? 1}</p>
      </div>
      <div className="guide-combat-verified">
        <strong>{verifiedCount}/{states.length}</strong><small>metrics verified</small>
        <span>{result.status === 'partial' || verifiedCount < states.length ? 'Partial coverage' : 'Supported subset'}</span>
      </div>
    </div>
    <MetricGrid evaluation={evaluation} metrics={summary}/>
    <div className="guide-combat-columns">
      <section className="guide-combat-card"><h4>Defences & resources</h4>
        <MetricGrid evaluation={evaluation} metrics={resources}/>
      </section>
      <section className="guide-combat-card"><h4>Effective resistances</h4>
        <div className="guide-combat-resistances">{Object.entries(result.resistances).map(([key, resistance]) => {
          const state = metricState(evaluation, { id: 'resistances.' + key, label: key, value: resistance.effective, unit: '%' });
          const verified = state.status === 'Verified';
          const percent = Math.min(100, Math.max(0, resistance.effective / Math.max(1, resistance.maximum) * 100));
          return <div key={key} data-element={key}><div><span>{humanize(key)}</span><strong>{state.amount}</strong></div>
            {verified && <div className="guide-combat-resist-track" aria-hidden="true"><i style={{ width: percent + '%' }}/></div>}
            <small>{state.status}{verified ? ' · Cap ' + fmt(resistance.maximum) + '% · Uncapped ' + fmt(resistance.uncapped) + '%' : ''}</small>
          </div>;
        })}</div>
      </section>
    </div>
    <section className="guide-combat-card"><h4>Attack / spell model</h4>
      <MetricGrid evaluation={evaluation} metrics={offensive}/>
      {hitVerified && offence ? <div className="guide-combat-breakdown"><h5>Recorded damage breakdown</h5>
        <p>Per-damage-type base hit ranges and mean after the modeled target resistance. Criticals, chance to hit and delivery are reflected separately in the expected-hit and DPS metrics.</p>
        <table><thead><tr><th>Type</th><th>Modeled range</th><th>Mean</th><th>After resistance</th></tr></thead>
          <tbody>{Object.entries(offence.damage).map(([type, values]) => <tr key={type}><th>{humanize(type)}</th>
            <td>{fmt(values.min)}–{fmt(values.max)}</td><td>{fmt(values.average)}</td><td>{fmt(values.afterResistance)}</td></tr>)}</tbody></table>
      </div> : <p className="guide-combat-muted">The typed hit breakdown is withheld until the expected-hit metric is verified.</p>}
      {offence?.delivery && metricState(evaluation, summary[0]).status === 'Verified' &&
        <p className="guide-combat-muted">Delivery: {fmt(offence.delivery.hitsPerUse)} hits per modeled use against one target · {fmt(offence.delivery.damagePerUse)} damage per use.</p>}
    </section>
    <section className="guide-combat-card guide-combat-context"><h4>Recorded encounter assumptions</h4>
      <dl>{[
        ['Campaign elemental resistance penalty', fmt(encounter.penalty) + '%'],
        ['Enemy elemental / chaos resistance', fmt(encounter.enemy) + '%'],
        ['Enemy accuracy', input.enemy?.accuracy === undefined ? 'Unspecified' : fmt(input.enemy.accuracy)],
        ['Target evasion', input.enemy?.evasion === undefined ? 'Unspecified' : fmt(input.enemy.evasion)],
        ['Attack distance', input.enemy?.distanceMeters === undefined ? 'Unspecified' : fmt(input.enemy.distanceMeters) + ' m'],
      ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {conditions.length > 0 && <div className="guide-combat-conditions"><h5>Explicit conditional inputs</h5><ul>
        {conditions.map((condition, index) => <li key={index}>{condition}</li>)}
      </ul></div>}
    </section>
    <section className="guide-combat-limits">
      <h4>Coverage and verification</h4>
      <p>Verified values passed the metric-specific evidence and required legality checks for this snapshot. Provisional values are incomplete model subtotals. They do not establish a gain, survivability outcome, or game-wide prediction.</p>
      <p>{eligibilityState.filter(status => status === 'illegal').length} failed legality domains · {eligibilityState.filter(status => status === 'unknown').length} unresolved legality domains · {result.diagnostics.length} unresolved effects.</p>
      {reasonRows.length > 0 && <ul>{reasonRows.slice(0, 10).map(([reason, labels]) =>
        <li key={reason}><strong>{labels.slice(0, 3).join(', ')}{labels.length > 3 ? ' and ' + (labels.length - 3) + ' others' : ''}</strong> · {reason}</li>)}</ul>}
      {reasonRows.length > 10 && <p>{reasonRows.length - 10} additional verification reasons exist in the full calculation breakdown.</p>}
      <p>Expected hit and hit DPS cover modeled skill delivery only. Unresolved ailments, minions, triggers, avoidance and recovery are excluded when their inputs or mechanics are unavailable.</p>
    </section>
  </section>;
}
