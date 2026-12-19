import {adaptPoe2Build,type Poe2CalculationData} from './calculations-adapter.ts'
import {evaluatePoe2} from '../../../../calculation-engine/poe2/provider.ts'
import {isPoe2MetricAuthoritative} from '../../../../calculation-engine/poe2/engine.ts'
import type {Poe2DamageType} from '../../../../calculation-engine/poe2/index.ts'
import type {Poe2EnemyInput} from '../../../../calculation-engine/poe2/model.ts'
import type {Build} from './platform.ts'
import {mappingIssueAffectsCalculation,mappingStatusFor,type MappingIssue} from './interop/report.ts'

export function shift(a:number|null,b:number|null,points=false){
 if(a===null||b===null||!Number.isFinite(a)||!Number.isFinite(b)) return null
 return {delta:b-a, relative:points||!a?null:(b-a)/Math.abs(a)*100}
}
export function evaluateBuild(build:Build,data:Poe2CalculationData,penalty?:number,enemy?:number,incomingHit?:Parameters<typeof adaptPoe2Build>[2],enemyContext?:Pick<Poe2EnemyInput,'accuracy'|'evasion'|'distanceMeters'>){
 const adapted=adaptPoe2Build(build,data,incomingHit)
 const source=build.pobSource as {omissions?:unknown;report?:{issues?:unknown}}|undefined
 const reportIssues=source?.report?.issues
 const unresolved:MappingIssue[]=Array.isArray(reportIssues)
  ?reportIssues.filter((issue):issue is MappingIssue=>Boolean(issue&&typeof issue==='object'&&!Array.isArray(issue)))
  :Array.isArray(source?.omissions)?source.omissions.map((message,index)=>{
   const text=String(message),status=mappingStatusFor(text)
   return {domain:'source',path:`/omissions/${index+1}`,status,message:text,affectsCalculation:status==='unsupported'||status==='invalid'}
  }):[]
 const material=unresolved.filter(mappingIssueAffectsCalculation).map(issue=>issue.message)
 const enemyInput={...(adapted.enemy??{}),...(enemyContext?.accuracy===undefined?{}:{accuracy:enemyContext.accuracy}),...(enemyContext?.evasion===undefined?{}:{evasion:enemyContext.evasion}),...(enemyContext?.distanceMeters===undefined?{}:{distanceMeters:enemyContext.distanceMeters}),resistances:{...(adapted.enemy?.resistances??{}),...(enemy===undefined?{}:{fire:enemy,cold:enemy,lightning:enemy,chaos:enemy})}}
 const input={...adapted,resistancePenalty:penalty??adapted.resistancePenalty??0,
 sources:material.length?[...adapted.sources,{id:'pob-source',kind:'configuration' as const,modifiers:[],unsupported:material}]:adapted.sources,
 enemy:enemyInput}
 return {input,...evaluatePoe2(input)}
}

export function comparisonGate(
 beforeBuild:Build,
 afterBuild:Build,
 before:ReturnType<typeof evaluateBuild>,
 after:ReturnType<typeof evaluateBuild>,
 sameEncounter=true,
){
 const selected=(build:Build)=>Array.isArray(build.poe2Skills)
  ?(build.poe2Skills as Record<string,unknown>[]).find(group=>group.selected===true&&(group.weaponSet??1)===(build.weaponSet??1))
  :undefined
 const beforeSkill=selected(beforeBuild),afterSkill=selected(afterBuild)
 const sameSet=before.input.weaponSet===after.input.weaponSet
 const sameSkill=Boolean(beforeSkill&&afterSkill&&beforeSkill.skillId===afterSkill.skillId)
 const samePart=(beforeSkill?.skillPart??1)===(afterSkill?.skillPart??1)
 const canCompare=sameEncounter&&sameSet&&sameSkill&&samePart
 const canCompareMetric=(metricId:string)=>{
  const needsSkillContext=metricId.startsWith('offence.')||metricId==='defences.outgoingChanceToHit'
  const contextMatches=sameEncounter&&sameSet&&(!needsSkillContext||(sameSkill&&samePart))
  return contextMatches&&isPoe2MetricAuthoritative(before.result,metricId)&&isPoe2MetricAuthoritative(after.result,metricId)
 }
 const canCompareOffence=Boolean(before.result.offence&&after.result.offence)&&canCompareMetric('offence.dps')
 const reason=!sameEncounter?'Encounter inputs differ; deltas are unavailable.'
  :!sameSet?'Different weapon sets. Deltas are unavailable.'
  :!sameSkill?'Selected skills differ; offence deltas are unavailable.'
  :!samePart?'Selected skill parts differ; offence deltas are unavailable.'
  :undefined
 const offenceReason=canCompare&&!canCompareOffence
  ?[before.result.validity['offence.dps'],after.result.validity['offence.dps']]
    .flatMap(validity=>validity?.reasons??[]).filter((value,index,rows)=>rows.indexOf(value)===index).join(' ')
    ||'Offence inputs or mechanics are unresolved; offence deltas are suppressed.'
  :undefined
 return {canCompare,canCompareMetric,canCompareOffence,sameSet,sameSkill,samePart,reason,offenceReason}
}

export function sweep({input}:ReturnType<typeof evaluateBuild>,type:Poe2DamageType,amount:number){
 if(!Number.isFinite(amount)||amount<=0||amount>1e9) throw Error('Invalid hit size')
 return Array.from({length:20},(_,i)=>{
 const raw=amount*((i+1)/(amount>5e8?20:10))
 const result=evaluatePoe2({...input,incomingHit:{damage:{[type]:raw}}}).result
 const validity=result.validity['incomingHit.afterDefences']
 const trusted=isPoe2MetricAuthoritative(result,'incomingHit.afterDefences')
 const taken=trusted&&!(type==='physical'&&result.resources.armour.value===null)
  ?result.incomingHit?.afterDefences??null:null
 return {raw,taken,reduction:taken===null?null:100*(1-taken/raw),trusted,reason:validity?.reasons.join(' ')}
 })
}
