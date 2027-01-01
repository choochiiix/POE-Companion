import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { ArrowRight, Check, ChevronDown, Crosshair, Flame, Gauge, Droplet, Shield, Sparkles, SlidersHorizontal, Workflow } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import type { Poe2CalculationData } from '../calculations-adapter';
import { sendToCanvas } from '../canvas/send';
import { sendToNotes } from '../notes/send';
import { NotebookPen, Pin, CloseIcon } from '@/components/ui/icons';
import { CompareLinks } from './CompareLinks';
import { useLab } from '../intelligence/lab';
import type { Build } from '../platform';
import type { SkillRecord } from '../theory-data';
import type { SupportAnalysisRow } from '../theory-lab/support-analysis';
import { recommend, shortlist, type Suggestion, type Preference } from './recommend';
import { checkProposal } from './preview';
import { LinkSequence } from './LinkSequence';
import type { AdvisorConceptContext, Profile, Encounter } from './types';
import './advisor.css';

const goals = [
  ['balanced', 'Mix', Sparkles], ['damage', 'Damage', Flame], ['clear', 'Clear', Crosshair],
  ['speed', 'Speed', Gauge], ['resource', 'Resources', Droplet], ['control', 'Control', SlidersHorizontal],
  ['defence', 'Defence', Shield],
] as const;
const presets = [
  ['fit', 'Matches'], ['conditional', 'Conditional'], ['conflict', 'Conflicts'],
] as const;

type Props = {
  profile: Profile; data: Poe2CalculationData; supports: SkillRecord[]; types: string[];
  concept?:AdvisorConceptContext;
  rows: SupportAnalysisRow[]; onStage: (changes: Build, label: string) => void; onBrowse: () => void;
};
function Proposal({ profile, idea, data, encounter, onStage, replacement }: Pick<Props, 'profile' | 'data' | 'onStage'> & {
  idea: Suggestion; encounter: Encounter; replacement: string;
}) {
  const { next } = idea.link;
  const check = useMemo(() => next && idea.state !== 'conflict' ? checkProposal(profile, next, data, encounter) : undefined,
    [idea, profile, next, data, encounter]);
  const warnings = [...new Set([...idea.conditions, ...check?.unknown ?? []])];
  const blockers = [...new Set([...idea.blocked, ...check?.blocked ?? []])];
  const allowed = idea.link.state === 'eligible' && check?.proposal && !blockers.length;
  const label = replacement ? 'Replace ' + replacement + ' with ' + idea.support.name : 'Link ' + idea.support.name;
  return <section className="advice-details">
    <div className="advice-proof">
      <strong>{idea.state === 'fit' ? 'Why it fits' : 'Effect under review'}</strong>
      <p>{idea.focus.why}</p>
    </div>
    {!!blockers.length && <div className="advice-message advice-message-blocked" role="alert">
      <strong>Blocked</strong><ul>{blockers.map(text => <li key={text}>{text}</li>)}</ul>
    </div>}
    {!!warnings.length && <div className="advice-message advice-message-warning" role="status">
      <strong>Check before staging</strong><ul>{warnings.map(text => <li key={text}>{text}</li>)}</ul>
    </div>}
    {!!idea.tradeoffs.length && <details className="advice-tradeoffs" open={!idea.conditions.length && !idea.blocked.length}>
      <summary>Trade-offs · {idea.tradeoffs.length}</summary>
      <ul>{idea.tradeoffs.map(text => <li key={text}>{text}</li>)}</ul>
    </details>}
    {!!(idea.reasons.length || idea.benefits.length || check?.costs.length) && <details>
      <summary>Supporting effects and costs</summary>
      <ul>{[...idea.reasons, ...idea.benefits.map(fact => `${fact.why}${fact.condition ? ' ' + fact.condition : ''}`), ...(check?.costs ?? [])].map((text, index) => <li key={`${index}:${text}`}>{text}</li>)}</ul>
    </details>}
    <details>
      <summary>Source lines and link checks</summary>
      <ul>{[...new Set([...idea.lines, ...idea.link.reasons])].map(line => <li key={line}>{line}</li>)}</ul>
      <small>{idea.support.id} · Level 1 · 0% quality</small>
    </details>
    <div className="advice-actions">
      {allowed && <Button size="sm" onClick={() => {
        if (check?.proposal) onStage({ poe2Skills: check.proposal.poe2Skills }, label);
      }}>{replacement ? 'Stage swap' : 'Stage link'} <ArrowRight size={14}/></Button>}
      <Button size="sm" variant="outline" onClick={() => sendToCanvas({kind:'support',sourceId:idea.support.id,
        title:idea.support.name,note:(profile.skill.name + ' · ' + idea.focus.line).slice(0, 1000)})}><Workflow size={14}/> Send to Canvas</Button>
      <Button size="sm" variant="ghost" onClick={() => sendToNotes({kind:'support',sourceId:idea.support.id,
        title:idea.support.name}, [profile.skill.name + ' · ' + idea.focus.line, ...warnings, ...blockers, ...idea.tradeoffs].join('\n'))}>
        <NotebookPen size={14}/>Add to Notes</Button>
      {allowed && <small>{replacement ? 'Replaces ' + replacement + ' in the trial only.' : 'Trial only · Level 1 · 0% quality'}</small>}
    </div>
  </section>;
}

export function Advisor({ profile, supports, data, types, rows, concept, onStage, onBrowse }: Props) {
  const { encounter } = useLab();
  const [preference, set] = useState<Preference>({ goal:'balanced', tier:5, includeSpecial:true });
  const [replace, swap] = useState('');
  const [limit, show] = useState(6);
  const query = useRef<HTMLInputElement>(null);
  const [mode, choose] = useState<Suggestion['state']>();
  const [inspected, inspect] = useState('');
  const [sequence, plan] = useState(false);
  const [pins, pin] = useState<string[]>([]);
  const { skill, group } = profile;
  const linked = group.supports ?? [];
  const replaceId = linked.includes(replace) ? replace : '';
  const replacement = supports.find(row => row.id === replaceId)?.name ?? replaceId;
  const full = linked.length >= 5 && !replaceId;
  const result = useMemo(() => recommend(profile,supports,types,encounter,replaceId||undefined,rows,concept),
    [profile,supports,types,encounter,replaceId,rows,concept]);
  const ideas = useMemo(() => shortlist(result.ideas, preference), [result.ideas, preference]);
  const comparing = useMemo(() => {
    if (!pins.length) return [];
    const all = shortlist(result.ideas, {goal:'balanced',tier:5,includeSpecial:true});
    return pins.flatMap(id => {
      const idea = ideas.find(row => row.support.id === id) ?? all.find(row => row.support.id === id);
      return idea ? [idea] : [];
    });
  }, [pins,ideas,result.ideas]);
  const togglePin = (id: string) => pin(comparing.some(item => item.support.id === id)
    ? pins.filter(value => value !== id) : [...comparing.map(item => item.support.id), id].slice(-3));
  const current = mode ?? ideas[0]?.state ?? 'fit';
  const matches = ideas.filter(row => row.state === current);
  const reset = () => { show(6); choose(undefined); inspect(''); };
  const adjust = (changes: Partial<Preference>) => { set({ ...preference, ...changes }); reset(); };
  const goalCounts = useMemo(() => {
    const all = shortlist(result.ideas, { ...preference, goal:'balanced' }).filter(row => row.state !== 'conflict');
    return goals.map(([goal]) => all.filter(row => goal === 'balanced' || row.benefits.some(fact => fact.goal === goal)).length);
  }, [result.ideas, preference]);
  return <section className="link-advisor">
    <header>
      <div><h3>Support recommendations</h3>
        <p>{skill.name}
          {profile.statSet && ' · Part ' + (profile.group.skillPart ?? profile.statSet.id)}
          {result.context.profile.components.size > 0 && ' · ' + [...result.context.profile.components].join(' + ')}
          {profile.hit && ' · hit'}{profile.dot && ' · damage over time'}{profile.manual && ' · manually used'}</p></div>
      <div className="advice-browse">
        <Button variant="ghost" size="sm" onClick={onBrowse}>All supports <ArrowRight size={14}/></Button>
        <Button variant="outline" size="sm" aria-expanded={sequence} onClick={() => plan(!sequence)}
          aria-label={sequence ? undefined : 'Plan a package of two or three links'}>
          <Workflow size={14}/>{sequence ? 'Back to single links' : 'Plan 2–3 links'}
        </Button>
      </div>
    </header>
    {sequence ? <LinkSequence profile={profile} data={data} supports={supports} types={types} encounter={encounter} concept={concept} onStage={onStage}/> : <>
    <div className="advice-goals" role="group" aria-label="Recommendation goal">
      {goals.map(([id,label,Icon],index) => <button key={id} aria-pressed={preference.goal === id}
        title={goalCounts[index] + ' potential matches before requirement checks'}
        onClick={() => adjust({goal:id})}><Icon size={15}/>{label}</button>)}
    </div>
    <div className="advice-constraints">
      {!!linked.length && <label>Socket<SpringSelect aria-label="Trial socket" value={replaceId} onChange={e => { swap(e.target.value); reset(); }}>
        <option value="">{linked.length >= 5 ? 'Choose a replacement' : 'Use a free socket'}</option>
        {linked.map(id => <option key={id} value={id}>{'Replace ' + (supports.find(row => row.id === id)?.name ?? id)}</option>)}
      </SpringSelect></label>}
      <details className="advice-refinements">
        <summary>Refine · Tier {preference.tier} · {preference.maxCost ? `≤ ${preference.maxCost}% cost` : 'any cost'}</summary>
        <div className="advice-refinement-fields">
          <label>Highest tier<SpringSelect aria-label="Highest support tier" value={preference.tier} onChange={e => adjust({tier:Number(e.target.value)})}>
            {[1,2,3,4,5].map(n => <option key={n} value={n}>{'Tier ' + n}</option>)}
          </SpringSelect></label>
          <label>Cost multiplier<SpringSelect aria-label="Maximum support multiplier" value={preference.maxCost ?? ''} onChange={e => adjust({maxCost:e.target.value ? Number(e.target.value) : undefined})}>
            <option value="">Any cost</option>{[100,110,120,130,150].map(n => <option key={n} value={n}>{'≤ ' + n + '%'}</option>)}
          </SpringSelect></label>
          <label><input type="checkbox" checked={preference.includeSpecial} onChange={e => adjust({includeSpecial:e.target.checked})}/> Include untiered</label>
        </div>
      </details>
    </div>
    {!!profile.blocked.length && <p role="status" className="advice-alert">{profile.blocked.join(' ')}</p>}
    {full ? <p className="advice-warning">Every socket is occupied. Choose a link to replace to check this combination.</p> : <>
      <p className="advice-result-count sr-only" aria-live="polite">
        {matches.length ? `${matches.length} ${current === 'fit' ? 'compatible' : current} suggestions` : `No ${current === 'fit' ? 'compatible' : current} suggestions`}
        {matches.length > limit ? ` · showing ${limit}` : ''}
      </p>
      <div className="advice-filter">
        {presets.map(([key,label]) => <button key={key} aria-pressed={current === key}
          onClick={() => { choose(key); show(6); inspect(''); }}>{label} <span>{ideas.filter(row => row.state === key).length}</span></button>)}
        <Input ref={query} type="search" aria-label="Search recommendations" value={preference.query ?? ''} placeholder="Search effects…" onChange={e => adjust({query:e.target.value})}/>
      </div>
      {comparing.length > 0 && <div className="advice-pinbar">
        {comparing.map(row => <button key={row.support.id} onClick={() => togglePin(row.support.id)}>{row.support.name}<CloseIcon size={12}/></button>)}
        {comparing.length === 1 ? <small>Pin another to compare</small> :
          <CompareLinks ideas={comparing} profile={profile} data={data} encounter={encounter}
            onStage={(patch,label) => { onStage(patch,label); pin([]); swap(''); reset(); }}/>}
      </div>}
      {matches.slice(0,limit).map(idea => {
        const gem = idea.support;
        const open = inspected === gem.id;
        return <article className="advice-card" key={gem.id} data-state={idea.state} data-open={open}>
          <button className="advice-pin" aria-pressed={pins.includes(gem.id)} title={pins.includes(gem.id) ? 'Unpin' : 'Pin to compare up to three links'}
            aria-label={'Pin ' + gem.name + ' for comparison'} onClick={() => togglePin(gem.id)}><Pin size={14}/></button>
          <button className="advice-pick" aria-expanded={open} onClick={() => inspect(open ? '' : gem.id)}>
            <Artwork kind="support" name={gem.name} src={gem.icon}/>
            <span className="advice-summary">
              <span><strong>{gem.name}</strong>{idea.sourcePick && <small><Check size={12}/> Source pick</small>}</span>
              <span>{idea.focus.line}</span>
              {!open && (idea.blocked.length ? <small className="advice-alert">{idea.blocked[0]}</small> :
                idea.conditions.length ? <small className="advice-warning">{idea.conditions[0]}</small> :
                idea.tradeoffs.length ? <small className="advice-warning">{idea.tradeoffs[0]}</small> :
                <small>{idea.focus.why}</small>)}
            </span>
            <span className="advice-numbers"><strong>{idea.multiplier != null ? idea.multiplier + '% cost' : 'Cost —'}</strong><small>{gem.craftingLevel ? 'Tier ' + gem.craftingLevel : 'Special'}</small></span>
            <ChevronDown size={15}/>
          </button>
          {open && <Proposal profile={profile} idea={idea} data={data} encounter={encounter} replacement={replacement}
            onStage={(patch, label) => { onStage(patch, label); swap(''); reset(); }}/>}
        </article>;
      })}
      {limit < matches.length && <Button size="sm" variant="outline" onClick={() => show(limit + 8)}>Show more · {matches.length - limit} remaining</Button>}
      {!matches.length && <p>No supported {current === 'fit' ? 'matches' : current === 'conflict' ? 'conflicts' : 'conditional matches'} for these settings.
        {' '}<Button size="sm" variant="outline" onClick={() => {
          adjust({ goal: 'balanced', query: '', tier: 5, maxCost: undefined, includeSpecial: true });
          query.current?.focus();
        }}>Reset filters</Button></p>}
    </>}
    </>}
    <details className="advice-method">
      <summary>How these suggestions are chosen</summary>
      <p>The selected goal is explicit and can be changed above. Each suggestion needs an applicable positive effect at level 1 and zero quality. The scan checks the exact selected part, weapon set and linked group. Open a row to check requirements against the trial.</p>
      <p>Source-listed status is shown as provenance and does not improve a support's rank. Suggestions are ordered by link state, conditions, trade-offs, source cost multiplier, tier and name. Mix shows different effects and families before repeating tiers. The listed multiplier comes from the support. Use the preview to check total Mana cost when available.</p>
      <p>{result.skipped.incompatible} type exclusions · {result.skipped.noBenefit} without a recognized applicable benefit · {result.skipped.missing} without an unambiguous source row · {result.skipped.occupied} occupied or already linked.</p>
    </details>
  </section>;
}
