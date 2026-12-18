import { useEffect, useMemo, useState } from 'react';
import type { Build } from './platform';
import { fetchJson } from '@/adapters/api';
import type { Poe2CalculationData } from './calculations-adapter';
import { issues } from './intelligence/audit';
import { comparisonGate, evaluateBuild, shift } from './evaluation';
import { reservation } from './intelligence/reservation';
import type { SkillsSnapshot } from './skills-types';
import { useLab } from './intelligence/lab';
import './experiments.css';

export function useCalculationData() {
  const [state, set] = useState<{ data?: Poe2CalculationData; error?: string }>({});
  useEffect(() => {
    let live = true;
    Promise.all(['tree/tree', 'skills/data', 'items/items', 'character/classes'].map(path =>
      fetchJson('/poe2/' + path + '.json'),
    )).then(([tree, skills, items, characters]) => {
      if (live) set({ data: { tree, skills, items, characters, snapshotId: 'poe2-1.0.0-hotfix9', patch: '1.0.0 Hotfix 9' } });
    }).catch(error => { if (live) set({ error: String(error) }); });
    return () => { live = false; };
  }, []);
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
      return [before, after].map(build => evaluateBuild(build, data, penalty, enemy));
    } catch {
      return null;
    }
  }, [before, after, data, penalty, enemy, validEncounter]);

  if (!pair) return <p role="status">{error || (!validEncounter ? 'Enter valid common encounter inputs.' : data ? 'Invalid calculation inputs.' : 'Loading comparison…')}</p>;

  const [beforeEvaluation, afterEvaluation] = pair;
  const a = beforeEvaluation.result;
  const b = afterEvaluation.result;
  const reserved = [before, after].map(build => reservation(build, data!.skills as SkillsSnapshot));
  const selectedSkill = (build: Build) => Array.isArray(build.poe2Skills)
    ? build.poe2Skills.find(group => group.selected && (group.weaponSet ?? 1) === (build.weaponSet ?? 1))
    : undefined;
  const skillA = selectedSkill(before);
  const skillB = selectedSkill(after);
  const partA = skillA?.skillPart ?? 1;
  const partB = skillB?.skillPart ?? 1;
  const gate = comparisonGate(before, after, beforeEvaluation, afterEvaluation, validEncounter);
  const showOffence = gate.sameSet && gate.sameSkill && gate.samePart && Boolean(a.offence && b.offence);

  function row(name: string, x: number | null, y: number | null, percentagePoints = false, eligible = gate.canCompare) {
    const difference = eligible ? shift(x, y, percentagePoints) : null;
    return <tr key={name}><th>{name}</th><td>{fmt(x)}</td><td>{fmt(y)}</td>
      <td>{difference && difference.delta > 0 ? '+' : ''}{fmt(difference?.delta)}{difference && percentagePoints ? ' pp' : ''}</td>
      <td>{fmt(difference?.relative)}{difference?.relative != null ? '%' : ''}</td></tr>;
  }

  const warning = gate.reason ?? gate.offenceReason;

  return <section className="experiment">
    <p>Companion independent TypeScript engine · {beforeEvaluation.provider.id} v{beforeEvaluation.provider.version} · partial mechanical coverage / Hotfix 9 · penalty {penalty}% · enemy resistances {enemy}%. Check requirements and diagnostics before applying.</p>
    <p>Skill part {partA} to {partB}. Spirit reserved / headroom {reserved.map((result, index) =>
      result.unknown.length ? 'Unknown: ' + result.unknown.join(', ')
        : result.used + ' / ' + (pair[index]!.result.resources.spirit.value === null
          ? 'unknown' : fmt(pair[index]!.result.resources.spirit.value! - result.used)),
    ).join(' to ')}</p>
    <p>{pair.map(evaluation => 'Set ' + evaluation.input.weaponSet + ' / ' +
      (evaluation.result.offence?.skillName ?? evaluation.result.offence?.skillId ?? 'No modeled skill')).join(' → ')}</p>
    {warning && <p role="status">{warning}</p>}
    {[before, after].map((build, index) => issues(build).map((row, issueIndex) =>
      <p key={index + ':' + issueIndex}>{index ? 'After' : 'Before'} · {row.label} · {row.text}</p>,
    ))}
    <div className="experiment-scroll"><table><thead><tr><th>Metric</th><th>Before</th><th>After</th><th>Change</th><th>Relative</th></tr></thead><tbody>
      {showOffence && row('Average hit', a.offence!.averageHit, b.offence!.averageHit, false, gate.canCompareOffence)}
      {showOffence && row('Hits model · DPS', a.offence!.dps, b.offence!.dps, false, gate.canCompareOffence)}
      {showOffence && row('Critical chance', a.offence!.criticalChance, b.offence!.criticalChance, true, gate.canCompareOffence)}
      {Object.entries(a.resources).map(([key, value]) => row(key, value.value, b.resources[key as keyof typeof b.resources].value))}
      {Object.entries(a.resistances).map(([key, value]) => row(key + ' resistance', value.effective, b.resistances[key as keyof typeof b.resistances].effective, true))}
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
