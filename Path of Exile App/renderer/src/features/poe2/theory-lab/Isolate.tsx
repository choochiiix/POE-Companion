import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { ArrowRight, ItemLibraryIcon, Gem } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { useCalculationData, fmt } from '../Comparison';
import { useLab } from '../intelligence/lab';
import type { Build } from '../platform';
import type { FormulaMetric, Evaluation } from '../encounter-lab/breakdown-model';
import { isolateEvaluation, isolateMetric, isolatedSources, isolationMetrics, isolationOptions, validIsolationEncounter } from './isolate-model';
import './isolate.css';

type MetricPair = NonNullable<ReturnType<typeof isolateMetric>>;

function amount(metric: FormulaMetric, value: number | null = metric.value) {
  return value === null || !Number.isFinite(value) ? '—' : fmt(value) + (metric.unit ?? '');
}

function MetricColumn({ label, metric, status, evaluation }: {
  label: string; metric: FormulaMetric; status: string; evaluation: Evaluation;
}) {
  return <div className="isolate-metric-column">
    <small>{label}</small><strong>{amount(metric)}</strong>
    <span className={'isolate-status isolate-' + status}>{metric.value === null ? 'Unavailable' : status === 'eligible' ? 'Eligible' : 'Provisional · ' + status}</span>
    {metric.reason && <p>{metric.reason}</p>}
    {(metric.stages.length > 0 || !!metric.components?.length) && <details>
      <summary>Canonical breakdown</summary>
      <ul>{[...metric.stages, ...(metric.components ?? [])].map((stage, index) => <li key={index}><span>{stage.label}</span><strong>{fmt(stage.value)}{stage.unit ?? ''}</strong></li>)}</ul>
    </details>}
    <details><summary>Legality domains</summary><ul>{Object.entries(evaluation.legality).map(([domain, state]) => <li key={domain}><span>{domain}</span><strong>{state}</strong></li>)}</ul></details>
  </div>;
}

function MetricEvidence({ metric }: { metric: MetricPair }) {
  return <>
    {metric.reasons.length > 0 && <details className="isolate-evidence" open>
      <summary>Comparison unavailable</summary>
      <ul>{metric.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
    </details>}
    {!metric.difference && !metric.reasons.length && <p className="isolate-warning">The metric’s comparison context or a required engine value is unavailable.</p>}
    <details className="isolate-evidence">
      <summary>Changed canonical contributions · {metric.changes.length}</summary>
      {metric.changes.length ? <div className="isolate-contribution-list">
        {metric.changes.map((entry, index) => {
          const row = entry.after ?? entry.before!;
          return <div key={index}>
            <div><strong>{row.stat} · {row.kind}</strong><small>{row.sourceId}</small></div>
            <span>{entry.before ? fmt(entry.before.value) : '—'}</span>
            <ArrowRight aria-hidden="true" />
            <span>{entry.after ? fmt(entry.after.value) : '—'}</span>
          </div>;
        })}
      </div> : <p>No changed direct contribution records are available for this metric. Derived engine metrics may lack a per-source contribution breakdown.</p>}
    </details>
  </>;
}

export function Isolate({ draft, onStage }: { draft: Build; onStage: (changes: Build, label: string) => void }) {
  const { encounter } = useLab();
  const { data, error } = useCalculationData();
  const options = useMemo(() => isolationOptions(draft, data), [draft, data]);
  const [kind, setKind] = useState<'equipment' | 'support'>('equipment');
  const [requested, setRequested] = useState('');
  const [metricId, setMetricId] = useState('offence.dps');
  const [notice, setNotice] = useState('');
  const category = options.filter(option => option.kind === kind);
  const selected = category.find(option => option.id === requested);
  const validContext = !!validIsolationEncounter(encounter);
  const pair = useMemo(() => {
    if (!selected || !data || !validContext) return;
    try { return isolateEvaluation(draft, selected, data, encounter); }
    catch (reason) { return { error: reason instanceof Error ? reason.message : String(reason) }; }
  }, [draft, selected, data, encounter, validContext]);
  const evaluation = pair && !('error' in pair) ? pair : undefined;
  const metrics = evaluation ? isolationMetrics(evaluation.before) : [];
  const metric = evaluation ? isolateMetric(evaluation, metricId) : undefined;
  const sourceRows = evaluation && selected ? isolatedSources(evaluation.before, selected) : [];
  const sourceIssues = evaluation && selected ? evaluation.before.result.diagnostics.filter(row =>
    row.sourceId === selected.sourceId || row.sourceId.startsWith(selected.sourceId + ':')) : [];

  return <section className="trial-isolate" aria-label="Isolate source effects">
    <header className="isolate-heading"><div><h3>Isolate an effect</h3><p>Temporarily remove one equipped item or linked support and recalculate the draft with the same encounter.</p></div></header>
    <div className="isolate-input-tabs" role="group" aria-label="Source to isolate">
      <Button size="sm" variant={kind === 'equipment' ? 'secondary' : 'ghost'} aria-pressed={kind === 'equipment'} onClick={() => { setKind('equipment'); setRequested(''); setNotice(''); }}>
        <ItemLibraryIcon aria-hidden="true" /> Equipment · {options.filter(option => option.kind === 'equipment').length}
      </Button>
      <Button size="sm" variant={kind === 'support' ? 'secondary' : 'ghost'} aria-pressed={kind === 'support'} onClick={() => { setKind('support'); setRequested(''); setNotice(''); }}>
        <Gem aria-hidden="true" /> Linked supports · {options.filter(option => option.kind === 'support').length}
      </Button>
    </div>
    <label>{kind === 'equipment' ? 'Equipped item to remove' : 'Linked support to remove'}
      <Select value={selected?.id ?? ''} onChange={event => { setRequested(event.target.value); setNotice(''); }}>
        <option value="">Choose a recorded source…</option>
        {category.map(option => <option key={option.id} value={option.id}>{option.name} · {option.context}</option>)}
      </Select></label>
    {!category.length && <p className="isolate-empty">{kind === 'equipment' ? 'No equipped items are recorded for this draft and active weapon set.' : 'No linked supports are recorded for applicable skill groups.'}</p>}
    {selected && <article className="isolate-selected">
      <Artwork name={selected.name} src={selected.icon} kind={selected.kind === 'equipment' ? 'item' : 'support'} />
      <div><small>{selected.context}</small><strong>{selected.name}</strong>{selected.warning && <p className="isolate-warning">{selected.warning}</p>}</div>
      {selected.lines.length > 0 && <details className="isolate-source-lines"><summary>Saved source text</summary><ul>{selected.lines.map((line, index) => <li key={index}>{line}</li>)}</ul></details>}
    </article>}
    <p className="isolate-context">Shared encounter · {encounter.penalty}% campaign penalty · {encounter.enemy}% enemy resistance{evaluation && ' · Evaluated set ' + (evaluation.before.input.weaponSet ?? 1)}</p>
    {selected && !evaluation && <p role="status" className="isolate-warning">{pair && 'error' in pair ? pair.error : error || (!validContext ? 'Review the encounter dial before comparing.' : 'Loading canonical calculation inputs…')}</p>}
    {evaluation && <>
      <label>Metric to investigate<Select value={metricId} onChange={event => setMetricId(event.target.value)}>
        {metrics.map(row => <option value={row.id} key={row.id}>{row.label}</option>)}
      </Select></label>
      {metric && <div className="isolate-result">
        <header>
          <div><h4>{metric.before.label}</h4><p>Difference is removed setup minus equipped setup.</p></div>
          {metric.difference ? <span className="isolate-delta">{metric.difference.delta > 0 ? '+' : ''}{fmt(metric.difference.delta)}{metric.before.unit === '%' ? ' pp' : metric.before.unit ?? ''}</span> : <span className="isolate-status">Comparison blocked</span>}
        </header>
        <div className="isolate-metric-pair">
          <MetricColumn label="Draft · equipped" metric={metric.before} status={metric.first.status} evaluation={evaluation.before} />
          <MetricColumn label="Counterfactual · removed" metric={metric.after} status={metric.second.status} evaluation={evaluation.after} />
        </div>
        {metric.difference && <p className="isolate-explanation">{metric.difference.delta === 0 ? 'No modeled change under this encounter and build context.' :
          'This is the independently recalculated change for the complete setup, including any dependencies or conditions affected by this removal.'}</p>}
        <MetricEvidence metric={metric} />
      </div>}
      <details className="isolate-evidence">
        <summary>Parsed source evidence · {sourceRows.length} source record{sourceRows.length !== 1 ? 's' : ''}</summary>
        <p>These are the engine’s parsed modifiers for the selected source identity. They may have different metric scopes or conditions.</p>
        {sourceRows.map(source => <div className="isolate-source-record" key={source.id}><strong>{source.id}</strong>
          <ul>{source.modifiers.map((mod, index) => <li key={index}>{fmt(mod.value)} · {mod.kind} {mod.stat}
            {!!mod.conditions?.length && ' · Conditions: ' + mod.conditions.join(', ')}
            {!!mod.notConditions?.length && ' · Excludes: ' + mod.notConditions.join(', ')}</li>)}
          {source.unsupported?.map((reason, index) => <li key={'unsupported-' + index} className="isolate-warning">{reason}</li>)}</ul>
        </div>)}
        {!sourceRows.length && <p>No parsed modifier source with this exact identity exists in the equipped calculation.</p>}
        {sourceIssues.map((row, index) => <p className="isolate-warning" key={index}>{row.effect}</p>)}
      </details>
      <div className="isolate-stage">
        <Button variant="outline" onClick={() => {
          if (!selected) return;
          onStage(selected.changes, 'Isolated removal · ' + selected.name + ' · ' + selected.context);
          setRequested('');
          setNotice('Removal sent to trial history.');
        }}>Stage removal in trial <ArrowRight aria-hidden="true" /></Button>
        <small>This action adds the removal to trial history. The comparison is a preview until staged.</small>
      </div>
    </>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
