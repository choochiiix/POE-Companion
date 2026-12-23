import {fetchJson} from '@/adapters/api'
import type {ItemCatalogData,ItemRecord} from '../items-types'
import type {SkillsSnapshot} from '../skills-types'
import {mechanics} from '../mechanics-model'
import {normalize} from './search'
type Row={id:string,name:string,stats?:string[],description?:string,definition?:string}
export type Hit={equipment?:ItemRecord,id:string,name:string,kind:string,key:string,info:string,index:string,route?:string}
export function entry(kind:string,r:Row,route?:string,info=r.description??r.definition??r.stats?.join(' · ')??''):Hit{
 return {...{kind,id:r.id,name:r.name||r.id,route,info},key:kind+':'+r.id,index:normalize([r.name,r.id,kind,info].join(' '))}
}
let cache:Promise<Hit[]>|undefined
export function catalog(){
 return cache??=load().catch(e=>{cache=undefined;throw e})
}
async function load(){
 const [items,skills,tree,coins,augments,terms]=await Promise.all([
 fetchJson<ItemCatalogData>('/poe2/items/items.json'),fetchJson<SkillsSnapshot>('/poe2/skills/data.json'),
 fetchJson<{nodes:Record<string,Row>}>('/poe2/tree/tree.json'),fetchJson<{currencies:Row[]}>('/poe2/currency/catalog.json'),
 fetchJson<{entries:Row[]}>('/poe2/augments/index.json'),fetchJson<{terms:Row[]}>('/poe2/theory/index.json')])
 const rows:Hit[]=[]
 rows.push(entry('Workspace',{id:'market',name:'Market'},'market','PoE2 market overview and item history'))
 for(const m of mechanics)rows.push(entry('Mechanic',m,undefined,m.summary))
 for(const g of skills.gems)rows.push(entry('Gem',g,'skills',g.tagLabels.join(', ')+' · '+g.description))
 for(const n of Object.values(tree.nodes))rows.push(entry('Passive',n,'tree'))
 for(const c of coins.currencies)rows.push(entry('Currency',c,'crafting'))
 for(const t of terms.terms)rows.push(entry('Glossary',t))
 for(const a of augments.entries)rows.push(entry('Augment',a))
 for(const b of items.bases)rows.push({...entry('Base',b,'items',b.itemClass+' · '+b.implicit.map(m=>m.text).join(', ')),equipment:b})
 for(const u of items.uniques)rows.push({...entry('Unique',u,'items',u.baseType+' · '+u.explicit.map(m=>m.text).join(', ')),equipment:u})
 for(const m of items.mods)rows.push(entry('Modifier',{id:m.id,name:m.text||m.name||m.id},undefined,[m.family,m.affixType,'Level '+(m.requiredLevel??'unknown'),...m.stats.map(s=>s.id)].join(' · ')))
 return rows
}
export async function basesFor(id:string){
 const items=await fetchJson<ItemCatalogData>('/poe2/items/items.json')
 return items.bases.filter(b=>b.modPool.includes(id))
}
