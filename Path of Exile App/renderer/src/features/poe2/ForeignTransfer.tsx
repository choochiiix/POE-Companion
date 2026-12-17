import {useState,useRef} from 'react'
import {Button} from '@/components/ui/button'
import {SpringSelect} from '@/components/ui/spring-select'
import {useCalculationData} from './Comparison'
import {useLab} from './intelligence/lab'
import {validateBuild,type Build} from './platform'
import type {Poe2CharacterData} from './character-model'
import {decodeCode,importPob,importPlan,exportPlan} from './interop/guidance'

export function downloadText(name:string,text:string){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
export function ForeignTransfer(){
 const [open,toggle]=useState(false)
 return <details className="experiment" onToggle={e=>toggle(e.currentTarget.open)}><summary>GGG .build guidance and PoB2 import</summary>{open&&<Transfer/>}</details>
}
function Transfer(){
 const lab=useLab(),{data,error}=useCalculationData()
 const [text,set]=useState(''),[cls,choose]=useState(''),[message,say]=useState('')
 const [proposal,show]=useState<{name:string,build:Build,omissions:string[]}>()
 const [file,save]=useState<ReturnType<typeof exportPlan>>()
 const token=useRef(0)
 function reset(){token.current++;show(undefined);save(undefined);say('')}
 if(!data)return <p>{error||'Loading local guidance sources…'}</p>
 const local=data
 async function preview(){
 reset();const current=token.current
 try{
 const raw=text.trim()
 const p=raw.startsWith('{')?importPlan(raw,local,cls):importPob(raw.startsWith('<')?raw:await decodeCode(raw),local)
 if(current===token.current)show({...p,build:validateBuild(p.build)})
 }catch(e){if(current===token.current)say(String(e))}
 }
 return <>
 <p>GGG guidance stays in variant metadata. No passives or inventory hints are equipped. PoB2 maps the active tree, recognized equipment and eligible skill groups for both sets. Check the omissions and set the encounter in Character. Source XML stays with the variant.</p>
 <label>Class for guidance without ascendancy<SpringSelect value={cls} onChange={e=>{reset();choose(e.target.value)}}><option value="">Choose a class</option>{(data.characters as Poe2CharacterData).classes.map(c=><option key={c.name}>{c.name}</option>)}</SpringSelect></label>
 <input type="file" aria-label="Local guidance or PoB2 file" accept=".build,.xml,.txt" onChange={async e=>{
 const f=e.target.files?.[0];if(!f)return
 reset();set('');const seq=token.current
 try{if(f.size>2097152)throw Error('Choose a file up to 2 MiB.');const s=await f.text();if(seq===token.current)set(s)}catch(e){say(String(e))}
 }}/>
 <textarea style={{width:'100%',background:'#1115',color:'inherit'}} aria-label="Guidance JSON, XML or local code" maxLength={2097152} value={text} onChange={e=>{reset();set(e.target.value)}}/>
 <div className="experiment-actions"><Button variant="outline" onClick={preview}>Preview foreign build</Button>
 <Button variant="outline" onClick={()=>{reset();try{save(exportPlan(lab.entries.find(e=>e.id===lab.id)!.name,lab.build,local))}catch(e){say(String(e))}}}>Preview .build export</Button></div>
 {proposal&&<><p>{proposal.name} · unresolved or excluded IDs · {proposal.omissions.join(', ')||'None reported'}</p><pre>{JSON.stringify(proposal.build,(key,value)=>key==='pobSource'?'Original XML retained':value,2)}</pre>
 <Button onClick={()=>{try{lab.create(proposal.name,proposal.build);reset();say('Imported variant selected.')}catch(e){say(String(e))}}}>Create separate variant</Button></>}
 {file&&<><p>Partial guidance only · mapped passives, ascendancy and gems. No inventory, skill sets, milestone intervals or rolled values. Omitted IDs · {file.omissions.join(', ')||'none'}</p><pre>{file.json}</pre><Button onClick={()=>downloadText('Guidance.build',file.json)}>Download partial guidance</Button></>}
 {!!lab.build.guidance&&<details><summary>Active variant guidance</summary><pre>{JSON.stringify(lab.build.guidance,null,2)}</pre></details>}
 {message&&<p role="status">{message}</p>}
 </>
}
