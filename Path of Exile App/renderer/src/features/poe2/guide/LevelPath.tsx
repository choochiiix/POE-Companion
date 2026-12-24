import { useMemo } from 'react';
import { ArrowRight, Gem, ItemLibraryIcon, SkillTreeIcon, Milestone } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import type { GuideContext } from './types';
import { guideLevelRequirements, guideLevelStages, type PathRow } from './level-model';
import { ItineraryDocument } from './Itinerary';
import './level-path.css';

function PathRows({rows,empty}:{rows:PathRow[];empty:string}) {
  return rows.length?<ul className="guide-level-rows">{rows.map((row,index)=><li key={`${row.title}:${index}`} data-warning={Boolean(row.warning)}>{row.icon&&row.kind&&<Artwork src={row.icon} name={row.title} kind={row.kind}/>}<div><strong>{row.title}</strong><p>{row.detail}</p></div></li>)}</ul>:<p className="guide-level-empty">{empty}</p>;
}

export function LevelPath(context:GuideContext) {
  const stages=useMemo(()=>context.stages.length?guideLevelStages(context):[],[context.stages,context.data,context.sources]);
  const requirements=useMemo(()=>context.stages.length?null:guideLevelRequirements(context),[context.stages.length,context.build,context.data,context.sources]);
  if(requirements)return <section className="guide-level-path" aria-label="Recorded level requirements">
    <ItineraryDocument steps={context.itinerary??[]}/>
    <div className="guide-level-intro"><div><span className="guide-level-eyebrow"><Milestone aria-hidden="true"/> Recorded requirements</span><h3>Equipment and gem unlocks</h3><p>No leveling milestones were selected. The entries below are the build's sourced level requirements in ascending order.</p></div><div className="guide-level-captured"><span>Saved character</span><strong>{typeof context.build.level==='number'?context.build.level:'—'}</strong></div></div>
    {requirements.groups.length>0&&<ol className="guide-level-timeline">{requirements.groups.map(group=><li key={String(group.level)}><span className="guide-level-marker"><small>{group.level===null?'Unknown':group.level===0?'Minimum':'Level'}</small><strong>{group.level===null?'?':group.level===0?'Any':group.level}</strong></span><article className="guide-level-stage"><header><div><span className="guide-level-eyebrow">{group.rows.length} {group.rows.length===1?'requirement':'requirements'}</span><h3>{group.level===null?'Level unavailable':group.level===0?'No minimum level recorded':`Requires level ${group.level}`}</h3></div></header><PathRows rows={group.rows} empty="No recorded entries."/></article></li>)}</ol>}
    <aside className="guide-level-note">{requirements.notes.map(note=><p key={note}>{note}</p>)}</aside>
  </section>;
  return <section className="guide-level-path" aria-label="Selected leveling stages">
    <ItineraryDocument steps={context.itinerary??[]}/>
    <div className="guide-level-intro"><div><span className="guide-level-eyebrow"><Milestone aria-hidden="true"/> Selected milestones</span><h3>{stages.length} {stages.length===1?'snapshot':'snapshots'} · build route</h3><p>Saved order is preserved. Each stage compares with the previous selected snapshot.</p></div>{stages.length>0&&<div className="guide-level-range"><span>Target levels</span><strong>{stages[0].level}<ArrowRight aria-hidden="true"/>{stages.at(-1)!.level}</strong></div>}</div>
    <ol className="guide-level-timeline">{stages.map(stage=><li key={stage.number}><span className="guide-level-marker"><small>Target</small><strong>{stage.level}</strong><small>Step {stage.number}</small></span>
      <article className="guide-level-stage"><header><div><span className="guide-level-eyebrow">{stage.first?'Starting snapshot':'Transition from '+stages[stage.number-2].name}</span><h3>{stage.name}</h3><p>{stage.identity}</p></div><span className="guide-level-stage-captured">Captured Lv {stage.captured??'unknown'}</span></header>
        {stage.notes.length>0&&<div className="guide-level-warnings">{stage.notes.map(note=><p key={note}>{note}</p>)}</div>}
        <div className="guide-level-loadout"><section><h4><Gem aria-hidden="true"/> {stage.first?'Gems & links':'Gem changes'} <small>{stage.gems.length}</small></h4><PathRows rows={stage.gems} empty="No captured gem group changes."/></section><section><h4><ItemLibraryIcon aria-hidden="true"/> {stage.first?'Equipment':'Equipment changes'} <small>{stage.gear.length}</small></h4><PathRows rows={stage.gear} empty="No captured equipment changes."/></section></div>
        <section className="guide-level-passives"><h4><SkillTreeIcon aria-hidden="true"/> {stage.first?'Passive allocations':'Passive changes'}</h4><PathRows rows={stage.passives} empty="No captured passive changes."/></section>
      </article></li>)}</ol>
    <aside className="guide-level-note"><p>Snapshots retain their captured levels. Passive node names resolve against the current local catalog; source version is not recorded in each snapshot. Recorded changes do not establish legal allocation, gem links or item requirements.</p></aside>
  </section>;
}
