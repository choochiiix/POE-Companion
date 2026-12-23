import { EquipmentCard } from '../EquipmentCard';
import {useEffect,useMemo,useState,useRef} from 'react'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {entry,basesFor,catalog,type Hit} from './index'
import {filterSnippet,marks,search,type Mark} from './search'
import {useLab} from '../intelligence/lab'
import {downloadText} from '../ForeignTransfer'
import './palette.css'
const key='poe-companion.poe2.bookmarks.v1'
let memory:Mark[]|undefined
function load(){
 try{return localStorage.getItem(key)}catch{return null}
}
function reveal(hit:Hit){
 const selector=hit.kind==='Gem'?'.poe2-skill-result':hit.kind==='Passive'?'canvas':hit.kind==='Currency'?'.ui-panel':'.poe2-item-card'
 location.hash=hit.route!
 let attempts=0
 function check(){
 if(location.hash!=='#'+hit.route)return
 if(document.querySelector('.poe2-page[data-page="'+hit.route+'"]:not([hidden]) '+selector)){
 window.dispatchEvent(new CustomEvent('poe2:reveal',{detail:hit}))
 }else if(++attempts<100)setTimeout(check,50)
 }
 setTimeout(check,60)
}
export default function Palette({close}:{close:()=>void}){
 const lab=useLab(),source=useRef(load())
 const [rows,set]=useState<Hit[]>([]),[failure,fail]=useState(''),[retry,again]=useState(0)
 const [query,edit]=useState(''),[index,select]=useState(0),[only,toggle]=useState(false)
 const [saved,update]=useState<Mark[]>([]),[warning,warn]=useState(''),[bases,list]=useState<Hit[]>([])
 useEffect(()=>{
 try{update(memory??marks(source.current))}catch(e){warn(String(e))}
 let live=true
 catalog().then(data=>{if(live)set(data)}).catch(e=>{if(live)fail(String(e))})
 return ()=>{live=false}
 },[retry])
 const all=useMemo(()=>[...lab.entries.map(e=>entry('Build',e)),...rows],[lab.entries,rows])
 const hits=useMemo(()=>{
 const keys=new Set(saved.map(s=>s.key))
 const pool=only?all.filter(h=>keys.has(h.key)):all
 return query.trim()?search(pool,query):pool.slice(0,40)
 },[all,query,saved,only])
 const current=hits[index]??hits[0],mark=saved.find(m=>m.key===current?.key)
 useEffect(()=>{
 let live=true;list([])
 if(current?.kind==='Modifier')basesFor(current.id).then(bs=>{if(live)list(bs.map(b=>entry('Base',b,'items')))})
 return ()=>{live=false}
 },[current])
 function write(next:Mark[]){
 try{
 const raw=JSON.stringify(next);marks(raw);marks(source.current)
 if(load()!==source.current)throw Error('Bookmarks changed elsewhere. Reopen search.')
 try{localStorage.setItem(key,raw);source.current=raw;memory=undefined;warn('')}
 catch{memory=next;warn('Bookmarks are session only.')}
 update(next)
 }catch(e){warn(String(e))}
 }
 function adjust(change:Partial<Mark>){write(saved.map(m=>m===mark?{...m,...change}:m))}
 function open(h:Hit){
 if(h.kind==='Build'){lab.select(h.id);location.hash='character';close()}
 else if(h.route){close();reveal(h)}
 }
 const filter=useMemo(()=>{
 try{return filterSnippet(saved.flatMap(m=>{
 const h=rows.find(r=>r.key===m.key)
 return h?.kind==='Base'?[{...m,name:h.name}]:[]
 }))}catch{return null}
 },[saved,rows])
 return <section className="experiment discovery-palette">
 <Input autoFocus type="search" maxLength={140} aria-label="Search offline catalog" placeholder="Fireball, cold resistance, Orb…" value={query} onChange={e=>{edit(e.target.value);select(0)}} onKeyDown={e=>{
 if(!hits.length)return
 if(e.key==='Enter')open(current)
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const i=(index+(e.key==='ArrowDown'?1:-1)+hits.length)%hits.length;select(i);document.getElementById('hit-'+i)?.scrollIntoView({block:'nearest'})}
 }}/>
 <div className="experiment-actions"><Button variant="outline" aria-pressed={only} onClick={()=>{select(0);toggle(!only)}}>Bookmarks · {saved.length}</Button>
 {saved.length>0&&<Button variant="outline" onClick={()=>downloadText('Bookmarks.json',JSON.stringify(saved,null,2))}>Export list</Button>}</div>
 {warning&&<p role="alert">{warning}</p>}
 {failure?<Button onClick={()=>{fail('');again(retry+1)}}>Retry local search</Button>:!rows.length?<p>Indexing pinned data…</p>:!hits.length?<p>No matches.</p>:<>
 <div className="experiment-scroll discovery-results">{hits.map((h,i)=><button key={h.key} className="discovery-hit" data-item-rarity={h.equipment?.rarity} id={'hit-'+i} aria-pressed={current===h} onClick={()=>select(i)} onDoubleClick={()=>open(h)}>{h.name} · {h.kind}</button>)}</div>
 <div aria-live="polite">{current.equipment ? <EquipmentCard item={{...current.equipment}} source="Offline search"/> : <><strong>{current.name}</strong><p>{current.info}</p><small>{current.id}</small></>}</div>
 {current.kind==='Modifier'&&<details><summary>{bases.length} linked bases · exact pool ID, check level and conditions</summary><div className="experiment-scroll">{bases.map(b=><button className="discovery-hit" data-item-rarity="Normal" key={b.key} onClick={()=>open(b)}>{b.name}</button>)}</div></details>}
 <div className="experiment-actions">{(current.route||current.kind==='Build')&&<Button onClick={()=>open(current)}>{current.kind==='Build'?'Select build':'Open '+current.kind}</Button>}
 <Button variant="outline" onClick={()=>write(mark?saved.filter(m=>m!==mark):[...saved,{key:current.key,note:'',priority:2,level:1}])}>{mark?'Remove bookmark':'Bookmark'}</Button></div>
 {mark&&<><label>Notes and target rolls<Input maxLength={500} value={mark.note} onChange={e=>adjust({note:e.target.value})}/></label>
 {current.kind==='Base'&&<div className="experiment-actions"><label>Minimum item level<Input type="number" min="1" max="100" key={mark.key} defaultValue={mark.level} onBlur={e=>adjust({level:Number(e.target.value)})}/></label>
 <label>Priority (1–3)<Input type="number" min="1" max="3" value={mark.priority} onChange={e=>adjust({priority:Number(e.target.value)})}/></label></div>}</>}
 </>}
 {filter===null?<p>Unsupported base name. Filter unavailable.</p>:filter&&<details><summary>Loot filter · watched bases</summary><p>Insert above broader rules in a copy of your filter. First matching rule wins. Show rules only. No hidden affixes are inferred.</p><pre>{filter}</pre><Button onClick={()=>downloadText('Watched-bases.filter',filter)}>Save snippet</Button></details>}
 </section>
}
