import {parseItem} from './paste.ts'
import {equipmentPatch,type Poe2EquipmentSlot} from '../character-model.ts'
import type {ItemCatalogData} from '../items-types.ts'
import type {Build} from '../platform.ts'
import type {SkillsSnapshot} from '../skills-types.ts'
import type {Poe2CharacterData} from '../character-model.ts'
import {supportAssessment} from '../skills-model.ts'
import type {Poe2CalculationData} from '../calculations-adapter.ts'

type NodeRef={id:string,sourceId?:string}
type Ref={id:string,weapon_set?:number,level_interval?:number|number[],support_skills?:Ref[]}
type Plan={name:string,ascendancy?:string,passives:Ref[],skills:Ref[],inventory_slots?:unknown[]}
const obj=(v:unknown):Build=>{
 if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Expected an object.')
 return v as Build
}
function str(v:unknown,max=256){
 if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('Invalid name or ID.')
 return v
}
const uint=(v:unknown)=>Number.isInteger(v)&&Number(v)>=0&&Number(v)<=100
function interval(v:unknown){
 if(v!==undefined&&!uint(v)&&!(Array.isArray(v)&&v.length===2&&v.every(uint)&&v[0]<=v[1]))throw Error('Invalid level interval.')
}
function refs(value:unknown,kind:'support'|'skill'|'passive'):Ref[]{
 if(value===undefined)return []
 if(!Array.isArray(value)||value.length>(kind==='passive'?500:kind==='skill'?100:12))throw Error('Invalid guidance list.')
 const seen=new Set<string>()
 return value.map(v=>{
 const r=typeof v==='string'?{id:v} as Build:obj(v)
 const id=str(r.id)
 interval(r.level_interval)
 if(r.weapon_set!==undefined&&(kind!=='passive'||![0,1,2].includes(Number(r.weapon_set))||typeof r.weapon_set!=='number'))throw Error('Invalid weapon set.')
 const key=JSON.stringify([id,r.weapon_set,r.level_interval])
 if(seen.has(key))throw Error('Duplicate guidance ID: '+id)
 seen.add(key)
 if(r.additional_text!==undefined)str(r.additional_text,5000)
 if(kind!=='skill'&&r.support_skills!==undefined)throw Error('Unexpected nested support.')
 return {...r,id,...(kind==='skill'?{support_skills:refs(r.support_skills,'support')}:{})} as Ref
 })
}
export function readPlan(raw:string):Plan{
 if(raw.length>500000)throw Error('Guidance exceeds 500,000 characters.')
 const o=obj(JSON.parse(raw,(k,v)=>{if(['__proto__','constructor','prototype'].includes(k))throw Error('Unsafe key.');return v}))
 const keys=['name','author','link','description','ascendancy','passives','skills','inventory_slots']
 if(Object.keys(o).some(k=>!keys.includes(k)))throw Error('Unexpected fields. Choose a GGG .build file.')
 for(const k of keys.slice(1,5))if(o[k]!==undefined)str(o[k],5000)
 if(o.inventory_slots!==undefined){
 if(!Array.isArray(o.inventory_slots)||o.inventory_slots.length>200)throw Error('Invalid inventory hints.')
 for(const slot of o.inventory_slots){const s=obj(slot);str(s.inventory_id);interval(s.level_interval)
 for(const k of ['slot_x','slot_y'])if(s[k]!==undefined&&!uint(s[k]))throw Error('Invalid inventory position.')
 for(const k of ['additional_text','unique_name'])if(s[k]!==undefined)str(s[k],5000)}
 }
 return {...o,name:str(o.name,200),passives:refs(o.passives,'passive'),skills:refs(o.skills,'skill')} as Plan
}
function catalog(data:Poe2CalculationData){
 const {gems,skillTypes}=data.skills as SkillsSnapshot
 const nodes=(data.tree as {nodes:Record<string,NodeRef>}).nodes
 return {nodes,skillTypes,gems:new Map(gems.filter(g=>g.selectable&&!g.tags.includes('meta')).map(g=>[g.id,g])),classes:(data.characters as Poe2CharacterData).classes}
}
export function exportPlan(name:string,build:Build,data:Poe2CalculationData){
 const {nodes,gems,classes}=catalog(data),omissions:string[]=[]
 const tree=build.tree as {allocatedNodeIds:string[],nodeWeaponSets:Record<string,number[]>}|undefined
 const passives:Ref[]=[],skills:Ref[]=[]
 for(const key of tree?.allocatedNodeIds??[]){
 const id=nodes[key]?.sourceId,sets=tree?.nodeWeaponSets?.[key]??[]
 if(!id){omissions.push(key);continue}
 if(!sets.length)passives.push({id})
 for(const set of sets)passives.push({id,weapon_set:set-1})
 }
 for(const group of (build.poe2Skills??[]) as Build[]){
 const id=String(group.skillId)
 if(gems.get(id)?.kind!=='active'||skills.some(s=>s.id===id)){omissions.push(id);continue}
 const support_skills:Ref[]=[]
 for(const support of (group.supports??[]) as string[]){
 if(gems.get(support)?.kind==='support'&&!support_skills.some(s=>s.id===support))support_skills.push({id:support})
 else omissions.push(support)
 }
 skills.push({id,support_skills})
 }
 const ascendancy=classes.find(c=>c.name===build.className)?.ascendancies.find(a=>a.name===build.ascendancy)?.id
 if(build.ascendancy&&!ascendancy)omissions.push(String(build.ascendancy))
 const json=JSON.stringify({name,ascendancy,passives,skills},null,2)
 readPlan(json)
 return {json,omissions}
}
export async function decodeCode(text:string){
 if(!text.length||text.length>2_097_152||!/^[A-Za-z0-9_-]+={0,2}$/.test(text))throw Error('Choose local XML or a PoB2 code.')
 const source=Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
 const reader=new Blob([source]).stream().pipeThrough(new DecompressionStream('deflate')).getReader()
 let total=0,xml=''
 const decoder=new TextDecoder('utf-8',{fatal:true})
 try{while(true){const {done,value}=await reader.read();if(done)break
 total+=value.length;if(total>2_097_152)throw Error('Decoded XML exceeds 2 MiB.')
 xml+=decoder.decode(value,{stream:true})}
 return xml+decoder.decode()
 }finally{await reader.cancel()}
}
export function importPob(xml:string,data:Poe2CalculationData){
 if(xml.length>2_097_152||/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)|xmlns|xlink:|(?:href|src)\s*=/i.test(xml)||xml.split('<').length>30000)throw Error('Unsafe or oversized XML.')
 const doc=new DOMParser().parseFromString(xml,'application/xml')
 const root=doc.documentElement
 if(root.nodeName!=='PathOfBuilding2'||doc.querySelector('parsererror')||root.querySelectorAll(':scope > Build').length!==1)throw Error('Expected a PoB2 build document.')
 for(const e of doc.querySelectorAll('*')){let n=e.parentElement,d=0;while(n){if(++d>32)throw Error('XML too deep.');n=n.parentElement}}
 const identity=root.querySelector(':scope > Build')!
 const className=identity.getAttribute('className'),level=Number(identity.getAttribute('level'))
 const {classes,gems,skillTypes,nodes}=catalog(data)
 const cls=classes.find(c=>c.name===className)
 if(!cls||!uint(level)||level===0)throw Error('Unknown class or level.')
 const asc=identity.getAttribute('ascendClassName')
 const ascendancy=asc&&asc!=='None'?asc:''
 if(ascendancy&&!cls.ascendancies.some(a=>a.name===ascendancy))throw Error('Unknown ascendancy.')
 const skills=root.querySelector(':scope > Skills')
 const sets=Array.from(skills?.querySelectorAll(':scope > SkillSet')??[])
 const selected=sets.filter(s=>s.getAttribute('id')===(skills?.getAttribute('activeSkillSet')??'1'))
 if(sets.length&&selected.length!==1)throw Error('Ambiguous active skill set.')
 const rows:Build[]=[],omissions:string[]=[]
 // PoB2 stores allocated tree source IDs on the selected Spec. Resolve only IDs
 // present in the local snapshot; source IDs that cannot be mapped stay inert.
 const treeElement=root.querySelector(':scope > Tree')
 const specs=Array.from(treeElement?.querySelectorAll(':scope > Spec')??[])
 const activeSpecIndex=Number(treeElement?.getAttribute('activeSpec')??1)
 const activeSpec=Number.isInteger(activeSpecIndex)&&activeSpecIndex>0?specs[activeSpecIndex-1]:undefined
 const sourceToNode=new Map<string,string>()
 for(const [key,node] of Object.entries(nodes)){sourceToNode.set(key,key);if(node.sourceId)sourceToNode.set(node.sourceId,key)}
 const allocated:string[]=[],nodeWeaponSets:Record<string,number[]>={}
 if(specs.length&&activeSpec){
  const rawNodes=activeSpec.getAttribute('nodes')??''
  for(const sourceId of rawNodes.split(/[\s,;]+/).filter(Boolean)){
   const key=sourceToNode.get(sourceId)
   if(!key){omissions.push('Passive '+sourceId);continue}
   if(!allocated.includes(key))allocated.push(key)
  }
  const assignments=activeSpec.querySelectorAll(':scope > WeaponSet1, :scope > WeaponSet2')
  for(const assignment of assignments){
   const set=Number(assignment.tagName.match(/WeaponSet(\d+)$/)?.[1])
   const values=(assignment.getAttribute('nodes')??'').split(/[\s,;]+/).filter(Boolean)
   if(![1,2,3].includes(set))continue
   for(const sourceId of values){const key=sourceToNode.get(sourceId);if(!key||!allocated.includes(key)){omissions.push('Unknown set '+set+' passive '+sourceId);continue}
   if(key){nodeWeaponSets[key]??=[];if(!nodeWeaponSets[key].includes(set))nodeWeaponSets[key].push(set)}}
  }
 }
 if(specs.length&&!activeSpec)throw Error('Missing active tree specification.')
 let group=0
 for(const skill of (selected[0]??skills)?.querySelectorAll(':scope > Skill')??[]){
 group++
 const [main,...supports]=Array.from(skill.querySelectorAll(':scope > Gem'))
 const id=main?.getAttribute('gemId')??''
 const active=gems.get(id)
 const lvl=Number(main?.getAttribute('level')),quality=Number(main?.getAttribute('quality')??0)
 if(!active||active.kind!=='active'||!uint(lvl)||!lvl||lvl>(active.maxLevel??40)||!uint(quality)||quality>active.maxQuality||main.getAttribute('enabled')==='false'||skill.getAttribute('enabled')==='false'){omissions.push(id||'Missing gem ID');continue}
 const ids:string[]=[]
 for(const s of supports){
 const key=s.getAttribute('gemId')??'',gem=gems.get(key)
 if(!gem||gem.kind!=='support'||s.getAttribute('enabled')==='false'||ids.includes(key)||!['eligible','recommended'].includes(supportAssessment(active,gem,skillTypes).state))omissions.push(key||'Unknown support')
 else ids.push(key)
 }
 const part=Number(main.getAttribute('skillPart')??skill.getAttribute('skillPart')??1)
 if(part!==1)omissions.push(id+' part '+part+' is stored only')
 const assignments=[1,2].filter(n=>skill.getAttribute('set'+n)==='true'||(n===1&&!skill.hasAttribute('set1')))
 if(!assignments.length)omissions.push(id+' has no supported weapon set')
 for(const weaponSet of assignments)rows.push({groupId:'pob-'+group+'-'+weaponSet,skillId:id,name:active.name,level:lvl,quality,supports:ids,selected:group===Number(identity.getAttribute('mainSocketGroup')??1),weaponSet,skillPart:Number.isInteger(part)?part:1})
 if(ids.length)omissions.push(id+' support levels and quality retained in XML only')
 }
 const items=root.querySelector(':scope > Items')
 const setsOfItems=Array.from(items?.querySelectorAll(':scope > ItemSet')??[])
 const chosenItems=setsOfItems.find(s=>s.getAttribute('id')===(items?.getAttribute('activeItemSet')??'1'))
 if(setsOfItems.length&&!chosenItems)throw Error('Missing active item set.')
 const gear:Build={weaponSet:(chosenItems??items)?.getAttribute('weaponSet')==='2'?2:1}
 const slots:Record<string,Poe2EquipmentSlot>={'Weapon 1':'main-hand','Weapon 2':'off-hand','Ring 1':'ring-one','Ring 2':'ring-two',Helmet:'helmet',Gloves:'gloves',Boots:'boots',Belt:'belt',Amulet:'amulet','Body Armour':'body-armour'}
 const inventory=new Map<string,Element>()
 for(const item of items?.querySelectorAll(':scope > Item')??[]){
   const id=item.getAttribute('id')??''
   if(!id||inventory.has(id))throw Error('Invalid or duplicate item ID.')
   inventory.set(id,item)
 }
 const used=new Set<string>()
 for(const node of (chosenItems??items)?.querySelectorAll(':scope > Slot')??[]){
   const name=node.getAttribute('name')??'',id=node.getAttribute('itemId')??'0'
   if(id==='0')continue
   const slot=slots[name.replace(/ Swap$/,'')],item=inventory.get(id)
   if(!slot||!item){omissions.push(name+' item '+id);continue}
   try{
     const raw=item.firstChild?.textContent?.trim()??''
     const lines=raw.split(/\r?\n/),count=/^Rarity: (RARE|UNIQUE)$/i.test(lines[0])?3:2
     const rarity=lines[0].slice(8).toLowerCase()
     lines[0]='Rarity: '+rarity.charAt(0).toUpperCase()+rarity.slice(1)
     const body=lines.slice(count).filter(l=>!/^Implicits: \d+$/.test(l))
     const parsed=parseItem([...lines.slice(0,count),'--------',...body].join('\n'),data.items as ItemCatalogData)
     if(!parsed.slots.includes(slot))throw Error('Incompatible base')
     Object.assign(gear,equipmentPatch(gear,slot,name.endsWith(' Swap')?2:1,{...parsed.instance,pobItemId:id}))
     used.add(id)
     omissions.push(...parsed.unknown.map(line=>name+' / '+line))
   }catch{omissions.push(name+' item '+id+' needs manual base and roll review')}
 }
 for(const id of inventory.keys())if(!used.has(id))omissions.push('Unequipped item '+id)
 if(root.querySelector('Config Input'))omissions.push('Configuration retained in source. Set the encounter in Character.')
 for(const el of root.querySelectorAll('Spec,SkillSet,ItemSet'))if(el!==selected[0]&&el!==activeSpec&&el!==chosenItems)omissions.push(el.tagName+' '+(el.getAttribute('id')??el.getAttribute('title')??'unmapped'))
 const tree=specs.length?{className,ascendancy,allocatedNodeIds:allocated,nodeWeaponSets,attributeSelections:{},variantSelections:{},masterySelections:{},passivePointBudget:Math.max(0,level-1),ascendancyPointBudget:8,weaponSetPointBudgets:{'1':0,'2':0,'3':0}}:undefined
 return {name:'PoB2 · '+className,build:{...gear,pobSource:{xml:xml.match(/[\s\S]{1,400000}/g),omissions},className,ascendancy,level,poe2Skills:rows,...(tree?{tree}:{})},omissions}
}
export function importPlan(raw:string,data:Poe2CalculationData,chosen:string){
 const plan=readPlan(raw)
 const {classes,nodes,gems}=catalog(data)
 const cls=classes.find(c=>plan.ascendancy?c.ascendancies.some(a=>a.id===plan.ascendancy):c.name===chosen)
 if(!cls)throw Error('Choose a class or supply a known ascendancy.')
 const ascendancy=cls.ascendancies.find(a=>a.id===plan.ascendancy)?.name??''
 const ids=new Set(Object.values(nodes).map(n=>n.sourceId))
 const omissions=plan.passives.filter(r=>!ids.has(r.id)).map(r=>r.id)
 for(const s of plan.skills){if(gems.get(s.id)?.kind!=='active')omissions.push(s.id)
 for(const support of s.support_skills??[])if(gems.get(support.id)?.kind!=='support')omissions.push(support.id)}
 return {name:plan.name,build:{className:cls.name,ascendancy,guidance:plan},omissions}
}
