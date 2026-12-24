import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import { SpringSelect } from '@/components/ui/spring-select';
import type { Poe2Contribution } from '../../../../../calculation-engine/poe2/model.ts';
import { evaluateBuildMetricEligibility } from '../evaluation';
import type { Poe2CalculationData } from '../calculations-adapter';
import { contributionChanges, contributionMatches, formulaMetrics, humanize, sourceIdentity, type Evaluation, type FormulaMetric } from './breakdown-model';
import './breakdown.css';

const kindNames = { BASE: 'Base / flat', INC: 'Increased', MORE: 'More' } as const;
const format = (value: number | null, unit = '') => value === null ? 'Unavailable'
  : value.toLocaleString(undefined, { maximumFractionDigits: 4 }) + unit;
const describe = (row: Poe2Contribution) => format(row.value, row.kind === 'BASE' ? '' : '%');

export function SourceBreakdown({ evaluation, data }: { evaluation?: Evaluation; data?: Poe2CalculationData }) {
  const [selected, setSelected] = useState('resources.life');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [pinned, setPinned] = useState<FormulaMetric>();
  const metrics = useMemo(() => evaluation ? formulaMetrics(evaluation.result) : [], [evaluation]);
  const metric = metrics.find(row => row.id === selected);
  const eligibility = evaluation && metric ? evaluateBuildMetricEligibility(evaluation, metric.id) : undefined;
  const validity = metric && evaluation?.result.validity[metric.id];
  const sources = useMemo(() => new Map(evaluation ? (metric?.contributions ?? []).map(row =>
    [row.sourceId, sourceIdentity(row.sourceId, evaluation, data)] as const) : []), [metric, evaluation, data]);
  const rows = (metric?.contributions ?? []).filter(row => (filter === 'all' || row.kind === filter) &&
    contributionMatches(row, sources.get(row.sourceId)?.label ?? row.sourceId, query));
  const changes = pinned && metric && pinned.id === metric.id ? contributionChanges(pinned.contributions, metric.contributions) : [];
  return <Panel title="Source breakdown explorer" description="Follow the engine’s recorded inputs, modifiers and final values." className="source-breakdown">
    <details>
      <summary>Inspect a metric and its contributing sources
        {metric && <span className="source-breakdown-summary-value">{metric.label} · {format(metric.value, metric.unit)} · {eligibility?.status === 'eligible' ? 'Verified' : validity?.status === 'verified' ? 'Preview only' : validity?.status ?? 'Unavailable'}</span>}
      </summary>
      {!metric || !evaluation ? <p>Calculation data is unavailable.</p> : <>
        <div className="source-breakdown-tools">
          <label>Metric<SpringSelect value={selected} onChange={event => { setSelected(event.target.value); setQuery(''); setFilter('all'); }}>
            {metrics.map(row => <option key={row.id} value={row.id}>{row.label}</option>)}
          </SpringSelect></label>
          <div className="source-breakdown-status">
            <small>{metric.label}</small>
            <strong>{format(metric.value, metric.unit)}</strong>
            <span className={eligibility?.status === 'eligible' ? 'is-verified' : 'is-partial'}>
              {eligibility?.status === 'eligible' ? 'Verified' : validity?.status === 'verified' ? 'Preview only' : validity?.status ?? 'Unavailable'}
            </span>
          </div>
        </div>
        {eligibility?.status !== 'eligible' && <details className="source-breakdown-caveat">
          <summary>Limits and verification status</summary>
          {metric.reason && <p>{metric.reason}</p>}
          {[...new Set([...(validity?.reasons ?? []), ...(eligibility?.reasons ?? [])])].map(reason => <p key={reason}>{reason}</p>)}
        </details>}
        <div className="source-stage-list" aria-label="Engine breakdown values">
          {metric.stages.map(stage => <div key={stage.label}><span>{stage.label}</span><strong>{format(stage.value, stage.unit)}</strong></div>)}
          <div className="source-stage-result"><span>Engine result</span><strong>{format(metric.value, metric.unit)}</strong></div>
        </div>
        {metric.components?.length ? <div className="source-component-list">
          <h3>Recorded formula components</h3>
          {metric.components.map((stage, index) => <div key={stage.label + index}><span>{stage.label}</span><strong>{format(stage.value)} {stage.unit}</strong></div>)}
        </div> : null}
        {metric.rule && <small className="source-breakdown-rule">Engine rule: {metric.rule}</small>}
        <div className="source-breakdown-tools source-breakdown-search">
          <label>Search contributions<Input value={query} placeholder="Stat, passive, slot, source ID…" onChange={event => setQuery(event.target.value)}/></label>
          <label>Modifier kind<SpringSelect value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="all">All kinds</option>
            {Object.entries(kindNames).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </SpringSelect></label>
        </div>
        <p className="source-note">{rows.length} of {metric.contributions.length} recorded contributions · {new Set(rows.map(row => row.sourceId)).size} sources</p>
        {rows.length === 0 ? <p className="source-note">{metric.contributions.length ? 'No contributions match the filters.' : 'The engine supplied no individual modifier contributions for this metric.'}</p> : <>
          <div className="source-kind-grid">
            {(Object.keys(kindNames) as (keyof typeof kindNames)[]).filter(kind => filter === 'all' || kind === filter).map(kind => {
              const group = rows.filter(row => row.kind === kind);
              if (!group.length) return null;
              const maxima = new Map(group.map(row => [row.stat, Math.max(1, ...group.filter(other => other.stat === row.stat).map(other => Math.abs(other.value)))]));
              return <section className="source-kind-group" key={kind}>
                <h3>{kindNames[kind]} <small>{group.length}</small></h3>
                {group.map((row, index) => {
                  const source = sources.get(row.sourceId);
                  const original = source?.source?.modifiers.find(modifier => modifier.id === row.id && modifier.stat === row.stat && modifier.kind === row.kind);
                  return <details key={row.sourceId + row.id + index} className="source-contribution">
                    <summary>
                      <div><span>{humanize(row.stat)}</span><strong>{describe(row)}</strong></div>
                      <div className="source-contribution-identity"><small>{source?.label ?? row.sourceId}</small><small>{source?.kind}</small></div>
                      <div className="source-contribution-track" aria-hidden="true"><span className={row.value < 0 ? 'negative' : ''} style={{ width: (Math.abs(row.value) / maxima.get(row.stat)! * 50) + '%', [row.value < 0 ? 'right' : 'left']: '50%' }}/></div>
                    </summary>
                    <dl>
                      <dt>Source ID</dt><dd>{row.sourceId}</dd>
                      <dt>Modifier ID</dt><dd>{row.id}</dd>
                      {source?.itemId && <><dt>Equipped item ID</dt><dd>{source.itemId}</dd></>}
                      {row.conditions?.length ? <><dt>Required conditions</dt><dd>{row.conditions.join(', ')}</dd></> : null}
                      {row.notConditions?.length ? <><dt>Excluded conditions</dt><dd>{row.notConditions.join(', ')}</dd></> : null}
                      {row.weaponSet !== undefined && <><dt>Weapon set</dt><dd>{row.weaponSet}</dd></>}
                      {row.equipmentDefence && <><dt>Equipment property</dt><dd>{row.equipmentDefence.itemClass} · {row.equipmentDefence.itemId}</dd></>}
                      {row.equippedDefenceClass && <><dt>Applies to</dt><dd>{row.equippedDefenceClass}</dd></>}
                      {original && original.value !== row.value && <><dt>Normalized source value</dt><dd>{format(original.value)}</dd></>}
                    </dl>
                  </details>;
                })}
              </section>;
            })}
          </div>
          <p className="source-note">Bars show signed modifier magnitudes within the same stat and kind, relative to the largest visible magnitude. They are not contributions to the final metric value.</p>
        </>}
        <div className="source-breakdown-pin">
          <Button size="sm" variant="outline" onClick={() => setPinned(metric)}>Pin current contribution list</Button>
          {pinned && <Button size="sm" variant="outline" onClick={() => setPinned(undefined)}>Clear pin</Button>}
          {pinned && <small>Pinned metric: {pinned.label}. Change the active build or encounter to inspect source-list edits.</small>}
        </div>
        {pinned?.id === metric.id && <section className="source-differences">
          <h3>Contribution changes <small>{changes.length}</small></h3>
          <p className="source-note">Direct changes to recorded modifiers only. This does not estimate the effect of removing a source or imply that the two builds are eligible for comparison.</p>
          {changes.length === 0 ? <p>No recorded contribution changes.</p> : changes.map((change, index) => {
            const row = (change.after ?? change.before)!;
            return <div key={index}><span>{humanize(row.stat)} · {row.sourceId} · {kindNames[row.kind]}</span>
              <strong>{change.before ? describe(change.before) : 'Added'} → {change.after ? describe(change.after) : 'Removed'}</strong></div>;
          })}
        </section>}
      </>}
    </details>
  </Panel>;
}
