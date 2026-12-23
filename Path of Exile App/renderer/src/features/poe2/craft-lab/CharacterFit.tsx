import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { CharacterIcon, ChevronDown, Target } from '@/components/ui/icons';
import type { Catalog } from '../../../../../crafting-engine/poe2/engine.ts';
import type { SavedRecipe } from '../../../../../crafting-engine/poe2/recipe.ts';
import type { RecipeSimulation } from '../../../../../crafting-engine/poe2/recipe-simulation.ts';
import { useCalculationData } from '../Comparison';
import { useLab } from '../intelligence/lab';
import { useItems } from '../ItemWorkspace';
import { EQUIPMENT_SLOTS, type Poe2EquipmentSlot } from '../character-model';
import type { Build } from '../platform';
import { FIT_METRICS, MAX_FIT_SAMPLES, prepareCharacterFit, summarizeFit, type FitMetric, type FitRow } from './character-fit-model';
import './character-fit.css';

interface Props {
  catalog: Catalog;
  recipe: SavedRecipe;
  result: RecipeSimulation;
  build: Build;
  initialSlot?: Poe2EquipmentSlot;
}
type Report = {
  baseline: number;
  activeSet: 1 | 2 | 3;
  total: number;
  rows: FitRow[];
  cancelled?: boolean;
};

function number(value: number, unit = '') {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value) + unit;
}
const signed = (value: number, unit = '') => (value > 0 ? '+' : '') + number(value, unit);
const pause = () => new Promise<void>(resolve => setTimeout(resolve, 0));

export function CharacterFit({ catalog, recipe, result, build, initialSlot }: Props) {
  const lab = useLab();
  const { data: itemData } = useItems();
  const [open, setOpen] = useState(false);
  const { data, error: loadError } = useCalculationData(open);
  const startingBase = catalog.bases.find(base => base.id === recipe.baseId);
  const slots = EQUIPMENT_SLOTS.filter(slot => startingBase?.allowedSlots.includes(slot.key));
  const [slot, setSlot] = useState<Poe2EquipmentSlot | ''>(() => initialSlot && slots.some(row => row.key === initialSlot)
    ? initialSlot : slots[0]?.key ?? '');
  const [metric, setMetric] = useState<FitMetric>('resources.life');
  const [goal, setGoal] = useState('');
  const [count, setCount] = useState('24');
  const [report, setReport] = useState<Report>();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const token = useRef(0);
  const selected = FIT_METRICS.find(row => row.id === metric)!;
  const summary = useMemo(() => report && summarizeFit(report.rows), [report]);
  const target = Number(goal);
  const validGoal = goal.trim() !== '' && Number.isFinite(target) && (!metric.startsWith('resources.') || target >= 0);
  const sampled = Math.min(Number(count), result.trials.length);
  const current = useMemo(() => JSON.stringify(build) === JSON.stringify(lab.build), [build, lab.build]);

  useEffect(() => {
    token.current++;
    setRunning(false); setReport(undefined); setError('');
  }, [build, lab.encounter, recipe, result, slot, metric, goal, count]);
  useEffect(() => () => { token.current++; }, []);
  useEffect(() => {
    if (!slots.some(row => row.key === slot)) setSlot(slots[0]?.key ?? '');
  }, [recipe.baseId, catalog, slot]);

  function cancel() {
    token.current++;
    setRunning(false);
    setReport(previous => previous ? { ...previous, cancelled: true } : undefined);
  }

  async function run() {
    if (!open || !data || !itemData || !slot || !validGoal || !current || running) return;
    const runToken = ++token.current;
    setRunning(true); setReport(undefined); setError('');
    try {
      await pause();
      if (runToken !== token.current) return;
      const experiment = prepareCharacterFit({
        catalog, itemData, recipe, result, build, data, encounter: lab.encounter,
        slot, metric, goal: target, count: Number(count),
      });
      setReport({ baseline: experiment.baseline, activeSet: experiment.activeSet, total: experiment.indices.length, rows: [] });
      for (const index of experiment.indices) {
        await pause();
        if (runToken !== token.current) return;
        const row = experiment.sample(index);
        setReport(previous => previous && { ...previous, rows: [...previous.rows, row] });
      }
    } catch (error) {
      if (runToken === token.current) setError(error instanceof Error ? error.message : 'Character sampling failed.');
    } finally {
      if (runToken === token.current) setRunning(false);
    }
  }

  return <details className="character-fit" open={open} onToggle={event => {
    const expanded = event.currentTarget.open;
    setOpen(expanded);
    if (!expanded && running) cancel();
  }}>
    <summary><span className="cf-icon"><CharacterIcon size={20}/></span><span>
      <strong>Character fit sampling</strong><small>Replay actual recipe seeds against a selected equipment slot</small></span><ChevronDown size={16}/></summary>
    {open && <div className="cf-content">
      <div className="cf-context">
        <div><small>Active character</small><strong>{lab.entries.find(row => row.id === lab.id)?.name ?? 'Current character'}</strong></div>
        <div><small>Recipe</small><strong>{recipe.name ?? 'Saved recipe'}</strong></div>
        <div><small>Encounter</small><strong>Resistance penalty {lab.encounter.penalty}% · Set {String(build.weaponSet ?? 1)}</strong></div>
      </div>
      {!current && <p className="cf-warning" role="status">The active build changed. Reopen this result on the matching character.</p>}
      {!slots.length && <p className="cf-warning">The recipe starts from a base with no eligible character equipment slot.</p>}
      {loadError ? <p className="cf-warning" role="alert">{loadError}</p> : !data && <p role="status">Opening local calculation sources…</p>}
      {!itemData && <p role="status">Waiting for exact item handoff data…</p>}
      <div className="cf-fields">
        <label>Equipment destination<SpringSelect aria-label="Fit equipment destination" value={slot} onChange={e => setSlot(e.target.value as Poe2EquipmentSlot | '')}>
          {!slots.length && <option value="">No eligible slot</option>}
          {slots.map(row => <option value={row.key} key={row.key}>{row.label + (row.weapon ? ' · Active set' : '')}</option>)}
        </SpringSelect></label>
        <label>Verified objective<SpringSelect aria-label="Fit character objective" value={metric} onChange={e => {
          const next = e.target.value as FitMetric; setMetric(next); setGoal(next.startsWith('resistances.') ? '75' : '');
        }}>
          {FIT_METRICS.map(row => <option key={row.id} value={row.id}>{row.label}</option>)}
        </SpringSelect></label>
        <label>Minimum goal {selected.unit && '(' + selected.unit + ')'}<Input type="number" value={goal}
          placeholder="Enter threshold" min={metric.startsWith('resources.') ? 0 : undefined} onChange={e => setGoal(e.target.value)}/></label>
        <label>Recorded trials<SpringSelect aria-label="Fit sample count" value={count} onChange={e => setCount(e.target.value)}>
          <option value="12">12</option><option value="24">24</option><option value={String(MAX_FIT_SAMPLES)}>{String(MAX_FIT_SAMPLES)}</option>
        </SpringSelect></label>
      </div>
      <p className="cf-note">Samples {sampled} of {result.trials.length} recorded trials at evenly spaced positions, including target misses. Each eligible result is tested as an isolated replacement against the same baseline and encounter.</p>
      <div className="cf-run">
        <small>Life, effective resistance, Armour, Evasion and Energy Shield only.</small>
        {running ? <Button variant="outline" onClick={cancel}>Cancel sampling</Button>
          : <Button disabled={!data || !itemData || !slot || !validGoal || !current || !sampled} onClick={() => void run()}><Target/>Sample character impact</Button>}
      </div>
      {error && <p className="cf-warning" role="alert">{error}</p>}
      {running && <div className="cf-progress" role="status"><progress value={report?.rows.length ?? 0} max={report?.total ?? sampled}/>
        <span>{report ? report.rows.length + ' / ' + report.total + ' evaluated' : 'Checking baseline eligibility…'}</span></div>}
      {report && summary && <section className="cf-results" aria-label="Character fit results">
        <div className="cf-score">
          <div><small>Baseline</small><strong>{number(report.baseline, selected.unit)}</strong><span>{selected.label}</span></div>
          <div><small>Eligible comparisons</small><strong>{summary.comparable.length} / {report.rows.length}</strong>
            <span>{summary.excluded.length} excluded</span></div>
          <div><small>Goal reached</small><strong>{summary.counts['Crossed upward'] + summary.counts['Still met']}</strong>
            <span>of {summary.comparable.length} eligible results</span></div>
        </div>
        {report.cancelled && <p className="cf-note" role="status">Cancelled after {report.rows.length} of {report.total} trials. These partial counts include only completed checks.</p>}
        <div className="cf-crossings">
          {Object.entries(summary.counts).map(([label, count]) => <div key={label} data-crossing={label}>
            <span>{label}</span>
            <div className="cf-track"><i style={{ width: summary.comparable.length ? count / summary.comparable.length * 100 + '%' : '0%' }}/></div>
            <b>{count}</b>
          </div>)}
        </div>
        {summary.highest && summary.lowest && <div className="cf-extremes">
          <span><small>Highest eligible result · trial {summary.highest.index + 1}</small><strong>{number(summary.highest.value, selected.unit)} ({signed(summary.highest.delta, selected.unit)})</strong></span>
          <span><small>Lowest eligible result · trial {summary.lowest.index + 1}</small><strong>{number(summary.lowest.value, selected.unit)} ({signed(summary.lowest.delta, selected.unit)})</strong></span>
        </div>}
        {!!summary.reasons.length && <div className="cf-exclusions"><h4>Excluded trials</h4>
          {summary.reasons.map(([label, count]) => <span key={label}>{label}<b>{count}</b></span>)}</div>}
        {!!report.rows.length && <details className="cf-detail">
          <summary>Inspect recorded trial seeds and gate results</summary>
          <div className="cf-list">{report.rows.map(row => <article key={row.index} data-status={row.status}>
            <header><strong>Trial {row.index + 1} · Seed {row.seed}</strong><span>{row.status === 'compared' ? row.crossing : row.exclusion}</span></header>
            {row.status === 'compared' ? <p>{row.itemName} · {number(row.value, selected.unit)} ({signed(row.delta, selected.unit)})</p>
              : row.reasons.map((reason, index) => <p key={index}>{reason}</p>)}
          </article>)}</div>
        </details>}
      </section>}
      <p className="cf-note">Rejected, unfinished or nontransferable outcomes, invalid slot replacements and any unsupported or unverified character calculation are excluded. These are descriptive replayed sample counts under the Workshop model, which has unknown game odds. The active build is never modified.</p>
    </div>}
  </details>;
}
