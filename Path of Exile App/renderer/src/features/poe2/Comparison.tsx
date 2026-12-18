import {useState,useEffect,useMemo} from 'react'
import type {Build} from './platform'
import {fetchJson} from '@/adapters/api'
import type {Poe2CalculationData} from './calculations-adapter'
import {issues} from './intelligence/audit'
import {evaluateBuild,shift} from './evaluation'
import {reservation} from './intelligence/reservation'
import type {SkillsSnapshot} from './skills-types'
import {useLab} from './intelligence/lab'
import './experiments.css'
import {useNativeEvaluation} from './native-evaluation'
import {ProviderStatus} from './NativeResults'
import {nativeMetrics} from '../../../../calculation-engine/poe2/native-contract.ts'
export function useCalculationData(){
 const [state,set]=useState<{data?:Poe2CalculationData,error?:string}>({})
 useEffect(()=>{
 let live=true
 Promise.all(['tree/tree','skills/data','items/items','character/classes'].map(p=>fetchJson('/poe2/'+p+'.json'))).then(([tree,skills,items,characters])=>{
 if(live)set({data:{tree,skills,items,characters,snapshotId:'poe2-1.0.0-hotfix9',patch:'1.0.0 Hotfix 9'}})
 }).catch(e=>{if(live)set({error:String(e)})})
 return ()=>{live=false}
 },[])
 return state
}
export const fmt=(v?:number|null)=>v==null||!Number.isFinite(v)?'—':v.toLocaleString(undefined,{maximumFractionDigits:2})
export function Comparison({before,after,penalty:overridePenalty,enemy:overrideEnemy}:{before:Build,after:Build,penalty?:number,enemy?:number}){
 const {encounter}=useLab()
 const penalty=overridePenalty??encounter.penalty,enemy=overrideEnemy??encounter.enemy
 const {data,error}=useCalculationData()
 const nativeBefore=useNativeEvaluation(before,data,penalty,enemy)
 const nativeAfter=useNativeEvaluation(after,data,penalty,enemy)
 const pair=useMemo(()=>{try{return data?[before,after].map(b=>evaluateBuild(b,data,penalty,enemy)):null}catch{return null}},[before,after,data,penalty,enemy])
 if(!pair)return <p role="status">{error||(data?'Invalid calculation inputs.':'Loading comparison…')}</p>
 const [a,b]=pair.map(p=>p.result)
 const reserved=[before,after].map(b=>reservation(b,data!.skills as SkillsSnapshot))
 const parts=[before,after].map(b=>Array.isArray(b.poe2Skills)?b.poe2Skills.find(g=>g.selected&&(g.weaponSet??1)===(b.weaponSet??1))?.skillPart??1:1)
 const sameSet=pair[0].input.weaponSet===pair[1].input.weaponSet
 const sameSkill=sameSet&&parts[0]===parts[1]&&a.offence&&a.offence.skillId===b.offence?.skillId
 const selected=(build:Build)=>Array.isArray(build.poe2Skills)?build.poe2Skills.find(g=>g.selected&&(g.weaponSet??1)===(build.weaponSet??1))?.skillId:undefined
 const matchedNativeSkill=sameSet&&parts[0]===parts[1]&&selected(before)===selected(after)
 const nativePair=nativeBefore.evaluation.status==='native'&&nativeAfter.evaluation.status==='native'?[nativeBefore.evaluation.result,nativeAfter.evaluation.result] as const:null
 const nativeComparable=nativePair?.every(result=>result.coverage==='mapped')===true
 function row(name:string,x:number|null,y:number|null,pp=false,comparable=sameSet){
 const diff=comparable?shift(x,y,pp):null
 return <tr key={name}><th>{name}</th><td>{fmt(x)}</td><td>{fmt(y)}</td><td>{diff&&diff.delta>0?'+':''}{fmt(diff?.delta)}{diff&&pp?' pp':''}</td><td>{fmt(diff?.relative)}{diff?.relative!=null?'%':''}</td></tr>
 }
 return <section className="experiment">
 <p>{nativePair?'PoB2 v'+nativePair[0].provider.version:pair[0].provider.id+' v'+pair[0].provider.version+' · Partial model'} / Hotfix 9 · penalty {penalty}% · enemy resistances {enemy}%. Check requirements and unresolved effects before applying.</p>
 <div><small>Before</small><ProviderStatus native={nativeBefore}/><small>After</small><ProviderStatus native={nativeAfter}/></div>
 <p>Skill part {parts.join(' to ')}. Spirit reserved / headroom {reserved.map((r,i)=>r.unknown.length?'Unknown: '+r.unknown.join(', '):r.used+' / '+(pair[i].result.resources.spirit.value===null?'unknown':fmt(pair[i].result.resources.spirit.value!-r.used))).join(' to ')}</p>
 <p>{pair.map(p=>'Set '+p.input.weaponSet+' / '+(p.result.offence?.skillName??p.result.offence?.skillId??'No modeled skill')).join(' → ')}</p>
 {!sameSet?'Different sets. Deltas disabled.':nativePair&&!nativeComparable?'Partial native mapping. Deltas disabled.':!(nativePair?matchedNativeSkill:sameSkill)?'Offence needs the same modeled skill.':null}
 {[before,after].map((build,i)=>issues(build).map((r,j)=><p key={i+':'+j}>{i?'After':'Before'} · {r.label} · {r.text}</p>))}
 <div className="experiment-scroll"><table><thead><tr><th>Metric</th><th>Before</th><th>After</th><th>Change</th><th>Relative</th></tr></thead><tbody>
 {nativePair?Object.entries(nativeMetrics).map(([key,[label,unit]])=>{
 const id=key as keyof typeof nativeMetrics;
 const offence=['AverageHit','AverageDamage','Speed','CritChance','CritMultiplier','HitChance','Accuracy','MainHandAccuracy','MainHandAverageHit','Weapon1PhysicalMin','Weapon1PhysicalMax','TotalDPS'].includes(id);
 return row(label,nativePair[0].metrics[id],nativePair[1].metrics[id],unit==='%',sameSet&&nativeComparable&&(!offence||matchedNativeSkill));
 }):<>{sameSkill&&row('Average hit',a.offence!.averageHit,b.offence!.averageHit)}
 {sameSkill&&row('Hits model · DPS',a.offence!.dps,b.offence!.dps)}
 {sameSkill&&row('Critical %',a.offence!.criticalChance,b.offence!.criticalChance,true)}
 {Object.entries(a.resources).map(([k,v])=>row(k,v.value,b.resources[k as keyof typeof b.resources].value))}
 {Object.entries(a.resistances).map(([k,v])=>row(k+' %',v.effective,b.resistances[k as keyof typeof b.resistances].effective,true))}</>}
 </tbody></table></div>
 {nativePair?nativePair.map((result,i)=><details key={i}><summary>{i?'After':'Before'} · native mapping diagnostics</summary>{[...result.omissions,...result.warnings].map((message,j)=><p key={j}>{message}</p>)}</details>):[a,b].map((r,i)=><details key={i}><summary>{i?'After':'Before'} · {r.diagnostics.length} diagnostics</summary>{r.diagnostics.map((d,j)=><p key={j}>{d.sourceId} · {d.effect}</p>)}</details>)}
 {Array.from(new Set([...Object.keys(before),...Object.keys(after)])).filter(k=>JSON.stringify(before[k])!==JSON.stringify(after[k])).map(k=><details key={k}><summary>Changed input · {k}</summary><pre>{JSON.stringify(before[k],null,2)??'Unset'}{'\n→\n'}{JSON.stringify(after[k],null,2)??'Unset'}</pre></details>)}
 </section>
}
