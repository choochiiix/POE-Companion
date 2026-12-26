import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ArrowRight, SkillTreeIcon } from '@/components/ui/icons';
import { useCalculationData } from '../Comparison';
import type { Build } from '../platform';
import { openTool } from '../tools';
import { compareTargetPassives, isPassiveTreeData, type PassiveScope, type PassiveSide, type PassiveStatus } from './passives-model';
import './passives.css';

const statusLabels: Record<PassiveStatus, string> = {
  missing: 'Missing here', extra: 'Current only', overlap: 'Exact record match', changed: 'Changed choice/source',
};

function readable(value: string) { return value.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1'); }

function PassiveDetails({ side, label }: { side?: PassiveSide; label: string }) {
  if (!side) return <div className="target-passive-side target-passive-absent"><small>{label}</small><p>No record in this scope.</p></div>;
  return <div className="target-passive-side">
    <small>{label} · {side.scope}</small>
    <strong>{side.name}</strong>
    <span className="target-passive-region">{side.region}</span>
    {side.choices.filter(row => row.label !== 'Allocation scope').map(row => <div className="target-passive-choice" key={row.label}>
      <small>{row.label}</small><span>{readable(row.value)}</span>
    </div>)}
    {side.stats.length ? <ul>{side.stats.map((line, index) => <li key={index}>{readable(line)}</li>)}</ul> :
      <p>No source stat text for this record.</p>}
    {side.issues.map(issue => <p className="target-passive-warning" key={issue}>{issue}</p>)}
    <details className="target-passive-details"><summary>Recorded adjacent path nodes · {side.connectedNames.length}</summary>
      {side.connectedNames.length ? <p>{side.connectedNames.join(' · ')}</p> : <p>No adjacent allocated node in this scope.</p>}
    </details>
  </div>;
}

export function TargetPassives({ current, target, focusPassiveId }: { current: Build; target: Build; focusPassiveId?: string }) {
  const root = useRef<HTMLElement>(null);
  const { data, error } = useCalculationData();
  const [scope, setScope] = useState<PassiveScope>(focusPassiveId ? 'active' : 'all');
  const [status, setStatus] = useState<PassiveStatus | 'changes' | 'all'>('changes');
  const [kind, setKind] = useState('important');
  const [region, setRegion] = useState('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(12);
  const [pathStatus, setPathStatus] = useState<'missing' | 'extra' | 'overlap'>('missing');
  const [pathLimit, setPathLimit] = useState(10);
  const comparison = useMemo(() => isPassiveTreeData(data?.tree)
    ? compareTargetPassives(current, target, data.tree, scope) : undefined, [current, target, data, scope]);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rows = comparison?.rows.filter(row =>
    (status === 'all' || (status === 'changes' ? row.status !== 'overlap' : row.status === status))
    && (kind === 'all' || (kind === 'important' ? (row.important || row.status === 'changed') : row.kind === kind))
    && (region === 'all' || (region === 'ascendancy' ? row.ascendancy : !row.ascendancy))
    && words.every(word => [
      row.id, row.name, row.kind,
      ...[row.current, row.target].flatMap(side => side ? [side.region, side.name, ...side.stats, ...side.choices.map(choice => choice.value)] : []),
    ].join(' ').toLowerCase().includes(word)))
    .sort((a, b) => Number(b.id === focusPassiveId) - Number(a.id === focusPassiveId)
      || Number(b.important) - Number(a.important) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)) ?? [];
  const pathRows = comparison?.pathRows.filter(row => row.status === pathStatus && words.every(word => [...row.current ?? [], ...row.target ?? []].join(' ').toLowerCase().includes(word))) ?? [];
  const categories = [...new Set(comparison?.rows.map(row => row.kind) ?? [])].sort();
  const ready = Boolean(comparison);
  useEffect(() => {
    if (!focusPassiveId || !ready) return;
    const frame = requestAnimationFrame(() => {
      const row = root.current?.querySelector<HTMLElement>('[data-passive-id="' + CSS.escape(focusPassiveId) + '"]');
      row?.focus({ preventScroll: true }); row?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusPassiveId, ready]);
  return <section ref={root} className="target-passives" aria-label="Target passive comparison">
    <header className="target-passives-header">
      <div><h3><SkillTreeIcon aria-hidden="true" /> Target passive progression</h3>
        <p>Compare saved allocations, their selected effects and connected source paths.</p></div>
      <Button variant="outline" onClick={() => openTool('targetTree')}>Plan in Skill tree <ArrowRight aria-hidden="true" /></Button>
    </header>
    {!comparison ? <p role="status">{error || (data ? 'The pinned passive tree snapshot is unavailable.' : 'Loading pinned tree data…')}</p> : <>
      <div className="target-passive-identities">
        {[comparison.current, comparison.target].map((tree, index) => <div key={index}>
          <small>{index === 0 ? 'Current character' : 'Target character'}</small>
          <strong>{tree.className || 'Unknown class'}{tree.ascendancy ? ' · ' + tree.ascendancy : ''}</strong>
          <span>Active weapon set {tree.activeSet} · {tree.hasAllocationRecord ? tree.allocated.size + ' saved allocation IDs' : 'No saved allocation record'}</span>
        </div>)}
      </div>
      <div className="target-passive-score">
        <div><small>Missing target records</small><strong>{comparison.counts.missing}</strong></div>
        <div><small>Current-only records</small><strong>{comparison.counts.extra}</strong></div>
        <div><small>Changed choices/source</small><strong>{comparison.counts.changed}</strong></div>
        <div><small>Exact record matches</small><strong>{comparison.counts.overlap}</strong></div>
      </div>
      <div className="target-passive-path-summary">
        <div><h4>Allocated path links</h4><p>Links between saved selected nodes and class/ascendancy roots, coexisting in at least one inspected weapon set.</p></div>
        <div className="target-passive-path-counts">
          <span><strong>{comparison.paths.missing}</strong> Target only</span>
          <span><strong>{comparison.paths.extra}</strong> Current only</span>
          <span><strong>{comparison.paths.overlap}</strong> Shared</span>
        </div>
      </div>
      <details className="target-passive-path-detail">
        <summary>Inspect named path links</summary>
        <div className="target-passive-tabs" role="group" aria-label="Path link comparison">
          {(['missing', 'extra', 'overlap'] as const).map(value => <Button size="sm" key={value}
            variant={pathStatus === value ? 'secondary' : 'ghost'} aria-pressed={pathStatus === value}
            onClick={() => { setPathStatus(value); setPathLimit(10); }}>{value === 'missing' ? 'Target only' : value === 'extra' ? 'Current only' : 'Shared'} · {comparison.paths[value]}</Button>)}
        </div>
        <div className="target-passive-path-list">
          {pathRows.slice(0, pathLimit).map(row => <div key={row.id}>
            <span>{row.current ? row.current.join(' ↔ ') : '—'}</span>
            <span>{row.target ? row.target.join(' ↔ ') : '—'}</span>
          </div>)}
        </div>
        {!pathRows.length && <p>No path links match the selected comparison and current search.</p>}
        {pathRows.length > pathLimit && <Button variant="outline" size="sm" onClick={() => setPathLimit(value => value + 15)}>Show more links ({pathRows.length - pathLimit})</Button>}
      </details>
      {comparison.warnings.length > 0 && <details className="target-passive-warnings">
        <summary>{comparison.sameIdentity ? 'Source and allocation review' : 'Different class or ascendancy · review scope'} ({comparison.warnings.length})</summary>
        {comparison.warnings.map(warning => <p key={warning}>{warning}</p>)}
      </details>}
      <div className="target-passive-filters">
        <div className="target-passive-tabs" role="group" aria-label="Passive comparison status">
          <Button size="sm" variant={status === 'changes' ? 'secondary' : 'ghost'} aria-pressed={status === 'changes'} onClick={() => { setStatus('changes'); setLimit(12); }}>Changes · {comparison.counts.missing + comparison.counts.extra + comparison.counts.changed}</Button>
          {(Object.keys(statusLabels) as PassiveStatus[]).map(value => <Button size="sm" key={value} variant={status === value ? 'secondary' : 'ghost'} aria-pressed={status === value} onClick={() => { setStatus(value); setLimit(12); }}>{statusLabels[value]} · {comparison.counts[value]}</Button>)}
          <Button size="sm" variant={status === 'all' ? 'secondary' : 'ghost'} aria-pressed={status === 'all'} onClick={() => { setStatus('all'); setLimit(12); }}>All</Button>
        </div>
        <div className="target-passive-controls">
          <label>Search names or effects<Input type="search" value={query} placeholder="Notable, modifier, choice" onChange={event => { setQuery(event.target.value); setLimit(12); }} /></label>
          <label>Allocation scope<Select value={String(scope)} onChange={event => {
            const value = event.target.value;
            setScope(value === 'all' || value === 'active' ? value : Number(value) as 1 | 2 | 3); setLimit(12);
          }}>
            <option value="all">All saved sets</option><option value="active">Each build’s active set</option>
            {[1, 2, 3].map(value => <option key={value} value={value}>Weapon set {value}</option>)}
          </Select></label>
          <label>Passive type<Select value={kind} onChange={event => { setKind(event.target.value); setLimit(12); }}>
            <option value="important">Named and changed choices</option><option value="all">All nodes</option>
            {categories.map(value => <option key={value} value={value}>{value}</option>)}
          </Select></label>
          <label>Tree region<Select value={region} onChange={event => { setRegion(event.target.value); setLimit(12); }}>
            <option value="all">All regions</option><option value="regular">Regular tree</option><option value="ascendancy">Ascendancy</option>
          </Select></label>
        </div>
      </div>
      <div className="target-passive-result-count" role="status">{rows.length} matching records · {Math.min(rows.length, limit)} shown</div>
      <div className="target-passive-list">
        {rows.slice(0, limit).map(row => <article className="target-passive-card" key={row.id} data-status={row.status} data-passive-id={row.id} tabIndex={-1}>
          <header>
            <div><small>{row.kind}{row.ascendancy && ' · Ascendancy'}</small><h4>{row.name}</h4></div>
            <span>{statusLabels[row.status]}</span>
          </header>
          <div className="target-passive-pair">
            <PassiveDetails label="Current" side={row.current} />
            <PassiveDetails label="Target" side={row.target} />
          </div>
          <details className="target-passive-details"><summary>Source record</summary>
            <p>Passive ID {row.id}</p>
            {row.current?.sourceId && <p>Current source {row.current.sourceId}</p>}
            {row.target?.sourceId && <p>Target source {row.target.sourceId}</p>}
          </details>
        </article>)}
      </div>
      {!rows.length && <p className="target-passive-empty">No records match these filters. Change the status, scope or passive type to inspect other allocations.</p>}
      {rows.length > limit && <Button variant="outline" size="sm" onClick={() => setLimit(value => value + 24)}>Show more ({rows.length - limit})</Button>}
      <p className="target-passive-caption">Saved record differences are a planning guide. Route legality, point budgets and allocation changes are handled in the Skill tree planner.</p>
    </>}
  </section>;
}
