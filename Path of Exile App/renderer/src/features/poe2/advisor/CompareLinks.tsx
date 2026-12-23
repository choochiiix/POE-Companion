import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ArrowRight, GitCompareArrows } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { fmt } from '../Comparison';
import type { Poe2CalculationData } from '../calculations-adapter';
import type { Build } from '../platform';
import type { SkillsSnapshot } from '../skills-types';
import type { Suggestion } from './recommend';
import type { Encounter, Profile } from './types';
import { compareLinkMetrics, compareLinkProposal, type ComparedLink } from './compare-links-model';
import './compare-links.css';

function EvidenceList({ title, rows, className }: { title: string; rows: string[]; className?: string }) {
  return rows.length ? <section className={className}><h4>{title}</h4><ul>{[...new Set(rows)].map(row => <li key={row}>{row}</li>)}</ul></section> : null;
}
function CandidateColumn({ column, sourceName, onStage }: { column: ComparedLink; sourceName: (id: string) => string; onStage: () => void }) {
  const { idea, blocked, unknown } = column;
  const allowed = !!column.proposal && !blocked.length;
  return <article className="compare-link-column" data-state={blocked.length ? 'blocked' : unknown.length ? 'conditional' : allowed ? 'fit' : 'unknown'}>
    <header><Artwork name={idea.support.name} src={idea.support.icon} kind="support"/><div><h3>{idea.support.name}</h3><span>{blocked.length ? 'Blocked' : unknown.length ? 'Conditional' : allowed ? 'Source link checked' : 'Unverified link'}</span></div></header>
    <div className="compare-link-source"><span>Level 1 · 0% quality</span><span>{idea.multiplier === undefined ? 'Source cost unspecified' : `Source cost ${idea.multiplier}%`}</span></div>
    <div className="compare-link-change"><strong>Add {idea.support.name}</strong>{column.removed.length > 0 ? <small>Replace {column.removed.map(sourceName).join(', ')}</small> : <small>Free support socket</small>}</div>
    <section className="compare-link-effect"><h4>Focus</h4><strong>{idea.focus.line}</strong><p>{idea.focus.why}</p></section>
    <EvidenceList title="Other source effects" rows={idea.benefits.filter(fact=>fact.line!==idea.focus.line).map(fact=>`${fact.line} · ${fact.why}`)}/>
    <EvidenceList title="Trade-offs" rows={idea.tradeoffs}/>
    <EvidenceList title="Conditions and dependencies" rows={unknown} className="compare-link-condition"/>
    <EvidenceList title="Conflicts" rows={blocked} className="compare-link-blocked"/>
    <details className="compare-link-evidence"><summary>Exact source evidence</summary><ul>{[...new Set([...idea.reasons,...idea.lines,...idea.link.reasons])].map(row=><li key={row}>{row}</li>)}</ul></details>
    <footer><Button size="sm" disabled={!allowed} onClick={onStage}>{unknown.length ? 'Stage conditional trial' : 'Stage this candidate'} <ArrowRight size={14}/></Button></footer>
  </article>;
}

export function CompareLinks({ ideas, profile, data, encounter, onStage }: { ideas: Suggestion[]; profile: Profile; data: Poe2CalculationData; encounter: Encounter; onStage: (changes: Build, label: string) => void }) {
  const [open,setOpen] = useState(false);
  const selected = ideas.slice(0,3);
  const signature = useMemo(() => JSON.stringify([profile.skill.id, profile.draft, encounter]), [profile.skill.id,profile.draft,encounter]);
  const pins = useRef(new WeakMap<Suggestion,string>());
  for (const idea of selected) if (!pins.current.has(idea)) pins.current.set(idea,signature);
  const compare = (idea: Suggestion): ComparedLink => pins.current.get(idea) === signature
    ? compareLinkProposal(profile,idea,data,encounter)
    : { idea, blocked: ['The pinned idea belongs to an earlier exact build or encounter. Pin a fresh suggestion before staging.'], unknown: [], removed: [] };
  const columns = useMemo(()=>open ? selected.map(compare) : [], [open,ideas,profile,data,encounter,signature]);
  const metrics = useMemo(()=>open ? compareLinkMetrics(profile,columns,data,encounter) : [], [open,profile,columns,data,encounter]);
  const sourceName = (id:string) => (data.skills as SkillsSnapshot | undefined)?.gems?.find(gem=>gem.id===id)?.name ?? id;
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button variant="outline" size="sm" disabled={selected.length < 2}><GitCompareArrows size={15}/> Compare ({selected.length})</Button></DialogTrigger>
    <DialogContent className="experiment-dialog compare-links-dialog">
      <DialogTitle>Compare supports · {profile.skill.name}</DialogTitle>
      <DialogDescription>Each candidate is a separate trial from the same exact skill group and encounter. Source benefits and dependencies remain visible when numerical comparisons are unavailable.</DialogDescription>
      <div className="compare-links-grid" style={{gridTemplateColumns:`repeat(${columns.length || 2}, minmax(0,1fr))`}}>
        {columns.map(column=><CandidateColumn key={column.idea.support.id} column={column} sourceName={sourceName} onStage={()=>{
          const verified = compare(column.idea);
          if (verified.proposal && !verified.blocked.length) {onStage({poe2Skills:verified.proposal.poe2Skills},verified.removed.length ? `Swap to ${column.idea.support.name}` : `Link ${column.idea.support.name}`);setOpen(false);}
        }}/>) }
      </div>
      <section className="compare-link-metrics"><h3>Verified changes from baseline</h3>{metrics.length ? <div className="experiment-scroll"><table><thead><tr><th>Metric</th><th>Baseline</th>{columns.map(row=><th key={row.idea.support.id}>{row.idea.support.name}</th>)}</tr></thead><tbody>{metrics.map(metric=><tr key={metric.id}><th>{metric.name}</th>{metric.values.map((value,index)=><td key={index}>{fmt(value)}{index>0&&<small>{value-metric.values[0]>0?'+':''}{fmt(value-metric.values[0])}</small>}</td>)}</tr>)}</tbody></table></div>:<p>There are no changed numerical metrics verified for every candidate against this baseline. Source checks above remain available.</p>}</section>
    </DialogContent>
  </Dialog>;
}
