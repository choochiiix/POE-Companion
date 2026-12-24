import { useMemo, useState } from 'react';
import { SpringSelect } from '@/components/ui/spring-select';
import { Button } from '@/components/ui/button';
import type { Build } from '../platform';
import type { SkillRecord } from '../theory-data';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff';
import { currentCurvePart } from './power-curve-model';
import { dossierProperties, equipmentLevelSources, levelBreakpoints, qualityBreakpoints, type DossierProperty } from './dossier-model';
import './dossier.css';

const display = (n: number | null | undefined) => n == null ? '—' : new Intl.NumberFormat(undefined,{maximumFractionDigits:6}).format(n);
const signed = (n: number | null) => n === null ? '—' : (n > 0 ? '+' : '') + display(n);
function NativeChart({property, level}: {property:DossierProperty;level:number|undefined}) {
  const W=640,H=165,L=64,R=24,T=17,B=30;
  const low=Math.min(...property.points.flatMap(point=>point.value===null?[]:[point.value]));
  const high=Math.max(...property.points.flatMap(point=>point.value===null?[]:[point.value]));
  const first=property.points[0]!.level,last=property.points.at(-1)!.level;
  const x=(n:number)=>L+(n-first)/Math.max(1,last-first)*(W-L-R);
  const y=(n:number)=>H-B-(n-low)/Math.max(1,high-low)*(H-T-B);
  const ticks=[...new Set([low,low+(high-low)/2,high])];
  const steps=[...new Set([first,...property.points.filter(row=>row.level%5===0).map(row=>row.level),last])];
  return <svg viewBox={'0 0 '+W+' '+H} role="img" aria-label={property.label+' by exact level, raw source units'} className="dossier-chart">
    <rect x={L} y={T} width={W-L-R} height={H-T-B} className="dossier-chart-bg"/>
    {ticks.map(value=><g key={value}><line x1={L} x2={W-R} y1={y(value)} y2={y(value)} className="dossier-gridline"/>
      <text x={L-5} y={y(value)+4} textAnchor="end">{display(value)}</text></g>)}
    {steps.map(value=><text key={value} x={x(value)} y={H-B+17} textAnchor="middle">{value}</text>)}
    {level !== undefined && property.points.some(row=>row.level===level) && <line x1={x(level)} x2={x(level)} y1={T} y2={H-B} className="dossier-current"/>}
    {property.points.map((point,index)=>{
      const previous=property.points[index-1];
      return point.value!==null&&previous?.value!=null&&point.level===previous.level+1?
        <line key={point.level} x1={x(previous.level)} x2={x(point.level)} y1={y(previous.value)} y2={y(point.value)} className="dossier-series"/>:null;
    })}
    {property.points.map(point=>point.value===null?null:<circle key={point.level} cx={x(point.level)} cy={y(point.value)} r={level===point.level?4:2.5} className="dossier-point">
      <title>Level {point.level}: {display(point.value)}</title></circle>)}
    <text x={W/2} y={H-1} textAnchor="middle">Source level</text>
  </svg>;
}

export function SkillDossier({skill,group,build}: {skill:SkillRecord;group:SkillGroupSave;build?:Build}) {
  const [open,setOpen]=useState(false);
  return <details className="skill-dossier" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary><div><strong>Skill source dossier</strong><small>Native stats, level changes and quality display breakpoints</small></div><span>{open?'Collapse':'Explore'}</span></summary>
    {open&&<DossierView key={JSON.stringify([skill.id,group.skillDefinitionId,group.statSetId,group.skillPart])} skill={skill} group={group} build={build}/>}
  </details>;
}

function DossierView({skill,group,build}: {skill:SkillRecord;group:SkillGroupSave;build?:Build}) {
  const part=currentCurvePart(skill,group);
  const [choice,setChoice]=useState('');
  const [filter,setFilter]=useState('changes');
  const [level,setLevel]=useState<number>();
  const properties=useMemo(()=>part?dossierProperties(part.set):[],[part?.set]);
  const metric=properties.find(row=>row.id===choice)??properties.find(row=>row.group==='Native source stat IDs'&&row.points.some((point,index)=>index>0&&point.value!==row.points[index-1]!.value))??properties[0];
  const levels=part?.set.levels??[];
  const row=levels.find(candidate=>candidate.level===(level??group.level));
  const quality=skill.qualityApplicable&&row?qualityBreakpoints(part!.set,row,skill.maxQuality):[];
  const equipment=build?equipmentLevelSources(build,group.weaponSet??1):[];
  const current=metric?.points.find(point=>point.level===group.level);
  const qualitySelection=typeof group.quality==='number'&&Number.isSafeInteger(group.quality)&&group.quality>=0&&group.quality<=skill.maxQuality?group.quality:undefined;
  if(!part)return <div className="dossier-body"><p role="status">Grant or source part is ambiguous. Choose an exact grant and part in Skill context before inspecting its records.</p><small>Known grants {skill.grantIds.join(' · ') || 'Unavailable'}</small></div>;
  const breaks=metric?levelBreakpoints(metric):[];
  return <div className="dossier-body">
    <div className="dossier-identity"><div><small>Gem record</small><strong>{skill.name}</strong><code>{skill.id}</code></div>
      <div><small>Definition / stat set</small><strong>{part.definition.id}</strong><code>{part.set.id}</code></div>
      <div><small>Configured level / quality</small><strong>{group.level??'Unknown'} · {group.quality??'Unknown'}%</strong><small>{levels.length} source rows · Natural cap {skill.card?.naturalMax??'Unknown'}</small></div></div>
    <p className="dossier-note">Raw IDs and stored values use the pinned source units. They can be internal flags, timing units or coefficients. This view contains no calculated damage or build scaling.</p>
    {metric&&<>
      <label>Native property<SpringSelect aria-label="Dossier property" value={metric.id} onChange={e=>setChoice(e.target.value)}>
        {[...new Set(properties.map(row=>row.group))].map(group=><optgroup key={group} label={group}>{properties.filter(row=>row.group===group).map(prop=><option key={prop.id} value={prop.id}>{prop.label}</option>)}</optgroup>)}
      </SpringSelect></label>
      <div className="dossier-metric"><strong>{display(current?.value)}</strong><small>Configured source level {group.level??'Unknown'} · {metric.label}</small></div>
      <NativeChart property={metric} level={group.level}/>
      <div className="dossier-table-head"><h4>Recorded level changes</h4><div className="dossier-filters">
        <Button size="sm" variant={filter==='changes'?'secondary':'outline'} onClick={()=>setFilter('changes')}>Changes only</Button>
        <Button size="sm" variant={filter==='all'?'secondary':'outline'} onClick={()=>setFilter('all')}>Every row</Button></div></div>
      <div className="dossier-table" role="table" aria-label="Native level scaling table">
        <div role="row" className="dossier-th"><span role="columnheader">Level</span><span role="columnheader">Raw value</span><span role="columnheader">Previous</span><span role="columnheader">Δ</span><span role="columnheader">Record</span></div>
        {breaks.filter(point=>filter==='all'||point.change!=='Same').map(point=><button role="row" key={point.level} onClick={()=>setLevel(point.level)} data-current={group.level===point.level}>
          <span role="cell">{point.level}</span><b role="cell">{display(point.value)}</b><span role="cell">{display(point.prior)}</span><b role="cell">{signed(point.delta)}</b><span role="cell">{point.change}</span></button>)}
      </div>
    </>}
    <label>Inspect source row<SpringSelect aria-label="Dossier inspect source level" value={row?.level??''} onChange={e=>setLevel(Number(e.target.value))}>
      {!row&&<option value="">Choose recorded level</option>}{levels.map(row=><option key={row.level} value={row.level}>Level {row.level}</option>)}
    </SpringSelect></label>
    {row&&<details className="dossier-lines"><summary>Level {row.level} exact translated lines · {row.statLines.length}</summary>
      {row.statLines.map((line,i)=><article key={i}><strong>{line.text||'Untranslated source line'}</strong><small>{(line.sourceIds??Object.keys(line.valuesById??{})).join(' · ')}</small></article>)}
    </details>}
    {!!part.set.staticLines?.length&&<details className="dossier-lines"><summary>Static source effects · {part.set.staticLines.length}</summary>
      {part.set.staticLines.map((line,i)=><article key={i}><span>{line.text||'Untranslated source line'}</span><small>{(line.sourceIds??Object.keys(line.valuesById??{})).join(' · ')}</small></article>)}
    </details>}
    <section className="dossier-quality"><h4>Quality display breakpoints {row&&'· level '+row.level}</h4>
      {!quality.length&&<p className="dossier-note">{skill.qualityApplicable?'No ordinary quality lines at the inspected source row.':'Quality is not applicable to this gem.'}</p>}
      {quality.map(line=><details key={line.index} className="dossier-lines">
        <summary>{line.usable?line.points.find(point=>point.quality===qualitySelection)?.text??line.changes[0]?.text:line.template||'Untranslated quality row'}</summary>
        <small>{line.ids.join(' · ')}</small>
        {Object.entries(line.rates).map(([id,value])=><small key={id}>{id} · Stored coefficient {value}</small>)}
        {line.usable?<div className="dossier-breaks">{line.changes.map(point=><article key={point.quality}><b>{point.quality}%</b><span>{point.text}</span></article>)}</div>:<p className="dossier-note">This quality translation is unavailable; raw source coefficients shown.</p>}
      </details>)}
      {!!part.set.alternateQualityLines.length&&<details className="dossier-lines"><summary>Alternate quality source rows · applicability unresolved</summary>
        {part.set.alternateQualityLines.map((line,i)=><article key={i}>{line.text||'Untranslated source line'}<small>{(line.sourceIds??Object.keys(line.valuesById??{})).join(' · ')}</small></article>)}</details>}
      <small>Quality text uses the existing source formatter, with displayed breakpoints only. Alternate quality rows require explicit supported semantics.</small>
    </section>
    <section className="dossier-sources"><h4>Gem and equipment provenance</h4>
      <small>Grant IDs · {skill.grantIds.join(' · ')||'Unavailable'}</small><small>Source types · {part.definition.types.join(' · ')||'Unavailable'}</small>
      <small>Weapon restrictions · {part.definition.weaponRestrictions.join(' · ')||'None recorded'}</small>
      {!!part.set.translationFile&&<small>Translation file · {part.set.translationFile}</small>}
      <p className="dossier-note">{build?'Gem-level and grant source lines from staged equipment set '+(group.weaponSet??1)+'. Applicability and effective level still depend on the calculation adapter.':'Staged equipment context was unavailable.'}</p>
      {build&&!equipment.length&&<small>No matching level-related source text or explicit item skill grants found.</small>}
      {equipment.map(item=><details className="dossier-lines" key={item.slot}><summary>{item.slot} · {String(item.name)}</summary>
        {item.rows.map((row,i)=><article key={i}>{row.text}<small>{row.ids.join(' · ')}</small></article>)}
        {item.grants&&<article><small>Recorded skill grant</small><code>{JSON.stringify(item.grants)}</code></article>}</details>)}
    </section>
  </div>;
}
