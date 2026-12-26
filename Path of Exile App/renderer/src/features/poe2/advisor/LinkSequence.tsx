import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { ArrowRight, Check, ChevronDown, Layers3, RotateCcw } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import type { Poe2CalculationData } from '../calculations-adapter';
import type { Build } from '../platform';
import type { SkillRecord } from '../theory-data';
import type { AdvisorConceptContext, Encounter, Profile } from './types';
import type { Preference, Suggestion } from './recommend';
import { finalSequenceCheck, inspectSequenceChoice, replaySequence, sequenceBaseline, sequenceSuggestions, type SequencePick } from './sequence-model';
import './sequence.css';

const goals = [ ['balanced','Mix'], ['damage','Damage'], ['clear','Clear'], ['speed','Speed'], ['resource','Resources'], ['control','Control'], ['defence','Defence'] ] as const;
const modes = [['fit','Fits'], ['conditional','Conditional'], ['conflict','Conflicts']] as const;
const basePreference: Preference = { goal: 'balanced', tier: 5, includeSpecial: true };

function AdviceEvidence({ idea, checked }: { idea: Suggestion; checked?: ReturnType<typeof inspectSequenceChoice> }) {
  return <div className="sequence-choice-evidence">
    <p>{idea.focus.why}</p>
    {idea.benefits.filter(fact => fact.line !== idea.focus.line).map(fact => <p key={fact.goal + fact.line}>{fact.line} · {fact.why}</p>)}
    {[...new Set([...idea.conditions, ...checked?.unknown ?? []])].map(line => <p className="sequence-warning" key={line}>{line}</p>)}
    {[...new Set([...idea.tradeoffs, ...checked?.costs ?? []])].map(line => <p key={line}>{line}</p>)}
    {[...new Set([...idea.blocked, ...checked?.blocked ?? []])].map(line => <p className="sequence-conflict" key={line}>{line}</p>)}
    <details><summary>Exact source effects</summary><ul>{[...new Set([...idea.lines, ...idea.link.reasons])].map(line => <li key={line}>{line}</li>)}</ul></details>
  </div>;
}

export function LinkSequence({ profile, data, supports, types, encounter, concept, onStage }: {
  profile: Profile; data: Poe2CalculationData; supports: SkillRecord[]; types: string[]; encounter: Encounter;
  concept?:AdvisorConceptContext;
  onStage: (changes: Build, label: string) => void;
}) {
  const baseline = useMemo(() => sequenceBaseline(profile,concept,encounter),[profile,concept,encounter]);
  const [session, setSession] = useState<{ baseline: string; picks: SequencePick[] }>({ baseline, picks: [] });
  const [size, setSize] = useState(2);
  const [preference, setPreference] = useState<Preference>(basePreference);
  const [replace, setReplace] = useState('');
  const [mode, setMode] = useState<Suggestion['state']>('fit');
  const [inspected, setInspected] = useState('');
  const [limit, setLimit] = useState(6);
  const [feedback, setFeedback] = useState('');
  const stale = session.picks.length > 0 && session.baseline !== baseline;
  const picks = stale ? [] : session.picks;
  const sequence = useMemo(() => replaySequence(profile,picks,data,supports,types,encounter,concept),
    [profile,picks,data,supports,types,encounter,concept]);
  const current = sequence.profile;
  const protectedIds = new Set(picks.map(pick => pick.supportId));
  const linked = current.group.supports ?? [];
  const replaceId = linked.includes(replace) && !protectedIds.has(replace) ? replace : '';
  const atCapacity = linked.length >= 5;
  const complete = !stale && sequence.steps.length === size;
  const failed = sequence.blocked.length > 0 || sequence.unknown.length > 0;
  const usedSockets=sequence.steps.filter(step=>!step.pick.replaceId).length;
  const currentConcept=concept?.constraints?.sockets===undefined?concept:{...concept,
    constraints:{...concept.constraints,sockets:Math.max(0,concept.constraints.sockets-usedSockets)}};
  const full = !replaceId && (atCapacity || currentConcept?.constraints?.sockets === 0);
  const canReplace = linked.some(id => !protectedIds.has(id));
  const ideas = useMemo(() => stale || complete || failed || full ? [] : sequenceSuggestions(current,supports,types,encounter,preference,
    replaceId||undefined,currentConcept),
    [current,supports,types,encounter,preference,replaceId,stale,complete,failed,full,currentConcept]);
  const selectedIdea = ideas.find(idea => idea.support.id === inspected);
  const checked = useMemo(() => selectedIdea ? inspectSequenceChoice(current, selectedIdea, data, encounter) : undefined, [current, selectedIdea, data, encounter]);
  const final = useMemo(() => complete ? finalSequenceCheck(profile, sequence, size, data, encounter) : undefined, [profile, sequence, size, data, encounter, complete]);
  const visible = ideas.filter(idea => idea.state === mode);
  const nameOf = (id: string) => supports.find(gem => gem.id === id)?.name ?? id;

  function reset() { setSession({ baseline, picks: [] }); setReplace(''); setPreference(basePreference); setMode('fit'); setInspected(''); setLimit(6); setFeedback(''); }
  function choose(idea: Suggestion) {
    const result = inspectSequenceChoice(current, idea, data, encounter);
    if (!result.proposal) { setFeedback([...result.blocked, ...result.unknown].join(' ') || 'This link lacks a verified proposal.'); return; }
    setSession({ baseline, picks: [...picks, { supportId: idea.support.id, preference: { ...preference }, ...(replaceId ? { replaceId } : {}) }] });
    setReplace(''); setInspected(''); setMode('fit'); setLimit(6); setFeedback('');
  }
  function back() { setSession({ baseline, picks: picks.slice(0,-1) }); setReplace(''); setInspected(''); setMode('fit'); setLimit(6); setFeedback(''); }

  return <section className="link-sequence" aria-label="Support package builder">
    <header className="sequence-heading"><div><h3><Layers3 size={17}/> Link package</h3><p>Choose each support for {profile.skill.name}. Review the complete package before staging.</p></div><Button size="sm" variant="ghost" onClick={reset}><RotateCcw size={14}/> Reset</Button></header>
    <div className="sequence-size"><span>Package size</span>{[2,3].map(value => <button key={value} type="button" disabled={picks.length > 0} aria-pressed={size === value} onClick={() => setSize(value)}>{value} choices</button>)}<span>{linked.length} / 5 linked after {sequence.steps.length} checked {sequence.steps.length === 1 ? 'choice' : 'choices'}</span></div>
    <div className="sequence-steps" aria-label="Package steps">{Array.from({length:size},(_,index) => {
      const step = sequence.steps[index];
      return <div key={index} data-current={index === sequence.steps.length && !complete} data-complete={!!step}><span className="sequence-step-number">{step ? <Check size={14}/> : index + 1}</span>
        {step ? <><Artwork name={step.idea.support.name} src={step.idea.support.icon} kind="support"/><span><strong>{step.idea.support.name}</strong><small>{step.pick.replaceId ? `Replaces ${nameOf(step.pick.replaceId)}` : step.idea.focus.goal}</small></span></> : <span>Choose support</span>}</div>;
    })}</div>
    {stale && <p className="sequence-warning" role="alert">The trial build changed. Reset the package to evaluate it against the new exact group.</p>}
    {failed && <div className="sequence-choice-evidence">{sequence.blocked.map(line => <p className="sequence-conflict" key={line}>{line}</p>)}{sequence.unknown.map(line => <p className="sequence-warning" key={line}>{line}</p>)}</div>}
    {sequence.steps.length > 0 && <details className="sequence-history"><summary>Checked choices · evidence and trade-offs</summary>{sequence.steps.map(step => <section key={step.pick.supportId}><strong>{step.idea.support.name}</strong><p>{step.idea.focus.line}{step.idea.multiplier !== undefined ? ` · Source cost ${step.idea.multiplier}%` : ''}</p><AdviceEvidence idea={step.idea}/>{step.costs.map(line => <p key={line}>{line}</p>)}</section>)}</details>}
    {!stale && !complete && !failed && <>
      <h4>Step {sequence.steps.length + 1} · choose a goal and socket</h4>
      <div className="sequence-goals" role="group" aria-label="Package link goal">{goals.map(([id,label]) => <button type="button" key={id} aria-pressed={preference.goal === id} onClick={() => {setPreference(value=>({...value,goal:id}));setInspected('');setMode('fit');setLimit(6);}}>{label}</button>)}</div>
      <div className="sequence-controls"><label>Support socket<SpringSelect aria-label="Package socket" value={replaceId} onChange={event=>{setReplace(event.target.value);setInspected('');setMode('fit');setLimit(6);}}><option value="">{full ? 'Choose replacement' : 'Free socket'}</option>{linked.filter(id=>!protectedIds.has(id)).map(id=><option value={id} key={id}>Replace {nameOf(id)}</option>)}</SpringSelect></label>
        <label>Maximum tier<SpringSelect aria-label="Maximum package tier" value={String(preference.tier)} onChange={event=>{setPreference(value=>({...value,tier:Number(event.target.value)}));setInspected('');setLimit(6);}}>{[1,2,3,4,5].map(tier=><option key={tier} value={String(tier)}>Tier {tier}</option>)}</SpringSelect></label>
        <label className="sequence-special"><input type="checkbox" checked={preference.includeSpecial} onChange={event=>{setPreference({...preference,includeSpecial:event.target.checked});setInspected('');setLimit(6);}}/> Include untiered supports</label></div>
      {full ? <p className="sequence-warning">{atCapacity ? 'All sockets are occupied.' : 'Your limit allows no more sockets.'} {canReplace ? 'Choose a link to replace. Your earlier choices stay in place.' : 'Adjust the socket limit or remove an earlier choice.'}</p> : <>
        <div className="sequence-modes" role="group" aria-label="Package suggestion state">{modes.map(([id,label])=><button type="button" key={id} aria-pressed={mode===id} onClick={()=>{setMode(id);setInspected('');setLimit(6);}}>{label} · {ideas.filter(idea=>idea.state===id).length}</button>)}</div>
        {mode==='fit' && visible.length>0 && <p>These effects fit the skill. Open a link to check its cost and character requirements.</p>}
        {!visible.length && <p>No {mode} suggestions for this goal and current linked setup. Try another goal or inspect the conditional evidence.</p>}
        {visible.slice(0,limit).map(idea=><article className="sequence-choice" key={idea.support.id} data-state={idea.state}><button type="button" className="sequence-choice-summary" aria-expanded={inspected===idea.support.id} onClick={()=>setInspected(inspected===idea.support.id?'':idea.support.id)}><Artwork name={idea.support.name} src={idea.support.icon} kind="support"/><span><strong>{idea.support.name}{!idea.support.craftingLevel && ' · Untiered'}</strong><small>{idea.focus.line}</small></span><span>{idea.multiplier === undefined ? '—' : `${idea.multiplier}%`}</span><ChevronDown size={14}/></button>
          {inspected===idea.support.id && <><AdviceEvidence idea={idea} checked={checked}/><div className="sequence-choice-actions"><Button size="sm" disabled={!checked?.proposal} onClick={()=>choose(idea)}>Choose this link <ArrowRight size={13}/></Button>{!checked?.proposal && <small>Resolve the checks above before choosing this link.</small>}</div></>}
        </article>)}
        {visible.length > limit && <Button variant="ghost" size="sm" onClick={()=>setLimit(value=>value+6)}>Show more ideas</Button>}
      </>}
    </>}
    {complete && <section className="sequence-final"><h4>Review complete package</h4>{final?.costs.map(line=><p key={line}>{line}</p>)}{final?.blocked.map(line=><p className="sequence-conflict" key={line}>{line}</p>)}{final?.unknown.map(line=><p className="sequence-warning" key={line}>{line}</p>)}
      <Button disabled={!final?.proposal} onClick={()=>{const reviewed=finalSequenceCheck(profile,sequence,size,data,encounter); if(reviewed?.proposal){onStage({poe2Skills:reviewed.proposal.poe2Skills},`Support package · ${sequence.steps.map(step=>step.idea.support.name).join(' + ')}`);reset();}}}>Stage complete package <ArrowRight size={15}/></Button>
      <small>One trial step. All chosen links are staged together.</small></section>}
    {picks.length > 0 && !stale && <Button variant="outline" size="sm" onClick={back}>Remove last choice</Button>}
    {feedback && <p className="sequence-warning" role="status">{feedback}</p>}
  </section>;
}
