import { useEffect, useMemo, useState } from 'react';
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

function RewardRow({ row, draft, saved, update, disabled }: { row: CampaignReward; draft: Poe2CampaignRewardState; saved: Poe2CampaignRewardState; update: (next: Poe2CampaignRewardState) => void; disabled?: boolean }) {
  const status = rewardStatus(draft, row);
  const previous = row.kind === 'fixed' ? stateLabels[rewardStatus(saved, row)] : choiceLabels[choiceState(saved, row)];
  const modified = row.kind === 'fixed' ? saved[row.id] !== draft[row.id] : saved[row.attribute] !== draft[row.attribute] || saved[row.resistance] !== draft[row.resistance];
  return <article className="campaign-reward-row" data-state={status}>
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
  const [selectedAct, setSelectedAct] = useState<CampaignAct>(() => campaignActs.find(act => rewardProgress(plan.rewards, campaignRewards.filter(row => row.act === act.id)).unknown > 0)?.id ?? 'act1');
  const saved = useMemo(() => readRewards(plan.build), [plan.build]);
  const changed = changedRewardIds(saved, plan.rewards);
  const dirty = changed.length > 0;
  const stale = plan.id !== lab.id || plan.build !== lab.build;
  const currentName = lab.entries.find(entry => entry.id === lab.id)?.name ?? 'Active build';
  const sourceName = lab.entries.find(entry => entry.id === plan.id)?.name ?? 'Previous build';
  const plannedBuild = useMemo(() => buildWithRewards(plan.build, plan.rewards), [plan.build, plan.rewards]);
  const totals = rewardProgress(plan.rewards);
  const rows = campaignRewards.filter(row => row.act === selectedAct);
  const selected = campaignActs.find(act => act.id === selectedAct)!;
  const selectedTotals = rewardProgress(plan.rewards, rows);
  const next = campaignRewards.find(row => rewardStatus(plan.rewards, row) === 'unknown');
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
      <div className="campaign-planner-heading"><RouteIcon aria-hidden="true"/><div><h3>Campaign route</h3><p>Track the modeled permanent rewards for {sourceName}. Stage changes before applying.</p></div></div>
      <div className="campaign-header-progress"><strong>{totals.present} / {totals.total} acquired</strong><ProgressBar label="Campaign progress" progress={totals}/><span>{totals.absent} absent · {totals.unknown} unknown</span></div>
    </header>
    <div className="campaign-route" role="group" aria-label="Select campaign act">{campaignActs.map(act => {
      const progress = rewardProgress(plan.rewards, campaignRewards.filter(row => row.act === act.id));
      return <button type="button" className="campaign-act" aria-pressed={selectedAct === act.id} key={act.id} onClick={() => setSelectedAct(act.id)}>
        <span className="campaign-act-symbol" data-complete={progress.present === progress.total}>{progress.present === progress.total ? <Check aria-hidden="true"/> : act.short}</span><strong>{act.title}</strong><small>{progress.present}/{progress.total} acquired</small><ProgressBar progress={progress} label={act.title}/>
      </button>;
    })}</div>
    <div className="campaign-reward-panel">
      <header><div><h4>{selected.title} rewards</h4><p>{selectedTotals.present} collected · {selectedTotals.unknown} unresolved</p></div>{next && <Button variant="outline" size="sm" type="button" onClick={() => setSelectedAct(next.act)}>Next unresolved · {next.title}</Button>}</header>
      {rows.map(row => <RewardRow key={row.title} row={row} draft={plan.rewards} saved={saved} update={update} disabled={stale}/>)}
    </div>
    <div className="campaign-planner-actions">
      {stale && dirty && <div className="campaign-stale" role="alert"><CircleAlert aria-hidden="true"/><span>The active build changed from {sourceName} to {currentName}, or its data was updated. Reload the plan before applying these rewards.</span></div>}
      <div className="campaign-action-header"><div><strong>{dirty ? `${changed.length} staged reward ${changed.length === 1 ? 'record' : 'records'}` : 'No staged changes'}</strong><p>Unknown rewards stay unresolved in the calculation engine. Absent confirms the reward has no contribution.</p></div><Button size="sm" type="button" variant="outline" onClick={reset} disabled={!dirty && !stale}>{stale ? 'Reload active build' : 'Reset staged changes'}</Button></div>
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
  </section>;
}

export function CampaignPlanner() {
  // Keep staged choices in memory while the disclosure is collapsed.
  const [mounted, setMounted] = useState(false);
  return <details className="campaign-planner poe2-rewards" onToggle={event => { if (event.currentTarget.open) setMounted(true); }}><summary>Campaign rewards</summary>{mounted && <CampaignPlannerContent/>}</details>;
}
