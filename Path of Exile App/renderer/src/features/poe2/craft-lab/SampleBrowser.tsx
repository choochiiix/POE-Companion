import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { ChevronLeft, ChevronRight } from '@/components/ui/icons';
import { siblingEngine, type Engine, type Item } from '../../../../../crafting-engine/poe2/engine.ts';
import { handoffReason } from '../../../../../crafting-engine/poe2/manual-item.ts';
import { CraftCard } from '../WorkshopItem';
import { useItems } from '../ItemWorkspace';
import { craftedSnapshot } from '../item-editor/item-bridge';
import { useItemVault } from '../item-vault/provider';
import { downloadText } from '../ForeignTransfer';
import { MAX_RETAINED_SAMPLES, type LabExample, type LabOutcome, type LabRequest, type LabResult } from './model';

const number = (value: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);
const rate = (count: number, trials: number) => new Intl.NumberFormat(undefined, {
  style: 'percent', maximumFractionDigits: 2,
}).format(count / trials);
const occurrence = (count: number, trials: number) => number(count) + ' / ' + number(trials) + ' · ' + rate(count, trials);

type Sort = 'highest' | 'closest' | 'frequency' | 'trial';
interface Props {
  readonly engine: Engine;
  readonly request: LabRequest;
  readonly result: LabResult;
  readonly actionName: string;
  readonly onCopy: (item: Item, example: LabExample) => void;
}

function compactItem(item: Item) {
  const { base, ...state } = item;
  return { baseId: base.id, state };
}

export function SampleBrowser({ engine, request, result, actionName, onCopy }: Props) {
  const items = useItems();
  const vault = useItemVault();
  const [outcome, setOutcome] = useState<LabOutcome | 'All'>(result.examples[0]?.outcome ?? 'All');
  const [sort, setSort] = useState<Sort>('highest');
  const [valueFilter, setValueFilter] = useState('');
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState('');
  const [failed, setFailed] = useState(false);

  const available = result.examples.filter(row => outcome === 'All' || row.outcome === outcome);
  const rollValues = [...new Set(available.flatMap(row => row.value === undefined ? [] : [row.value]))].sort((a, b) => b - a);
  const filtered = available.filter(row => !valueFilter || String(row.value) === valueFilter).sort((left, right) => {
    if (sort === 'frequency') return right.frequency - left.frequency || left.trial - right.trial;
    if (sort === 'trial') return left.trial - right.trial;
    if (sort === 'closest') return Math.abs((left.value ?? Infinity) - request.target.minimum) -
      Math.abs((right.value ?? Infinity) - request.target.minimum) || left.trial - right.trial;
    return (right.value ?? -Infinity) - (left.value ?? -Infinity) || left.trial - right.trial;
  });
  const example = filtered[Math.min(index, Math.max(0, filtered.length - 1))];
  const sampleEngine = example && siblingEngine(engine, example.item.base.id);
  const capture = useMemo(() => {
    if (!example || !items.data) return { reason: 'Item Vault data is unavailable.' };
    const reason = handoffReason(example.item);
    if (reason) return { reason };
    try {
      const snapshot = craftedSnapshot(items.data, example.item);
      return snapshot.status === 'structured' && snapshot.raw ? { snapshot } :
        { reason: 'An exact transferable item snapshot is unavailable for this result.' };
    } catch { return { reason: 'This sample cannot be represented by the current Item Vault.' }; }
  }, [example, items.data]);

  function navigate(next: number) { setIndex(next); setStatus(''); setFailed(false); }
  function exportExample() {
    if (!example) return;
    downloadText('PoE2-hypothetical-sample-' + example.trial + '.json', JSON.stringify({
      format: 'poe2-hypothetical-crafting-sample-v1', patch: engine.patch, hypothetical: true,
      model: 'Independent Workshop engine sample; actual game probabilities are unknown.',
      action: request.action, actionName, armedOmens: request.omens, startingStep: request.step,
      startingItem: compactItem(request.item), target: request.target, requiredModIds: request.requiredModIds, matchedModIds: example.matchedModIds,
      labSeed: request.seed, rollSeed: example.seed, trial: example.trial, trials: result.trials,
      outcome: example.outcome, effectiveValue: example.value,
      categoryCount: result.counts[example.outcome], identicalPrimaryStateCount: example.frequency,
      targetValueCount: example.valueFrequency,
      output: compactItem(example.item),
    }, null, 2));
    setStatus('Exported the hypothetical item and its complete sample provenance.'); setFailed(false);
  }
  function saveExample() {
    if (!example || !capture.snapshot) return;
    try {
      const label = ('Hypothetical · ' + example.item.base.name + ' · T' + example.trial + ' seed ' + example.seed).slice(0, 120);
      const saved = vault.createMany([{ snapshot: capture.snapshot, source: 'crafted', label }]);
      if (!saved.ok) throw Error(saved.error);
      const entry = saved.entries[0];
      if (entry) {
        const notes = [
          'Hypothetical Workshop simulation; game odds are unknown.',
          actionName + ' · trial ' + example.trial + ' of ' + result.trials + ' · lab seed ' + request.seed + ' · roll seed ' + example.seed,
          request.requiredModIds?.length ? 'Required exact tiers: ' + request.requiredModIds.join(', ') : request.target.statId + ' ≥ ' + request.target.minimum + (request.target.modId ? ' · ' + request.target.modId : ''),
          'Outcome: ' + example.outcome + ' · matching primary state ' + example.frequency + '/' + result.trials,
        ].join('\n').slice(0, 1000);
        const updated = vault.update(entry.id, entry.updatedAt, { notes, tags: ['hypothetical', 'simulation'] });
        if (!updated.ok) { setStatus('Saved with a hypothetical label. Provenance note unavailable: ' + updated.error); setFailed(false); return; }
      }
      setStatus('Saved a labeled hypothetical copy to Item Vault. ' + (vault.warning || '')); setFailed(false);
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save the hypothetical item.'); setFailed(true); }
  }

  return <section className="cl-box cl-browser" aria-label="Sampled outcome browser">
    <div className="cl-browser-heading">
      <div><h3>Outcome browser</h3><small>Hypothetical items from actual independent engine rolls</small></div>
      <span>{result.examples.length} retained / {MAX_RETAINED_SAMPLES} maximum</span>
    </div>
    <div className="cl-examples" role="group" aria-label="Sample outcome filter">
      <Button size="sm" variant={outcome === 'All' ? 'secondary' : 'outline'} aria-pressed={outcome === 'All'}
        onClick={() => { setOutcome('All'); setValueFilter(''); navigate(0); }}>All retained</Button>
      {[...new Set(result.examples.map(row => row.outcome))].map(name =>
        <Button key={name} size="sm" variant={outcome === name ? 'secondary' : 'outline'} aria-pressed={outcome === name}
          onClick={() => { setOutcome(name); setValueFilter(''); navigate(0); }}>{name} · {number(result.counts[name])}</Button>)}
    </div>
    <div className="cl-sample-filters">
      <label>Sort samples<SpringSelect aria-label="Sort sampled outcomes" value={sort} onChange={e => { setSort(e.target.value as Sort); navigate(0); }}>
        <option value="highest">Highest stat roll</option><option value="closest">Closest to target</option>
        <option value="frequency">Most repeated state</option><option value="trial">Earliest trial</option>
      </SpringSelect></label>
      <label>Effective value<SpringSelect aria-label="Filter sampled target value" value={valueFilter} onChange={e => { setValueFilter(e.target.value); navigate(0); }}>
        <option value="">All retained values</option>
        {rollValues.map(value => <option key={value} value={String(value)}>{number(value)}</option>)}
      </SpringSelect></label>
    </div>
    <div className="cl-sample-navigation">
      <Button size="icon-sm" variant="outline" aria-label="Previous sampled item" disabled={index <= 0} onClick={() => navigate(index - 1)}><ChevronLeft/></Button>
      <SpringSelect aria-label="Select sampled item" value={String(index)} onChange={e => navigate(Number(e.target.value))}>
        {filtered.map((row, i) => <option key={row.trial} value={String(i)}>
          {'Trial ' + row.trial + ' · ' + (row.value === undefined ? row.outcome : 'Value ' + row.value) + ' · ' + row.frequency + '× exact primary state'}
        </option>)}
      </SpringSelect>
      <Button size="icon-sm" variant="outline" aria-label="Next sampled item" disabled={index >= filtered.length - 1} onClick={() => navigate(index + 1)}><ChevronRight/></Button>
    </div>
    <small>{filtered.length ? `Sample ${index + 1} of ${filtered.length} retained in this view.` : 'No retained samples match this filter.'}
      {' '}Retention favors early, highest and near-threshold distinct outcomes.</small>
    {example && sampleEngine && <div className="cl-preview cl-sample-preview">
      <div>
        <span className="cl-hypothetical">Hypothetical sample · trial {number(example.trial)}</span>
        {example.item.special?.destroyed ? <p>The action destroyed the starting item.</p>
          : <CraftCard engine={sampleEngine} item={example.item}/>}
      </div>
      <div>
        <div className="cl-sample-head"><strong>{example.outcome}</strong>
          <span>{example.value === undefined ? 'No completed target value' : number(example.value) + ' effective value' + (request.requiredModIds?.length ? ' (display focus)' : ' (target ≥ ' + number(request.target.minimum) + ')')}</span></div>
        {request.requiredModIds?.length ? <div className="cl-scout-targets"><small>{example.matchedModIds?.length ?? 0}/{request.requiredModIds.length} exact tiers observed</small>
          {request.requiredModIds.map(id => <small key={id}>{example.matchedModIds?.includes(id) ? 'Present · ' : 'Missing · '}{id}</small>)}</div> : null}
        <dl className="cl-provenance">
          <div><dt>Same outcome category</dt><dd>{occurrence(result.counts[example.outcome], result.trials)}</dd></div>
          <div><dt>Distinct states in category</dt><dd>{number(result.uniqueCounts[example.outcome])}</dd></div>
          {example.valueFrequency !== undefined && <div><dt>Same effective roll</dt><dd>{occurrence(example.valueFrequency, result.trials)}</dd></div>}
          <div><dt>Identical primary state</dt><dd>{occurrence(example.frequency, result.trials)}</dd></div>
          <div><dt>Lab seed</dt><dd>{request.seed}</dd></div><div><dt>Independent roll seed</dt><dd>{example.seed}</dd></div>
          <div><dt>Trial position</dt><dd>{example.trial} of {result.trials}</dd></div>
        </dl>
        <small>Identical-state frequency counts matching raw primary item states within this outcome group. Other separately created outputs are excluded.</small>
        <div className="cl-sample-actions">
          {!example.item.special?.destroyed && <Button variant="outline" onClick={() => onCopy(example.item, example)}>Open hypothetical session</Button>}
          <Button variant="outline" disabled={!capture.snapshot} onClick={saveExample}>Save hypothetical to vault</Button>
          <Button variant="outline" onClick={exportExample}>Export sample JSON</Button>
        </div>
        {capture.reason && !example.item.special?.destroyed && <small>{capture.reason}</small>}
        {status && <p className={failed ? 'cl-warning' : 'cl-assumption'} role={failed ? 'alert' : 'status'}>{status}</p>}
        <small>All actions use copies. Opening a session starts separate history and a new Workshop stream.</small>
      </div>
    </div>}
  </section>;
}
