import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowRight, GitFork, Pin } from '@/components/ui/icons';
import { sendDiagram } from '../canvas/send';
import { recordSourceLabel, type SkillRecord } from '../theory-data';
import type { MapConnection } from './model';
import { addResearchPin, makeResearchPin } from './research-model';
import { ResearchPinButton, useResearchBoards } from './ResearchWorkspace';
import { buildTraceGraph, discoverTracePaths, traceDiagram, type TraceVertex } from './trace-model';
import './trace.css';

type Props = {
  selection: TraceVertex[];
  skill: SkillRecord;
  visible: MapConnection[];
  activeSkills: SkillRecord[];
  knownTypes: string[];
  version: string;
  research: ReturnType<typeof useResearchBoards>;
  onClear: () => void;
  renderVertex: (vertex: TraceVertex) => ReactNode;
};

export function DependencyTrace({ selection, skill, visible, activeSkills, knownTypes, version, research, onClear, renderVertex }: Props) {
  const start = selection[0], end = selection[1];
  const signature = selection.map(vertex => vertex.key).join('|');
  const [requested, setRequested] = useState<{ signature: string; index: number }>();
  const [error, setError] = useState('');
  const paths = useMemo(() => {
    if (!start || !end) return;
    return discoverTracePaths(buildTraceGraph(skill, visible, activeSkills, knownTypes), start.key, end.key);
  }, [start?.key, end?.key, skill, visible, activeSkills, knownTypes]);
  const available = paths?.documented.length ? paths.documented : paths?.hypothesis ?? [];
  const selected = requested?.signature === signature ? available[requested.index] ?? available[0] : available[0];

  return <section className="interaction-trace" aria-label="Dependency trace">
    <header className="interaction-trace-heading">
      <div><h3><GitFork aria-hidden="true" /> Dependency trace</h3><p>Choose two visible connections or the skill hub. The trail explores source associations, while every edge keeps its original skill-to-target direction.</p></div>
      <Button variant="ghost" size="sm" onClick={() => { onClear(); setError(''); }} disabled={!selection.length}>Clear endpoints</Button>
    </header>
    <div className="interaction-trace-watch">
      {[0, 1].map(index => {
        const vertex = selection[index];
        return <article key={index} className="interaction-trace-endpoint">
          <span className="interaction-trace-number">{index + 1}</span>
          {vertex ? <>
            {renderVertex(vertex)}
            <div><small>{vertex.kind} · {index ? 'End' : 'Start'}</small><strong>{vertex.title}</strong></div>
            {vertex.connection && <ResearchPinButton research={research} version={version} skill={skill} connection={vertex.connection} />}
          </> : <div><strong>{index ? 'Choose second node' : 'Choose first node'}</strong><small>Click a map card or skill hub</small></div>}
        </article>;
      })}
    </div>
    {start && end && (!selected ? <p className="interaction-trace-empty">No documented or source-listed hypothesis trail connects these endpoints within the visible target and local active-skill graph.</p> : <>
      <div className="interaction-trace-path-heading">
        <div><h4>{selected.hypothesis ? 'Unverified association trail' : selected.steps.length === 1 ? 'Direct documented association' : 'Shared or indirect association'}</h4>
          <p>{selected.steps.length} edge{selected.steps.length !== 1 ? 's' : ''} · {visible.length} visible targets indexed against local active skills.</p></div>
        {available.length > 1 && <div className="interaction-trace-alternates" role="group" aria-label="Association path">
          {available.map((path, index) => <Button size="sm" key={index} variant={selected === path ? 'secondary' : 'ghost'} aria-pressed={selected === path}
            onClick={() => { setRequested({ signature, index }); setError(''); }}>{index ? 'Alternative ' + index : 'Shortest'} · {path.steps.length}</Button>)}
        </div>}
      </div>
      {selected.hypothesis && <p className="interaction-trace-hypothesis">A documented trail is unavailable. One or more source-listed or saved links have unresolved eligibility; those steps are explicit hypotheses.</p>}
      <div className="interaction-trace-breadcrumbs">
        <div className="interaction-trace-crumb">{renderVertex(selected.steps[0]!.from)}<strong>{selected.steps[0]!.from.title}</strong></div>
        {selected.steps.map((step, index) => <div className="interaction-trace-crumb-step" key={index} data-hypothesis={step.edge.hypothesis}>
          <span className="interaction-trace-arrow" title={step.forward ? 'Traversed in documented edge direction' : 'Traversed opposite documented edge direction'}>
            <ArrowRight aria-hidden="true" className={step.forward ? '' : 'reverse'} /><small>{index + 1} · {step.edge.hypothesis ? 'Hypothesis' : step.forward ? 'Forward' : 'Reverse'}</small>
          </span>
          <div className="interaction-trace-crumb">{renderVertex(step.to)}<strong>{step.to.title}</strong></div>
        </div>)}
      </div>
      <div className="interaction-trace-steps">
        {selected.steps.map((step, index) => <article className="interaction-trace-step" key={index} data-hypothesis={step.edge.hypothesis}>
          <header><span className="interaction-trace-number">{index + 1}</span><div><strong>{step.edge.skill.name} → {step.edge.connection.name}</strong>
            <small>{step.edge.hypothesis ? 'Unverified hypothesis' : step.edge.connection.status} · {step.forward ? 'Traversed forward' : 'Traversed in reverse'}</small></div></header>
          <p>{step.edge.connection.explanation}</p>
          {!!step.edge.connection.conditions.length && <ul>{step.edge.connection.conditions.map((condition, i) => <li key={i}>{condition}</li>)}</ul>}
          <details className="poe2-reference-source"><summary>Recorded source evidence</summary>
            {step.edge.connection.sources.map((source, i) => <p key={i}>{recordSourceLabel(source)}</p>)}
            {step.edge.connection.evidence.map((line, i) => <p key={i}>{line}</p>)}
          </details>
        </article>)}
      </div>
      <p className="source-note">An indirect trail identifies a shared source dependency. It does not establish that its endpoint items, passives or supports interact with one another or that their effects can be stacked.</p>
      <div className="interaction-trace-actions">
        <Button variant="outline" size="sm" onClick={() => research.update(store => selected.steps.reduce((next, step) =>
          addResearchPin(next, makeResearchPin(step.edge.skill, step.edge.connection, version,
            step.edge.connection.sources.map(source => recordSourceLabel(source)))), store))}>
          <Pin aria-hidden="true" /> Pin trail evidence
        </Button>
        <Button size="sm" onClick={() => {
          try { sendDiagram(traceDiagram(selected), ('Trace · ' + start.title + ' ↔ ' + end.title).slice(0, 200)); }
          catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
        }}><GitFork aria-hidden="true" /> Send {selected.hypothesis ? 'hypothesis' : 'trace'} to Canvas <ArrowRight aria-hidden="true" /></Button>
        {error && <p role="alert">{error}</p>}
      </div>
    </>)}
  </section>;
}
