import {useMemo,useState} from 'react'
import {Button} from '@/components/ui/button'
import {Dialog,DialogTitle,DialogDescription,DialogContent} from '@/components/ui/dialog'
import {SpringSelect} from '@/components/ui/spring-select'
import {useCalculationData} from './Comparison'
import {equipmentPatch,type Poe2EquipmentSlot} from './character-model'
import {parseItem} from './interop/paste'
import type {ItemCatalogData} from './items-types'
import type {Build} from './platform'
import {weaponSetsFor} from './weaponSets'
import {ProposalPreview} from './ProposalPreview'
function Editor({build}:{build:Build}){
 const {data,error}=useCalculationData()
 const [text,edit]=useState(''),[slot,choose]=useState('')
 const parsed=useMemo(()=>{try{return data&&text?parseItem(text,data.items as ItemCatalogData):null}catch(e){return String(e)}},[data,text])
 const set=weaponSetsFor(build).find(s=>s===build.weaponSet)??1
 const selected=parsed&&typeof parsed!=='string'?(parsed.slots.includes(slot)?slot:parsed.slots[0]) as Poe2EquipmentSlot:null
 return <><textarea aria-label="English item text" rows={8} maxLength={16000} value={text} onChange={e=>edit(e.target.value)}/>
 {error||(!data?'Loading local data…':typeof parsed==='string'?parsed:null)}
 {parsed&&typeof parsed!=='string'&&selected&&<>
 <p>{parsed.record.baseType} · {parsed.instance.rarity} · item level {parsed.instance.itemLevel??'unknown'}</p>
 <p>Requirements · {Object.entries(parsed.instance.requirements).map(([k,v])=>k+' '+v).join(' / ')}</p>
 <p>Modeled text · {parsed.instance.modifiers.map(m=>m.text).join(' · ')||'None'}</p>
 <p>Unresolved · {parsed.unknown.join(' · ')||'None'}</p>
 <label>Slot · active set {set}<SpringSelect value={selected} onChange={e=>choose(e.target.value)}>{parsed.slots.map(s=><option key={s}>{s}</option>)}</SpringSelect></label>
 <ProposalPreview build={build} label={parsed.instance.name+' · '+selected} changes={equipmentPatch(build,selected,set,parsed.instance)}/>
 </>}
 </>
}
export function PasteItem({build}:{build:Build}){
 const [open,set]=useState(false)
 return <><Button variant="outline" onClick={()=>set(true)}>Paste item</Button><Dialog open={open} onOpenChange={set}><DialogContent className="experiment-dialog"><DialogTitle>Paste item</DialogTitle><DialogDescription>English equipment only. Confirm the game and base. Only simple global lines and pinned base stats count. Variant, local rolls, quality and sockets remain unverified. Raw text stays with the item. No crafting state is inferred.</DialogDescription>{open&&<Editor build={build}/>}</DialogContent></Dialog></>
}
