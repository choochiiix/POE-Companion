import { useEffect, useMemo, useState } from 'react';
import { poe2Patch, poe2SnapshotVersion, type Build } from './platform';
import { fetchJson } from '@/adapters/api';
import type { Poe2CalculationData } from './calculations-adapter';
import { issues } from './intelligence/audit';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility, shift } from './evaluation';
import { useLab } from './intelligence/lab';
import { MetricChange } from './MetricEvidence';
import './experiments.css';

// Keep the live region mounted and coalesce rapid edits without delaying visible results.
export function ComparisonStatus({ message }: { message: string }) {
  const [announcement, announce] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => announce(message), 200);
    return () => window.clearTimeout(timer);
  }, [message]);
  return <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</span>;
}

export function useCalculationData(enabled = true) {
  const [attempt, setAttempt] = useState(0);
  const [state, set] = useState<{ data?: Poe2CalculationData; error?: string }>({});
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    set(previous => previous.data ? previous : {});
    Promise.all([
      ...['tree/tree', 'skills/data', 'items/items', 'character/classes'].map(path =>
        fetchJson('/poe2/' + path + '.json')),
      fetchJson('/poe2/augments/index.json').catch(() => undefined),
    ]).then(([tree, skills, items, characters, augments]) => {
      if (live) set({ data: { tree, skills, items, characters, augments, snapshotId: poe2SnapshotVersion, patch: poe2Patch } });
    }).catch(error => { if (live) set({ error: String(error) }); });
    return () => { live = false; };
  }, [enabled, attempt]);
  return useMemo(() => ({ ...state, retry: () => setAttempt(value => value + 1) }), [state]);
}

export const fmt = (value?: number | null) => value == null || !Number.isFinite(value)
  ? '—'
  : value.toLocaleString(undefined, { maximumFractionDigits: 2 });

export function Comparison({ before, after, context, penalty: overridePenalty, enemy: overrideEnemy }: {
  context?: string;
  before: Build;
  after: Build;
  penalty?: number;
  enemy?: number;
}) {
  const { encounter } = useLab();
  const penalty = overridePenalty ?? encounter.penalty;
  const enemy = overrideEnemy ?? encounter.enemy;
  const { data, error } = useCalculationData();
  const validEncounter = Number.isFinite(penalty) && penalty >= -200 && penalty <= 0 &&
    Number.isFinite(enemy) && enemy >= -100 && enemy <= 100;
  const pair = useMemo(() => {
    if (!data || !validEncounter) return null;
    try {
      return [before, after].map(build => evaluateBuild(build, data, penalty, enemy, undefined, encounter));
    } catch {
      return null;
    }
  }, [before, after, data, penalty, enemy, validEncounter, encounter]);

  if (!pair) {
    const message = error || (!validEncounter ? 'Enter valid common encounter inputs.' : data ? 'Invalid calculation inputs.' : 'Loading comparison…');
    return <><ComparisonStatus message={message}/><p>{message}</p></>;
  }

  const [beforeEvaluation, afterEvaluation] = pair;
  const a = beforeEvaluation.result;
  const b = afterEvaluation.result;
  const reserved = [a.reservation, b.reservation];
  const partA = beforeEvaluation.context.skillPart ?? 1;
  const partB = afterEvaluation.context.skillPart ?? 1;
  const gate = comparisonGate(before, after, beforeEvaluation, afterEvaluation, validEncounter);
  const showOffence = gate.sameSet && gate.sameSkill && gate.samePart && Boolean(a.offence && b.offence);
  const notes = [
    ...issues(before, a).map(row => ({ side: 'Before', ...row })),
    ...issues(after, b).map(row => ({ side: 'After', ...row })),
  ];
  const changedInputs = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
    .filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]));

  function row(name: string, x: number | null, y: number | null, percentagePoints: boolean, eligible: boolean, metricId: string) {
    const difference = eligible ? shift(x, y, percentagePoints) : null;
    const reason = difference ? undefined : gate.blockedReason(metricId);
    const value = (amount: number | null, evaluation: typeof beforeEvaluation) =>
      evaluateBuildMetricEligibility(evaluation, metricId).status === 'eligible' ? fmt(amount)
        : amount === null ? '—' : `${fmt(amount)} (provisional)`;
    return <tr key={name} data-comparable={Boolean(difference)}>
      <th scope="row">{name}</th><td>{value(x, beforeEvaluation)}</td><td>{value(y, afterEvaluation)}</td>
      <td>
        {difference ? `${difference.delta > 0 ? '+' : ''}${fmt(difference.delta)}${percentagePoints ? ' pp' : ''}` :
          metricId === 'offence.criticalChance' ? `Blocked: ${reason}` :
          <details><summary aria-label={`Blocked change for ${name}. Show reason`}>Blocked</summary>{reason}</details>}
      </td>
      <td>{difference?.relative != null ? fmt(difference.relative) + '%' : '—'}</td></tr>;
  }

  const warning = gate.offenceReason ? 'Hit DPS unavailable. ' + gate.offenceReason : gate.reason;
  const skillA = a.offence?.skillName ?? (gate.sameSkill ? b.offence?.skillName : undefined) ??
    (beforeEvaluation.context.skillId ? 'Unresolved skill' : 'No modeled skill');
  const skillB = b.offence?.skillName ?? (afterEvaluation.context.skillId ? 'Unresolved skill' : 'No modeled skill');

  const life = gate.canCompareMetric('resources.life') && shift(a.resources.life.value, b.resources.life.value);
  const dps = gate.canCompareOffence && shift(a.offence?.dps ?? null, b.offence?.dps ?? null);
  const change = (delta: number) => delta === 0 ? 'unchanged' : (delta > 0 ? 'up ' : 'down ') + fmt(Math.abs(delta));
  const summary = ['Build comparison.', context, life && 'Life ' + change(life.delta) + '.',
    dps && 'Hit DPS ' + change(dps.delta) + '.', warning].filter(Boolean).join(' ');
  return <><ComparisonStatus message={summary}/>
  <section className="experiment poe2-build-comparison" aria-label="Build comparison">
    <header className="poe2-comparison-heading">
      <div><h3>Build comparison</h3><p>Before → after · {gate.sameEncounterContext ? 'shared encounter inputs' : 'inputs checked per metric'}</p></div>
      <span className="poe2-comparison-engine">Independent engine · partial coverage</span>
    </header>
    <div className="poe2-comparison-context" aria-label="Comparison context">
      <span><small>Weapon set</small><strong>{beforeEvaluation.input.weaponSet}{beforeEvaluation.input.weaponSet === afterEvaluation.input.weaponSet ? '' : ` → ${afterEvaluation.input.weaponSet}`}</strong></span>
      <span><small>Skill</small><strong>{skillA}{!gate.sameSkill && skillA !== skillB && ` → ${skillB}`}</strong></span>
      <span><small>Skill part</small><strong>{partA}{partA === partB ? '' : ` → ${partB}`}</strong></span>
      <span><small>Spirit · used / headroom</small><strong>{reserved.map((result, index) =>
        result.used.value === null ? 'Unknown' : `${fmt(result.used.value)} / ${result.remaining.value === null
          ? 'unknown' : fmt(result.remaining.value)}${evaluateBuildMetricEligibility(pair[index], 'reservation.remaining').status === 'eligible' ? '' : ' · provisional'}`,
      ).join(' → ')}</strong></span>
      <span><small>Encounter</small><strong>{penalty}% penalty · {enemy}% enemy resist</strong></span>
    </div>
    {warning && <p className="poe2-comparison-warning">{warning}</p>}
    {notes.length > 0 && <details className="poe2-comparison-notes">
      <summary>Review notes · {notes.length}</summary>
      <ul>{notes.map((row, index) => <li key={`${row.side}:${row.label}:${index}`}><b>{row.side} · {row.label}</b> {row.text}</li>)}</ul>
    </details>}
    <div className="experiment-scroll poe2-comparison-table" tabIndex={0} role="region" aria-label="Build comparison results">
      <table aria-label="Build metrics before and after"><thead><tr><th scope="col">Metric</th><th scope="col">Before</th><th scope="col">After</th><th scope="col">Change</th><th scope="col">Relative</th></tr></thead><tbody>
      {showOffence && row('Average hit', a.offence!.averageHit, b.offence!.averageHit, false, gate.canCompareMetric('offence.averageHit'), 'offence.averageHit')}
      {showOffence && row('Hits model · DPS', a.offence!.dps, b.offence!.dps, false, gate.canCompareOffence, 'offence.dps')}
      {showOffence && row('Critical chance', a.offence!.criticalChance, b.offence!.criticalChance, true, gate.canCompareMetric('offence.criticalChance'), 'offence.criticalChance')}
      {Object.entries(a.resources).map(([key, value]) => row(key[0]!.toUpperCase() + key.slice(1), value.value,
        b.resources[key as keyof typeof b.resources].value, false, gate.canCompareMetric(`resources.${key}`), `resources.${key}`))}
      {Object.entries(a.resistances).map(([key, value]) => row(key[0]!.toUpperCase() + key.slice(1) + ' resistance', value.effective,
        b.resistances[key as keyof typeof b.resistances].effective, true, gate.canCompareMetric(`resistances.${key}`), `resistances.${key}`))}
    </tbody></table></div>
    <details className="poe2-comparison-diagnostics">
      <summary>Explain values and changed sources</summary>
      {['resources.life', 'resources.mana', ...Object.keys(a.resistances).map(k => 'resistances.' + k),
        'reservation.remaining', 'offence.averageHit', 'offence.dps'].map(id =>
        <MetricChange key={id} metricId={id} before={beforeEvaluation} after={afterEvaluation}/>)}
    </details>
    <details className="poe2-comparison-diagnostics">
      <summary>Engine diagnostics · {a.diagnostics.length + b.diagnostics.length}</summary>
      {[a, b].map((result, index) => <section key={index}>
        <h4>{index ? 'After' : 'Before'} · {result.diagnostics.length}</h4>
        {result.diagnostics.length ? result.diagnostics.map((diagnostic, diagnosticIndex) =>
          <p key={diagnosticIndex}><code>{diagnostic.sourceId}</code> · {diagnostic.effect}</p>,
        ) : <small>No diagnostics reported.</small>}
      </section>)}
    </details>
    {changedInputs.length > 0 && <details className="poe2-comparison-changes">
      <summary>Changed inputs · {changedInputs.length}</summary>
      {changedInputs.map(key => <details key={key}><summary>{key}</summary>
        <pre>{JSON.stringify(before[key], null, 2) ?? 'Unset'}{'\n→\n'}{JSON.stringify(after[key], null, 2) ?? 'Unset'}</pre>
      </details>)}
    </details>}
  </section></>;
}
