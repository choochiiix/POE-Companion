import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { InteractionChecks } from '../discovery/InteractionChecks';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { fetchJson } from '@/adapters/api';
import type { SkillGem, SkillsSnapshot } from '../skills-types';
import { useLab } from './lab';
import { MilestoneTransition } from './MilestoneTransition';
import { ProgressionGuideExport } from './ProgressionGuideExport';
import { ProgressionJourney } from './ProgressionJourney';
import { getTargetId, subscribeTarget } from '../target/model';
import { gemRequirement, nextProgressionTask, progressionPlan, type ProgressionMilestone } from './progression';
import './progression.css';

type Stage = ReturnType<typeof progressionPlan>[number];

function StageDetails({ stage, previous, gems, onGemOpen, onStatus, onMove }: { stage: Stage; previous?: ProgressionMilestone; gems: Map<string, SkillGem>; onGemOpen: () => void; onStatus: (status: string) => void; onMove: () => void }) {
  const lab = useLab();
  const { milestone, capture, tasks, requirements, transition } = stage;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(milestone.name);
  const [level, setLevel] = useState(String(milestone.level));
  const [notes, setNotes] = useState(milestone.notes);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const index = lab.milestones.indexOf(milestone);
  const duplicateId = lab.milestones.filter(item => item.id === milestone.id).length !== 1;
  const itemIssues = requirements.filter(item => item.aboveTarget);
  const gemIssues = (capture.gems ?? []).filter(row => (gemRequirement(row, gems) ?? 0) > milestone.level);
  const updateTask = (taskId: string, checked: boolean) => {
    if (duplicateId) { onStatus('This archive has duplicate milestone IDs. Checklist edits are unavailable for this stage.'); return; }
    const retained = milestone.done.filter(id => id !== taskId && (!id.startsWith('progression:') || tasks.some(task => task.id === id)));
    if (checked && retained.length >= 100) { onStatus('The saved checklist has reached its 100 entry limit. Clear an existing item first.'); return; }
    lab.updateMilestone(milestone.id, { done: checked ? [...retained, taskId] : retained });
  };
  return <article className="progression-stage" aria-label={`${milestone.name} details`}>
    <header className="progression-stage-header">
      <div><span className="progression-kicker">Level {milestone.level} · milestone {index + 1}</span><h4>{milestone.name}</h4><span className="progression-muted">{String(milestone.build.className ?? 'Unknown class')}{milestone.build.ascendancy ? ` · ${String(milestone.build.ascendancy)}` : ''} · Captured level {capture.level ?? 'unknown'}</span></div>
      <div className="progression-controls">
        <Button type="button" size="sm" variant="outline" disabled={duplicateId} onClick={() => setEditing(open => !open)}>{editing ? 'Cancel editing' : 'Edit target'}</Button>
        {([-1, 1] as const).map(direction => <Button key={direction} type="button" size="sm" variant="outline" aria-label={`Move ${milestone.name} ${direction === -1 ? 'earlier' : 'later'}`} disabled={direction === -1 ? index === 0 : index === lab.milestones.length - 1} onClick={() => { const result = lab.moveMilestone(milestone.id, direction); if (result) { onStatus(`${milestone.name} moved to position ${index + direction + 1} of ${lab.milestones.length}${result === 'session' ? ' for this session' : ''}.`); onMove(); } }}>{direction === -1 ? 'Move earlier' : 'Move later'}</Button>)}
        <Button type="button" size="sm" variant="outline" onClick={() => { try { lab.create(`${lab.entries.find(entry => entry.id === lab.id)?.name} · ${milestone.name}`.slice(0, 200), milestone.build); } catch (error) { onStatus(error instanceof Error ? error.message : 'Could not create test variant.'); } }}>Test milestone in new variant</Button>
      </div>
    </header>
    {editing && <form className="progression-form" onSubmit={event => { event.preventDefault(); try { if (!Number.isInteger(Number(level)) || Number(level) < 1 || Number(level) > 100) throw new TypeError('Target level must be 1–100.'); lab.updateMilestone(milestone.id, { name, level: Number(level), notes, done: milestone.done.filter(id => id !== 'Reviewed' && (notes === milestone.notes || !id.startsWith('progression:notes:'))) }); setEditing(false); } catch (error) { onStatus(error instanceof Error ? error.message : 'Could not save target.'); } }}>
      <label>Milestone name<Input required value={name} maxLength={200} onChange={event => setName(event.target.value)}/></label>
      <label>Target level<Input required type="number" min={1} max={100} value={level} onChange={event => setLevel(event.target.value)}/></label>
      <label>Notes / goals<Input value={notes} maxLength={4000} onChange={event => setNotes(event.target.value)}/></label>
      <Button size="sm" type="submit">Save target</Button>
    </form>}
    {milestone.notes && <p className="progression-note">{milestone.notes}</p>}
    <div className="progression-stage-stats">
      <div><strong>{capture.gear.length}</strong><span>Equipment slots</span></div>
      <div><strong>{capture.passiveCount ?? '—'}</strong><span>Passive allocations</span></div>
      <div><strong>{capture.gems?.length ?? '—'}</strong><span>Gem groups</span></div>
    </div>
    {(capture.level !== milestone.level || itemIssues.length > 0 || gemIssues.length > 0 || (transition?.levelPlan.targetDelta ?? 0) < 0) && <div className="progression-alert" role="status">
      {capture.level !== milestone.level && <p>{capture.level === null ? 'Captured level is unknown.' : `Captured level ${capture.level} differs from target ${milestone.level}.`}</p>}
      {(transition?.levelPlan.targetDelta ?? 0) < 0 && <p>Target level decreases from the previous stage. Review saved order.</p>}
      {itemIssues.length > 0 && <p>{itemIssues.length} captured equipment {itemIssues.length === 1 ? 'slot requires' : 'slots require'} a higher level than the target.</p>}
      {gemIssues.length > 0 && <p>{gemIssues.length} gem {gemIssues.length === 1 ? 'group has' : 'groups have'} a sourced level requirement above the target.</p>}
    </div>}
    <div className="progression-content">
      <section className="progression-checklist"><h5>Stage checklist <span>{stage.completed}/{tasks.length}</span></h5>
        <p className="progression-muted">Mark steps as you complete them in game.</p>
        {tasks.map(task => <label className="progression-check" key={task.id}>
          <input type="checkbox" disabled={duplicateId} checked={milestone.done.includes(task.id)} onChange={event => updateTask(task.id, event.target.checked)}/>
          <span><strong>{task.title}</strong><small>{task.detail}</small></span>
        </label>)}
      </section>
      <InteractionChecks build={milestone.build} buildId={lab.id}/>
      <section className="progression-loadout"><h5>Captured requirements</h5>
        <p className="progression-muted">Recorded item requirements and exact local gem level records. Attributes and legality require manual verification.</p>
        <details><summary>Gear · {requirements.length} slots</summary>
          {!requirements.length && <p className="progression-muted">No captured equipment.</p>}
          {requirements.map(item => <div className="progression-loadout-row" key={item.label}><span><small>{item.label}</small><strong>{item.name}</strong></span><span className={item.aboveTarget ? 'progression-warning' : ''}>{item.values.map(row => `${row.key === 'level' ? 'Lv' : row.key.slice(0, 3).toUpperCase()} ${row.value}`).join(' · ') || 'Requirements unavailable'}</span></div>)}
        </details>
        <details onToggle={event => { if (event.currentTarget.open) onGemOpen(); }}><summary>Gems · {capture.gems?.length ?? 'unknown'} groups</summary>
          {!capture.gems?.length && <p className="progression-muted">No captured gem groups.</p>}
          {capture.gems?.map((row, i) => {
            const required = gemRequirement(row, gems);
            const supportNames = Array.isArray(row.supports) ? row.supports.map(id => gems.get(String(id))?.name ?? String(id)) : [];
            return <div className="progression-loadout-row" key={i}><span><small>Set {String(row.weaponSet ?? 1)} · Gem level {String(row.level ?? 'unknown')}{row.enabled === false ? ' · Disabled' : ''}</small><strong>{gems.get(String(row.skillId))?.name ?? String(row.name ?? row.skillId ?? 'Unknown gem')}</strong>{supportNames.length > 0 && <small>{supportNames.join(' · ')}</small>}</span><span className={required !== null && required > milestone.level ? 'progression-warning' : ''}>{required === null ? 'Level requirement unavailable' : `Requires level ${required}`}</span></div>;
          })}
        </details>
        <details><summary>Passive allocations · {capture.passiveCount ?? 'unknown'}</summary><p className="progression-muted">{capture.passiveCount === null ? 'Captured tree unavailable.' : `${capture.passiveCount} recorded nodes. Node identities and changes are available in the transition below when comparable.`}</p></details>
      </section>
    </div>
    {previous && <details className="progression-diff" onToggle={event => setComparisonOpen(event.currentTarget.open)}><summary>Compare previous milestone</summary>{comparisonOpen && <MilestoneTransition before={previous} after={milestone}/>}</details>}
  </article>;
}

function RoadmapContent() {
  const lab = useLab();
  const [selectedId, setSelectedId] = useState('');
  const [playing, setPlaying] = useState(false);
  const timelineRef = useRef<HTMLOListElement>(null);
  const targetId = useSyncExternalStore(subscribeTarget, () => getTargetId(lab.id));
  const [adding, setAdding] = useState(false);
  const [milestoneName, setMilestoneName] = useState('');
  const [sourceId, setSourceId] = useState(lab.id);
  const [milestoneLevel, setMilestoneLevel] = useState(String(lab.build.level ?? 1));
  const [milestoneNotes, setMilestoneNotes] = useState('');
  const [status, setStatus] = useState('');
  const [wantGemData, setWantGemData] = useState(false);
  const [gems, setGems] = useState<Map<string, SkillGem>>(() => new Map());
  useEffect(() => { if (!wantGemData) return; let canceled = false; fetchJson<SkillsSnapshot>('/poe2/skills/data.json').then(data => { if (!canceled && Array.isArray(data.gems)) setGems(new Map(data.gems.map(gem => [gem.id, gem]))); }).catch(() => { /* requirement rows remain unavailable */ }); return () => { canceled = true; }; }, [wantGemData]);
  const plan = useMemo(() => progressionPlan(lab.milestones), [lab.milestones]);
  const next = nextProgressionTask(plan);
  const stageKey = (stage: Stage) => plan.filter(row => row.milestone.id === stage.milestone.id).length === 1 ? stage.milestone.id : `${stage.milestone.id}:${plan.indexOf(stage)}`;
  const active = plan.find(stage => stageKey(stage) === selectedId) ?? plan.find(stage => stage.milestone === next?.milestone) ?? plan.at(-1);
  const selectIndex = useCallback((index: number, playback = false) => { if (!playback) setPlaying(false); if (plan[index]) setSelectedId(stageKey(plan[index])); }, [plan]);
  const totalTasks = plan.reduce((sum, stage) => sum + stage.tasks.length, 0);
  const completed = plan.reduce((sum, stage) => sum + stage.completed, 0);
  const completedStages = plan.filter(stage => stage.completed === stage.tasks.length).length;
  const sources = [...lab.entries, ...lab.checkpointEntries];
  const source = sources.find(entry => entry.id === sourceId);
  const chosenTarget = sources.find(entry => entry.id === targetId && entry.id !== lab.id);
  return <div className="progression-roadmap">
    <div className="progression-overview">
      <div>
        <h3>Level roadmap</h3>
        {!plan.length && <p>Save your first milestone. Later snapshots show what changed.</p>}
      </div>
      {plan.length > 0 && <div className="progression-overview-progress"><strong>{completedStages} / {plan.length} stages complete</strong><progress aria-label="Roadmap checklist completion" max={Math.max(1, totalTasks)} value={completed}/><small>{completed} of {totalTasks} checklist steps</small></div>}
    </div>
    {plan.length > 0 && <ProgressionGuideExport plan={plan} selectedIndex={active ? plan.indexOf(active) : -1}/>}
    {plan.length > 0 && <div className="progression-next">
      {next ? <><div><span className="progression-kicker">Next action · Level {next.milestone.level}</span><strong>{next.task.title}</strong><span>{next.milestone.name}</span></div><Button size="sm" type="button" onClick={() => { const stage = plan.find(row => row.milestone === next.milestone); if (stage) selectIndex(plan.indexOf(stage)); }}>Open next stage</Button></> : <strong>All roadmap steps are checked off.</strong>}
    </div>}
    {plan.length > 0 && <div className="progression-add">
      <Button size="sm" variant="outline" type="button" disabled={plan.length >= 30}
        aria-expanded={adding} onClick={() => { setPlaying(false); setAdding(!adding); }}>
        {adding ? 'Close form' : 'Add milestone'}
      </Button>
      <small>{plan.length} / 30 saved</small>
    </div>}
    {(adding || !plan.length) && <>
      {chosenTarget && <div className="progression-target-capture"><div><span className="progression-kicker">Chosen target</span><strong>{chosenTarget.name} · Captured level {String(chosenTarget.build.level ?? 'unknown')}</strong><p className="progression-muted">Use its saved build as the source for your next milestone.</p></div><Button type="button" size="sm" variant="outline" onClick={() => { setPlaying(false); setSourceId(chosenTarget.id); setMilestoneLevel(String(chosenTarget.build.level ?? 1)); if (!milestoneName.trim()) setMilestoneName(`${chosenTarget.name} milestone`.slice(0, 200)); setStatus('Target selected as the snapshot source. Add the milestone to save it.'); }}>Use target for next milestone</Button></div>}
      <form className="progression-form" onFocusCapture={() => setPlaying(false)} onSubmit={event => { event.preventDefault(); try { if (!source) throw new TypeError('Select an available snapshot source.'); const newId = lab.addMilestone(milestoneName, Number(milestoneLevel), milestoneNotes, source.build); if (newId) { setPlaying(false); setSelectedId(newId); setAdding(false); setMilestoneName(''); setMilestoneNotes(''); setStatus('Milestone snapshot captured.'); } } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not add milestone.'); } }}>
        <label>Snapshot source<SpringSelect aria-label="Milestone snapshot source" value={source?.id ?? ''} onChange={event => { setPlaying(false); setSourceId(event.target.value); const entry = sources.find(item => item.id === event.target.value); setMilestoneLevel(String(entry?.build.level ?? 1)); }}>{!source && <option value="" disabled>Source unavailable</option>}{sources.map(entry => <option value={entry.id} key={entry.id}>{entry.name}{entry.id === lab.id ? ' · active' : entry.id === chosenTarget?.id ? ' · chosen target' : ''}</option>)}</SpringSelect></label>
        <label>Milestone name<Input required value={milestoneName} maxLength={200} onChange={event => setMilestoneName(event.target.value)} placeholder="e.g. First ascendancy"/></label>
        <label>Target level<Input required type="number" min={1} max={100} value={milestoneLevel} onChange={event => setMilestoneLevel(event.target.value)}/></label>
        <label>Notes / goals<Input value={milestoneNotes} maxLength={4000} onChange={event => setMilestoneNotes(event.target.value)} placeholder="Optional"/></label>
        <Button size="sm" type="submit" disabled={plan.length >= 30 || !source}>Add milestone snapshot</Button>
      </form>
    </>}
    <p role="status" aria-live="polite" className="progression-status">{status}</p>
    {plan.length > 0 && <>
      <ProgressionJourney plan={plan} activeIndex={active ? plan.indexOf(active) : -1} stageKey={stageKey} playing={playing} setPlaying={setPlaying} selectIndex={selectIndex} timelineRef={timelineRef}/>
      {active && <div className="progression-stage-container" onPointerDownCapture={() => setPlaying(false)} onFocusCapture={() => setPlaying(false)}><StageDetails key={stageKey(active)} stage={active} previous={lab.milestones[lab.milestones.indexOf(active.milestone) - 1]} gems={gems} onGemOpen={() => setWantGemData(true)} onStatus={setStatus} onMove={() => { setPlaying(false); setSelectedId(stageKey(active)); requestAnimationFrame(() => timelineRef.current?.querySelector<HTMLElement>('.progression-station[aria-pressed="true"]')?.parentElement?.focus()); }}/></div>}
    </>}
    <p className="progression-muted">Targets and checklist changes leave the source build unchanged.</p>
    <details className="progression-notes">
      <summary>Variant notes{lab.notes.trim() && <span>{lab.notes.trim().split('\n')[0]}</span>}</summary>
      <label className="progression-variant-notes">
        <textarea aria-label="Variant notes" maxLength={4000} value={lab.notes}
          onChange={event => lab.setNotes(event.target.value)} rows={3}/>
      </label>
    </details>
  </div>;
}

export function ProgressionRoadmap({ expanded = false }: { expanded?: boolean } = {}) {
  const [open, setOpen] = useState(false);
  const lab = useLab();
  if (expanded && lab.id !== 'working') return <RoadmapContent key={lab.id}/>;
  if (lab.id === 'working') return <section className="progression-empty"><strong>Level roadmap</strong><p>Create or select a variant above to save your progression milestones.</p></section>;
  return <details className="progression-disclosure" onToggle={event => setOpen(event.currentTarget.open)}><summary>Notes and progression milestones</summary>{open && <RoadmapContent key={lab.id}/>}</details>;
}
