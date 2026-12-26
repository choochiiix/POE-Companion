import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Check, CircleAlert, CircleDot, GitCompareArrows, RouteIcon, ShieldCheck } from '@/components/ui/icons';
import { Comparison } from '../Comparison';
import { useLab } from '../intelligence/lab';
import type { Build } from '../platform';
import {
  buildWithRewards, campaignActs, campaignRewards, changedRewardIds, choiceState, readRewards,
  rewardEffect, rewardProgress, rewardStatus, setChoiceState, setRewardState,
  type CampaignAct, type CampaignReward, type ChoiceState, type RewardState,
} from './campaign-planner';
import type { Poe2CampaignRewardState } from '../../../../../calculation-engine/poe2/model';
import { campaignRewardKey, markReward, routeProgress, visibleRewards, type CampaignRoute, type RouteFilter } from './campaign-route';
import { readCampaignRoute, subscribeCampaignRoute, updateCampaignRoute } from './campaign-route-store';
import './campaign-planner.css';

type Plan = { id: string; build: Build; rewards: Poe2CampaignRewardState };
type Pending = { sourceId: string; mode: 'replace' | 'variant'; rewards: Poe2CampaignRewardState };

const stateLabels: Record<RewardState, string> = { unknown: 'Unknown', present: 'Present', absent: 'Absent' };
const choiceLabels: Record<ChoiceState, string> = { attribute: 'Attribute selected', resistance: 'Resistance selected', absent: 'Neither acquired', unknown: 'Unknown', 'attribute-absent': 'Attribute absent · resistance unknown', 'resistance-absent': 'Resistance absent · attribute unknown' };

function ProgressBar({ progress, label }: { progress: ReturnType<typeof rewardProgress>; label: string }) {
  const resolved = progress.present + progress.absent;
  return <div className="campaign-progress-bar" role="img" aria-label={`${label}: ${resolved} of ${progress.total} resolved, ${progress.present} present, ${progress.absent} absent, ${progress.unknown} unknown`}>
    <span data-state="present" style={{ flexGrow: progress.present }}/><span data-state="absent" style={{ flexGrow: progress.absent }}/><span data-state="unknown" style={{ flexGrow: progress.unknown }}/>
  </div>;
}

function RewardRow({ row, draft, saved, update, disabled, checked, onCheck }: { row: CampaignReward; draft: Poe2CampaignRewardState; saved: Poe2CampaignRewardState; update: (next: Poe2CampaignRewardState) => void; disabled?: boolean; checked:boolean; onCheck:(checked:boolean)=>void }) {
  const status = rewardStatus(draft, row);
  const previous = row.kind === 'fixed' ? stateLabels[rewardStatus(saved, row)] : choiceLabels[choiceState(saved, row)];
  const modified = row.kind === 'fixed' ? saved[row.id] !== draft[row.id] : saved[row.attribute] !== draft[row.attribute] || saved[row.resistance] !== draft[row.resistance];
  return <article className="campaign-reward-row" data-state={status} data-route-key={campaignRewardKey(row)} data-checked={checked} tabIndex={-1}>
    <label className="campaign-route-check"><input type="checkbox" disabled={disabled} checked={checked} aria-label={`Mark ${row.title} reviewed in game`} onChange={event=>onCheck(event.target.checked)}/><small>{checked?'Checked':'Review'}</small></label>
    <div className="campaign-reward-title">
      <span className="campaign-state-icon" aria-label={stateLabels[status]}>{status === 'present' ? <Check/> : status === 'unknown' ? <CircleAlert/> : <CircleDot/>}</span>
      <div><h4>{row.title}</h4>{row.kind === 'fixed' ? <p>{rewardEffect(row.id)}</p> : <p>Choose one permanent reward</p>}{modified && <small className="campaign-staged">Staged · saved {previous.toLowerCase()}</small>}</div>
    </div>
    {row.kind === 'fixed' ? <div className="campaign-state-controls" role="group" aria-label={`${row.title} reward state`}>
      {(['unknown', 'present', 'absent'] as const).map(value => <button key={value} type="button" className="campaign-state-control" disabled={disabled} data-value={value} aria-pressed={status === value} onClick={() => update(setRewardState(draft, row, value))}>{stateLabels[value]}</button>)}
    </div> : <div className="campaign-choice">
      <SpringSelect disabled={disabled} aria-label={`${row.title} reward choice`} value={choiceState(draft, row)} onChange={event => update(setChoiceState(draft, row, event.target.value as ChoiceState))}>
        <option value="unknown">Unknown</option><option value="attribute">{rewardEffect(row.attribute)}</option><option value="resistance">{rewardEffect(row.resistance)}</option><option value="absent">Neither acquired</option><option value="attribute-absent">Attribute absent · resistance unknown</option><option value="resistance-absent">Resistance absent · attribute unknown</option>
      </SpringSelect>
      <small>{rewardEffect(row.attribute)} or {rewardEffect(row.resistance)}</small>
    </div>}
  </article>;
}

function CampaignPlannerContent() {
  const lab = useLab();
  const [plan, setPlan] = useState<Plan>(() => ({ id: lab.id, build: lab.build, rewards: readRewards(lab.build) }));
  const [pending, setPending] = useState<Pending>();
  const [status, setStatus] = useState('');
  const [variantName, setVariantName] = useState('Campaign plan');
  const [preview, setPreview] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const { route, warning: routeWarning } = useSyncExternalStore(subscribeCampaignRoute, () => readCampaignRoute(plan.id));
  const saved = useMemo(() => readRewards(plan.build), [plan.build]);
  const changed = changedRewardIds(saved, plan.rewards);
  const dirty = changed.length > 0;
  const stale = plan.id !== lab.id || plan.build !== lab.build;
  const currentName = lab.entries.find(entry => entry.id === lab.id)?.name ?? 'Active build';
  const sourceName = lab.entries.find(entry => entry.id === plan.id)?.name ?? 'Previous build';
  const plannedBuild = useMemo(() => buildWithRewards(plan.build, plan.rewards), [plan.build, plan.rewards]);
  const totals = rewardProgress(plan.rewards);
  const selectedAct = route.act ?? campaignActs.find(act => rewardProgress(plan.rewards, campaignRewards.filter(row => row.act === act.id)).unknown > 0)?.id ?? 'act1';
  const actRows = campaignRewards.filter(row => row.act === selectedAct);
  const rows = visibleRewards(route, plan.rewards, selectedAct);
  const selected = campaignActs.find(act => act.id === selectedAct)!;
  const selectedTotals = rewardProgress(plan.rewards, actRows);
  const checkedTotals = routeProgress(route);
  const checkedAct = routeProgress(route, actRows);
  const next = campaignRewards.find(row => rewardStatus(plan.rewards, row) === 'unknown');
  const nextUnchecked = campaignRewards.find(row => !route.checked.includes(campaignRewardKey(row)));
  const updateRoute = (change:(route:CampaignRoute)=>CampaignRoute) => {
    if(stale)return false;
    try{updateCampaignRoute(plan.id,change);return true;}
    catch(error){setStatus(error instanceof Error?error.message:'Could not update campaign checklist.');return false;}
  };
  const setSelectedAct = (act:CampaignAct) => updateRoute(current=>({...current,act}));
  const focusReward = (row:CampaignReward, filter:RouteFilter) => {
    if(!updateRoute(current=>({...current,act:row.act,filter})))return;
    requestAnimationFrame(()=>{const element=Array.from(panelRef.current?.querySelectorAll<HTMLElement>('[data-route-key]')??[]).find(item=>item.dataset.routeKey===campaignRewardKey(row));element?.focus({preventScroll:true});element?.scrollIntoView({block:'nearest'});});
  };
  const reset = () => { setPlan({ id: lab.id, build: lab.build, rewards: readRewards(lab.build) }); setPending(undefined); setStatus(''); };
  useEffect(() => {
    if (!stale) return;
    if (pending && (pending.mode === 'replace' ? lab.id === pending.sourceId : lab.id !== pending.sourceId) && changedRewardIds(pending.rewards, readRewards(lab.build)).length === 0) {
      setPlan({ id: lab.id, build: lab.build, rewards: readRewards(lab.build) });
      setStatus(pending.mode === 'variant' ? 'Campaign plan copied to the new variant.' : 'Campaign reward states applied to the active build.');
      setPending(undefined);
    } else if (!dirty) {
      setPlan({ id: lab.id, build: lab.build, rewards: readRewards(lab.build) });
      setPending(undefined);
    }
  }, [stale, dirty, pending, lab.id, lab.build]);
  const update = (rewards: Poe2CampaignRewardState) => { setPlan(previous => ({ ...previous, rewards })); setStatus(''); };
  const apply = (mode: Pending['mode']) => {
    if (stale || !dirty) return;
    setStatus('');
    try {
      if (mode === 'variant') {
        if (!lab.create(variantName, plannedBuild)) return;
      } else lab.replace(plannedBuild);
      setPending({ sourceId: plan.id, mode, rewards: plan.rewards });
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not apply campaign plan.'); }
  };
  return <section className="campaign-planner-content" aria-label="Campaign reward planner">
    <header className="campaign-planner-header">
      <div className="campaign-planner-heading"><RouteIcon aria-hidden="true"/><div><h3>Campaign reward route</h3><p>Manual checklist for {sourceName} · permanent rewards only.</p></div></div>
      <div className="campaign-route-overview"><div className="campaign-header-progress"><strong>{checkedTotals.checked}/{checkedTotals.total} reviewed in game</strong><progress aria-label="Campaign checklist review progress" max={checkedTotals.total} value={checkedTotals.checked}/><span>Checks are independent of saved rewards.</span></div><div className="campaign-header-progress"><strong>{totals.present}/{totals.total} acquired in plan</strong><ProgressBar label="Campaign reward progress" progress={totals}/><span>{totals.absent} absent · {totals.unknown} unknown</span></div></div>
    </header>
    {stale && dirty && <div className="campaign-stale" role="alert"><CircleAlert aria-hidden="true"/><span>The active build changed from {sourceName} to {currentName}, or its data was updated. Reload the plan before applying these rewards.</span></div>}
    <section className="campaign-route-priority" aria-label="Suggested next campaign actions">
      <div className="campaign-priority-item" data-kind="reward-state">
        <div><small>Reward state</small><strong>{next ? next.title : 'No unresolved reward states'}</strong>
          <span>{next ? campaignActs.find(act => act.id === next.act)?.title : 'Every permanent reward has a recorded state.'}</span></div>
        {next && <Button size="sm" variant="outline" type="button" disabled={stale} aria-label={`Review unresolved reward state: ${next.title}`} onClick={() => focusReward(next,'unresolved')}>Review</Button>}
      </div>
      <div className="campaign-priority-item" data-kind="game-checklist">
        <div><small>In-game checklist</small><strong>{nextUnchecked ? nextUnchecked.title : 'All rewards marked reviewed'}</strong>
          <span>{nextUnchecked ? campaignActs.find(act => act.id === nextUnchecked.act)?.title : 'Review checks are saved separately from reward states.'}</span></div>
        {nextUnchecked && <Button size="sm" variant="outline" type="button" disabled={stale} aria-label={`Review next unchecked campaign reward: ${nextUnchecked.title}`} onClick={() => focusReward(nextUnchecked,'unchecked')}>Review</Button>}
      </div>
    </section>
    <div className="campaign-route" role="group" aria-label="Select campaign act">{campaignActs.map(act => {
      const progress = rewardProgress(plan.rewards, campaignRewards.filter(row => row.act === act.id));
      const checked=routeProgress(route,campaignRewards.filter(row=>row.act===act.id));
      return <button type="button" className="campaign-act" disabled={stale} aria-pressed={selectedAct === act.id} key={act.id} onClick={() => setSelectedAct(act.id)}>
        <span className="campaign-act-symbol" data-complete={checked.checked === checked.total}>{checked.checked === checked.total ? <Check aria-hidden="true"/> : act.short}</span><strong>{act.title}</strong><small>{checked.checked}/{checked.total} reviewed</small><small>{progress.present}/{progress.total} acquired</small><ProgressBar progress={progress} label={act.title}/>
      </button>;
    })}</div>
    <div className="campaign-reward-panel" ref={panelRef}>
      <header><div><h4>{selected.title} reward checklist</h4><p>{checkedAct.checked}/{checkedAct.total} reviewed · {selectedTotals.present} acquired · {selectedTotals.unknown} unresolved</p></div></header>
      <div className="campaign-route-filters" role="group" aria-label="Reward checklist filters">{([['all','All rewards'],['unchecked','Unchecked'],['unresolved','Unresolved state']] as const).map(([id,label])=><Button key={id} size="xs" type="button" variant={route.filter===id?'default':'outline'} aria-pressed={route.filter===id} disabled={stale} onClick={()=>updateRoute(current=>({...current,filter:id}))}>{label}</Button>)}<span>Check after reviewing a reward. Only Apply changes the build.</span></div>
      {rows.length ? rows.map(row => <RewardRow key={row.title} row={row} draft={plan.rewards} saved={saved} update={update} disabled={stale} checked={route.checked.includes(campaignRewardKey(row))} onCheck={checked=>updateRoute(current=>markReward(current,row,checked))}/>) : <div className="campaign-route-empty"><p>No rewards match this filter in {selected.title}.</p>{route.filter !== 'all' && <Button size="sm" variant="outline" type="button" disabled={stale} onClick={() => updateRoute(current=>({...current,filter:'all'}))}>Show all rewards</Button>}</div>}
      {routeWarning&&<p role="status" className="campaign-route-empty campaign-route-warning">{routeWarning}</p>}
    </div>
    <div className="campaign-planner-actions">
      <div className="campaign-action-header"><div><strong>{dirty ? `${changed.length} staged reward ${changed.length === 1 ? 'record' : 'records'}` : 'No staged changes'}</strong><p>Unknown rewards stay unresolved in the calculation engine. Absent confirms the reward has no contribution.</p></div><Button size="sm" type="button" variant="outline" onClick={reset} disabled={!dirty && !stale}>{stale ? 'Reload active build' : 'Reset staged changes'}</Button></div>
      {dirty&&<div className="campaign-staged-effects"><h4>Staged reward effects</h4>{changed.map(id=><div key={id}><strong>{rewardEffect(id)}</strong><span>{stateLabels[saved[id]??'unknown']} → {stateLabels[plan.rewards[id]??'unknown']}</span></div>)}</div>}
      <Button type="button" size="sm" variant="outline" aria-expanded={preview && dirty && !stale} disabled={!dirty || stale} onClick={() => setPreview(open => !open)}><GitCompareArrows aria-hidden="true"/> {preview ? 'Hide impact preview' : 'Preview modeled impact'}</Button>
      {preview && dirty && !stale && <div className="campaign-preview"><Comparison before={plan.build} after={plannedBuild}/></div>}
      <div className="campaign-save-controls">
        <Button type="button" size="sm" disabled={!dirty || stale} onClick={() => apply('replace')}><ShieldCheck aria-hidden="true"/> Apply to {currentName}</Button>
        <label>New variant name<Input value={variantName} maxLength={200} onChange={event => setVariantName(event.target.value)}/></label>
        <Button type="button" size="sm" variant="outline" disabled={!dirty || stale || !variantName.trim()} onClick={() => apply('variant')}>Save as new variant</Button>
      </div>
      {status && <p className="campaign-status" role="status">{status}</p>}
      {lab.warning && <p className="campaign-stale" role="status">{lab.warning}</p>}
    </div>
    <p className="campaign-route-note">This route covers the pinned permanent campaign and endgame rewards. A checked reward does not establish act or quest completion.</p>
  </section>;
}

export function CampaignPlanner() {
  // Keep staged choices in memory while the disclosure is collapsed.
  const [mounted, setMounted] = useState(false);
  return <details className="campaign-planner poe2-rewards" onToggle={event => { if (event.currentTarget.open) setMounted(true); }}><summary>Campaign rewards</summary>{mounted && <CampaignPlannerContent/>}</details>;
}
