import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCalculationData } from '../Comparison';
import { useLab } from '../intelligence/lab';
import { useItemVault } from '../item-vault/provider';
import { useItems } from '../ItemWorkspace';
import { exactVaultItem, resolveClipboard } from '../decisions/exact';
import { compareItemWithProtection, type Decision } from '../decisions/compare';
import { goalKeys, goalLabels } from '../decisions/goals';
import { useDecisionPlan } from '../decisions/plan';
import { CompareSlots, describeRolls } from '../decisions/CompareSlots';
import { parseItem } from '../interop/paste';
import { EQUIPMENT_SLOTS, getEquippedItem, itemEligibleForSlot, type Poe2ItemRecord } from '../character-model';
import type { Catalog, Item } from '../../../../../crafting-engine/poe2/engine.ts';
import { handoffReason } from '../../../../../crafting-engine/poe2/manual-item.ts';
import { parseRecipe, prepareRecipe, recipeCosts, validateRecipe, type SavedRecipe } from '../../../../../crafting-engine/poe2/recipe.ts';
import { prepareTrials, recipeTrialSeed } from '../../../../../crafting-engine/poe2/recipe-simulation.ts';
import { craftedSnapshot } from '../item-editor/item-bridge';
import { downloadText } from '../ForeignTransfer';
import { percentile, replaySpendingDecision, summarizeDecisionOutcomes, summarizeSpendingRuns, type SpendingPolicy, type SpendingRun } from './spending-model';
import './spending-decision.css';

type Props = { catalog: Catalog; recipe?: SavedRecipe; crafted: Poe2ItemRecord };
type EvaluationSample = { recipe: string; run: SpendingRun; status: 'met' | 'miss' | 'unknown'; reasons: string[] };
const SAMPLE_COUNT = 40;
const format = (n: number | null) => n === null ? 'Incomplete' : new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(n);
const percentage = (value: number) => new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 }).format(value);

function decisionLabel(result: Decision | null | undefined) {
  return result ? result.status === 'met' ? 'Meets every pinned goal' : result.status === 'miss' ? 'Misses one or more goals' : 'Unknown under current evidence' : 'Waiting for local comparison data';
}

export function SpendingDecision({ catalog, recipe, crafted }: Props) {
  const lab = useLab();
  const vault = useItemVault();
  const items = useItems();
  const plan = useDecisionPlan();
  const { data, error } = useCalculationData(true);
  const [offerText, setOfferText] = useState('');
  const [offerPrice, setOfferPrice] = useState('');
  const [offerCurrency, setOfferCurrency] = useState('exalted orbs');
  const [offerQuotePrice, setOfferQuotePrice] = useState('');
  const [quoteUnit, setQuoteUnit] = useState('chaos-equivalent');
  const [secondText, setSecondText] = useState('');
  const [secondRecipe, setSecondRecipe] = useState<SavedRecipe>();
  const [league, setLeague] = useState('Current league');
  const [budget, setBudget] = useState('20');
  const [attempts, setAttempts] = useState('3');
  const [basePrice, setBasePrice] = useState('');
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [ssf, setSsf] = useState(false);
  const [ownedBases, setOwnedBases] = useState('1');
  const [ownedMaterials, setOwnedMaterials] = useState<Record<string, string>>({});
  const [missAction, setMissAction] = useState<'retry' | 'keep' | 'salvage' | 'abandon'>('retry');
  const [samples, setSamples] = useState<EvaluationSample[]>();
  const [replayRecord, setReplayRecord] = useState<Record<string, unknown>>();
  const [runError, setRunError] = useState('');
  const [quoteAt, setQuoteAt] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [secondError, setSecondError] = useState('');

  const offer = useMemo(() => {
    if (!offerText.trim() || !items.catalog || !items.data) return undefined;
    try {
      const parsed = parseItem(offerText, items.catalog);
      const exact = resolveClipboard({ id: 'manual-offer', raw: offerText, parsed }, items.data);
      return exact?.item;
    } catch { return undefined; }
  }, [offerText, items.catalog, items.data]);
  const exactOwned = useMemo(() => vault.status !== 'conflict' && items.data && items.catalog ? vault.entries.flatMap(entry => {
    const item = exactVaultItem(entry.snapshot, items.data!, items.catalog!);
    return item ? [{ entry, item }] : [];
  }) : [], [vault.entries, vault.status, items.data, items.catalog]);
  const planKey = JSON.stringify(plan);
  const comparison = useMemo(() => {
    if (!plan || plan.stale || !data) return undefined;
    return (item: Poe2ItemRecord) => compareItemWithProtection(
      lab.build, item, plan.slot, data, lab.encounter, plan.goals, plan.protectInteractions ?? false,
    );
  }, [planKey, data, lab.build, lab.encounter]);
  const ownedChoices = useMemo(() => plan && comparison ? exactOwned
    .filter(row => itemEligibleForSlot(row.item, plan.slot))
    .map(({ entry, item }) => ({ entry, result: comparison(item) })) : [],
    [planKey, comparison, exactOwned]);
  const currentGear = plan ? getEquippedItem(lab.build, plan.slot, plan.set as 1 | 2 | 3) : null;
  const currentGearResult = useMemo(() => currentGear && comparison?.(currentGear), [comparison, currentGear]);
  const currentResult = useMemo(() => comparison?.(crafted), [comparison, crafted]);
  const offerResult = useMemo(() => offer && comparison?.(offer), [offer, comparison]);
  const currencies = [...new Set([...(recipe?.steps.flatMap(recipeCosts) ?? []), ...(secondRecipe?.steps.flatMap(recipeCosts) ?? [])])];
  const timestamp = quoteAt ? new Date(quoteAt).getTime() : 0;
  const quoteStale = !ssf && (!timestamp || !Number.isFinite(timestamp) || Date.now() - timestamp > 24 * 60 * 60 * 1000 || !quoteUnit.trim());
  const signature = JSON.stringify([planKey, recipe, secondRecipe, league, quoteUnit, quoteAt, basePrice,
    prices, ssf, ownedBases, ownedMaterials, missAction, budget, attempts]);
  const generation = useRef(0);
  useEffect(() => {
    setSamples(undefined); setReplayRecord(undefined); setRunning(false); setRunError('');
    return () => { generation.current++; };
  }, [signature]);
  const sampledSummary = useMemo(() => samples && summarizeSpendingRuns(samples.map(row => row.run)), [samples]);
  const totalEvaluable = samples?.filter(row => row.status !== 'unknown').length ?? 0;
  const totalMet = samples?.filter(row => row.status === 'met').length ?? 0;
  const allGoalSummary = summarizeDecisionOutcomes(samples?.map(row => row.status) ?? []);
  const byRecipe = useMemo(() => [...new Set(samples?.map(row => row.recipe))].map(name => {
    const rows = samples!.filter(row => row.recipe === name);
    const hits = rows.filter(row => row.status === 'met');
    const goalSummary = summarizeDecisionOutcomes(rows.map(row => row.status));
    const spend = hits.flatMap(row => row.run.total == null ? [] : [row.run.total]);
    return { name, summary: summarizeSpendingRuns(rows.map(row => row.run)), hits: hits.length,
      evaluable: rows.filter(row => row.status !== 'unknown').length,
      goalSummary, median: percentile(spend, .5), highEnd: percentile(spend, .9) };
  }), [samples]);

  function parseOptional(value: string): number | null {
    if (!value.trim()) return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : null;
  }

  function loadSecond() {
    try {
      if (!recipe) throw Error('Load the primary saved recipe first.');
      const parsed = parseRecipe(secondText);
      if (parsed.patch !== recipe.patch) throw Error('Both saved recipes must use the same pinned patch.');
      validateRecipe(catalog, parsed);
      setSecondRecipe(parsed); setSecondError(''); setSamples(undefined);
    } catch (error) { setSecondError(error instanceof Error ? error.message : 'The second recipe could not be loaded.'); }
  }

  async function run() {
    if (!plan || plan.stale || !recipe || !items.data || !data || running) return;
    const token = generation.current;
    setRunning(true); setProgress(0); setRunError(''); setSamples(undefined); setReplayRecord(undefined);
    const captured = {
      league: league.trim(), at: ssf ? new Date().toISOString() : quoteAt, snapshot: data.patch,
      quoteUnit: quoteUnit.trim(),
      basePrice: ssf ? null : parseOptional(basePrice), prices: Object.fromEntries(currencies.map(id => [id, ssf ? null : parseOptional(prices[id] ?? '')])),
      budget: Number(budget), maxAttempts: Number(attempts),
    };
    const next: EvaluationSample[] = [];
    try {
      const recipes = [recipe, ...(secondRecipe ? [secondRecipe] : [])];
      if (!captured.league || (!ssf && (!captured.quoteUnit || quoteStale || Date.now() - timestamp > 86400000)))
        throw Error('Check the league, price unit and timestamp before replaying.');
      for (const [recipeIndex, replayRecipe] of recipes.entries()) {
        if (replayRecipe.baseId !== plan.baseId || replayRecipe.itemLevel !== plan.itemLevel)
          throw Error('Both recipes must use the planned base and item level for a shared base cost.');
        const replay = prepareRecipe(catalog, replayRecipe);
        const trial = prepareTrials(catalog, replayRecipe);
        for (let index = 0; index < SAMPLE_COUNT; index++) {
        await new Promise<void>(resolve => setTimeout(resolve, 0));
        if (generation.current !== token) return;
        // A separate seed range per run keeps retries out of the next sample.
        let attemptIndex = index * 50;
        const seed = recipeTrialSeed(replayRecipe.seed, attemptIndex);
        const policy: SpendingPolicy = {
          maxAttempts: captured.maxAttempts, budget: captured.budget,
          retryOnMiss: missAction === 'retry' || missAction === 'salvage',
          salvageOnMiss: missAction === 'salvage', missAction,
          baseCost: captured.basePrice, prices: captured.prices,
          ...(ssf && { ssf: true, ownedBases: Number(ownedBases), ownedMaterials: Object.fromEntries(currencies.map(id => [id, Number(ownedMaterials[id] ?? 0)])) }),
        };
        const run = replaySpendingDecision(seed, policy, attemptSeed => {
          const objective = trial(attemptIndex++);
          if (objective.seed !== attemptSeed) throw Error('The ledger seed differs from the replay seed.');
          return objective;
        });
        const last = run.ledger.at(-1);
        const produced = last?.action === 'keep' && last.outcome !== 'stopped'
          ? replay(last.seed).session.item : undefined;
        let result: Decision | undefined;
        const blocked = produced && handoffReason(produced);
        if (produced && !blocked && items.data) {
          try {
            const snapshot = craftedSnapshot(items.data, produced as Item);
            if (snapshot.status === 'structured') result = compareItemWithProtection(
              lab.build, snapshot.item, plan.slot, data, lab.encounter, plan.goals, plan.protectInteractions ?? false,
            );
          } catch { /* Missing exact handoff is reported as excluded below. */ }
        }
        next.push({ recipe: (recipeIndex + 1) + ' · ' + (replayRecipe.name ?? replayRecipe.baseId), run, status: result?.status ?? 'unknown', reasons: result?.reasons ?? [blocked ?? 'Sample did not produce an exactly transferable item.'] });
        setProgress(next.length);
        }
      }
      if (generation.current !== token) return;
      setSamples(next);
      setReplayRecord({ format: 'poe2-workshop-spending-replay-v1', league: captured.league, quoteUnit: captured.quoteUnit,
        quoteAt: captured.at, patch: captured.snapshot, plan: { buildId: plan.buildId, slot: plan.slot,
          encounter: plan.encounter, set: plan.set, rolls: plan.rolls, snapshot: plan.snapshot,
          goals: plan.goals, itemId: plan.item.itemId ?? plan.item.id, baseId: plan.baseId, itemLevel: plan.itemLevel },
        recipes, policy: { maxAttempts: captured.maxAttempts, budget: captured.budget, basePrice: captured.basePrice,
          prices: captured.prices, ssf, ownedBases, ownedMaterials, missAction }, samples: next });
    } catch (error) { setRunError(error instanceof Error ? error.message : 'The bounded replay failed.'); }
    finally { if (generation.current === token) setRunning(false); }
  }

  return <section className="spending-decision" aria-label="Workshop spending decision">
    <header><div><h3>Spending decision</h3><p>Compare exact alternatives and replay up to two saved recipes within one budget.</p></div></header>
    {!plan ? <p className="sd-warning">Pin an item goal in Build Doctor to open its exact slot and requirements here.</p> : <>
      <div className="sd-plan"><strong>{plan.name} · {EQUIPMENT_SLOTS.find(s => s.key === plan.slot)?.label} · {describeRolls(plan.rolls) || 'All selected goals'}</strong><span>{plan.item.name ?? plan.baseId} · iLvl {plan.itemLevel}</span>
        <small>Set {plan.set} · {plan.encounter.penalty}% campaign penalty · Character goals · {Object.entries(plan.goals).map(([key, value]) => `${key} ≥ ${value}`).join(' · ') || 'None pinned'}</small>
        {goalKeys.some(key => plan.goals[key] !== undefined && plan.rolls[key] === undefined) &&
          <small>Recipe rolls do not directly target {goalKeys.filter(key => plan.goals[key] !== undefined && plan.rolls[key] === undefined).map(key => goalLabels[key]).join(', ')}. Each finished outcome is checked against every pinned build goal.</small>}
      </div>
      {plan.stale && <p className="sd-warning" role="alert">This plan is stale because its build, encounter, goals, protection preference or exact Vault item changed. Refresh the comparison in Build Doctor before spending.</p>}
      {vault.status === 'conflict' && <p className="sd-warning" role="alert">The Item Vault has a storage conflict. Resolve it before using owned copies in this decision.</p>}
      {error && <p className="sd-warning" role="alert">{error}</p>}
      <label><input type="checkbox" checked={ssf} onChange={e => setSsf(e.target.checked)}/> Solo self-found · exclude buying</label>
      <section className="sd-choices"><h4>Available choices</h4>
        {ownedChoices.map(({ entry, result }) => {
          return <article key={entry.id} data-result={result.status}><strong>Owned exact item · {entry.label}</strong><span>{decisionLabel(result)}</span>
            <small>Owned copy · no new purchase price.</small>
            {result?.reasons.map((reason, i) => <small key={i}>{reason}</small>)}</article>;
        })}
        <article data-result={currentGearResult?.status}><strong>Keep current equipment · {currentGear?.name ?? 'Empty slot'}</strong><span>{currentGear ? decisionLabel(currentGearResult) : 'No item equipped in this slot'}</span>
          {currentGearResult?.reasons.map((reason, i) => <small key={i}>{reason}</small>)}</article>
        <article data-result={currentResult?.status}><strong>Current Workshop item · {String(crafted.name ?? crafted.baseType ?? 'Crafted item')}</strong><span>{decisionLabel(currentResult)}</span>
          {currentResult?.reasons.map((reason, i) => <small key={i}>{reason}</small>)}</article>
        {!ssf && <details className="sd-offer sd-optional" open={!!offerText}>
          <summary><strong>Manual offer</strong><span>{offerText ? offer ? decisionLabel(offerResult) : 'Pasted item needs review' : 'Add an exact item and manual quote'}</span></summary>
          <label>Paste complete item text<textarea value={offerText} onChange={e => setOfferText(e.target.value)} rows={6} placeholder="Paste the full in-game item text"/></label>
          <div className="sd-fields"><label>Ask amount<Input type="number" min="0" value={offerPrice} onChange={e => setOfferPrice(e.target.value)}/></label>
            <label>Ask currency<Input value={offerCurrency} onChange={e => setOfferCurrency(e.target.value)}/></label>
            <label>Ask in budget unit ({quoteUnit})<Input type="number" min="0" value={offerQuotePrice} onChange={e => setOfferQuotePrice(e.target.value)} placeholder="Manual conversion required"/></label></div>
          <span>{offer ? decisionLabel(offerResult) : offerText ? 'Unknown · exact rolls or supported item identity could not be verified' : 'No offer pasted'}</span>
          {!!offerResult?.reasons.length && offerResult.reasons.map((reason, i) => <small key={i}>{reason}</small>)}
          <small>{offerPrice.trim() && parseOptional(offerPrice) !== null ? `Manual ask: ${offerPrice} ${offerCurrency}${offerQuotePrice.trim() && parseOptional(offerQuotePrice) !== null ? ` · converted manually to ${offerQuotePrice} ${quoteUnit}` : ' · enter its value in the budget unit to compare costs'}.` : 'Enter a manual ask; an offer without a valid price cannot be included in a complete cost comparison.'}</small>
          {parseOptional(offerPrice) !== null && offerCurrency.trim() && parseOptional(offerQuotePrice) !== null && !ssf && <small>{Number(offerQuotePrice) <= Number(budget) ? 'Offer is within the current budget.' : 'Offer exceeds the current budget.'}</small>}
        </details>}
      </section>
      <section className="sd-budget"><h4>Saved recipe budget and replay</h4>
        {!recipe ? <p className="sd-warning">Save a recipe first. The live Workshop branch remains separate from saved recipe replay.</p> : <>
          <div className="sd-fields"><label>League label<Input value={league} onChange={e => { setLeague(e.target.value); setQuoteAt(''); }}/></label>
            {!ssf && <label>Manual price unit<Input value={quoteUnit} onChange={e => { setQuoteUnit(e.target.value); setQuoteAt(''); }}/></label>}
            {!ssf && <label>{`Budget · ${quoteUnit || 'quote unit'}`}<Input type="number" min="0" value={budget} onChange={e => setBudget(e.target.value)}/></label>}
            <label>Maximum attempts<Input type="number" min="1" max="50" value={attempts} onChange={e => setAttempts(e.target.value)}/></label>
            {!ssf && <label>Replacement base ask<Input type="number" min="0" value={basePrice} onChange={e => { setBasePrice(e.target.value); setQuoteAt(''); }} placeholder="Required"/></label>}
          </div>
          <details className="sd-optional" open={!!secondText || !!secondRecipe}>
            <summary><strong>Compare another recipe</strong><span>{secondRecipe ? `Loaded: ${secondRecipe.name ?? secondRecipe.baseId}` : 'Optional · paste a saved recipe JSON'}</span></summary>
            <label>Optional second saved recipe JSON<textarea value={secondText} onChange={e => { setSecondText(e.target.value); setSecondError(''); }} rows={3} placeholder="Paste an exported recipe JSON file"/></label>
            <div className="sd-actions"><Button size="sm" variant="outline" onClick={loadSecond} disabled={!secondText.trim()}>Load second recipe</Button>
            {secondRecipe && <><small>Loaded: {secondRecipe.name ?? secondRecipe.baseId}</small><Button size="sm" variant="ghost" onClick={() => { setSecondRecipe(undefined); setSamples(undefined); }}>Remove</Button></>}
            </div>
          </details>
          {secondError && <p className="sd-warning" role="alert">{secondError}</p>}
          {!ssf ? <div className="sd-materials"><h5>Manual material prices</h5>{currencies.length ? currencies.map(id => <label key={id}>{id}<Input type="number" min="0" value={prices[id] ?? ''} placeholder="Price required" onChange={e => { setPrices(previous => ({ ...previous, [id]: e.target.value })); setQuoteAt(''); }}/></label>) : <small>This recipe has no recorded currency steps.</small>}</div>
            : <div className="sd-materials"><h5>Owned materials · exact counts</h5><label>Replacement bases<Input type="number" min="0" value={ownedBases} onChange={e => setOwnedBases(e.target.value)}/></label>{currencies.map(id => <label key={id}>{id}<Input type="number" min="0" value={ownedMaterials[id] ?? '0'} onChange={e => setOwnedMaterials(previous => ({ ...previous, [id]: e.target.value }))}/></label>)}</div>}
          <label>Branch after a miss<select value={missAction} onChange={e => setMissAction(e.target.value as typeof missAction)}>
            <option value="keep">Keep the item and end this run</option>
            <option value="retry">Retry on a replacement base</option>
            <option value="salvage">Salvage the miss, then retry</option>
            <option value="abandon">Abandon this run</option>
          </select></label>
          {!ssf && <Button size="sm" variant="outline" disabled={!basePrice.trim() || currencies.some(id => !String(prices[id] ?? '').trim())}
            onClick={() => setQuoteAt(new Date().toISOString())}>Mark manual prices checked now</Button>}
          <p className="sd-note">Salvage discards the miss without assuming a refund. Frozen prices · {league || 'League label required'} · {quoteUnit || 'quote unit'} · {catalog.patch} · {quoteAt || 'not captured yet'}. Enter every base and material price in this same unit. Missing prices stop paid replay before the unpriced attempt. Each retry charges another base.</p>
          {quoteStale && <p className="sd-warning">Manual prices are missing or older than 24 hours. Refresh them before starting a paid replay.</p>}
          <Button disabled={running || plan.stale || !data || !items.data || (!ssf && quoteStale) || !Number.isInteger(Number(attempts)) || Number(attempts) < 1 || Number(attempts) > 50 || !Number.isFinite(Number(budget)) || Number(budget) < 0}
            onClick={() => void run()}>{running ? 'Replaying bounded samples…' : `Replay ${SAMPLE_COUNT * (secondRecipe ? 2 : 1)} observed runs`}</Button>
          {runError && <p className="sd-warning" role="alert">{runError}</p>}
          {running && <p role="status">Replaying fixed seeds · {progress} / {SAMPLE_COUNT * (secondRecipe ? 2 : 1)} samples. No build state is changed.</p>}
          {sampledSummary && samples && <section className="sd-results" aria-label="Bounded recipe results">
            <div className="sd-metrics"><span>Runs completed<strong>{sampledSummary.completed}</strong></span><span>Sampled<strong>{samples.length}</strong></span>
              <span>Build evaluations<strong>{totalEvaluable}</strong></span><span>All build goals met<strong>{totalMet} / {allGoalSummary.evaluable}</strong></span>
              <span>Observed full-goal rate<strong>{allGoalSummary.probability === null ? 'Unknown' : percentage(allGoalSummary.probability)}</strong></span>
              <span>Budget stopped<strong>{sampledSummary.budgetStopped}</strong></span><span>Excluded<strong>{samples.length - totalEvaluable}</strong></span>
              {!ssf && <span>Incomplete costs<strong>{sampledSummary.incompleteCosts}</strong></span>}</div>
            {byRecipe.map(({ name, summary, hits, evaluable, goalSummary, median, highEnd }) => <article key={name}>
              <strong>{name}</strong>
              <p>{summary.completed} started of {summary.sampled} sampled · {summary.budgetStopped} stopped by {ssf ? 'inventory' : 'budget or missing price'} · {evaluable} full-build evaluations · {summary.sampled - evaluable} excluded</p>
              <p>Recipe modifier target reached in {summary.successful} of {summary.sampled} modeled runs ({summary.sampled ? percentage(summary.successful / summary.sampled) : 'unknown'}). All pinned build goals met in {hits} of {goalSummary.evaluable} evaluable outcomes ({goalSummary.probability === null ? 'unknown' : percentage(goalSummary.probability)} observed).</p>
              {!ssf && (summary.incompleteCosts
                ? <p className="sd-warning">Incomplete costs for {summary.incompleteCosts} runs. Add missing prices before comparing spend.</p>
                : <p>Spend in {quoteUnit} · median / P90<br/>
                  All samples {format(summary.median)} / {format(summary.highEnd)}<br/>
                  Recipe target success spend ({summary.successful}) {summary.successful ? format(summary.successMedian) + ' / ' + format(summary.successHighEnd) : '—'}<br/>
                  Full-build goal success spend ({hits}) {hits ? format(median) + ' / ' + format(highEnd) : '—'}</p>)}
            </article>)}
            {ssf && <p>SSF inventory used: {samples.reduce((sum, row) => sum + row.run.basesUsed, 0)} bases; material totals are recorded in each seed ledger.</p>}
            {replayRecord && <Button size="sm" variant="outline" onClick={() => downloadText('POE2-workshop-spending-replay.json', JSON.stringify(replayRecord, null, 2))}>Download seeds and decision ledgers</Button>}
            <details><summary>Seeded decision paths and spend ledgers</summary>{samples.map(({ recipe, run, status, reasons }) => <article key={recipe + ':' + run.seed}>
              <strong>{recipe} · seed {run.seed} · {run.success ? 'recipe target reached' : 'target not reached'} · {status} · {run.budgetStopped ? 'budget/inventory stopped' : `${run.attempts} attempts`} · {ssf ? run.basesUsed + ' bases' : 'total ' + format(run.total)}</strong>
              {run.ledger.map(row => <small key={row.attempt}>Attempt {row.attempt} · seed {row.seed} · {row.outcome} · {row.action} · {JSON.stringify(row.spent)}{!ssf && <> · cost {format(row.cost)} · running total {format(row.cumulative)}</>}</small>)}
              {reasons.map((reason, i) => <small key={i}>{status === 'unknown' ? 'Excluded · ' : ''}{reason}</small>)}
            </article>)}</details>
            <p className="sd-note">Observed Workshop samples and manual price assumptions only. Binary spawn flags and provisional rolls do not establish game odds, guaranteed outcomes or exact expected cost.</p>
          </section>}
        </>}
      </section>
      <CompareSlots canSave={false} item={crafted} />
    </>}
  </section>;
}
