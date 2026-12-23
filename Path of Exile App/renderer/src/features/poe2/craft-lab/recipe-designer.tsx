import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { ChevronDown, ChevronUp, Plus, CloseIcon } from '@/components/ui/icons';
import { createEngine, siblingEngine, type Catalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { finishSiphon } from '../../../../../crafting-engine/poe2/siphoner.ts';
import { actionAssumption, actionIdentity, choose, matchesOmen, omenTargets, orbName, reveal, reroll } from '../../../../../crafting-engine/poe2/workshop.ts';
import { MAX_RECIPE_BYTES, type RecipeStep, type SavedRecipe } from '../../../../../crafting-engine/poe2/recipe.ts';
import type { Library, SessionState } from '../workshop-model';
import { CraftCard } from '../WorkshopItem';
import { CraftArt } from '../CurrencyPicker';
import { downloadText } from '../ForeignTransfer';
import {
  createDesign, DESIGN_KEY, editDesignStep, MAX_DESIGN_STEPS, parseDesign,
  runDesign, updateDesign, setExactDesignTargets, type DesignResult, type RecipeDesign,
} from './recipe-model';
import { scoutMatches, type ScoutExperiment } from './scout-experiment';
import './recipe-designer.css';

interface Props {
  catalog: Catalog;
  current: SessionState;
  selectedId: string;
  library: Library;
  scout?: ScoutExperiment;
  onResume: (result: DesignResult, recipe: SavedRecipe) => void;
}

function message(error: unknown) { return error instanceof Error ? error.message : 'The recipe design could not be processed.'; }

function initialDesign(catalog: Catalog, current: SessionState) {
  try {
    const stored = localStorage.getItem(DESIGN_KEY);
    if (stored) return { design: parseDesign(catalog, stored), error: '' };
  } catch {
    // The current copy remains usable when storage is unavailable or incompatible.
  }
  try { return { design: createDesign(catalog, current), error: '' }; }
  catch (error) { return { design: undefined, error: message(error) }; }
}

function stepName(step: RecipeStep, library: Library) {
  return library.get(step.currency)?.name ?? orbName(step.currency);
}

export function RecipeDesigner({ catalog, current, selectedId, library, scout, onResume }: Props) {
  const [initial] = useState(() => initialDesign(catalog, current));
  const [design, setDesign] = useState<RecipeDesign | undefined>(initial.design);
  const [name, setName] = useState(initial.design?.recipe.name ?? '');
  const [seed, setSeed] = useState(String(initial.design?.recipe.seed ?? current.seed));
  const [actionQuery, setActionQuery] = useState('');
  const [action, setAction] = useState(library.get(selectedId)?.category === 'Omens' ? '' : selectedId);
  const [armed, setArmed] = useState<string[]>([]);
  const [socket, setSocket] = useState('0');
  const [repeat, setRepeat] = useState('1');
  const [choiceMod, setChoiceMod] = useState('');
  const [targetMod, setTargetMod] = useState('');
  const [targetStat, setTargetStat] = useState('');
  const [minimum, setMinimum] = useState('');
  const [result, setResult] = useState<DesignResult>();
  const [stage, setStage] = useState(0);
  const [status, setStatus] = useState(initial.error);
  const [problem, setProblem] = useState(!!initial.error);

  const recipe = design?.recipe;
  const exactTargets = design?.requiredModIds ?? [];
  const canAttachScout = !!scout && scoutMatches(scout, current.session.item);
  const base = recipe && catalog.bases.find(row => row.id === recipe.baseId);
  const engine = useMemo(() => base && createEngine(catalog, base), [catalog, base]);
  const modifiers = engine ? [...engine.byId.values()] : [];
  const actionRows = library.rows.filter(row => row.category !== 'Omens')
    .map(row => ({ id: row.id, name: row.name }));
  for (const id of [reveal, reroll, choose, finishSiphon]) actionRows.push({ id, name: orbName(id) });
  const augment = library.get(action)?.augment;
  const matchingOmens = [...omenTargets.keys()].filter(omen => matchesOmen(action, omen));
  const resultItem = result?.run.session.checkpoint(stage).item;
  const resultEngine = resultItem && siblingEngine(result!.run.engine, resultItem.base.id);

  function feedback(text: string, error = false) { setStatus(text); setProblem(error); }
  function clearResult() { setResult(undefined); setStage(0); }
  function selectDesign(next: RecipeDesign) {
    setDesign(next); setName(next.recipe.name ?? 'Crafting design'); setSeed(String(next.recipe.seed));
    setTargetMod(''); setTargetStat(''); setChoiceMod(''); clearResult();
  }
  function mutate(recipePatch: Partial<SavedRecipe>, stopOnTarget?: boolean) {
    if (!design) return;
    try {
      setDesign(updateDesign(catalog, design, recipePatch, stopOnTarget));
      clearResult(); feedback('');
    } catch (error) { feedback(message(error), true); }
  }
  function configured() {
    if (!design) throw Error('Choose a starting item or import a design.');
    if (!name.trim() || seed.trim() === '' || !Number.isSafeInteger(Number(seed)) || Number(seed) < 0 || Number(seed) > 0xffffffff)
      throw Error('Enter a name and a valid seed from 0 to 4294967295.');
    return updateDesign(catalog, design, { name: name.trim(), seed: Number(seed) });
  }
  function attachScout() {
    if (!scout || !canAttachScout) return;
    try {
      const matching = !!design && design.recipe.baseId === scout.plan.baseId && design.recipe.itemLevel === scout.plan.itemLevel;
      const next = setExactDesignTargets(catalog, matching ? configured() : createDesign(catalog, current),
        scout.targets.map(target => target.id));
      selectDesign(next); feedback('Attached the exact Scout modifier tier condition to the design.');
    } catch (error) { feedback(message(error), true); }
  }
  function addStep() {
    if (!design || !action) return;
    try {
      const id = augment ? action : actionIdentity(action);
      if (!id) throw Error('Choose a known currency or operation.');
      const ids = armed.map(omen => actionIdentity(omen)!);
      const step: RecipeStep = {
        currency: id,
        ...(ids.length && { armed: ids }),
        ...(augment && { socketIndex: Number(socket) }),
        ...(id === choose && choiceMod && { choice: { kind: 'priority' as const, modIds: [choiceMod] } }),
      };
      setDesign(editDesignStep(catalog, design, step, Number(repeat))); clearResult(); feedback('');
    } catch (error) {
      feedback(message(error) + ' Operations requiring extra contextual selections can be recorded in the Workshop using Portable recipe.', true);
    }
  }
  function editStep(index: number, direction: -1 | 0 | 1) {
    if (!recipe) return;
    const steps = [...recipe.steps];
    if (!direction) steps.splice(index, 1);
    else {
      const next = index + direction;
      if (next < 0 || next >= steps.length) return;
      [steps[index], steps[next]] = [steps[next]!, steps[index]!];
    }
    mutate({ steps });
  }
  function addTarget() {
    if (!recipe || !targetMod || !targetStat || !minimum.trim() || !Number.isFinite(Number(minimum))) {
      feedback('Choose a modifier, stat and numerical minimum.', true); return;
    }
    mutate({ targets: [...recipe.targets, { modId: targetMod, statId: targetStat, minimum: Number(minimum), priority: 'Required' }] });
  }
  function dryRun() {
    try {
      const next = configured(), nextResult = runDesign(catalog, next);
      setDesign(next); setResult(nextResult); setStage(nextResult.run.session.step); feedback('Dry run complete.');
    } catch (error) { clearResult(); feedback(message(error), true); }
  }
  function save() {
    try {
      const next = configured();
      localStorage.setItem(DESIGN_KEY, JSON.stringify(next)); setDesign(next);
      feedback('Saved ' + next.recipe.name + ' locally.');
    } catch (error) { feedback(message(error), true); }
  }
  function exportFile() {
    try {
      const next = configured();
      const filename = (next.recipe.name ?? 'Crafting-design').replace(/[^a-z0-9_-]+/gi, '-').slice(0, 70) || 'Crafting-design';
      downloadText(filename + '.poe2-design.json', JSON.stringify(next, null, 2));
      feedback('Exported ' + next.recipe.name + '.');
    } catch (error) { feedback(message(error), true); }
  }

  return <section className="recipe-designer" aria-label="Crafting recipe designer">
    <header><div><h3>Recipe designer</h3><p>Plan actions before crafting, replay the exact starting copy with a chosen seed, and share the plan as a named file.</p></div></header>
    <div className="rd-start">
      <div>
        <small>Design starting item</small>
        <strong>{base?.name ?? 'No starting copy'}</strong>
        {recipe && <span>{recipe.initialRarity} · item level {recipe.itemLevel} · {recipe.reference ? 'Exact copied item' : 'Seeded fresh item'}</span>}
      </div>
      <Button variant="outline" onClick={() => {
        try { selectDesign(createDesign(catalog, current)); feedback('Started a new design from the current Workshop item.'); }
        catch (error) { feedback(message(error), true); }
      }}>Start from current item</Button>
      <label className="rd-file">Import design<Input type="file" aria-label="Import crafting design" accept=".json" onChange={async e => {
        const file = e.target.files?.[0]; e.target.value = '';
        if (!file) return;
        try {
          if (file.size > MAX_RECIPE_BYTES) throw Error('Design exceeds 100 KB.');
          selectDesign(parseDesign(catalog, await file.text())); feedback('Design loaded for editing.');
        } catch (error) { feedback(message(error), true); }
      }}/></label>
    </div>
    {scout && <section className="rd-box"><h4>Scout exact-tier experiment</h4>
      <small>{scout.plan.baseName} · item level {scout.plan.itemLevel} · {scout.targets.length} required exact tiers</small>
      <ul className="rd-target-list">{scout.targets.map(target => <li key={target.id}>{target.label} · {target.id}</li>)}</ul>
      <Button variant="outline" disabled={!canAttachScout} onClick={attachScout}>
        {recipe && recipe.baseId === scout.plan.baseId && recipe.itemLevel === scout.plan.itemLevel ? 'Attach Scout set to current design' : 'Start matching design with Scout set'}
      </Button>
      {!canAttachScout && <small>The current Workshop item no longer matches the planned base and level.</small>}
    </section>}
    {design && recipe && <>
      <div className="rd-fields">
        <label>Recipe name<Input maxLength={80} value={name} onChange={e => { setName(e.target.value); clearResult(); }}/></label>
        <label>Replay seed<Input type="number" min={0} max={4294967295} value={seed} onChange={e => { setSeed(e.target.value); clearResult(); }}/></label>
        <div className="rd-actions"><Button variant="outline" onClick={save}>Save design locally</Button>
          <Button variant="outline" onClick={exportFile}>Export design</Button></div>
      </div>
      <div className="rd-plan">
        <section className="rd-box">
          <h4>Build the action sequence</h4>
          <label>Filter actions<Input placeholder="Exalted, Essence, Well…" value={actionQuery} onChange={e => setActionQuery(e.target.value)}/></label>
          <label>Action<SpringSelect aria-label="Design action" value={action} onChange={e => {
            setAction(e.target.value); setArmed([]); setChoiceMod('');
          }}>
            <option value="">Choose an action</option>
            {actionRows.filter(row => row.id === action || row.name.toLowerCase().includes(actionQuery.trim().toLowerCase()))
              .map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </SpringSelect></label>
          {augment && <label>Socket index<SpringSelect aria-label="Design socket" value={socket} onChange={e => setSocket(e.target.value)}>
            {Array.from({ length: 6 }, (_, i) => <option key={i} value={i}>{'Socket ' + (i + 1)}</option>)}
          </SpringSelect></label>}
          {action === choose && <label>Well preference<SpringSelect aria-label="Well modifier priority" value={choiceMod} onChange={e => setChoiceMod(e.target.value)}>
            <option value="">Pause for a manual decision</option>
            {modifiers.map(mod => <option key={mod.id} value={mod.id}>{mod.name ?? mod.id}</option>)}
          </SpringSelect></label>}
          {!!matchingOmens.length && <fieldset className="rd-omens"><legend>Arm Omens for this step</legend>
            {matchingOmens.map(omen => <label key={omen}>
              <input type="checkbox" checked={armed.includes(omen)} onChange={e =>
                setArmed(values => e.target.checked ? [...values, omen] : values.filter(row => row !== omen))
              }/><span>{omen}</span></label>)}
          </fieldset>}
          {action && !augment && <small>{actionAssumption(action, armed)}</small>}
          <label>Repeat this action<Input type="number" min={1} max={MAX_DESIGN_STEPS - recipe.steps.length} value={repeat} onChange={e => setRepeat(e.target.value)}/></label>
          <Button onClick={addStep} disabled={!action || recipe.steps.length >= MAX_DESIGN_STEPS || !Number.isInteger(Number(repeat)) || Number(repeat) < 1 || Number(repeat) > MAX_DESIGN_STEPS - recipe.steps.length}><Plus/>Add step</Button>
          <small>Actions are checked by the engine at replay time. Contextual choices can pause or reject a step.</small>
        </section>
        <section className="rd-box">
          <h4>Planned steps <span>{recipe.steps.length} / {MAX_DESIGN_STEPS}</span></h4>
          {!recipe.steps.length && <small>Add an action to begin.</small>}
          <ol className="rd-steps">
            {recipe.steps.map((step, index) => <li key={index}>
              <span className="rd-index">{index + 1}</span><CraftArt entry={library.get(step.currency)} size={26}/>
              <div><strong>{stepName(step, library)}</strong>
                {step.armed?.length ? <small>{step.armed.map(orbName).join(' · ')}</small> : null}
                {step.socketIndex !== undefined && <small>Socket {step.socketIndex + 1}</small>}
                {step.choice && <small>Well priority: {step.choice.modIds.join(' → ')}</small>}
                {step.selection && <small>Selection: {String(step.selection)}</small>}</div>
              <div className="rd-step-buttons">
                <Button variant="ghost" size="icon" aria-label={'Move step ' + (index + 1) + ' up'} disabled={index === 0} onClick={() => editStep(index, -1)}><ChevronUp/></Button>
                <Button variant="ghost" size="icon" aria-label={'Move step ' + (index + 1) + ' down'} disabled={index === recipe.steps.length - 1} onClick={() => editStep(index, 1)}><ChevronDown/></Button>
                <Button variant="ghost" size="icon" aria-label={'Remove step ' + (index + 1)} onClick={() => editStep(index, 0)}><CloseIcon/></Button>
              </div>
            </li>)}
          </ol>
        </section>
      </div>
      <section className="rd-box">
        <h4>Stop conditions</h4>
        {!!exactTargets.length && <div className="rd-box"><strong>Required exact modifier tiers (any roll)</strong>
          {exactTargets.map(id => <small key={id}>{engine?.byId.get(id)?.name ?? id} · {id}</small>)}
          <Button size="sm" variant="ghost" onClick={() => {
            try { setDesign(setExactDesignTargets(catalog, design, [])); clearResult(); }
            catch (error) { feedback(message(error), true); }
          }}>Remove exact tier condition</Button>
        </div>}
        <small>Replay stops if an action is rejected, destruction ends the route, or a required decision is missing. Add a success target to stop early.</small>
        <div className="rd-targets">
          <label>Target modifier<SpringSelect aria-label="Design target modifier" value={targetMod} onChange={e => { setTargetMod(e.target.value); setTargetStat(''); }}>
            <option value="">Choose modifier</option>{modifiers.map(mod => <option key={mod.id} value={mod.id}>{(mod.name ?? mod.id) + ' · ' + mod.id}</option>)}
          </SpringSelect></label>
          <label>Stat<SpringSelect aria-label="Design target stat" value={targetStat} onChange={e => setTargetStat(e.target.value)}>
            <option value="">Choose stat</option>{(engine?.byId.get(targetMod)?.stats ?? []).map(stat => <option key={stat.id} value={stat.id}>{stat.id}</option>)}
          </SpringSelect></label>
          <label>Minimum<Input type="number" value={minimum} onChange={e => setMinimum(e.target.value)}/></label>
          <Button variant="outline" onClick={addTarget}>Add target</Button>
        </div>
        {!!recipe.targets.length && <ul className="rd-target-list">{recipe.targets.map((target, index) => <li key={index}>
          <span>{target.priority} · {target.statId} ≥ {target.minimum}</span>
          <Button variant="ghost" size="sm" onClick={() => {
            const targets = recipe.targets.filter((_, i) => i !== index);
            mutate({ targets }, design.stopOnTarget && (!!exactTargets.length || targets.some(row => row.priority === 'Required')));
          }}>Remove</Button></li>)}</ul>}
        <div className="rd-flags">
          <label><input type="checkbox" checked={!!recipe.anyTier} onChange={e => mutate({ anyTier: e.target.checked })}/>Accept matching stats across tiers</label>
          <label><input type="checkbox" checked={!!recipe.anyTarget} onChange={e => mutate({ anyTarget: e.target.checked })}/>Meet any required target (OR)</label>
          <label><input type="checkbox" checked={design.stopOnTarget} disabled={!exactTargets.length && !recipe.targets.some(row => row.priority === 'Required')}
            onChange={e => mutate({}, e.target.checked)}/>Stop when the required target condition is reached</label>
        </div>
      </section>
      <div className="rd-run">
        <small>Dry runs create a separate seeded Workshop session. Previous crafting costs on an exact starting copy are excluded.</small>
        <Button onClick={dryRun} disabled={!recipe.steps.length && !exactTargets.length && !recipe.targets.some(target => target.priority === 'Required')}>Dry run recipe</Button>
      </div>
      {result && <section className="rd-box rd-result">
        <div className="rd-result-head"><div><small>Dry run outcome</small><h4>{result.stoppedForTarget ? 'Target reached · stopped early' : result.run.stop ? result.run.stop.kind === 'rejected' ? 'Step rejected' : result.run.stop.kind === 'choice' ? 'Decision required' : 'Action failed' : 'Sequence complete'}</h4>
          <span>{result.run.session.step} / {recipe.steps.length} steps performed
            {recipe.targets.length || exactTargets.length ? ' · ' + (result.targetMet ? 'Required condition met' : 'Required condition unmet') : ''}</span></div>
          {!result.run.session.item.special?.destroyed && <Button onClick={() => onResume(result, recipe)}>Open result as separate session</Button>}</div>
        {result.run.stop && !result.stoppedForTarget && <p className="rd-note">{result.run.stop.reason}</p>}
        {result.hitStep !== undefined && <small>First match at step {result.hitStep}.</small>}
        <div className="rd-result-grid">
          <div className="rd-timeline">
            <Button size="sm" variant={stage === 0 ? 'secondary' : 'outline'} aria-pressed={stage === 0} onClick={() => setStage(0)}>Starting item</Button>
            {result.run.session.history.map((entry, index) => <Button key={index} size="sm" variant={stage === index + 1 ? 'secondary' : 'outline'}
              aria-pressed={stage === index + 1} onClick={() => setStage(index + 1)}>
              <span>{index + 1}. {entry.kind === 'currency' ? orbName(entry.id) : entry.augment.name}</span>
              {result.hitStep === index + 1 && <small>Target</small>}
            </Button>)}
            {result.run.session.step < recipe.steps.length && <small>{recipe.steps.length - result.run.session.step} planned steps were not performed.</small>}
            <div className="rd-spend"><h4>Recorded spending</h4>
              {Object.entries(result.run.session.spentById).map(([id, amount]) => <span key={id}><CraftArt entry={library.get(id)} size={22}/>{library.get(id)?.name ?? orbName(id)} <b>×{amount}</b></span>)}
              {!Object.keys(result.run.session.spentById).length && <small>No recorded spend.</small>}
            </div>
          </div>
          <div>{resultItem?.special?.destroyed ? <p>Item destroyed at this step.</p>
            : resultItem && resultEngine && <CraftCard item={resultItem} engine={resultEngine}/>}</div>
        </div>
        {recipe.sampling?.map(note => <small key={note}>{note}</small>)}
      </section>}
    </>}
    {status && <p className={problem ? 'rd-error' : 'rd-note'} role={problem ? 'alert' : 'status'}>{status}</p>}
  </section>;
}
