import { useEffect, useMemo, useState } from 'react';
import type { Build } from './platform';
import { fetchJson } from '@/adapters/api';
import type { Poe2CalculationData } from './calculations-adapter';
import { issues } from './intelligence/audit';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility, shift } from './evaluation';
import { useLab } from './intelligence/lab';
import './experiments.css';

export function useCalculationData(enabled = true) {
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
      if (live) set({ data: { tree, skills, items, characters, augments, snapshotId: 'poe2-1.0.0-hotfix9', patch: '1.0.0 Hotfix 9' } });
    }).catch(error => { if (live) set({ error: String(error) }); });
    return () => { live = false; };
  }, [enabled]);
  return state;
}

export const fmt = (value?: number | null) => value == null || !Number.isFinite(value)
  ? '—'
  : value.toLocaleString(undefined, { maximumFractionDigits: 2 });

export function Comparison({ before, after, penalty: overridePenalty, enemy: overrideEnemy }: {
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

  if (!pair) return <p role="status">{error || (!validEncounter ? 'Enter valid common encounter inputs.' : data ? 'Invalid calculation inputs.' : 'Loading comparison…')}</p>;

  const [beforeEvaluation, afterEvaluation] = pair;
  const a = beforeEvaluation.result;
  const b = afterEvaluation.result;
  const reserved = [a.reservation, b.reservation];
  const partA = beforeEvaluation.context.skillPart ?? 1;
  const partB = afterEvaluation.context.skillPart ?? 1;
  const gate = comparisonGate(before, after, beforeEvaluation, afterEvaluation, validEncounter);
  const showOffence = gate.sameSet && gate.sameSkill && gate.samePart && Boolean(a.offence && b.offence);

  function row(name: string, x: number | null, y: number | null, percentagePoints: boolean, eligible: boolean, metricId: string, blockedReason?: string) {
    const difference = eligible ? shift(x, y, percentagePoints) : null;
    const value = (amount: number | null, evaluation: typeof beforeEvaluation) =>
      evaluateBuildMetricEligibility(evaluation, metricId).status === 'eligible' ? fmt(amount)
        : amount === null ? '—' : `${fmt(amount)} (provisional)`;
    return <tr key={name}><th>{name}</th><td>{value(x, beforeEvaluation)}</td><td>{value(y, afterEvaluation)}</td>
      <td title={eligible ? undefined : 'This metric is provisional or unavailable for one or both builds.'}>
        {eligible ? `${difference && difference.delta > 0 ? '+' : ''}${fmt(difference?.delta)}${difference && percentagePoints ? ' pp' : ''}` : blockedReason ? `Blocked: ${blockedReason}` : 'Blocked'}
      </td>
      <td>{eligible ? `${fmt(difference?.relative)}${difference?.relative != null ? '%' : ''}` : '—'}</td></tr>;
  }

  const warning = gate.reason ?? gate.offenceReason;
  const critReason = [...new Set([beforeEvaluation, afterEvaluation].flatMap(value => evaluateBuildMetricEligibility(value, 'offence.criticalChance').reasons))].join(' ') || gate.reason || 'Critical chance comparison inputs are unavailable.';

  return <section className="experiment">
    <p>Companion independent TypeScript engine · {beforeEvaluation.provider.id} v{beforeEvaluation.provider.version} · partial mechanical coverage / Hotfix 9 · penalty {penalty}% · enemy resistances {enemy}%. Check requirements and diagnostics before applying.</p>
    <p>Skill part {partA} to {partB}. Spirit reserved / headroom {reserved.map((result, index) =>
      result.used.value === null ? 'Unknown: ' + (result.used.reason ?? 'reservation incomplete')
        : fmt(result.used.value) + ' / ' + (result.remaining.value === null
          ? 'unknown' : fmt(result.remaining.value)) +
          (evaluateBuildMetricEligibility(pair[index], 'reservation.remaining').status === 'eligible' ? '' : ' (provisional)'),
    ).join(' to ')}</p>
    <p>{pair.map(evaluation => 'Set ' + evaluation.input.weaponSet + ' / ' +
      (evaluation.result.offence?.skillName ?? evaluation.result.offence?.skillId ?? 'No modeled skill')).join(' → ')}</p>
    {warning && <p role="status">{warning}</p>}
    {issues(before,a).map((row, issueIndex) =>
      <p key={'before:' + issueIndex}>Before · {row.label} · {row.text}</p>,
    )}
    {issues(after,b).map((row, issueIndex) =>
      <p key={'after:' + issueIndex}>After · {row.label} · {row.text}</p>,
    )}
    <div className="experiment-scroll"><table><thead><tr><th>Metric</th><th>Before</th><th>After</th><th>Change</th><th>Relative</th></tr></thead><tbody>
      {showOffence && row('Average hit', a.offence!.averageHit, b.offence!.averageHit, false, gate.canCompareMetric('offence.averageHit'), 'offence.averageHit')}
      {showOffence && row('Hits model · DPS', a.offence!.dps, b.offence!.dps, false, gate.canCompareOffence, 'offence.dps')}
      {showOffence && row('Critical chance', a.offence!.criticalChance, b.offence!.criticalChance, true, gate.canCompareMetric('offence.criticalChance'), 'offence.criticalChance', critReason)}
      {Object.entries(a.resources).map(([key, value]) => row(key, value.value,
        b.resources[key as keyof typeof b.resources].value, false, gate.canCompareMetric(`resources.${key}`), `resources.${key}`))}
      {Object.entries(a.resistances).map(([key, value]) => row(key + ' resistance', value.effective,
        b.resistances[key as keyof typeof b.resistances].effective, true, gate.canCompareMetric(`resistances.${key}`), `resistances.${key}`))}
    </tbody></table></div>
    {[a, b].map((result, index) => <details key={index}>
      <summary>{index ? 'After' : 'Before'} · {result.diagnostics.length} diagnostics</summary>
      {result.diagnostics.map((diagnostic, diagnosticIndex) =>
        <p key={diagnosticIndex}>{diagnostic.sourceId} · {diagnostic.effect}</p>,
      )}
    </details>)}
    {Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
      .filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
      .map(key => <details key={key}><summary>Changed input · {key}</summary>
        <pre>{JSON.stringify(before[key], null, 2) ?? 'Unset'}{'\n→\n'}{JSON.stringify(after[key], null, 2) ?? 'Unset'}</pre>
      </details>)}
  </section>;
}
