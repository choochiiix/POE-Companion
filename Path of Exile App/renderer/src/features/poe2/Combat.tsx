import {useMemo,useState} from 'react'
import {Button} from '@/components/ui/button'
import {SpringSelect} from '@/components/ui/spring-select'
import {Input} from '@/components/ui/input'
import type {Poe2DamageType} from '../../../../calculation-engine/poe2/index.ts'
import {useLab} from './intelligence/lab'
import {evaluateBuild,evaluateBuildMetricEligibility,sweep} from './evaluation'
import {Comparison,fmt} from './Comparison'
import type {Poe2CalculationData} from './calculations-adapter'
const key='poe-companion.poe2.scenario.v1'
type Preset=[number,Poe2DamageType,number,number]
let session:Preset|undefined
export function Combat({data,amount,type,penalty,restore}:{data?:Poe2CalculationData,amount:number,type:Poe2DamageType,penalty:number,restore:(n:number,t:Poe2DamageType,p:number)=>void}){
 const lab=useLab()
 const [open,toggle]=useState(false),[target,choose]=useState(''),[message,say]=useState('')
 const res=String(lab.encounter.enemy)
 const set=(value:string)=>lab.setEncounter({...lab.encounter,enemy:Number(value)})
 const other=lab.entries.find(e=>e.id===target&&e.id!==lab.id)
 const enemy=res.trim()?Number(res):NaN
 const curves=useMemo(()=>{
 if(!open||!data||!amount||!Number.isFinite(penalty)||!(enemy>=-100&&enemy<=100))return
 try{return [lab.build,...(other?[other.build]:[])].map(b=>{
 const ev=evaluateBuild(b,data,penalty,enemy,undefined,lab.encounter)
 return {...ev,points:sweep(ev,type,amount)}
 })}catch{return}
 },[open,data,lab.build,other,amount,type,penalty,enemy,lab.encounter])
 function load(){
 try{
 const a:unknown=session??JSON.parse(localStorage.getItem(key)??'null')
 if(!Array.isArray(a)||a.length!==4||!['physical','cold','fire','lightning','chaos'].includes(a[1])||![a[0],a[2],a[3]].every(Number.isFinite)||a[0]<=0||a[0]>1e9||a[2]<-200||a[2]>0||Math.abs(a[3])>100)throw Error()
 restore(a[0],a[1],a[2]);lab.setEncounter({penalty:a[2],enemy:a[3]});say('Preset restored.')
 }catch{say('No valid preset available.')}
 }
 return <details className="experiment" onToggle={e=>toggle(e.currentTarget.open)}><summary>Combat Sandbox · compare landed hits</summary>
 <p>Companion TypeScript subset v2. Uses the hit above and campaign penalty. No avoidance, recovery or sustain. Missing armour leaves a gap. Encounter settings are shared with Character and comparisons.</p>
 <label>Enemy fire, cold, lightning and chaos resistance (%)<Input type="number" min="-100" max="100" value={res} onChange={e=>set(e.target.value)}/></label>
 <label>Compare with<SpringSelect value={other?.id??''} onChange={e=>choose(e.target.value)}><option value="">Active only</option>{lab.entries.filter(e=>e.id!==lab.id).map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</SpringSelect></label>
 <div className="experiment-actions"><Button disabled={!curves} onClick={()=>{
 session=[amount,type,penalty,enemy]
 try{localStorage.setItem(key,JSON.stringify(session));say('Scenario preset saved.')}catch{say('Preset saved for this session only.')}
 }}>Save preset</Button><Button variant="outline" onClick={load}>Load preset</Button><Button variant="outline" onClick={()=>{restore(1000,'physical',0);lab.setEncounter({penalty:0,enemy:0});say('')}}>Reset scenario</Button></div>
 <p role="status">{message}</p>
 {!curves?<p>Supply a positive hit, valid penalty and enemy resistance between −100 and 100 with local data loaded.</p>:<>
 {curves.map((evaluation,i)=>{const {result:r,input}=evaluation
 const hitEligible=evaluateBuildMetricEligibility(evaluation,'offence.averageHit').status==='eligible'
 return <details key={i}><summary>{i?'B · '+other?.name:'A · '+lab.entries.find(e=>e.id===lab.id)?.name} · set {input.weaponSet} · {r.offence?.skillName??'No modeled skill'} · average hit {fmt(hitEligible?r.offence?.averageHit:null)}</summary>
 {curves[i]?.points.some(point=>!point.trusted)&&<p>Incoming-hit values are withheld unless Armour and every applicable resistance are verified. {curves[i]?.points.find(point=>!point.trusted)?.reason}</p>}
 {hitEligible&&r.offence&&Object.entries(r.offence.damage).map(([t,d])=><p key={t}>{t} · {fmt(d.min)}–{fmt(d.max)} · mean {fmt(d.average)}</p>)}
 <p>{r.diagnostics.length} unresolved effects · partial model</p></details>})}
 {(['taken','reduction'] as const).map(field=>{
 const values=curves.flatMap(c=>c.points.flatMap(p=>p[field]===null?[]:[p[field]]))
 if(!values.length)return <p key={field}>No verified {field} values are available for this hit and campaign state.</p>
 const min=Math.min(0,...values),max=Math.max(1,...values)
 return <figure key={field} style={{margin:'12px 0'}}><figcaption>{field==='taken'?'Damage taken':'Reduction %'} · {fmt(min)} to {fmt(max)} · dashed B</figcaption>
 <svg viewBox="0 0 320 94" width="100%" role="img" aria-label={field+' by raw hit, selected hit marked'}>
 <path d="M5 5V89H315" stroke="currentColor" opacity=".4" fill="none"/>
 {curves.map((c,i)=>{
 const xy=c.points.map((p,j)=>[5+j*310/19,p[field]===null?null:89-84*(p[field]-min)/(max-min)])
 const [x,y]=xy[amount>5e8?19:9]
 return y===null?null:<g key={i} color={i?'#ffc48c':'#75e4d2'}><polyline stroke="currentColor" strokeWidth="2" strokeDasharray={i?'5 4':undefined} fill="none" points={xy.map(q=>q.join(',')).join(' ')}/><circle cx={x!} cy={y} r="3" fill="currentColor"/></g>
 })}</svg><small>Raw {type} hit · {fmt(curves[0].points[0].raw)} – {fmt(curves[0].points[19].raw)}</small></figure>
 })}
 <details><summary>Hit table · damage and reduction</summary><div className="experiment-scroll"><table><thead><tr><th>Raw</th><th>A</th>{other&&<th>B</th>}</tr></thead><tbody>{curves[0].points.map((p,j)=><tr key={j}><th>{p.raw===amount?'● ':''}{fmt(p.raw)}</th>{curves.map((c,i)=><td key={i}>{fmt(c.points[j].taken)} / {fmt(c.points[j].reduction)}%</td>)}</tr>)}</tbody></table></div></details>
 {other&&<Comparison before={lab.build} after={other.build} penalty={penalty} enemy={enemy}/>}</>}
 </details>
}
