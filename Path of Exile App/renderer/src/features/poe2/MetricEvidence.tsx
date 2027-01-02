import { useState, type ComponentType } from 'react';
import type { Evaluation } from './encounter-lab/breakdown-model';
import { compareMetricEvidence, explainMetric, type Blocker } from './metric-evidence.ts';
import { openTool } from './tools.ts';
import './metric-evidence.css';

const actions = { skills: 'Review skill setup', campaign: 'Review campaign rewards',
  tree: 'Review passive allocation', character: 'Review equipment', stats: 'Open calculations' };
const signed = (n: number) => (n >= 0 ? '+' : '') + Number(n.toFixed(3));
const titles = { input: 'Missing input', illegal: 'Requirement failed', mapping: 'Incomplete mapping', mechanic: 'Engine limit' };

export function BlockerList({ blockers }: { blockers: Blocker[] }) {
  const destinations = [...new Set(blockers.map(b => b.destination))];
  return <>
    {blockers.map(row => <p key={row.id + row.source}>
      <b>{titles[row.category]} · </b>{row.message} {row.resolution}
    </p>)}
    {destinations.map(tool => tool && <button key={tool} type="button" onClick={() => openTool(tool)}>
      {actions[tool]}
    </button>)}
  </>;
}

type Evidence = ReturnType<typeof explainMetric>;
function Lines({ entries, prefix = '' }: { entries: Evidence['sources']; prefix?: string }) {
  if (!entries.length) return null;
  return <ul>{entries.map(row => <li key={row.id}>
    <span>{prefix}{row.label}{row.inherited && ' (attribute)'}</span>{' '}
    <strong>{signed(row.value)}{row.operation !== 'BASE' && '%'}</strong>
    <small>{[row.itemId, row.lineId, row.conditions?.join(', '), row.excludedWhen?.map(c => 'except ' + c).join(', ')].filter(Boolean).join(' · ')}</small>
  </li>)}</ul>;
}

type BlockerView = ComponentType<{ blockers: Blocker[] }>;
function Trace({ entry, showBlockers, Limits = BlockerList }: { entry: Evidence; showBlockers: boolean; Limits?: BlockerView }) {
  const { context: c } = entry;
  return <div className="metric-evidence">
    {showBlockers && <Limits blockers={entry.blockers}/>}
    <p>Set {entry.set} · {entry.label} {entry.display} · {entry.eligibility.status}</p>
    <dl>{entry.stages.map((s, i) => <div key={i}><dt>{s.label}</dt>
      <dd>{Number(s.value.toFixed(6))}{s.unit && /^[a-z]/i.test(s.unit) ? ' ' : ''}{s.unit}</dd></div>)}</dl>
    {entry.sources.length > 0 && <details>
      <summary>Contributing sources · {entry.sources.length}</summary>
      <Lines entries={entry.sources}/>
    </details>}
    {entry.inactive.length > 0 && <details>
      <summary>Inactive build modifiers · {entry.inactive.length}</summary>
      <ul>{entry.inactive.map((row, i) => <li key={i}>{row.source} · {row.line} · {row.excluded}
        {row.conditions && ' · ' + row.conditions.join(', ')}</li>)}</ul>
    </details>}
    <details>
      <summary>Inputs and rule</summary>
      <p>{entry.snapshot} · {entry.rule} · {c.className} level {c.level}</p>
      {entry.id.startsWith('offence.') && <p>{[c.groupId, c.skillId, c.skillDefinitionId, c.statSetId,
        'part ' + c.skillPart, 'level ' + (c.gemLevel ?? 'unknown'), 'quality ' + (c.quality ?? 'unknown'),
        ...c.supportIds].filter(Boolean).join(' · ')}</p>}
      {entry.blockers.map(b => <small key={b.id + b.source}>{b.id} · {b.source} · {b.affects.join(', ')}</small>)}
      <p>Mapping {entry.mapping} · Runtime {entry.runtime?.status ?? 'unavailable'} · {entry.dependencies.join(', ')}</p>
      <p>{Object.entries(entry.legality).map(([k, v]) => k + ' ' + v).join(' · ')}</p>
      {entry.eligibility.reasons.map((reason,i) => <p key={i}>{reason}</p>)}
      {entry.raw !== null && <p>Unrounded display input {entry.raw}</p>}
    </details>
  </div>;
}

export function MetricEvidence({ evaluation, metricId, showBlockers = true, Limits }: {
  evaluation: Evaluation; metricId: string; showBlockers?: boolean; Limits?: BlockerView;
}) {
  return <Trace entry={explainMetric(evaluation, metricId)} showBlockers={showBlockers} Limits={Limits}/>;
}

export function MetricChange({ before, after, metricId }: {
  before: Evaluation; after: Evaluation; metricId: string;
}) {
  const [open, setOpen] = useState(false);
  const change = open ? compareMetricEvidence(before, after, metricId) : null;
  return <details className="metric-evidence metric-change" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>Explain {metricId.split('.').at(-1)} change</summary>
    {change && <>
      <p><strong>{change.before.display} → {change.after.display}</strong>{' · '}
        {change.delta === null ? 'Change withheld' : signed(change.delta) +
          (change.uncappedDelta === null ? '' : ' effective, ' + signed(change.uncappedDelta) + ' before cap')}</p>
      {change.reason && <p>{change.reason}</p>}
      <Lines entries={change.removed} prefix="Removed · "/>
      <Lines entries={change.added} prefix="Added · "/>
      {change.residual !== null && change.residual !== 0 && <p>Direct flat change {signed(change.direct)} ·
        {' '}attributes, scaling, rounding and limits {signed(change.residual)} · net {signed(change.delta!)}</p>}
      <details><summary>Before · {change.before.eligibility.status}</summary><Trace entry={change.before} showBlockers/></details>
      <details><summary>After · {change.after.eligibility.status}</summary><Trace entry={change.after} showBlockers/></details>
    </>}
  </details>;
}
