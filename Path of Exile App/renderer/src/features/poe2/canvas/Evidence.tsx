import { useMemo } from 'react';
import { fmt, useCalculationData } from '../Comparison';
import { useLab } from '../intelligence/lab';
import { compareColumns } from '../studio/comparison-board-model';
import type { BoardNode, Sources } from './types';
import { inspectEvidence } from './evidence.ts';
import './evidence.css';

const labels = { linked: 'Documented relationship', blocked: 'Source rules reject', unknown: 'Hypothesis · unresolved' };

export function Evidence({ from, to, data }: { from: BoardNode; to: BoardNode; data: Sources }) {
  const lab = useLab();
  const builds = from.kind === 'build' && to.kind === 'build';
  const { data: calculationData, error } = useCalculationData(builds);
  const evidence = useMemo(() => inspectEvidence(from, to, data), [from, to, data]);
  const source = lab.entries.find(row => row.id === from.sourceId) ?? lab.checkpointEntries.find(row => row.id === from.sourceId);
  const target = lab.entries.find(row => row.id === to.sourceId) ?? lab.checkpointEntries.find(row => row.id === to.sourceId);
  const valid = lab.encounter.penalty >= -200 && lab.encounter.penalty <= 0 && lab.encounter.enemy >= -100 && lab.encounter.enemy <= 100;
  const compared = useMemo(() => builds && source && target && valid && calculationData ?
    compareColumns([source, target], calculationData, lab.encounter) : undefined,
  [builds, source, target, calculationData, lab.encounter, valid]);
  const verifiedCount = compared?.rows.filter(row => row.cells[1]?.difference !== null).length ?? 0;
  return <section className="canvas-evidence" aria-label="Connection evidence">
    <header><h3>Connection evidence</h3><p>{from.title} → {to.title}</p></header>
    {builds ? <>
      <div className={'canvas-evidence-state ' + (verifiedCount ? 'linked' : 'unknown')}>
        {compared ? verifiedCount ? verifiedCount + ' comparable metrics' : 'No verified comparisons' : 'Build comparison'}
      </div>
      {!source || !target ? <p>One or both build references no longer exist in the local Lab.</p> :
        !compared ? <p role="status">{error || (!valid ? 'Enter valid encounter settings.' : 'Loading pinned calculation data…')}</p> : <>
          <p className="canvas-evidence-note">Shared encounter: penalty {lab.encounter.penalty}% · enemy resistance {lab.encounter.enemy}%.</p>
          {compared.columns[1].gate?.reason && <p className="canvas-evidence-note">{compared.columns[1].gate.reason}</p>}
          {compared.columns.some(column => column.error) && <p>One or both engine evaluations failed.</p>}
          <div className="canvas-evidence-metrics">
            {compared.rows.filter(row => ['offence.dps', 'offence.averageHit', 'resources.life', 'resources.armour',
              'resources.evasion', 'resources.energyShield', 'resistances.fire', 'resistances.chaos'].includes(row.metric.id)).map(({ metric, cells }) => {
                const b = cells[1];
                return <div key={metric.id}><strong>{metric.name}</strong>
                  <div className="canvas-evidence-pair">{cells.map((cell, index) => <span key={index}>
                    <small>{index ? 'To' : 'From'}</small>{fmt(cell.value)}{cell.value !== null && metric.percent ? '%' : ''}
                    {cell.value !== null && !cell.verified && <small className="canvas-evidence-caution">Provisional</small>}
                  </span>)}</div>
                  {b.difference ? <span className="canvas-evidence-verified">Δ {b.difference.delta > 0 ? '+' : ''}{fmt(b.difference.delta)}{metric.percent ? ' pp' : ''}</span> :
                    <details><summary>Change unavailable</summary>{b.reasons.map(reason => <p key={reason}>{reason}</p>)}</details>}
                </div>;
              })}
          </div>
          <p className="canvas-evidence-note">Verified comparisons require matching contexts and independently eligible values. Graph edges do not change build data.</p>
        </>}
    </> : <>
      <div className={'canvas-evidence-state ' + evidence.state}>{labels[evidence.state]}</div>
      <p>{evidence.explanation}</p>
      {!!evidence.conditions?.length && <details open><summary>Required conditions</summary><ul>{evidence.conditions.map((condition, i) => <li key={i}>{condition}</li>)}</ul></details>}
      {!!evidence.details?.length && <details><summary>Source evidence · {evidence.details.length}</summary><ul>{evidence.details.map((detail, i) => <li key={i}>{detail}</li>)}</ul></details>}
      {!!evidence.sources?.length && <details><summary>Pinned source references</summary><ul>
        {[...new Map(evidence.sources.map(row => [JSON.stringify(row), row])).values()].map((row, index) => <li key={index}>
          {[row.dataset, row.table, row.recordId ?? row.path].filter(Boolean).join(' · ') || 'Pinned local snapshot'}
        </li>)}</ul></details>}
      <p className="canvas-evidence-note">{from.kind === 'skill' && to.kind === 'support' || from.kind === 'support' && to.kind === 'skill'
        ? 'This checks an isolated pair. Other links, level, quality, stat set, socket requirements and runtime conditions can affect the available result.'
        : 'Documented source relationships are research evidence. Mechanical effects and resulting gains require separate evaluation.'}</p>
    </>}
  </section>;
}
