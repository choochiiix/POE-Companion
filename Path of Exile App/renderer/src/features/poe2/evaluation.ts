import {adaptPoe2Build,type Poe2CalculationData} from './calculations-adapter.ts'
import {evaluatePoe2} from '../../../../calculation-engine/poe2/provider.ts'
import {isPoe2MetricAuthoritative} from '../../../../calculation-engine/poe2/engine.ts'
import {evaluatePoe2Phase4Eligibility} from '../../../../calculation-engine/poe2/eligibility.ts'
import type {Poe2DamageType} from '../../../../calculation-engine/poe2/index.ts'
import type {Poe2EnemyInput} from '../../../../calculation-engine/poe2/model.ts'
import type {Build} from './platform.ts'
import {mappingIssueAffectsCalculation,mappingStatusFor,type MappingIssue} from './interop/report.ts'
import {derivePoe2BuildLegality} from './build-legality.ts'

export function shift(a:number|null,b:number|null,points=false){
 if(a===null||b===null||!Number.isFinite(a)||!Number.isFinite(b)) return null
 return {delta:b-a, relative:points||!a?null:(b-a)/Math.abs(a)*100}
}

function canonical(value:unknown):unknown{
 if(Array.isArray(value)) return value.map(canonical)
 if(value&&typeof value==='object') return Object.fromEntries(Object.keys(value as Record<string,unknown>).sort().map(key=>[key,canonical((value as Record<string,unknown>)[key])]))
 return value
}

function sameValue(a:unknown,b:unknown){return JSON.stringify(canonical(a))===JSON.stringify(canonical(b))}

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
 const evaluated=evaluatePoe2(input)
 const legalityBuild={...build,
  ...(input.character?.className?{className:input.character.className}:{}),
  ...(input.character?.level?{level:input.character.level}:{}),
  ...(input.weaponSet?{weaponSet:input.weaponSet}:{})}
 const legality=derivePoe2BuildLegality(legalityBuild,data,evaluated.result)
 const selected=Array.isArray(build.poe2Skills)
  ?(build.poe2Skills as Record<string,unknown>[]).find(group=>group.selected===true&&(group.weaponSet??1)===(build.weaponSet??1))
  :undefined
 const activeSet=input.weaponSet??1
 const groups=Array.isArray(build.poe2Skills)?build.poe2Skills as Record<string,unknown>[]:[]
 const reservationSkills=evaluated.result.reservation.groups.map(row=>{
  const group=groups.find(candidate=>candidate.skillId===row.skillId&&candidate.enabled!==false&&
   (candidate.weaponSet??1)===activeSet)
  return {skillId:row.skillId,level:row.level,
   supportIds:Array.isArray(group?.supports)?group.supports.filter((id):id is string=>typeof id==='string'):[]}
 }).sort((a,b)=>`${a.skillId}:${a.level}`.localeCompare(`${b.skillId}:${b.level}`))
 const context={className:input.character?.className,
  level:input.character?.level,
  resistancePenalty:input.resistancePenalty,
  skillId:typeof selected?.skillId==='string'?selected.skillId:undefined,
  skillPart:typeof selected?.skillPart==='number'?selected.skillPart:1,
  supportIds:Array.isArray(selected?.supports)?selected.supports.filter((id):id is string=>typeof id==='string'):[],
  reservationSkills}
 return {input,...evaluated,legality,context}
}

export function evaluateBuildMetricEligibility(
 evaluation:ReturnType<typeof evaluateBuild>,
 metricId:string,
 comparisonContextMatches=true,
){
 return evaluatePoe2Phase4Eligibility({result:evaluation.result,metricId,legality:evaluation.legality,
  comparisonContextMatches,context:evaluation.context})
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
 const sameCharacter=before.input.character?.className===after.input.character?.className&&
  before.input.character?.level===after.input.character?.level
 const sameCampaign=sameValue(before.input.campaignRewards??{},after.input.campaignRewards??{})
 const samePenalty=(before.input.resistancePenalty??0)===(after.input.resistancePenalty??0)
 const sameEnemy=sameValue(before.input.enemy??{},after.input.enemy??{})
 const sameIncomingHit=sameValue(before.input.incomingHit??null,after.input.incomingHit??null)
 const sameEncounterContext=sameEncounter&&samePenalty&&sameCampaign&&sameEnemy&&sameIncomingHit&&sameCharacter
 const canCompare=sameEncounterContext&&sameSet&&sameSkill&&samePart
 const canCompareMetric=(metricId:string)=>{
  const needsSkillContext=metricId.startsWith('offence.')||metricId==='defences.outgoingChanceToHit'
  const needsCampaignContext=metricId.startsWith('attributes.')||metricId==='resources.life'||metricId==='resources.mana'||
   metricId==='resources.spirit'||metricId.startsWith('reservation.')||metricId.startsWith('resistances.')||
   metricId.startsWith('offence.')||metricId==='defences.playerAccuracy'||metricId==='defences.outgoingChanceToHit'||
   metricId==='incomingHit.afterDefences'
  const needsPenalty=metricId.startsWith('resistances.')||metricId==='incomingHit.afterDefences'
  const needsEnemy=metricId.startsWith('offence.')||metricId==='defences.outgoingChanceToHit'||metricId==='defences.playerAccuracy'
  const needsIncomingHit=metricId==='incomingHit.afterDefences'
  const knownMetric=needsCampaignContext||metricId.startsWith('resources.')||metricId==='defences.playerAccuracy'||
   metricId==='defences.playerEvasion'||metricId==='defences.outgoingChanceToHit'||metricId==='defences.incomingChanceToHit'||
   metricId==='defences.chanceToEvadeIncomingHit'||metricId==='incomingHit.afterDefences'
  const contextMatches=sameEncounter&&sameCharacter&&sameSet&&knownMetric&&
   (!needsCampaignContext||sameCampaign)&&(!needsPenalty||samePenalty)&&(!needsEnemy||sameEnemy)&&
   (!needsIncomingHit||sameIncomingHit)&&(!needsSkillContext||(sameSkill&&samePart))
  return contextMatches&&evaluateBuildMetricEligibility(before,metricId).status==='eligible'&&
   evaluateBuildMetricEligibility(after,metricId).status==='eligible'
 }
 const canCompareOffence=Boolean(before.result.offence&&after.result.offence)&&canCompareMetric('offence.dps')
 const reason=!sameEncounterContext?'Character, campaign, or encounter inputs differ; deltas are unavailable.'
  :!sameSet?'Different weapon sets. Deltas are unavailable.'
  :!sameSkill?'Selected skills differ; offence deltas are unavailable.'
  :!samePart?'Selected skill parts differ; offence deltas are unavailable.'
  :undefined
 const offenceReason=canCompare&&!canCompareOffence
  ?[before,after]
    .flatMap(evaluation=>evaluateBuildMetricEligibility(evaluation,'offence.dps').reasons)
    .filter((value,index,rows)=>rows.indexOf(value)===index).join(' ')
    ||'Offence inputs or mechanics are unresolved; offence deltas are suppressed.'
  :undefined
 return {canCompare,canCompareMetric,canCompareOffence,sameEncounterContext,sameSet,sameSkill,samePart,reason,offenceReason}
}

export function sweep(evaluation:ReturnType<typeof evaluateBuild>,type:Poe2DamageType,amount:number){
 if(!Number.isFinite(amount)||amount<=0||amount>1e9) throw Error('Invalid hit size')
 return Array.from({length:20},(_,i)=>{
 const raw=amount*((i+1)/(amount>5e8?20:10))
 const result=evaluatePoe2({...evaluation.input,incomingHit:{damage:{[type]:raw}}}).result
 const validity=result.validity['incomingHit.afterDefences']
 const trusted=isPoe2MetricAuthoritative(result,'incomingHit.afterDefences',evaluation.legality,evaluation.context)
 const taken=trusted&&!(type==='physical'&&result.resources.armour.value===null)
  ?result.incomingHit?.afterDefences??null:null
 const eligibility=evaluatePoe2Phase4Eligibility({result,metricId:'incomingHit.afterDefences',
  legality:evaluation.legality,context:evaluation.context})
 return {raw,taken,reduction:taken===null?null:100*(1-taken/raw),trusted,
  reason:[...(validity?.reasons??[]),...eligibility.reasons].filter((value,index,rows)=>rows.indexOf(value)===index).join(' ')}
 })
}
