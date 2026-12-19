import {EQUIPMENT_SLOTS,getEquippedItem} from '../character-model.ts'
import {weaponSetsFor} from '../weaponSets.ts'
import type {Build} from '../platform.ts'
import {type Poe2Modifier,type Poe2CalculationResult} from '../../../../../calculation-engine/poe2/index.ts'
import {evaluatePoe2} from '../../../../../calculation-engine/poe2/provider.ts'
import {evaluateBuild,evaluateBuildMetricEligibility} from '../evaluation.ts'

export function issues(build:Build,result:Poe2CalculationResult){
 const set=weaponSetsFor(build).find(s=>s===build.weaponSet)??1
 return EQUIPMENT_SLOTS.flatMap(({key,label})=>{
 const item=getEquippedItem(build,key,set)
 if(!item)return []
 const sourceId=key==='main-hand'||key==='off-hand'?`weapon-set-${set}:${key}`:`equipment:${key}`
 const requirement=result.requirements.find(row=>row.sourceId===sourceId)
 const deficits=Object.entries(requirement?.deficits??{}).map(([stat,value])=>`${stat} short by ${value}`).join(', ')
 const rows=requirement&&requirement.status!=='met'
  ?[...(requirement.reasons.length?requirement.reasons:[`Requirement status: ${requirement.status}.`]),...(deficits?[deficits]:[])]
  :[]
 const unknown=Array.isArray(item.unresolvedLines)?item.unresolvedLines:[]
 return [...rows,...unknown.map(v=>'Unresolved · '+String(v))].map(text=>({id:key+text,label,text}))
 })
}
type Read=(r:Poe2CalculationResult)=>number|null
export function sensitivity(evaluation:ReturnType<typeof evaluateBuild>){
 const {input,result}=evaluation
 function test(metricId:string,stat:Poe2Modifier['stat'],kind:Poe2Modifier['kind'],value:number,label:string,read:Read){
 const source={id:'sandbox',kind:'configuration' as const,modifiers:[{id:'increment',stat,kind,value}]}
 const before=read(result)
 try{
  const changed=evaluatePoe2({...input,sources:[...input.sources,source]}).result
  const trusted=evaluateBuildMetricEligibility(evaluation,metricId).status==='eligible'&&
   evaluateBuildMetricEligibility({...evaluation,result:changed},metricId).status==='eligible'
  return {label,before,after:trusted?read(changed):null,trusted}
  }catch{return {label,before,after:null,trusted:false}}
 }
 return [test('resources.life','life','BASE',100,'+100 flat life',r=>r.resources.life.value),
 test('resources.energyShield','energyShield','BASE',100,'+100 flat Energy Shield',r=>r.resources.energyShield.value),
 test('offence.averageHit','spellDamage','INC',10,'+10% increased spell damage · average hit',r=>r.offence?.averageHit??null),
 test('offence.averageHit','attackDamage','INC',10,'+10% increased attack damage · average hit',r=>r.offence?.averageHit??null),
 test('resistances.cold','coldResistance','BASE',10,'+10 cold resistance · effective pp',r=>r.resistances.cold.effective)]
}
export type Goal={stat:string,minimum:number}
let pending:Goal|undefined
export function sendGoal(element:string,minimum:number){
 pending={stat:'base_'+element+'_damage_resistance_%',minimum}
 location.hash='crafting'
}
export function takeGoal(){const goal=pending;pending=undefined;return goal}
