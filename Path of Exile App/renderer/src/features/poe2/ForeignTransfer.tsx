import {useState,useRef} from 'react'
import {Button} from '@/components/ui/button'
import {SpringSelect} from '@/components/ui/spring-select'
import {useCalculationData} from './Comparison'
import {useLab} from './intelligence/lab'
import {validateBuild,type Build} from './platform'
import {EQUIPMENT_SLOTS,getEquippedItem,type Poe2CharacterData} from './character-model'
import {CaptureItem, ItemLoading, useItemDataDemand, useItems} from './ItemWorkspace'
import {decodeCode,encodeCode,importPob,importPlan,exportPlan} from './interop/guidance'
import {mapPob2Build} from './pob2-mapping'
import {commonEncounter,type ImportedEncounter} from './interop/encounter'
import type {MappingReport} from './interop/report'
import {useItemVault} from './item-vault/provider'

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
 const [proposal,show]=useState<{name:string,build:Build,omissions:string[],report?:MappingReport,unequippedItems?:Array<{sourceId:string;item:Record<string,unknown>}>,configurations?:Array<{id:string;title:string;encounter:ImportedEncounter}>,activeConfigId?:string}>()
 const [file,save]=useState<ReturnType<typeof exportPlan>>()
 const [pobExport,setPobExport]=useState<{xml:string,code:string,omissions:string[]}>()
 const [unequippedSelection,selectUnequipped]=useState<string[]>([])
 const [selectedConfig,setSelectedConfig]=useState('')
 const vault=useItemVault()
 const {data:itemData}=useItems()
 useItemDataDemand(Boolean(proposal?.unequippedItems?.length))
 const token=useRef(0)
 function reset(){token.current++;show(undefined);save(undefined);setPobExport(undefined);selectUnequipped([]);setSelectedConfig('');say('')}
 if(!data)return <p>{error||'Loading local guidance sources…'}</p>
 const local=data
 const importedEquipment=EQUIPMENT_SLOTS.flatMap(slot=>(slot.weapon?[1,2] as const:[1] as const).flatMap(set=>{
  const item=getEquippedItem(lab.build,slot.key,set)
  return item&&typeof item.pobItemId==='string'?[{slot,set,item}]:[]
 }))
 async function preview(){
 reset();const current=token.current
 try{
 const raw=text.trim()
 const p=raw.startsWith('{')?importPlan(raw,local,cls):importPob(raw.startsWith('<')?raw:await decodeCode(raw),local)
 if(current===token.current){show({...p,build:validateBuild(p.build)});setSelectedConfig('activeConfigId' in p?p.activeConfigId??'':'')}
 }catch(e){if(current===token.current)say(String(e))}
 }
 async function previewPobExport(){
 reset();const current=token.current
 try{
 const mapped=mapPob2Build(lab.build,local,{weaponSet:lab.build.weaponSet===2?2:1,resistancePenalty:lab.encounter.penalty,enemyResistance:lab.encounter.enemy})
 const code=await encodeCode(mapped.xml)
 if(current===token.current)setPobExport({...mapped,code})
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
 <Button variant="outline" onClick={previewPobExport}>Preview current PoB2 export</Button>
 {proposal&&<><p>{proposal.name} · unresolved or excluded IDs · {proposal.omissions.join(', ')||'None reported'}</p>{proposal.configurations?.length ? <label>Source configuration to carry into the variant<SpringSelect value={selectedConfig} onChange={e=>setSelectedConfig(e.target.value)}>{proposal.configurations.map(config=><option key={config.id} value={config.id}>{config.title||'Configuration '+config.id}{config.id===proposal.activeConfigId?' · active in source':''}</option>)}</SpringSelect><small>Values remain inactive in the Lab until explicitly applied. Unsupported inputs stay as source references.</small></label> : null}{proposal.configurations?.filter(config=>config.id===selectedConfig).map(config=><details key={config.id}><summary>Selected configuration preview · {config.title||config.id}</summary><pre>{JSON.stringify(config.encounter,null,2)}</pre></details>)}{proposal.report&&<details><summary>Mapping coverage</summary><ul>{Object.entries(proposal.report.counts).map(([domain,count])=><li key={domain}>{count.mapped} of {count.total} represented</li>)}</ul><p>Representation does not establish legality or calculation coverage.</p></details>}<pre>{JSON.stringify(proposal.build,(key,value)=>key==='pobSource'?'Original XML retained':value,2)}</pre>
 {proposal.unequippedItems?.length ? <details><summary>Optional unequipped items · {proposal.unequippedItems.length} source records</summary><p>Choose at most 100 supported source items. They remain unmodified references; saving is one atomic vault operation.</p>{!itemData && <ItemLoading/>}{proposal.unequippedItems.map(({sourceId,item})=><label key={sourceId} style={{display:'block'}}><input type="checkbox" checked={unequippedSelection.includes(sourceId)} onChange={e=>selectUnequipped(old=>e.target.checked?(old.length<100?[...old,sourceId]:old):old.filter(id=>id!==sourceId))}/>{String(item.name??item.baseType??sourceId)} · {sourceId}</label>)}<Button variant="outline" disabled={!unequippedSelection.length || !itemData || vault.status === 'loading' || vault.status === 'conflict'} onClick={()=>{if (!itemData || vault.status === 'loading' || vault.status === 'conflict') return;const chosen=proposal.unequippedItems!.filter(row=>unequippedSelection.includes(row.sourceId));const result=vault.createMany(chosen.map(({item})=>({source:'equipped' as const,label:String(item.name??item.baseType??item.pobItemId??'PoB item').slice(0,120),snapshot:{status:'reference' as const,item:structuredClone(item),warnings:['Unequipped PoB item retained as an inert source reference. Exact local rolls, quality and socket effects are not inferred.']}})));say(result.ok?`Saved ${result.entries?.length??0} unequipped references atomically.`:result.error);}}>Save selected to Item Vault</Button></details>:null}
 <Button onClick={()=>{try{const config=proposal.configurations?.find(row=>row.id===selectedConfig);const build=config?{...proposal.build,importedEncounter:config.encounter}:proposal.build;lab.create(proposal.name,build);reset();say('Imported variant selected.')}catch(e){say(String(e))}}}>Create separate variant</Button></>}
 {file&&<><p>Guidance export · current character and plan details may differ. Review omissions: {file.omissions.join(', ')||'none'}</p><pre>{file.json}</pre><Button onClick={()=>downloadText('Guidance.build',file.json)}>Download partial guidance</Button></>}
 {pobExport&&<><p>Partial current-build export. Review omissions before use; compatibility with external clients has not been verified.</p><ul>{pobExport.omissions.map((item,index)=><li key={index}>{item}</li>)}</ul><div className="experiment-actions"><Button onClick={()=>downloadText('Companion-pob2.xml',pobExport.xml)}>Download XML</Button><Button onClick={()=>downloadText('Companion-pob2-code.txt',pobExport.code)}>Download code</Button></div></>}
 {lab.build.pobSource && Array.isArray((lab.build.pobSource as {xml?:unknown}).xml) && <Button variant="outline" onClick={()=>downloadText('Original-imported-source.xml',((lab.build.pobSource as {xml:string[]}).xml).join(''))}>Download unchanged original source</Button>}
 {lab.build.importedEncounter && <details><summary>Imported encounter (inactive)</summary><pre>{JSON.stringify(lab.build.importedEncounter,null,2)}</pre>{commonEncounter(lab.build.importedEncounter as ImportedEncounter) ? <Button onClick={()=>{const value=commonEncounter(lab.build.importedEncounter as ImportedEncounter);if(value){lab.setEncounter(value);say('Imported encounter applied to this Lab session.')}}}>Apply to Lab session</Button> : <p>The imported values are incomplete or have different enemy resistance channels; the current Lab controls cannot apply them as one value.</p>}</details>}
 {importedEquipment.length>0&&<details><summary>Save equipped imported items</summary><p>Each item is saved as an independent reference copy; exact crafting rolls are not inferred.</p>{importedEquipment.map(({slot,set,item})=><div key={`${slot.key}-${set}`}><strong>{slot.label}{slot.weapon?` · set ${set}`:''}: {String(item.name??item.baseId)}</strong><CaptureItem source="equipped" item={item}/></div>)}</details>}
 {!!lab.build.guidance&&<details><summary>Active variant guidance</summary><pre>{JSON.stringify(lab.build.guidance,null,2)}</pre></details>}
 {message&&<p role="status">{message}</p>}
 </>
}
