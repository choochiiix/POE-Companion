import { inspectionLines } from '../gear-board/swap-model';
import { BeltPreview } from './BeltPreview';
import { placementReview } from './placements';
import { useMemo, useState } from 'react';
import { ArrowRight, CharacterIcon, Check, ItemLibraryIcon, SkillTreeIcon, SkillsIcon } from '@/components/ui/icons';
import { characterPortrait, isRecord } from '../character-model';
import type { GuideData } from '../guide/types';
import { localArt } from '../canvas/source-card-model';
import type { Build } from '../platform';
import type { MappingReport, MappingIssue } from './report';
import { mappingIssueAffectsCalculation } from './report';
import { importReview, issueLabel, stringValue, summarize, type Row } from './review-model';
import './review-style.css';

type Props = { candidate: Build; current: Build; name?: string; report?: MappingReport; omissions?: string[]; data?: unknown; source?: 'Native'|'PoB2'|'Guidance' };

function getReport(candidate:Build): MappingReport | undefined {
  if (!isRecord(candidate.pobSource) || !isRecord(candidate.pobSource.report)) return;
  return candidate.pobSource.report as unknown as MappingReport;
}
function title(row: Record<string,unknown> | undefined, skill: boolean, gems: Map<string,{name:string;icon?:string|null}>) {
  if (!row) return 'Empty';
  const id = stringValue(row.skillId) ?? '';
  return (skill ? gems.get(id)?.name : undefined) ?? stringValue(row.name) ?? stringValue(row.baseType) ?? stringValue(row.baseId) ?? id ?? 'Unknown record';
}
function summary(row: Record<string,unknown> | undefined, skill: boolean, gems: Map<string,{name:string;icon?:string|null}>) {
  if (!row) return '';
  if (skill) {
    const supports = Array.isArray(row.supports) ? row.supports.filter((id):id is string=> typeof id==='string').map(id=>gems.get(id)?.name ?? id) : [];
    return [typeof row.level==='number'?'Level '+row.level : '',typeof row.quality==='number'?row.quality+'% quality':'',row.enabled===false?'Disabled':'',supports.length?'Supports · '+supports.join(', '):''].filter(Boolean).join(' · ');
  }
  return [stringValue(row.rarity),stringValue(row.baseType),Array.isArray(row.unresolvedLines)?row.unresolvedLines.length+' unresolved lines':''].filter(Boolean).join(' · ');
}
function countText(rows:Row[]) {
  const count = summarize(rows);
  return [count.added?'+'+count.added+' added':'',count.removed?'−'+count.removed+' removed':'',count.changed?count.changed+' different':''].filter(Boolean).join(' · ') || 'No record differences';
}
function RecordRows({rows,skill,gems,showSame}:{rows:Row[];skill:boolean;gems:Map<string,{name:string;icon?:string|null}>;showSame:boolean}) {
  const filtered = rows.filter(row => showSame || row.change !== 'same');
  if (!filtered.length) return <p className="import-review-muted">{rows.length?'All saved records match.':'No records supplied.'}</p>;
  return <div className="import-review-records">{filtered.map(row=>{
    const target = row.after ?? row.before;
    const icon = localArt(skill ? gems.get(stringValue(target?.skillId) ?? '')?.icon : target?.icon);
    const Icon = skill?SkillsIcon:ItemLibraryIcon;
    return <details key={row.key} className="import-review-record">
      <summary><span className="import-review-record-art">{icon?<img src={icon} alt=""/>:<Icon size={19}/>}</span><span className="import-review-record-main"><small>{row.label}</small><span>{title(row.after,skill,gems)}</span><small>{summary(row.after,skill,gems)}</small></span><span data-change={row.change} className="import-review-change">{row.change}</span></summary>
      <div className="import-review-record-diff">
        <div><small>Active build</small><strong>{title(row.before,skill,gems)}</strong><p>{summary(row.before,skill,gems)}</p></div><ArrowRight size={15}/><div><small>Imported build</small><strong>{title(row.after,skill,gems)}</strong><p>{summary(row.after,skill,gems)}</p></div>
      </div>
      {skill && row.after && <div className="import-review-rolls">
        {row.after.corrupted === true && <p>Corrupted gem</p>}
        {Array.isArray(row.after.sourceWeaponSets) && row.after.sourceWeaponSets.includes(3) &&
          <p>Weapon set 3 retained as an inactive assignment.</p>}
        {Array.isArray(row.after.supports) && row.after.supports.map((id,i) => {
          const meta = isRecord(row.after?.supportMetadata) ? row.after.supportMetadata[String(id)] : undefined;
          const link = isRecord(meta) ? meta : {};
          return <p key={i}>{[gems.get(String(id))?.name ?? 'Unknown support',
            typeof link.level === 'number' && 'Level ' + link.level,
            typeof link.quality === 'number' && link.quality + '% quality',
            link.corrupted === true && 'Corrupted', link.enabled === false && 'Disabled',
            Array.isArray(link.eligibleGrants) && link.eligibleGrants.length
              ? 'Applies to ' + link.eligibleGrants.map(g => String(g).replaceAll('_', ' ')).join(', ') +
                (link.verified === false ? ' · inactive on selected grant' : '')
              : link.verified === false && 'Unverified link · effects withheld'].filter(Boolean).join(' · ')}</p>;
        })}
      </div>}
      {!skill && row.after && isRecord(row.after.pobReference) && <div className="import-review-rolls">
        <p>{row.after.pobReference.editable === true ? 'Editable copy available' : Array.isArray(row.after.rawExplicitRolls) ?
            'Protected item · inspect individual rolls in Equipment' : 'Read-only source'}
          {' · '}{Array.isArray(row.after.rawExplicitRolls) ? row.after.rawExplicitRolls.length + ' native affixes' :
            Array.isArray(row.after.pobReference.special) ? row.after.pobReference.special.length + ' matched special affixes' : 'Source details retained'}
        </p>
        {inspectionLines(row.after).map((line,i) => <div key={i}><small>{line.band}</small><span>{line.text}</span></div>)}
      </div>}
      {row.after && <details className="import-review-raw"><summary>Imported record fields</summary><pre>{JSON.stringify(row.after,null,2)}</pre></details>}
    </details>;
  })}</div>;
}
function IssueRows({rows,records=[]}:{rows:MappingIssue[];records?:Row[]}) {
  const [limit,setLimit] = useState(30);
  function associated(issue: MappingIssue) {
    if (!issue.sourceId) return;
    return records.find(row => {
      if (issue.domain === 'equipment') return row.after?.pobItemId === issue.sourceId;
      if (issue.domain === 'skills') return String(row.after?.groupId).replace(/-[123]$/, '') === issue.sourceId;
      return false;
    })?.after;
  }
  return <div className="import-review-issue-list">{rows.slice(0,limit).map((issue,index)=><article key={index}><span data-status={issue.status}>{issueLabel(issue)}</span><div><strong>{issue.domain} · {issue.path}</strong><p>{issue.message}</p>{issue.sourceId&&<small>{issue.sourceId}</small>}{mappingIssueAffectsCalculation(issue)&&<small className="import-review-impact">Calculation-affecting omission</small>}{associated(issue) && <details><summary>Inspect affected record</summary><strong>{String(associated(issue)?.name)}</strong>{issue.domain === 'equipment' ? inspectionLines(associated(issue)!).map((line,i) => <p key={i}>{line.text}</p>) : <p>Level {String(associated(issue)?.level)} · Quality {String(associated(issue)?.quality)}%</p>}</details>}</div></article>)}{rows.length>limit&&<button type="button" onClick={()=>setLimit(old=>old+30)}>Show next {Math.min(30,rows.length-limit)} of {rows.length-limit}</button>}</div>;
}
function TreeIds({ids,names}:{ids:string[];names:Map<string,string>}) {
  const [limit,setLimit] = useState(30);
  return <><div className="import-review-tree-ids">{ids.slice(0,limit).map(id=><span key={id} title={id}>{names.get(id) ?? id}</span>)}</div>{ids.length>limit&&<button type="button" className="import-review-more" onClick={()=>setLimit(old=>old+30)}>Show more ({ids.length-limit})</button>}</>;
}

export function ImportReview({candidate,current,name,report,omissions=[],data,source='Native'}:Props) {
  const mapping = report ?? getReport(candidate);
  const archive = isRecord(candidate.pobSource) ? candidate.pobSource : {};
  const pending = Array.isArray(archive.pendingNodes) ? archive.pendingNodes.filter((id): id is string => typeof id === 'string') : [];
  const variants = Array.isArray(archive.pendingVariants) ? archive.pendingVariants.filter(isRecord) : [];
  const candidateTree = isRecord(candidate.tree) ? candidate.tree : {};
  const choices = isRecord(candidateTree.attributeSelections) ? Object.values(candidateTree.attributeSelections) : [];
  const review = useMemo(()=>importReview(current,candidate,mapping),[current,candidate,mapping]);
  const [tab,setTab] = useState<'gear'|'skills'|'tree'|'source'>('gear');
  const [showSame,setShowSame] = useState(false);
  const local = data as Partial<GuideData>|undefined;
  const stats = isRecord(candidate.pobSource) && Array.isArray(candidate.pobSource.referenceStats)
    ? candidate.pobSource.referenceStats.filter(isRecord) : [];
  const selected = Array.isArray(candidate.poe2Skills) ? candidate.poe2Skills.filter(isRecord)
    .find(group => group.selected && group.weaponSet === (candidate.weaponSet ?? 1)) : undefined;
  const placements = placementReview(candidate, local?.tree);
  const gems = useMemo(()=>new Map((local?.skills?.gems ?? []).map(gem=>[gem.id,gem])),[local?.skills]);
  const tree = local?.tree as {nodes?:Record<string,{name?:string}>}|undefined;
  const nodes = useMemo(()=>new Map(Object.entries(tree?.nodes??{}).map(([id,node])=>[id,node.name??id])),[tree]);
  const className = stringValue(candidate.className);
  const ascendancy = stringValue(candidate.ascendancy);
  const portrait = characterPortrait(local?.characters?.classes.find(row=>row.name===className),ascendancy??'');
  const portraitUrl = localArt(portrait?.url);
  const gear=summarize(review.gear),skills=summarize(review.skills);
  const concerns = new Set(mapping?.issues.map(issue=>issue.message));
  const extras = omissions.filter(message=>!concerns.has(message));
  const hasUnresolved=review.concerns.length>0||extras.length>0;
  return <section className="import-review" aria-label="Review imported build">
    <header className="import-review-hero">
      <div className="import-review-portrait">{portraitUrl?<span role="img" aria-label={className+' artwork'} style={{backgroundImage:'url("'+portraitUrl+'")',backgroundSize:portrait?.size,backgroundPosition:portrait?.position}}/>:<CharacterIcon size={45}/>}</div>
      <div><span className="import-review-label">{source} import preview</span><h3>{name || ascendancy || className || 'Imported build'}</h3><p>{className ?? 'Class unspecified'}{ascendancy?' · '+ascendancy:''} · {typeof candidate.level==='number'?'Level '+candidate.level:'Level unspecified'}</p><small>Active build · {stringValue(current.className) ?? 'Class unspecified'}{stringValue(current.ascendancy)?' · '+current.ascendancy:''} · {typeof current.level==='number'?'Level '+current.level:'Level unspecified'}</small></div>
      <div className="import-review-validation" data-review={hasUnresolved}><Check size={14}/><div><strong>File validated</strong><small>{hasUnresolved?'Review mapping omissions':'Structure accepted'}</small></div></div>
    </header>
    {selected && <p>Weapon set {String(selected.weaponSet)} · {String(selected.name)} · Level {String(selected.level)} · {String(selected.quality)}% quality</p>}
    <div className="import-review-summary">
      {([{id:'gear',title:'Equipment',before:gear.before,after:gear.after,detail:countText(review.gear),Icon:ItemLibraryIcon},{id:'skills',title:'Skill groups',before:skills.before,after:skills.after,detail:countText(review.skills),Icon:SkillsIcon},{id:'tree',title:'Allocated nodes',before:review.tree.before,after:review.tree.after,detail:'+'+review.tree.added.length+' added · −'+review.tree.removed.length+' removed',Icon:SkillTreeIcon}] as const).map(card=><button type="button" key={card.id} aria-pressed={tab===card.id} onClick={()=>setTab(card.id)}><span><card.Icon size={15}/>{card.title}</span><strong>{card.before}<ArrowRight size={18}/><b>{card.after}</b></strong><small>{card.detail}</small></button>)}
    </div>
    <div className="import-review-warning" data-review={hasUnresolved}>
      <div><strong>{review.impactful.length?review.impactful.length+' calculation-affecting omissions':hasUnresolved?'Source review required':mapping?'Mapping report available':'Structural validation only'}</strong><small>{mapping?review.concerns.length+' unsupported or invalid · '+review.preserved.length+' retained source details':'No source mapping report is supplied. Local data and calculation coverage may differ.'}{extras.length?' · '+extras.length+' additional notes':''}</small></div><button type="button" onClick={()=>setTab('source')}>Review source <ArrowRight size={13}/></button>
    </div>
    <nav className="import-review-tabs" aria-label="Review sections">
      {(['gear','skills','tree','source'] as const).map(value=><button type="button" key={value} aria-pressed={tab===value} onClick={()=>setTab(value)}>{({gear:'Equipment',skills:'Skill groups',tree:'Passive tree',source:'Source details'})[value]}</button>)}
    </nav>
    <div className="import-review-content">
      {(tab==='gear'||tab==='skills')&&<><label className="import-review-check"><input type="checkbox" checked={showSame} onChange={event=>setShowSame(event.target.checked)}/>Include identical records</label><RecordRows rows={tab==='gear'?review.gear:review.skills} skill={tab==='skills'} gems={gems} showSame={showSame}/></>}
      {tab==='gear' && placements.length > 0 && <section className="import-review-records">
        <h4>Additional assignments · {placements.length}</h4>
        {placements.map((entry, index) => <details key={index} className="import-review-record">
          <summary>{entry.slot} · {entry.name}</summary>
          <p>{entry.reason}</p>
          {entry.profile && <BeltPreview key={JSON.stringify(entry.profile)} profile={entry.profile} />}
          {entry.details.map((detail,i) => <p key={i}>{detail}</p>)}
          {!!entry.members.length && <p>Allocated passives in radius · {entry.members.length}</p>}
          {[...new Set(entry.effects)].map(effect => <p key={effect}>{effect} × {entry.effects.filter(line => line === effect).length}</p>)}
        </details>)}
      </section>}
      {tab==='tree'&&<div className="import-review-tree">
        <p>{review.tree.shared.length} shared node IDs · {review.tree.provenance?'Point budget '+String(review.tree.provenance):'Point budget provenance unspecified'}</p>
        {!!choices.length && <p>Attribute choices · {['strength','dexterity','intelligence'].map(key =>
          choices.filter(value => value === key).length + ' ' + key).join(' · ')}</p>}
        {!!pending.length && <section>
          <strong>Pending allocations · {pending.length}</strong>
          <p>These nodes are preserved in the source. They do not spend points or grant bonuses.</p>
          <TreeIds ids={[...new Set(pending)]} names={nodes}/>
        </section>}
        {!!variants.length && <details><summary>Pending variants · {variants.length}</summary>
          {variants.map((variant, i) => <p key={i}>Node {String(variant.sourceId)} · Effect {String(variant.effectId)}</p>)}
        </details>}
        {review.tree.added.length>0&&<section><strong>Added allocations · {review.tree.added.length}</strong><TreeIds key="added" ids={review.tree.added} names={nodes}/></section>}
        {review.tree.removed.length>0&&<section><strong>Removed allocations · {review.tree.removed.length}</strong><TreeIds key="removed" ids={review.tree.removed} names={nodes}/></section>}
        {!!review.tree.changedFields.length&&<section><strong>Other tree records differ</strong><div className="import-review-tree-ids">{review.tree.changedFields.map(field=><span key={field}>{field}</span>)}</div></section>}
      </div>}
      {tab==='source'&&<div className="import-review-source">
        {stats.length > 0 && <details><summary>Original PoB2 comparison values · {stats.length}</summary>
          <p>These values describe the original scenario. Local edits and encounter changes do not update them.</p>
          <dl>{stats.map((row,i) => <div key={i}><dt>{String(row.name)}</dt><dd>{typeof row.value === 'number' && Number.isFinite(row.value) ? String(row.value) : 'Unavailable'}</dd></div>)}</dl>
        </details>}
        {!!review.counts.length&&<section className="import-review-coverage"><h4>Mapping coverage</h4>{review.counts.map(row=><div key={row.domain}><span>{row.domain.replace(/([A-Z])/g, " $1").toLowerCase()}</span><div className="import-review-track"><i style={{width:(row.total?row.mapped/row.total*100:0)+'%'}}/></div><strong>{row.mapped}/{row.total}</strong></div>)}<p>Representation does not establish legality or calculation coverage.</p></section>}
        {!!review.concerns.length&&<section><h4>Unsupported or invalid source records · {review.concerns.length}</h4><IssueRows rows={review.concerns} records={[...review.gear,...review.skills]}/></section>}
        {!!extras.length&&<section><h4>Additional import notes</h4><ul>{extras.map((text,index)=><li key={index}>{text}</li>)}</ul></section>}
        {!!review.preserved.length&&<details><summary>Retained source details · {review.preserved.length}</summary><IssueRows rows={review.preserved}/></details>}
        {!!review.sourceOnly.length&&<section><h4>Reference metadata</h4><ul>{review.sourceOnly.map(field=><li key={field}>{field==='pobSource'?'Original PoB2 source and report retained':field==='guidance'?'Guidance metadata retained': 'Imported encounter retained for explicit application'}</li>)}</ul></section>}
        {!!review.unknown.length&&<section><h4>Additional saved fields</h4><p>Stored with the imported build. This review does not interpret these records.</p><div className="import-review-tree-ids">{review.unknown.map(key=><span key={key}>{key}</span>)}</div></section>}
        <details className="import-review-raw"><summary>Inspect validated build JSON</summary><pre>{JSON.stringify(candidate,(key,value)=>key==='xml'&&Array.isArray(value)?'Original source XML retained':value,2)}</pre></details>
      </div>}
    </div>
  </section>;
}
