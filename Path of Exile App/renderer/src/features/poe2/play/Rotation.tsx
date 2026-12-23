import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ChevronDown, ChevronUp, Plus, RotateCcw, Trash2 } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { useCalculationData, fmt } from '../Comparison';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation';
import { useLab } from '../intelligence/lab';
import type { Build } from '../platform';
import type { Poe2CalculationData } from '../calculations-adapter';
import type { SkillDefinition, SkillsSnapshot } from '../skills-types';
import { resolveSkillGroupDefinition, skillGroupWeaponSet } from '../selected-skill-group';
import { weaponSetsFor } from '../weaponSets';
import { actionTiming, maxActions, moveAction, readRotation, rotationGroups, rotationTotals, sameRef, saveRotation, type GroupChoice, type RotationAction, type RotationPlan, type RotationRef } from './rotation-model';
import './rotation.css';

type Metrics = { seconds?: number; mana?: number; baseTime?: number; baseMana?: number; reason?: string; costReason?: string };
const referenceKey = (ref: RotationRef) => JSON.stringify(ref);
const sourceLabel = (source: string) => source === 'manual' ? 'Manual estimate' : source === 'engine' ? 'Engine verified' : source === 'wait' ? 'Wait marker' : 'Unknown';
const optional = (value: string, min: number, max: number) => value.trim() === '' ? undefined : Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max ? Number(value) : null;
const numberLabel = (value: number | undefined, unit = '') => value === undefined ? '—' : `${fmt(value)}${unit}`;

function sourceMetrics(build: Build, choice: GroupChoice, data: Poe2CalculationData, encounter: ReturnType<typeof useLab>['encounter']): Metrics {
  const group = choice.raw;
  const resolved = resolveSkillGroupDefinition(group, data.skills);
  const definition = resolved.definition as unknown as SkillDefinition | undefined;
  const sets = definition?.statSets ?? [];
  const named = typeof group.statSetId === 'string' ? sets.find(row => row.id === group.statSetId) : undefined;
  const indexed = typeof group.skillPart === 'number' ? sets[group.skillPart - 1] : undefined;
  const inconsistent = typeof group.statSetId === 'string' && !named || group.skillPart !== undefined && !indexed || named && indexed && named !== indexed;
  const part = inconsistent ? undefined : named ?? indexed ?? (sets.length === 1 ? sets[0] : undefined);
  const level = part?.levels.find(row => row.level === group.level);  const baseTime = definition?.manuallyCasted === true && typeof definition.castTimeMs === 'number' && definition.castTimeMs > 0 ? definition.castTimeMs / 1000 : undefined;
  const baseMana = typeof level?.costs?.Mana === 'number' ? level.costs.Mana : undefined;
  const reading: Metrics = { baseTime, baseMana };
  if (!choice.enabled || !weaponSetsFor(build).includes(choice.ref.set)) return { ...reading, reason: 'The referenced group or weapon set is inactive.', costReason: 'Inactive group or weapon set.' };
  if (!Number.isFinite(encounter.penalty) || encounter.penalty < -200 || encounter.penalty > 0 || !Number.isFinite(encounter.enemy) || encounter.enemy < -100 || encounter.enemy > 100) {
    return { ...reading, reason: 'Encounter inputs are invalid.', costReason: 'Encounter inputs are invalid.' };
  }
  try {
    const selected = { ...build, weaponSet: choice.ref.set, poe2Skills: (Array.isArray(build.poe2Skills) ? build.poe2Skills : []).map(row =>
      row && typeof row === 'object' && skillGroupWeaponSet(row) === choice.ref.set ? { ...row, selected: row === group } : row) };
    const evaluated = evaluateBuild(selected, data, encounter.penalty, encounter.enemy, undefined, encounter);
    const timing = evaluateBuildMetricEligibility(evaluated, 'offence.dps');
    const costs = evaluateBuildMetricEligibility(evaluated, 'skillManaCost');
    const rate = evaluated.result.offence?.rate;
    const input = evaluated.input.skill;
    if (timing.status === 'eligible' && typeof rate === 'number' && Number.isFinite(rate) && rate > 0 &&
        definition?.manuallyCasted === true && input?.mechanicProfile?.actor === 'player' && !input.cooldownSeconds && !input.attackSequence?.length && !input.attackSequenceSharesActivation) {
      reading.seconds = 1 / rate;
    } else reading.reason = timing.reasons[0] ?? 'A verified uncomplicated repeated-use interval is unavailable for this action.';
    if (costs.status === 'eligible' && evaluated.result.skillManaCost.value !== null && Number.isFinite(evaluated.result.skillManaCost.value)) reading.mana = evaluated.result.skillManaCost.value;
    else reading.costReason = costs.reasons[0] ?? 'Verified upfront Mana cost is unavailable.';
    return reading;
  } catch (error) { return { ...reading, reason: error instanceof Error ? error.message : 'Calculation unavailable.', costReason: 'Calculation unavailable.' }; }
}

function OptionalInput({ label, value, min, max, onChange }: { label: string; value?: number; min: number; max: number; onChange: (value: number | undefined) => void }) {
  return <label>{label}<Input type="number" min={min} max={max} step="any" placeholder="Unknown" value={value ?? ''} onChange={event => {
    const next = optional(event.target.value, min, max);
    if (next !== null) onChange(next);
  }}/></label>;
}

export function Rotation() {
  const lab = useLab();
  const { data, error } = useCalculationData();
  const [stored, setStored] = useState(() => ({ id: lab.id, plan: readRotation(lab.id) }));
  const [warning, setWarning] = useState('');
  const [groupChoice, setGroupChoice] = useState('');
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const plan = stored.id === lab.id ? stored.plan : readRotation(lab.id);
  const groups = useMemo(() => rotationGroups(lab.build), [lab.build]);
  const gems = (data?.skills as SkillsSnapshot | undefined)?.gems ?? [];
  const gemFor = (id: string) => gems.find(gem => gem.id === id);
  const usedKeys = JSON.stringify([...new Set(plan.actions.flatMap(action => action.kind === 'skill' ? [referenceKey(action.ref)] : []))].sort());
  const readings = useMemo(() => {
    const results = new Map<string, Metrics>();
    if (!data) return results;
    for (const key of JSON.parse(usedKeys) as string[]) {
      const choice = groups.find(row => referenceKey(row.ref) === key);
      if (choice) results.set(key, sourceMetrics(lab.build, choice, data, lab.encounter));
    }
    return results;
  }, [data, groups, usedKeys, lab.build, lab.encounter]);
  const timings = plan.actions.map(action => actionTiming(action, action.kind === 'skill' ? readings.get(referenceKey(action.ref)) : undefined));
  const totals = rotationTotals(timings, plan);
  const duration = totals.duration;
  const canPlay = duration !== undefined && duration > 0 && Number.isFinite(duration);
  const visibleElapsed = Math.max(0, Math.min(duration ?? 0, elapsed));
  let running = 0;
  const activeIndex = timings.findIndex(row => { const start = running; running += row.seconds ?? 0; return visibleElapsed >= start && visibleElapsed < running; });

  useEffect(() => {
    if (stored.id !== lab.id) {
      setStored({ id: lab.id, plan: readRotation(lab.id) }); setGroupChoice(''); setPlaying(false); setElapsed(0); setWarning('');
    }
  }, [stored.id, lab.id]);
  useEffect(() => {
    if (!playing || !canPlay || duration === undefined) return;
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now(); const delta = (now - previous) / 1000; previous = now;
      setElapsed(value => Math.min(duration, value + delta));
    }, 60);
    return () => window.clearInterval(timer);
  }, [playing, canPlay, duration]);

  useEffect(() => { if (playing && duration !== undefined && elapsed >= duration) setPlaying(false); }, [playing, duration, elapsed]);

  function update(next: RotationPlan) {
    setPlaying(false); setElapsed(0);
    setStored({ id: lab.id, plan: next });
    setWarning(saveRotation(lab.id, next));
  }
  function changeAction(index: number, action: RotationAction) { update({ ...plan, actions: plan.actions.map((row,i) => i === index ? action : row) }); }
  function add(action: RotationAction) { if (plan.actions.length < maxActions) update({ ...plan, actions: [...plan.actions, action] }); }
  const chosen = groups.find(row => referenceKey(row.ref) === groupChoice);
  function play() { if (!canPlay || duration === undefined) return; if (visibleElapsed >= duration) setElapsed(0); setPlaying(value => !value); }
  const costCount = timings.filter(row => row.mana === undefined).length;
  const unknownTimeCount = timings.filter(row => row.seconds === undefined).length;

  return <section className="rotation-workbench" aria-label="Skill rotation planner">
    <header className="rotation-header"><div><h2>Skill rotation</h2><p>Sequence skills and waits across your saved weapon sets.</p></div><label>Plan name<Input value={plan.name} maxLength={80} onChange={event => {if (event.target.value.trim()) update({ ...plan, name: event.target.value });}}/></label></header>
    <div className="rotation-overview"><article><small>Sequence duration</small><strong>{numberLabel(duration,' s')}</strong><span>{unknownTimeCount ? `${unknownTimeCount} timing gaps` : 'Planned timeline'}</span></article><article><small>Upfront Mana total</small><strong>{numberLabel(totals.cost)}</strong><span>{costCount ? `${costCount} cost gaps` : 'Known action costs'}</span></article><article><small>Actions</small><strong>{plan.actions.length}</strong><span>{groups.length} saved skill groups</span></article></div>
    <div className="rotation-add"><label>Saved skill group<Select aria-label="Add rotation skill" value={groupChoice} onChange={event => setGroupChoice(event.target.value)}><option value="">Choose from build</option>{groups.map(row => <option key={referenceKey(row.ref)} value={referenceKey(row.ref)} disabled={!row.enabled || !weaponSetsFor(lab.build).includes(row.ref.set)}>{row.name} · Set {row.ref.set}{row.enabled ? '' : ' · disabled'}</option>)}</Select></label>
      <Button disabled={!chosen || !chosen.enabled || !weaponSetsFor(lab.build).includes(chosen.ref.set) || plan.actions.length >= maxActions} onClick={() => {if (chosen) add({ id: crypto.randomUUID(), kind: 'skill', ref: { ...chosen.ref }, count: 1 });}}><Plus size={14}/> Add skill</Button>
      <Button variant="outline" disabled={plan.actions.length >= maxActions} onClick={() => add({ id: crypto.randomUUID(), kind: 'wait', seconds: 1 })}><Plus size={14}/> Add wait</Button>
      {!groups.length && <p>No saved skill groups. Add a skill in Skills to begin a rotation.</p>}
    </div>
    <div className="rotation-timeline"><div className="rotation-timeline-top"><h3>Sequence preview</h3><span>{numberLabel(visibleElapsed,' s')} / {numberLabel(duration,' s')}</span></div>
      <div className="rotation-strip" aria-label="Planned sequence timeline">{plan.actions.length ? plan.actions.map((action,index) => {
        const skill = action.kind === 'skill' ? gemFor(action.ref.skillId) : undefined;
        const row = timings[index];
        return <div className="rotation-strip-step" key={action.id} data-state={row.intervalSource} data-active={activeIndex === index && canPlay} style={canPlay ? { flexGrow: Math.max(row.seconds ?? 0,.1) } : undefined}>
          {skill && <Artwork name={skill.name} src={skill.icon} kind="skill"/>}<span>{action.kind === 'wait' ? 'Wait' : skill?.name ?? 'Skill'}</span><small>{numberLabel(row.seconds,' s')}</small></div>;
      }) : <p>Add a skill or wait to create your sequence.</p>}</div>
      <div className="rotation-playback"><Button disabled={!canPlay} onClick={play}>{playing ? 'Pause preview' : 'Play preview'}</Button><Button variant="ghost" aria-label="Reset rotation preview" disabled={!plan.actions.length} onClick={() => {setPlaying(false);setElapsed(0);}}><RotateCcw size={15}/></Button>
        <input type="range" aria-label="Rotation time scrubber" min={0} max={duration ?? 1} step={.05} disabled={!canPlay} value={visibleElapsed} onChange={event => {setPlaying(false);setElapsed(Number(event.target.value));}}/></div>
      {unknownTimeCount > 0 && <p className="rotation-note">Enter manual intervals for all timing gaps to run the sequence preview.</p>}
    </div>
    <div className="rotation-editor"><h3>Actions</h3>{plan.actions.map((action,index) => {
      const choice = action.kind === 'skill' ? groups.find(row => sameRef(row.ref, action.ref)) : undefined;
      const skill = action.kind === 'skill' ? gemFor(action.ref.skillId) : undefined;
      const engine = action.kind === 'skill' ? readings.get(referenceKey(action.ref)) : undefined;
      const timing = timings[index];
      return <article className="rotation-action" key={action.id} data-active={activeIndex === index && canPlay}>
        <div className="rotation-action-heading"><span className="rotation-index">{index + 1}</span>{skill && <Artwork name={skill.name} src={skill.icon} kind="skill"/>}<div><strong>{action.kind === 'wait' ? 'Wait' : choice?.name ?? skill?.name ?? action.ref.skillId}</strong>{action.kind === 'skill' && <small>Set {action.ref.set}{!choice ? ' · missing saved group' : !choice.enabled ? ' · disabled' : ''}</small>}</div>
          <div className="rotation-action-nav"><Button size="icon-sm" variant="ghost" disabled={index === 0} aria-label={`Move action ${index + 1} up`} onClick={() => update({...plan,actions:moveAction(plan.actions,index,-1)})}><ChevronUp size={15}/></Button><Button size="icon-sm" variant="ghost" disabled={index === plan.actions.length - 1} aria-label={`Move action ${index + 1} down`} onClick={() => update({...plan,actions:moveAction(plan.actions,index,1)})}><ChevronDown size={15}/></Button><Button size="icon-sm" variant="ghost" aria-label={`Remove action ${index + 1}`} onClick={() => update({...plan,actions:plan.actions.filter(row=>row.id!==action.id)})}><Trash2 size={14}/></Button></div></div>
        {action.kind === 'wait' ? <div className="rotation-fields"><label>Wait (seconds)<Input type="number" min={.1} max={600} step={.1} value={action.seconds} onChange={event => {const value=event.target.valueAsNumber;if(Number.isFinite(value)&&value>=.1&&value<=600)changeAction(index,{...action,seconds:value});}}/></label><div className="rotation-action-value"><small>Duration</small><strong>{numberLabel(timing.seconds,' s')}</strong><span>Wait marker</span></div></div> : <>
          <div className="rotation-fields"><label>Uses<Input type="number" min={1} max={50} step={1} value={action.count} onChange={event => {const value=event.target.valueAsNumber;if(Number.isInteger(value)&&value>=1&&value<=50)changeAction(index,{...action,count:value});}}/></label>
            <OptionalInput label="Manual interval / use (s)" min={.05} max={600} value={action.manualSeconds} onChange={value => changeAction(index,{...action,manualSeconds:value})}/>
            <OptionalInput label="Manual Mana / use" min={0} max={1e6} value={action.manualMana} onChange={value => changeAction(index,{...action,manualMana:value})}/>
            <div className="rotation-action-value"><small>Duration</small><strong>{numberLabel(timing.seconds,' s')}</strong><span data-source={timing.intervalSource}>{sourceLabel(timing.intervalSource)}</span></div>
            <div className="rotation-action-value"><small>Mana</small><strong>{numberLabel(timing.mana)}</strong><span data-source={timing.costSource}>{sourceLabel(timing.costSource)}</span></div></div>
          <details className="rotation-evidence"><summary>Source and timing evidence</summary><p>Source base cast time: {numberLabel(engine?.baseTime,' s')} · source base Mana: {numberLabel(engine?.baseMana)}. Base values do not establish a repeated-use duration or final cost.</p>
            {engine?.seconds !== undefined ? <p>Engine verified repeated-use interval: {fmt(engine.seconds)} s for this exact modeled action.</p> : <p>{engine?.reason ?? (choice ? error || 'Calculation data loading or unavailable.' : 'Saved group unavailable.')}</p>}
            {engine?.mana !== undefined ? <p>Engine verified upfront Mana per use: {fmt(engine.mana)}.</p> : <p>{engine?.costReason ?? 'Verified upfront Mana cost unavailable.'}</p>}</details>
        </>}
      </article>;
    })}{!plan.actions.length && <p>No planned sequence yet.</p>}</div>
    <section className="rotation-budget"><header><h3>User resource assumptions</h3><small>Optional fixed values for this plan</small></header><div className="rotation-fields"><OptionalInput label="Starting Mana" min={0} max={1e9} value={plan.startingMana} onChange={value => update({...plan,startingMana:value})}/><OptionalInput label="Mana regenerated / s" min={0} max={1e6} value={plan.manaPerSecond} onChange={value => update({...plan,manaPerSecond:value})}/><div className="rotation-action-value"><small>Estimated ending budget</small><strong>{numberLabel(totals.remaining)}</strong><span>Manual arithmetic</span></div></div><p>Ending budget uses the entered starting Mana and fixed regeneration over the planned duration, minus known upfront costs. Cooldown overlap, resource caps and other recovery are unspecified.</p></section>
    <p className="rotation-note" role="status">{warning || 'This playback is a local planning preview. Interleaving, weapon swaps and recovery timing are user-authored waits or intervals.'}</p>
  </section>;
}
