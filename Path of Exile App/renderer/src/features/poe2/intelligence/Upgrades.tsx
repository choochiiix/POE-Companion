import { resolveSelectedSkillGroup } from '../selected-skill-group.ts';
import {useEffect,useRef,useState} from 'react'
import {Button} from '@/components/ui/button'
import {Comparison,fmt} from '../Comparison'
import type {Build} from '../platform'
import type {SkillsSnapshot} from '../skills-types'
import type {Poe2TreeData} from '../tree-types'
import type {Poe2CalculationData} from '../calculations-adapter'
import {supportAssessment} from '../skills-model'
import {equipmentPatch,getEquippedItem} from '../character-model'
import {comparisonGate,evaluateBuild} from '../evaluation'
import {issues} from './audit'
import {assessment} from './constraints'
import {pathEdits} from './paths'
import {useLab} from './lab'
import {reservation} from './reservation'
import {evaluateBuildMetricEligibility} from '../evaluation'

type Edit={build:Build,label:string,cost:number}
type Result=Edit & {gain:number,reasons:string[],index:number}
export function Upgrades({data}:{data:Poe2CalculationData}){
 const lab=useLab()
 const {build,encounter}=lab
 const [results,show]=useState<Result[]>([])
 const [running,run]=useState(false)
 const [filter,setFilter]=useState<'all'|'passed'|'blocked'>('all')
 const [notice,say]=useState('')
 const timer=useRef<number>(0)
 useEffect(()=>{
   show([]);run(false);say('');setFilter('all')
   return ()=>clearTimeout(timer.current)
 },[build,encounter,lab.id,data])
 const skills=data.skills as SkillsSnapshot
 const spirit=reservation(build,skills)
 function start(){
  show([]);run(true);say('');setFilter('all')
  try{
   const paths=pathEdits(build,data.tree as Poe2TreeData)
   const edits:Edit[]=paths.map(p=>({...p,label:'Path '+p.path.join(' > ')}))
   const groups:Build[]=Array.isArray(build.poe2Skills)?build.poe2Skills:[]
   const group=resolveSelectedSkillGroup(groups,Number(build.weaponSet??1)) as Build|undefined
   const active=skills.gems.find(g=>g.id===group?.skillId)
   const supports=group?.supports
   if(group&&active&&Array.isArray(supports)&&supports.length){
     const eligible=skills.gems.filter(g=>g.kind==='support'&&g.selectable&&!supports.includes(g.id)&&
       ['eligible','recommended'].includes(supportAssessment(active,g,skills.skillTypes).state))
     for(const gem of eligible.slice(0,20)){
       const replacement={...group,supports:[gem.id,...supports.slice(1)]}
       edits.push({label:'First support to '+gem.name,cost:0,build:{...build,poe2Skills:groups.map(g=>g===group?replacement:g)}})
     }
   }
   for(const e of lab.entries.filter(e=>e.id!==lab.id).slice(0,10)){
     const item=getEquippedItem(e.build,'ring-one',1)
     if(item)edits.push({label:'Ring 1 from '+e.name,cost:0,build:{...build,...equipmentPatch(build,'ring-one',1,item)}})
   }
   const evaluate=(b:Build)=>evaluateBuild(b,data,encounter.penalty,encounter.enemy,undefined,encounter)
   const beforeEvaluation=evaluate(build)
   const before=beforeEvaluation.result
   let i=0
   function step(){
     if(i===edits.length){run(false);say(i ? i+' checked.' : 'No candidates. Add a skill with supports, plan a path or save an alternate ring.');return}
     const edit=edits[i++]
     try{
       const afterEvaluation=evaluate(edit.build)
       const after=afterEvaluation.result
       const reasons=assessment(before,after,edit.cost,beforeEvaluation,afterEvaluation)
       const comparable=comparisonGate(build,edit.build,beforeEvaluation,afterEvaluation).canCompareMetric('offence.dps')
       if(!comparable)reasons.push('Hit DPS inputs or eligibility do not permit a comparable result.')
       const candidateGroup=resolveSelectedSkillGroup(edit.build.poe2Skills,afterEvaluation.input.weaponSet??1)
       const baselineGroup=resolveSelectedSkillGroup(build.poe2Skills,beforeEvaluation.input.weaponSet??1)
       if(beforeEvaluation.input.weaponSet!==afterEvaluation.input.weaponSet||candidateGroup?.skillId!==baselineGroup?.skillId||candidateGroup?.skillPart!==baselineGroup?.skillPart)
         reasons.push('Weapon set, selected skill, or skill part changed; hit DPS cannot be compared.')
       if(beforeEvaluation.input.skill?.kind==='attack'&&
          (before.offence?.chanceToHit===null||after.offence?.chanceToHit===null))
         reasons.push('Attack hit chance is unavailable; a DPS gain cannot be verified.')
       if(!active||!group||!Number.isFinite(group.level)||!Number.isFinite(build.level))reasons.push('Missing skill or level.')
       const reserve=reservation(edit.build,skills)
       if(reserve.unknown.length||reserve.used===null||reserve.used>(after.resources.spirit.value??0))reasons.push('Spirit is insufficient or unknown.')
       const reservationEligibility=evaluateBuildMetricEligibility(afterEvaluation,'reservation.remaining')
       if(reservationEligibility.status!=='eligible')
         reasons.push(`Remaining Spirit is not eligible: ${reservationEligibility.reasons.join(' ')||'reward or reservation inputs are unresolved'}`)
       reasons.push(...issues(edit.build,after).map(r=>r.text))
       const gain=comparable&&evaluateBuildMetricEligibility(beforeEvaluation,'offence.dps').status==='eligible'&&
         evaluateBuildMetricEligibility(afterEvaluation,'offence.dps').status==='eligible'&&
         typeof before.offence?.dps==='number'&&typeof after.offence?.dps==='number'
        ?after.offence.dps-before.offence.dps:NaN
       show(rows=>[...rows,{...edit,gain,reasons,index:i}].sort((a,b)=>a.reasons.length-b.reasons.length||b.gain-a.gain))
     }catch{show(rows=>[...rows,{...edit,gain:NaN,reasons:['Unavailable calculation'],index:i}])}
     timer.current=window.setTimeout(step,0)
   }
   step()
  }catch(e){run(false);say(String(e))}
 }
 const passed = results.filter(row => !row.reasons.length).length;
 const visible = results.filter(row => filter === 'all' || (filter === 'passed') === !row.reasons.length);
 return <details className="doctor-upgrades">
   <summary>Find upgrades / hit DPS</summary>
   <div className="upgrade-limits">
     <span>3,000+ Life</span><span>75%+ elemental resists</span><span>Up to 5 points</span>
   </div>
   <p>Unknown requirements block approval. Checks up to 20 paths, 20 first-support swaps and 10 other builds.</p>
   <p>Spirit reserved {spirit.used ?? 'unknown'}{spirit.unknown.length ? ' plus unresolved ' + spirit.unknown.join(', ') : ''}</p>
   <div className="experiment-actions">
     <Button disabled={running} onClick={start}>Check bounded upgrades</Button>
     {running && <Button variant="outline" onClick={() => {
       clearTimeout(timer.current); run(false); say('Cancelled.');
     }}>Cancel search</Button>}
     <span role="status">{running ? 'Checking…' : notice} {!!results.length && !running && passed + ' passed.'}</span>
   </div>
   {!!results.length && <div role="group" className="experiment-actions" aria-label="Filter upgrade results">
     {(['all', 'passed', 'blocked'] as const).map(key =>
       <Button key={key} size="sm" variant="ghost" aria-pressed={filter === key} onClick={() => setFilter(key)}>
         {key === 'all' ? 'All · ' + results.length : key === 'passed' ? 'Passed · ' + passed : 'Blocked · ' + (results.length - passed)}
       </Button>)}
   </div>}
   {!running && !!results.length && !visible.length && <p>No {filter} candidates.</p>}
   {visible.map(row => <details className="upgrade-result" key={row.index}>
     <summary>
       <strong>{row.label}</strong>
       <span>{row.cost} {row.cost === 1 ? 'point' : 'points'}</span>
       <span className={row.reasons.length ? 'upgrade-blocked' : 'doctor-met'}>
         {row.reasons.length ? 'Blocked' : 'Pass'}
       </span>
       <span>{Number.isFinite(row.gain) ? 'Δ DPS ' + (row.gain > 0 ? '+' : '') + fmt(row.gain) : 'DPS unavailable'}</span>
     </summary>
     {row.reasons.length ? <ul>{[...new Set(row.reasons)].map(reason => <li key={reason}>{reason}</li>)}</ul> : <>
       <Comparison before={build} after={row.build}/>
       <Button onClick={() => {
         try {
           lab.create(row.label.slice(0, 120), { ...row.build, experiment: {
             baselineId: lab.id, encounter, objective: 'Hit DPS', cost: row.cost,
             gain: row.gain, provider: 'companion-subset v2',
           } });
         } catch (error) { say(String(error)); }
       }}>Open independent experiment</Button>
     </>}
   </details>)}
 </details>
}
