import {adaptPoe2Build,type Poe2CalculationData} from './calculations-adapter.ts'
import {evaluatePoe2} from '../../../../calculation-engine/poe2/provider.ts'
import {calculatePoe2,type Poe2DamageType} from '../../../../calculation-engine/poe2/index.ts'
import type {Build} from './platform.ts'

export function shift(a:number|null,b:number|null,points=false){
 if(a===null||b===null||!Number.isFinite(a)||!Number.isFinite(b)) return null
 return {delta:b-a, relative:points||!a?null:(b-a)/Math.abs(a)*100}
}
export function evaluateBuild(build:Build,data:Poe2CalculationData,penalty=0,enemy=0,incomingHit?:Parameters<typeof adaptPoe2Build>[2]){
 const adapted=adaptPoe2Build(build,data,incomingHit)
 const source=build.pobSource as {omissions?:unknown}|undefined
 const unresolved=Array.isArray(source?.omissions)?source.omissions.map(String):[]
 const input={...adapted,resistancePenalty:penalty,
 sources:unresolved.length?[...adapted.sources,{id:'pob-source',kind:'configuration' as const,modifiers:[],unsupported:unresolved}]:adapted.sources,
 enemy:{resistances:{fire:enemy,cold:enemy,lightning:enemy,chaos:enemy}}}
 return {input,...evaluatePoe2(input)}
}
export function sweep({input}:ReturnType<typeof evaluateBuild>,type:Poe2DamageType,amount:number){
 if(!Number.isFinite(amount)||amount<=0||amount>1e9) throw Error('Invalid hit size')
 return Array.from({length:20},(_,i)=>{
 const raw=amount*((i+1)/(amount>5e8?20:10))
 const result=calculatePoe2({...input,incomingHit:{damage:{[type]:raw}}})
 const taken=type==='physical'&&result.resources.armour.value===null?null:result.incomingHit?.afterDefences??null
 return {raw,taken,reduction:taken===null?null:100*(1-taken/raw)}
 })
}
