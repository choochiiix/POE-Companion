import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import type { Engine, Item } from '../../../../../crafting-engine/poe2/engine.ts';
import { orbName, previewWorkshop } from '../../../../../crafting-engine/poe2/workshop.ts';
import { CraftArt } from '../CurrencyPicker';
import { SampleBrowser } from './SampleBrowser';
import { PracticeBench } from './PracticeBench';
import { ScoutPlanPanel } from './ScoutPlanPanel';
import { scoutMatches, type ScoutExperiment } from './scout-experiment';
import type { Library, LibraryEntry, SessionState } from '../workshop-model';
import { budgetChance, labBlock, targetValue, type LabRequest, type LabResult, type LabExample } from './model';
import './craft-lab.css';

const percentage = (value: number) => new Intl.NumberFormat(undefined, {
  style: 'percent', maximumFractionDigits: 2,
}).format(value);
const numeric = (value: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);

interface Props {
  current: SessionState;
  selected: LibraryEntry;
  library: Library;
  onCopy: (item: Item, example: LabExample) => void;
  pendingScout?: ScoutExperiment;
  acceptedScout?: ScoutExperiment;
  onAcceptScout: () => void;
  onCreateScout: () => void;
  onDismissScout: () => void;
  onClearScout: () => void;
  onScoutRecipe: () => void;
}

function statName(value: string) { return value.replaceAll('_', ' ').replaceAll('%', '(%)'); }

function targetOptions(engine: Engine) {
  const rows = new Map<string, string>();
  for (const mod of engine.byId.values()) {
    for (const stat of mod.stats) {
      if (stat.min === null || stat.max === null) continue;
      rows.set(stat.id, statName(stat.id));
    }
  }
  return [...rows].sort((a, b) => a[1].localeCompare(b[1]));
}

export function CraftLab({ current, selected, library, onCopy, pendingScout, acceptedScout,
  onAcceptScout, onCreateScout, onDismissScout, onClearScout, onScoutRecipe }: Props) {
  const { session } = current;
  const { item, engine, activeOmens } = session;
  const focus = acceptedScout?.targets.find(target => target.statId);
  const exact = acceptedScout?.targets.map(target => target.id) ?? [];
  const [query, setQuery] = useState('');
  const [statId, setStat] = useState(focus?.statId ?? '');
  const [modId, setMod] = useState(focus?.id ?? '');
  const [minimum, setMinimum] = useState(focus?.minimum === undefined ? '' : String(focus.minimum));
  const [trials, setTrials] = useState('1000');
  const [seed, setSeed] = useState('7429');
  const [budget, setBudget] = useState('25');
  const [completed, setCompleted] = useState<number>();
  const [result, setResult] = useState<LabResult>();
  const [error, setError] = useState('');
  const worker = useRef<Worker | undefined>(undefined);
  const options = useMemo(() => targetOptions(engine), [engine]);
  const tiers = [...engine.byId.values()].filter(mod => mod.stats.some(stat => stat.id === statId));
  const preview = previewWorkshop(engine, item, selected.id, activeOmens);
  const block = acceptedScout && !scoutMatches(acceptedScout, item) ? 'This item no longer matches the attached Scout target base or level.'
    : selected.augment
    ? 'Socket augments require the Workshop socket selection.'
    : labBlock(engine, item, selected.id, activeOmens);
  const running = completed !== undefined;
  const validSeed = seed !== '' && Number.isSafeInteger(Number(seed)) && Number(seed) >= 0 && Number(seed) <= 0xffffffff;
  const validMinimum = minimum.trim() !== '' && Number.isFinite(Number(minimum));
  const validTarget = exact.length > 0 || !!statId && validMinimum;
  const target = { statId, minimum: validMinimum ? Number(minimum) : 0, ...(modId && { modId }) };
  const original = statId ? targetValue(engine, item, target) : undefined;
  const budgetCount = Math.min(1000000, Math.max(0, Math.floor(Number(budget) || 0)));
  const sourceLabel = current.label + ' · Step ' + session.step;

  useEffect(() => () => { worker.current?.terminate(); }, []);
  function clear() {
    worker.current?.terminate();
    worker.current = undefined;
    setCompleted(undefined);
    setResult(undefined);
    setError('');
  }
  function run() {
    clear();
    if (block || !validTarget || !validSeed) return;
    try {
      const next = new Worker(new URL('./CraftLab.worker.ts', import.meta.url), { type: 'module' });
      worker.current = next;
      setCompleted(0);
      next.onmessage = ({ data }: MessageEvent<{ completed?: number; result?: LabResult; error?: string }>) => {
        if (worker.current !== next) return;
        if (data.completed !== undefined) setCompleted(data.completed);
        if (data.result || data.error) {
          worker.current = undefined;
          next.terminate();
          setCompleted(undefined);
          setResult(data.result);
          if (data.error) setError(data.error);
        }
      };
      next.onerror = () => {
        if (worker.current !== next) return;
        clear();
        setError('The simulation worker could not complete the sample.');
      };
      const request: LabRequest = {
        item, action: selected.id, omens: activeOmens, step: session.step, target, ...(exact.length && { requiredModIds: exact }),
        trials: Number(trials), seed: Number(seed),
      };
      next.postMessage(request);
    } catch (err) {
      clear();
      setError(err instanceof Error ? err.message : 'The simulation could not start.');
    }
  }

  return <section className="craft-lab" aria-label="Crafting simulation lab">
    <PracticeBench current={current} library={library}/>
    <div className="cl-source">
      <div><small>Starting snapshot</small><strong>{sourceLabel}</strong>
        <span>{item.base.name} · {item.rarity} · item level {item.itemLevel}</span></div>
      <div><CraftArt entry={selected} size={42}/><div><small>Selected action</small>
        <strong>{selected.name}</strong><span>{preview.omens.length ? preview.omens.join(' · ') : 'No matching Omens armed'}</span></div></div>
    </div>
    <ScoutPlanPanel pending={pendingScout} accepted={acceptedScout} item={item}
      onAccept={onAcceptScout} onCreate={onCreateScout} onDismiss={onDismissScout}
      onClear={onClearScout} onRecipe={onScoutRecipe}/>
    {block && <p className="cl-warning" role="status">{block}</p>}
    <p className="cl-assumption">{preview.assumption}</p>
    {preview.risk && <p className="cl-risk">{preview.risk}</p>}
    <div className="cl-config">
      <h3>{exact.length ? 'Scout exact-tier success condition' : 'Target an explicit modifier'}</h3>
      {!!exact.length && <small>The stat and tier fields below optionally focus the roll chart. A sample succeeds when every Scout modifier ID is present on the completed item.</small>}
      <div className="cl-fields">
        <label>Filter stats<Input placeholder="e.g. maximum life" value={query} onChange={e => setQuery(e.target.value)}/></label>
        <label>{exact.length ? 'Display stat' : 'Stat'}<SpringSelect aria-label="Target stat" value={statId} onChange={e => { clear(); setStat(e.target.value); setMod(''); }}>
          <option value="">Choose a stat</option>
          {options.filter(([id, name]) => id === statId || name.toLowerCase().includes(query.trim().toLowerCase()))
            .map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </SpringSelect></label>
        <label>{exact.length ? 'Display tier' : 'Modifier tier'}<SpringSelect aria-label="Modifier tier" disabled={!statId} value={modId} onChange={e => { clear(); setMod(e.target.value); }}>
          <option value="">Any modifier with this stat</option>
          {tiers.map(mod => <option key={mod.id} value={mod.id}>{(mod.name ?? mod.id) + ' · ' + mod.id}</option>)}
        </SpringSelect></label>
        {!exact.length && <label>Minimum value<Input type="number" value={minimum} placeholder="Enter threshold" onChange={e => { clear(); setMinimum(e.target.value); }}/></label>}
        <label>Independent trials<SpringSelect aria-label="Independent trials" value={trials} onChange={e => { clear(); setTrials(e.target.value); }}>
          <option value="250">250</option><option value="1000">1,000</option><option value="5000">5,000</option>
        </SpringSelect></label>
        <label>Lab seed<Input type="number" min={0} max={4294967295} value={seed} onChange={e => { clear(); setSeed(e.target.value); }}/></label>
      </div>
      <div className="cl-run">
        <small>{statId ? `Starting value: ${original === undefined ? 'absent' : numeric(original)}${!exact.length && validMinimum && original !== undefined && original >= Number(minimum) ? ' · already meets target' : ''}` : exact.length ? 'Exact modifier presence is the success criterion.' : 'Choose a stat and enter a minimum to simulate.'}</small>
        {running ? <Button variant="outline" onClick={clear}>Cancel</Button>
          : <Button onClick={run} disabled={!!block || !validTarget || !validSeed}>Run simulation</Button>}
      </div>
      <small>Every trial starts from this same snapshot with its own seeded random stream. Workshop history and its RNG are isolated.</small>
    </div>
    {running && <div className="cl-progress" role="status">
      <progress max={Number(trials)} value={completed}/><span>{completed ? `${completed} / ${trials} trials` : 'Loading the local crafting catalog…'}</span>
    </div>}
    {error && <p className="cl-warning" role="alert">{error}</p>}
    {result && <div className="cl-results" aria-live="polite">
      <div className="cl-metrics">
        <div><small>Target success</small><strong>{result.counts.Rejected ? 'Incomplete' : percentage(result.probability)}</strong>
          <span>{numeric(result.counts['Target met'])} of {numeric(result.trials)} samples met the target</span></div>
        <div><small>95% model interval</small><strong>{result.counts.Rejected ? 'Unavailable' : `${percentage(result.interval[0])}–${percentage(result.interval[1])}`}</strong>
          <span>Sampling uncertainty</span></div>
        <div><small>Attempts per success</small><strong>{result.counts.Rejected || !result.probability ? 'Unknown' : numeric(1 / result.probability)}</strong>
          <span>Mean, with identical fresh inputs</span></div>
      </div>
      <div className="cl-grid">
        <section className="cl-box"><h3>Outcome distribution</h3>
          {Object.entries(result.counts).map(([name, count]) => <div key={name} className="cl-bar-row">
            <span>{name}</span><div className="cl-track"><div data-success={name === 'Target met'} style={{ width: percentage(count / result.trials) }}/></div>
            <b>{numeric(count)}</b>
          </div>)}
          {result.rejectedReasons.map(reason => <small key={reason}>{reason}</small>)}
          {!!result.separateOutputs && <small>{numeric(result.separateOutputs)} samples had separate outputs. The target is evaluated on the primary item only.</small>}
          {!!result.counts['Pending decision'] && <small>Pending samples need further Workshop actions before they can meet a target.</small>}
        </section>
        <section className="cl-box"><h3>Resource planning</h3>
          <label>Fresh copies / attempts budget<Input type="number" min={0} max={1000000} value={budget} onChange={e => setBudget(e.target.value)} onBlur={() => setBudget(String(budgetCount))}/></label>
          <div className="cl-budget"><strong>{result.counts.Rejected ? 'Unknown' : percentage(budgetChance(result.probability, budgetCount))}</strong><span>Chance of at least one success</span></div>
          {result.resources.length ? <table><thead><tr><th>Currency</th><th>Budget</th><th>Mean / hit</th></tr></thead><tbody>
            {result.resources.map(({ id, amount }) => <tr key={id}><td>{library.get(id)?.name ?? orbName(id)}</td>
              <td>{numeric(amount * budgetCount)}</td><td>{result.counts.Rejected || !result.probability ? '—' : numeric(amount / result.probability)}</td></tr>)}
          </tbody></table> : <small>No priced resource is recorded by the engine for this action.</small>}
          <small>Each attempt needs an identical starting item. Base acquisition and earlier crafting costs are excluded.</small>
        </section>
      </div>
      <section className="cl-box"><h3>Effective stat rolls</h3>
        {result.distribution.length ? <div className="cl-rolls" role="table" aria-label="Observed effective stat values">
          {result.distribution.map(({ value, count }) => <div className="cl-bar-row" role="row" key={value}>
            <span role="cell">{numeric(value)}</span><div role="cell" className="cl-track"><div data-success={!exact.length && value >= Number(minimum)} style={{ width: percentage(count / result.trials) }}/></div>
            <b role="cell">{numeric(count)}</b>
          </div>)}
        </div> : <small>No completed samples contained a matching stat.</small>}
        <small>Highest matching value per item, displayed against all sampled attempts.</small>
      </section>
      {!!result.examples.length && <SampleBrowser engine={engine} result={result} actionName={selected.name}
        request={{ item, action: selected.id, omens: activeOmens, step: session.step, target, ...(exact.length && { requiredModIds: exact }), trials: Number(trials), seed: Number(seed) }}
        onCopy={onCopy}/>}
      <small>Estimates follow the local Workshop simulation assumptions. The interval does not measure uncertainty in actual game odds. Zero observed successes is not proof of impossibility.</small>
    </div>}
  </section>;
}
