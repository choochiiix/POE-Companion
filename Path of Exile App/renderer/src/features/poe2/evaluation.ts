import { resolveSelectedSkillGroup } from './selected-skill-group.ts';
import {adaptPoe2Build,type Poe2CalculationData} from './calculations-adapter.ts'
import {evaluatePoe2} from '../../../../calculation-engine/poe2/provider.ts'
import {isPoe2MetricAuthoritative} from '../../../../calculation-engine/poe2/engine.ts'
import {evaluatePoe2Phase4Eligibility} from '../../../../calculation-engine/poe2/eligibility.ts'
import type {Poe2DamageType} from '../../../../calculation-engine/poe2/index.ts'
import type {Poe2EnemyInput} from '../../../../calculation-engine/poe2/model.ts'
import type {Build} from './platform.ts'
import {mappingIssueAffectsCalculation,mappingStatusFor,type MappingIssue} from './interop/report.ts'
import {derivePoe2LegalityEvidence} from './build-legality.ts'
import {normalizeSupportCombatContext,type Phase33EvaluationContext} from './support-combat-context.ts'
import {validateTargetCullingContext,validateNoOtherTargetsContext} from './target-culling-context.ts'

export function normalizePhase33Scenario(value:unknown):Phase33EvaluationContext {
 const row=record(value)
 return {
  targetInCullingRange:validateTargetCullingContext(row?.targetInCullingRange),
  noOtherTargets:validateNoOtherTargetsContext(row?.noOtherTargets),
  supportCombat:normalizeSupportCombatContext(row?.supportCombat),
 }
}

export function shift(a:number|null,b:number|null,points=false){
 if(a===null||b===null||!Number.isFinite(a)||!Number.isFinite(b)) return null
 const delta=b-a
 if(!Number.isFinite(delta)) return null
 const relative=points||!a?null:delta/Math.abs(a)*100
 return {delta, relative:Number.isFinite(relative)?relative:null}
}

function canonical(value:unknown):unknown{
 if(Array.isArray(value)) return value.map(canonical)
 if(value&&typeof value==='object') return Object.fromEntries(Object.keys(value as Record<string,unknown>).sort().map(key=>[key,canonical((value as Record<string,unknown>)[key])]))
 return value
}

function sameValue(a:unknown,b:unknown){return JSON.stringify(canonical(a))===JSON.stringify(canonical(b))}

// This import note is emitted only after the active gem and its linked supports
// have been placed in canonical groups. Their current levels, quality and
// compatibility are validated by the adapter. Other import omissions may
// describe source-only effects that never entered the canonical build.
type RecordValue=Record<string,unknown>

function record(value:unknown):RecordValue|undefined {
 return value&&typeof value==='object'&&!Array.isArray(value)?value as RecordValue:undefined
}

function rows(value:unknown):RecordValue[] {
 return Array.isArray(value)?value.map(record).filter((row):row is RecordValue=>row!==undefined):[]
}

function resolvedGemGroup(group:RecordValue,data:Poe2CalculationData):boolean {
 const skills=record(data.skills)
 const gem=rows(skills?.gems).find(row=>row.id===group.skillId)
 if(!gem||gem.kind!=='active')return false
 const definitions=rows(gem.skillDefinitions)
 const requestedDefinition=typeof group.skillDefinitionId==='string'?group.skillDefinitionId:undefined
 const primary=definitions.filter(definition=>definition.primary===true)
 const definition=requestedDefinition?definitions.find(row=>row.id===requestedDefinition)
  :primary.length===1?primary[0]:definitions.length===1?definitions[0]:undefined
 if(!definition)return false
 const statSets=rows(definition.statSets)
 const requestedSet=typeof group.statSetId==='string'?group.statSetId:undefined
 const part=group.skillPart
 const statSet=requestedSet?statSets.find(row=>row.id===requestedSet)
  :typeof part==='number'?statSets[part-1]:statSets.length===1?statSets[0]:undefined
 if(!statSet)return false
 if(requestedSet&&typeof part==='number'&&statSets[part-1]!==statSet)return false
 return rows(statSet.levels).some(row=>row.level===group.level)
}

function resolvedSupport(group:RecordValue,supportId:string,data:Poe2CalculationData):boolean {
 const supportMetadata=record(group.supportMetadata)
 const metadata=record(supportMetadata?.[supportId])
 if(!metadata||metadata.verified===false||metadata.enabled===false||metadata.quality!==0||!Number.isInteger(metadata.level)||Number(metadata.level)<1)return false
 const gem=rows(record(data.skills)?.gems).find(row=>row.id===supportId)
 if(!gem||gem.kind!=='support')return false
 const definitions=rows(gem.skillDefinitions).filter(definition=>record(definition.supportRules))
 if(definitions.length!==1)return false
 const statSets=rows(definitions[0]?.statSets)
 const requestedSet=typeof metadata.statSetId==='string'?metadata.statSetId:undefined
 const statSet=requestedSet?statSets.find(row=>row.id===requestedSet):statSets.length===1?statSets[0]:undefined
 return !!statSet&&rows(statSet.levels).some(row=>row.level===metadata.level)
}

function isReconciledImportIssue(issue:MappingIssue,build:Build,data:Poe2CalculationData):boolean {
 // A mapped group's part is now validated from the current canonical group.
 // The synthetic group identity includes the original PoB socket-group index.
 // Source-only variant and granted-skill notes do not receive this identity.
 if(issue.domain==='skills'&&/^pob-\d+$/.test(issue.sourceId??'')&&Array.isArray(build.poe2Skills)&&
  build.poe2Skills.every(group=>group&&typeof group==='object'&&typeof group.groupId==='string')){
  const partMatch=/^\S+ part (\d+) is stored only$/.exec(issue.message)
  const supportNote=/^\S+ support levels and quality are preserved but not calculated$/.test(issue.message)
  if(partMatch||supportNote){
   const groups=(build.poe2Skills as Record<string,unknown>[]).filter(group=>
    group.groupId===issue.sourceId||group.groupId===issue.sourceId+'-1'||group.groupId===issue.sourceId+'-2')
   if(!groups.length)return true
   // A replacement can retain the editor's group ID. The historical note
   // describes the original gem, whose identity is the first message token.
   const originalGem=issue.message.split(' ')[0]
   const currentGroups=groups.filter(group=>group.skillId===originalGem)
   if(!currentGroups.length)return true
   if(partMatch){
    const part=Number(partMatch[1])
    return currentGroups.every(group=>group.skillPart!==part||resolvedGemGroup(group,data))
   }
   return currentGroups.every(group=>resolvedGemGroup(group,data)&&Array.isArray(group.supports)&&
    group.supports.every(id=>{
     if(typeof id!=='string')return false
     const metadata=record(record(group.supportMetadata)?.[id])
     return metadata?.enabled===false||resolvedSupport(group,id,data)
    }))
  }
 }
 // New imports attach the PoB inventory ID only to issues from successfully
 // mapped item instances. Keep the issue if that instance survives anywhere
 // in the current equipment, including the alternate weapon set.
 if(issue.domain==='equipment'&&typeof issue.sourceId==='string'&&
  (build.equipment!==undefined||build.weaponSets!==undefined)){
  const containsId=(value:unknown):boolean=>{
   if(!value||typeof value!=='object')return false
   if(Array.isArray(value))return value.some(containsId)
   const row=value as Record<string,unknown>
   if(row.pobItemId===issue.sourceId)return true
   return Object.values(row).some(containsId)
  }
  if(!containsId(build.equipment)&&!containsId(build.weaponSets))return true
 }
 return false
}

export function evaluateBuild(build:Build,data:Poe2CalculationData,penalty?:number,enemy?:number,incomingHit?:Parameters<typeof adaptPoe2Build>[2],enemyContext?:Pick<Poe2EnemyInput,'accuracy'|'evasion'|'distanceMeters'> & Phase33EvaluationContext){
 const phase33Scenario=normalizePhase33Scenario(enemyContext)
 const adapted=adaptPoe2Build(build,data,incomingHit,{...phase33Scenario,
  ...(enemyContext?.distanceMeters!==undefined?{enemyDistanceMeters:enemyContext.distanceMeters}:{})})
 const source=build.pobSource as {omissions?:unknown;report?:{issues?:unknown}}|undefined
 const reportIssues=source?.report?.issues
 const unresolved:MappingIssue[]=Array.isArray(reportIssues)
  ?reportIssues.filter((issue):issue is MappingIssue=>Boolean(issue&&typeof issue==='object'&&!Array.isArray(issue)))
  :Array.isArray(source?.omissions)?source.omissions.map((message,index)=>{
   const text=String(message),status=mappingStatusFor(text)
   return {domain:'source',path:`/omissions/${index+1}`,status,message:text,affectsCalculation:status==='unsupported'||status==='invalid'}
  }):[]
 const material=unresolved.filter(issue=>mappingIssueAffectsCalculation({
  ...issue,affectsCalculation:issue.affectsCalculation??true,
 })&&!isReconciledImportIssue(issue,build,data)).map(issue=>issue.message)
 const enemyInput={...(adapted.enemy??{}),...(enemyContext?.accuracy===undefined?{}:{accuracy:enemyContext.accuracy}),...(enemyContext?.evasion===undefined?{}:{evasion:enemyContext.evasion}),...(enemyContext?.distanceMeters===undefined?{}:{distanceMeters:enemyContext.distanceMeters}),resistances:{...(adapted.enemy?.resistances??{}),...(enemy===undefined?{}:{fire:enemy,cold:enemy,lightning:enemy,chaos:enemy})}}
 const input={...adapted,resistancePenalty:penalty??adapted.resistancePenalty??0,
 sources:material.length?[...adapted.sources,{id:'pob-source',kind:'configuration' as const,modifiers:[],unsupported:material}]:adapted.sources,
 enemy:enemyInput}
 const evaluated=evaluatePoe2(input)
 const {legality,progression}=derivePoe2LegalityEvidence(build,data,evaluated.result,input.skill)
 const selected=resolveSelectedSkillGroup(build.poe2Skills,input.weaponSet??1)
 const enabledSupports=(group:Record<string,unknown>|undefined)=>{
  const metadata=group?.supportMetadata&&typeof group.supportMetadata==='object'&&!Array.isArray(group.supportMetadata)
   ?group.supportMetadata as Record<string,unknown>:{}
  return Array.isArray(group?.supports)?group.supports.filter((id):id is string=>{
   if(typeof id!=='string') return false
   const entry=metadata[id]
   return !(entry&&typeof entry==='object'&&!Array.isArray(entry)&&(entry as Record<string,unknown>).enabled===false)
  }):[]
 }
 const reservationSkills=evaluated.result.reservation.groups.map(row=>{
  return {skillId:row.skillId,level:row.level,supportIds:(row.supports??[]).map(support=>support.id)}
 }).sort((a,b)=>`${a.skillId}:${a.level}`.localeCompare(`${b.skillId}:${b.level}`))
 const context={phase33Scenario,className:input.character?.className,
  progression,
  snapshotId:data.snapshotId, patch:data.patch,
  imported: Boolean(build.pobSource || build.guidanceSource || build.guidance),
  mapping: material.length ? 'incomplete' as const : 'resolved' as const,
  // Retain the selected comparison facts, without save references or the full item catalog.
  selection: selected ? Object.fromEntries(Object.entries(selected).filter(([,value]) =>
    typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string')) : undefined,
  groupId:typeof selected?.groupId === 'string' ? selected.groupId : undefined,
  soleMainGroup:Array.isArray(build.poe2Skills) && build.poe2Skills.length === 1 &&
    typeof selected?.groupId === 'string' && selected.groupId.endsWith(':main'),
  skillInfusion: typeof selected?.skillInfusion === 'string' ? selected.skillInfusion : undefined,
  nearFrostbolt:typeof selected?.nearFrostbolt === 'boolean' ? selected.nearFrostbolt : undefined,
  quality:typeof selected?.quality === 'number' ? selected.quality : undefined,
  gemLevel:typeof selected?.level === 'number' ? selected.level : undefined,
  level:input.character?.level,
  characterIdentityValid:(build.className===undefined||build.className===input.character?.className)&&
   (build.level===undefined||(typeof build.level==='number'&&Number.isInteger(build.level)&&build.level>=1&&build.level<=100&&build.level===input.character?.level)),
  resistancePenalty:input.resistancePenalty,
  skillId:typeof selected?.skillId==='string'?selected.skillId:undefined,
  skillPart:input.skill?.skillPart??(typeof selected?.skillPart==='number'?selected.skillPart:1),
  skillDefinitionId:input.skill?.skillDefinitionId ?? (input.effectWindow?.id === 'ContagionPlayer' ? 'contagion' : undefined),
  statSetId:input.skill?.statSetId ?? input.effectWindow?.id,
  supportIds:enabledSupports(selected),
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

/** Calculate and validate the same canonical build before deciding metric eligibility. */
export function evaluateBuildForMetric(build:Build,data:Poe2CalculationData,metricId:string,
 penalty?:number,enemy?:number,incomingHit?:Parameters<typeof adaptPoe2Build>[2],
 enemyContext?:Pick<Poe2EnemyInput,'accuracy'|'evasion'|'distanceMeters'> & Phase33EvaluationContext){
 const evaluation=evaluateBuild(build,data,penalty,enemy,incomingHit,enemyContext)
 return {evaluation,eligibility:evaluateBuildMetricEligibility(evaluation,metricId)}
}

// Translate known weapon diagnostics for display only. Keep the original evidence intact.
function comparisonMessage(reason:string){
 const message=reason.replace(/^skill:\S+: /,'')
 const range=/^Selected (main-hand|off-hand) weapon-profile: (\w+) damage requires finite endpoints with 0 <= minimum <= maximum\.$/.exec(message)
 const added=/^Selected (main-hand|off-hand) weapon-profile: invalid local added (\w+) damage range\.$/.exec(message)
 const match=range??added
 if(!match)return message
 return `Check the ${match[1]} ${added?'added ':''}${match[2]} damage range. Enter both values at or above zero, with the minimum no higher than the maximum.`
}

export function comparisonGate(
 beforeBuild:Build,
 afterBuild:Build,
 before:ReturnType<typeof evaluateBuild>,
 after:ReturnType<typeof evaluateBuild>,
 sameEncounter=true,
){
 const beforeSkill=resolveSelectedSkillGroup(beforeBuild.poe2Skills,before.input.weaponSet??1)
 const afterSkill=resolveSelectedSkillGroup(afterBuild.poe2Skills,after.input.weaponSet??1)
 const sameSet=(before.input.weaponSet??1)===(after.input.weaponSet??1)
 // A single namespaced main socket has the same role across independent
 // builds. With multiple groups, never substitute another copy of a skill.
 const sameGroup=before.context.groupId===after.context.groupId ||
  before.context.soleMainGroup&&after.context.soleMainGroup
 const sameSkill=Boolean(beforeSkill&&afterSkill&&beforeSkill.skillId===afterSkill.skillId&&sameGroup)
 const samePart=(before.context.skillPart??beforeSkill?.skillPart??1)===(after.context.skillPart??afterSkill?.skillPart??1)&&
  (before.context.skillDefinitionId??beforeSkill?.skillDefinitionId??null)===(after.context.skillDefinitionId??afterSkill?.skillDefinitionId??null)&&
  (before.context.statSetId??beforeSkill?.statSetId??null)===(after.context.statSetId??afterSkill?.statSetId??null)&&
  (beforeSkill?.skillInfusion??null)===(afterSkill?.skillInfusion??null)&&
  (beforeSkill?.nearFrostbolt??null)===(afterSkill?.nearFrostbolt??null)&&
  (beforeSkill?.firstEnemyHit??null)===(afterSkill?.firstEnemyHit??null)&&
  (beforeSkill?.terrainExplosionHitsTarget??null)===(afterSkill?.terrainExplosionHitsTarget??null)&&
  (beforeSkill?.boneCageSingleSpike??null)===(afterSkill?.boneCageSingleSpike??null)&&
  (beforeSkill?.hexblastIsolatedTarget??null)===(afterSkill?.hexblastIsolatedTarget??null)&&
  (beforeSkill?.hexblastCurseReapplied??null)===(afterSkill?.hexblastCurseReapplied??null)&&
  (beforeSkill?.hexblastCurseExpiredFraction??null)===(afterSkill?.hexblastCurseExpiredFraction??null)&&
  (beforeSkill?.frenzyCharges??null)===(afterSkill?.frenzyCharges??null)&&
  (beforeSkill?.powerCharges??null)===(afterSkill?.powerCharges??null)
  &&(beforeSkill?.seals??null)===(afterSkill?.seals??null)
  &&(beforeSkill?.projectileHits??null)===(afterSkill?.projectileHits??null)&&
  (beforeSkill?.fromStealth??null)===(afterSkill?.fromStealth??null)&&
  (beforeSkill?.darknessSpent??null)===(afterSkill?.darknessSpent??null)
 const sameCharacter=before.input.character?.className===after.input.character?.className&&
  before.input.character?.level===after.input.character?.level
 const sameCampaign=sameValue(before.input.campaignRewards??{},after.input.campaignRewards??{})
 const samePenalty=(before.input.resistancePenalty??0)===(after.input.resistancePenalty??0)
 const sameTargetResistances=sameValue(before.input.enemy?.resistances??{},after.input.enemy?.resistances??{})
 const sameTargetEvasion=before.input.enemy?.evasion===after.input.enemy?.evasion
 const sameDistance=before.input.enemy?.distanceMeters===after.input.enemy?.distanceMeters
 const sameAttackTarget=sameTargetEvasion&&sameDistance
 const sameOffenceTarget=sameTargetResistances&&before.input.skill?.kind===after.input.skill?.kind&&
  (before.input.skill?.kind==='spell'||before.input.skill?.kind==='attack'&&sameAttackTarget)
 const sameEnemyAccuracy=before.input.enemy?.accuracy===after.input.enemy?.accuracy
 const sameEnemy=sameTargetResistances&&sameAttackTarget&&sameEnemyAccuracy
 const sameIncomingHit=sameValue(before.input.incomingHit??null,after.input.incomingHit??null)
 const movementConditions=(conditions:readonly string[]|undefined)=>
  ['moving','stationary'].filter(condition=>conditions?.includes(condition))
 const sameMovement=sameValue(movementConditions(before.input.conditions),movementConditions(after.input.conditions))
 const sameScenario=sameValue(before.context.phase33Scenario,after.context.phase33Scenario)
 const sameEncounterContext=sameEncounter&&samePenalty&&sameCampaign&&sameEnemy&&sameIncomingHit&&sameCharacter&&sameMovement&&sameScenario
 const sameSnapshot=before.context.snapshotId===after.context.snapshotId&&before.context.patch===after.context.patch
 const canCompare=sameSnapshot&&sameEncounterContext&&sameSet&&sameSkill&&samePart
 const canCompareMetric=(metricId:string)=>{
  const needsSkillContext=metricId.startsWith('offence.')||metricId==='defences.outgoingChanceToHit'
  const needsCampaignContext=metricId.startsWith('attributes.')||metricId==='resources.life'||metricId==='resources.mana'||
   metricId==='resources.spirit'||metricId.startsWith('reservation.')||metricId.startsWith('resistances.')||
   metricId.startsWith('offence.')||metricId==='defences.playerAccuracy'||metricId==='defences.outgoingChanceToHit'||
   metricId==='incomingHit.afterDefences'
  const needsPenalty=metricId.startsWith('resistances.')||metricId==='incomingHit.afterDefences'
  const needsOffenceTarget=metricId.startsWith('offence.')
  const needsAttackTarget=metricId==='defences.outgoingChanceToHit'
  const needsEnemyAccuracy=metricId==='defences.incomingChanceToHit'||metricId==='defences.chanceToEvadeIncomingHit'
  const needsIncomingHit=metricId==='incomingHit.afterDefences'
  const knownMetric=needsCampaignContext||metricId.startsWith('resources.')||metricId==='defences.playerAccuracy'||
   metricId==='defences.playerEvasion'||metricId==='defences.outgoingChanceToHit'||metricId==='defences.incomingChanceToHit'||
   metricId==='defences.chanceToEvadeIncomingHit'||metricId==='incomingHit.afterDefences'
  const alignedScenario = !needsSkillContext || sameScenario
  const alignedTarget = metricId === 'offence.dotPerSecond'
   ? before.input.enemy?.resistances?.chaos === after.input.enemy?.resistances?.chaos : sameOffenceTarget
  const contextMatches=sameEncounter&&sameCharacter&&sameSet&&sameMovement&&alignedScenario&&knownMetric&&
   sameSnapshot&&
   (!needsCampaignContext||sameCampaign)&&(!needsPenalty||samePenalty)&&
   (!needsOffenceTarget||alignedTarget)&&(!needsAttackTarget||sameAttackTarget)&&
   (!needsEnemyAccuracy||sameEnemyAccuracy&&typeof before.input.enemy?.accuracy==='number'&&Number.isFinite(before.input.enemy.accuracy))&&
   (!needsIncomingHit||sameIncomingHit)&&(!needsSkillContext||(sameSkill&&samePart))
  return contextMatches&&evaluateBuildMetricEligibility(before,metricId).status==='eligible'&&
   evaluateBuildMetricEligibility(after,metricId).status==='eligible'
 }
 const canCompareOffence=canCompareMetric('offence.dps')&&
  shift(before.result.offence?.dps??null,after.result.offence?.dps??null)!==null
 // Missing evaluated profile IDs can reflect unresolved weapon inputs, not a changed selection.
 const differentPart=(beforeSkill?.skillPart??1)!==(afterSkill?.skillPart??1)||
  beforeSkill?.skillDefinitionId!==afterSkill?.skillDefinitionId||beforeSkill?.statSetId!==afterSkill?.statSetId
 const skillReason=!beforeSkill||!afterSkill?'Select a modeled skill on both builds.'
  :!sameGroup?'Selected groups differ. Offence deltas are unavailable.'
  :!sameSkill?'Selected skills differ. Offence deltas are unavailable.'
  :!samePart&&(differentPart||before.input.skill&&after.input.skill)?'Selected skill parts differ. Offence deltas are unavailable.'
  :undefined
 const reason=!sameSnapshot?'Catalog snapshots differ. Deltas are unavailable.'
  :!sameSet?'Different weapon sets. Deltas are unavailable.'
  :!sameEncounterContext?'Character, campaign or encounter inputs differ. Only metrics with matching inputs can be compared.'
  :beforeSkill||afterSkill?skillReason:undefined
 function blockedReason(id:string){
  if(!sameSnapshot||!sameSet)return reason
  const offence=id.startsWith('offence.')
  if(offence&&skillReason)return skillReason
  const evidence=[before,after].flatMap(e=>evaluateBuildMetricEligibility(e,id).reasons)
  if(evidence.length)return comparisonMessage(evidence[0]!)
  if(offence&&before.input.skill?.kind==='attack'&&!sameDistance)return 'Match the target distance on both builds.'
  if(offence&&!sameScenario)return 'Match the combat conditions on both builds.'
  if(id.startsWith('resistances.')&&!samePenalty)return 'Match the campaign penalty on both builds.'
  return !sameEncounterContext?reason:'A verified finite value is required on both builds.'
 }
 const offenceReason=canCompareOffence?undefined:blockedReason('offence.dps')
 return {canCompare,canCompareMetric,canCompareOffence,sameEncounterContext,sameSet,sameSkill,samePart,reason,offenceReason,blockedReason}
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
