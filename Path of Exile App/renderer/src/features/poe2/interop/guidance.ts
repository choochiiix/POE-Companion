import {parsePob2Item} from './pob2-items.ts'
import {availableEquipmentSlots,equipmentPatch,itemEligibleForSlot,type Poe2EquipmentSlot} from '../character-model.ts'
import type {ItemCatalogData} from '../items-types.ts'
import type {Build} from '../platform.ts'
import type {SkillsSnapshot} from '../skills-types.ts'
import type {Poe2CharacterData} from '../character-model.ts'
import {supportAssessment} from '../skills-model.ts'
import type {Poe2CalculationData} from '../calculations-adapter.ts'
import {encounterKeys,validEncounterValue,type ImportedEncounter} from './encounter.ts'
import {mappingReport,mappingStatusFor} from './report.ts'
import {ascendancyId,indexTree,rootsFor,validateTreeSnapshot} from '../tree-model.ts'
import type {Poe2TreeData,TreeSnapshot,WeaponSetId} from '../tree-types.ts'

type NodeRef={id:string,sourceId?:string,isGenericAttribute?:boolean,isMastery?:boolean,type?:string,group?:string,variantEffects?:{effectId:number}[]}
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
function readConfigReference(set:Element){
 const encounter:ImportedEncounter={},referenceInputs:NonNullable<ImportedEncounter['referenceInputs']>=[]
 for(const input of set.querySelectorAll(':scope > Input')){
  const name=input.getAttribute('name')??'',raw=input.getAttribute('number'),value=raw===null?NaN:Number(raw)
  if(encounterKeys.includes(name as typeof encounterKeys[number])&&validEncounterValue(name as typeof encounterKeys[number],value))encounter[name as typeof encounterKeys[number]]=value
  else if(name&&name.length<=256&&referenceInputs.length<1000){const attributes:Record<string,string>={};for(const attr of Array.from(input.attributes))if(attr.name.length<=64&&attr.value.length<=1000)attributes[attr.name]=attr.value;referenceInputs.push({name,attributes})}
 }
 if(referenceInputs.length)encounter.referenceInputs=referenceInputs
 return encounter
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
 skills.push({id,...(support_skills.length?{support_skills}:{})})
 }
 const ascendancy=classes.find(c=>c.name===build.className)?.ascendancies.find(a=>a.name===build.ascendancy)?.id
 if(build.ascendancy&&!ascendancy)omissions.push(String(build.ascendancy))
 let original:Plan|undefined
 if(build.guidance!==undefined)original=readPlan(JSON.stringify(build.guidance))
 const output:Build={...(original as Build|undefined),name}
 if(ascendancy)output.ascendancy=ascendancy
 else delete output.ascendancy
 if(tree)output.passives=passives
 else if(!original)output.passives=[]
 if(Array.isArray(build.poe2Skills))output.skills=skills
 else if(!original)output.skills=[]
 if(original&&!tree&&!Array.isArray(build.poe2Skills))omissions.push('Original passive and skill guidance is preserved because no canonical tree or skill setup is saved on this build.')
 if(original&&(tree||Array.isArray(build.poe2Skills)))omissions.push('Supported canonical tree and skill edits replace their corresponding guidance lists; unrelated original guidance fields are preserved.')
 const json=JSON.stringify(output,null,2)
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
export async function encodeCode(xml:string){
 const bytes=new TextEncoder().encode(xml)
 if(bytes.length>2_097_152)throw Error('XML exceeds 2 MiB.')
 const reader=new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate')).getReader()
 const chunks:Uint8Array[]=[];let size=0
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1_572_864)throw Error('Compressed code exceeds the size limit.');chunks.push(value)}}finally{await reader.cancel()}
 let binary='';for(const chunk of chunks)for(const byte of chunk)binary+=String.fromCharCode(byte)
 return btoa(binary).replaceAll('+','-').replaceAll('/','_')
}
export function importPob(xml:string,data:Poe2CalculationData){
 if(xml.length>2_097_152||new TextEncoder().encode(xml).length>2_097_152||/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)|xmlns|xlink:|(?:href|src)\s*=|<\/?(?:script|iframe|object|embed|html|svg)(?:\s|\/?>)/i.test(xml)||xml.split('<').length>30000)throw Error('Unsafe or oversized XML.')
 const doc=new DOMParser().parseFromString(xml,'application/xml')
 const root=doc.documentElement
 if(root.nodeName!=='PathOfBuilding2'||doc.querySelector('parsererror')||root.querySelectorAll(':scope > Build').length!==1)throw Error('Expected a PoB2 build document.')
 for(const section of ['Tree','Skills','Items','Config'])if(root.querySelectorAll(`:scope > ${section}`).length>1)throw Error('Duplicate '+section+' section.')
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
 function checkSetIds(elements:Element[],label:string){const ids=new Set<string>();for(const element of elements){const id=element.getAttribute('id');if(!id||ids.has(id))throw Error('Missing or duplicate '+label+' ID.');ids.add(id)}}
 checkSetIds(sets,'skill set')
 const selected=sets.filter(s=>s.getAttribute('id')===(skills?.getAttribute('activeSkillSet')??'1'))
 if(sets.length&&selected.length!==1)throw Error('Ambiguous active skill set.')
 const rows:Build[]=[],omissions:string[]=[]
 const targetVersion=identity.getAttribute('targetVersion')
 if(targetVersion&&targetVersion!=='0_1')omissions.push('Source target version '+targetVersion+' differs from the pinned PoB2 interchange target.')
 const sourceItemsParent=root.querySelector(':scope > Items')
 const sourceItemSets=Array.from(sourceItemsParent?.querySelectorAll(':scope > ItemSet')??[])
 const sourceItemSet=sourceItemSets.find(set=>set.getAttribute('id')===(sourceItemsParent?.getAttribute('activeItemSet')??'1'))
 const sourceWeaponSet=(sourceItemSet?.getAttribute('weaponSet')??sourceItemsParent?.getAttribute('weaponSet')??'1')==='2'?2:1
 const mainGroup=Number(identity.getAttribute('mainSocketGroup')??1)
 // PoB2 stores allocated tree source IDs on the selected Spec. Resolve only IDs
 // present in the local snapshot; source IDs that cannot be mapped stay inert.
 const treeElement=root.querySelector(':scope > Tree')
 const specs=Array.from(treeElement?.querySelectorAll(':scope > Spec')??[])
 const activeSpecIndex=Number(treeElement?.getAttribute('activeSpec')??1)
 const activeSpec=Number.isInteger(activeSpecIndex)&&activeSpecIndex>0?specs[activeSpecIndex-1]:undefined
 const sourceToNode=new Map<string,string>()
 for(const [key,node] of Object.entries(nodes)){sourceToNode.set(key,key);if(node.sourceId)sourceToNode.set(node.sourceId,key)}
 const allocated:string[]=[],nodeWeaponSets:Record<string,number[]>={},attributeSelections:Record<string,string>={},variantSelections:Record<string,number>={},masterySelections:Record<string,string>={}
 let passiveTotal=0
 let unresolvedTree=false
 if(specs.length&&activeSpec){
  const rawNodes=activeSpec.getAttribute('nodes')??''
  for(const sourceId of rawNodes.split(/[\s,;]+/).filter(Boolean)){
   passiveTotal++
   const key=sourceToNode.get(sourceId)
   if(!key){omissions.push('Passive '+sourceId);unresolvedTree=true;continue}
   if(nodes[key]?.type==='masteryMarker'){omissions.push('Mastery marker '+sourceId+' is carried by its mastery effect selection, not the passive allocation list.');continue}
   if(allocated.includes(key)){omissions.push('Duplicate passive '+sourceId);unresolvedTree=true;continue}
   allocated.push(key)
  }
  const assignments=activeSpec.querySelectorAll(':scope > WeaponSet1, :scope > WeaponSet2, :scope > WeaponSet3')
  for(const assignment of assignments){
   const set=Number(assignment.tagName.match(/WeaponSet(\d+)$/)?.[1])
   const values=(assignment.getAttribute('nodes')??'').split(/[\s,;]+/).filter(Boolean)
   if(![1,2,3].includes(set))continue
   for(const sourceId of values){const key=sourceToNode.get(sourceId);if(!key||!allocated.includes(key)){omissions.push('Unknown set '+set+' passive '+sourceId);unresolvedTree=true;continue}
   if(key){nodeWeaponSets[key]??=[];if(!nodeWeaponSets[key].includes(set))nodeWeaponSets[key].push(set)}}
  }
  const masteryRaw=activeSpec.getAttribute('masteryEffects')??''
  if(masteryRaw.trim()&&!/^\{\d+,\d+\}(?:,\{\d+,\d+\})*$/.test(masteryRaw.trim())){omissions.push('Malformed mastery selections');unresolvedTree=true}
  for(const match of masteryRaw.matchAll(/\{(\d+),(\d+)\}/g)){
   const nodeId=sourceToNode.get(match[1]!),node=nodeId?nodes[nodeId]:undefined
   const masteryNode=node as {isMastery?:boolean,type?:string,links?:string[]}|undefined
   const hasAllocatedCluster=masteryNode?.links?.some(id=>allocated.includes(id))===true
   if(!nodeId||!masteryNode?.isMastery||!hasAllocatedCluster||masterySelections[nodeId]!==undefined){omissions.push('Unknown, duplicate, or disconnected mastery '+match[1]);unresolvedTree=true;continue}
   masterySelections[nodeId]=match[2]!
  }
  const overrides=activeSpec.querySelector(':scope > Overrides'),attributeOverride=overrides?.querySelector(':scope > AttributeOverride')
  for(const [field,choice] of [['strNodes','strength'],['dexNodes','dexterity'],['intNodes','intelligence']] as const){
   for(const sourceId of (attributeOverride?.getAttribute(field)??'').split(/[\s,;]+/).filter(Boolean)){
    const nodeId=sourceToNode.get(sourceId),node=nodeId?nodes[nodeId]:undefined
    if(!nodeId||!allocated.includes(nodeId)||!(node as {isGenericAttribute?:boolean}|undefined)?.isGenericAttribute||attributeSelections[nodeId]!==undefined){omissions.push('Invalid or duplicate attribute override '+sourceId);unresolvedTree=true;continue}
    attributeSelections[nodeId]=choice
   }
  }
  for (const other of attributeOverride?.querySelectorAll(':scope > other') ?? []) {
   const sourceId=other.getAttribute('id')??'',nodeId=sourceToNode.get(sourceId),node=nodeId?nodes[nodeId]:undefined
   const name=other.getAttribute('dn')?.toLowerCase()
   const choice=name==='damage'||name==='defences'?name:name==='cost efficiency'?'costEfficiency':undefined
   if(!choice||!nodeId||!allocated.includes(nodeId)||!(node as {isGenericAttribute?:boolean}|undefined)?.isGenericAttribute||attributeSelections[nodeId]!==undefined){
    omissions.push('Unknown or duplicate alternate attribute override '+sourceId);unresolvedTree=true;continue
   }
   attributeSelections[nodeId]=choice
  }
  for(const variant of overrides?.querySelectorAll(':scope > VariantOverride')??[]){
   const sourceId=variant.getAttribute('nodeId')??'',effectId=Number(variant.getAttribute('effectId')),nodeId=sourceToNode.get(sourceId)
   const node=nodeId?nodes[nodeId]:undefined
   if(!nodeId||!allocated.includes(nodeId)||!Number.isInteger(effectId)||!(node?.variantEffects??[]).some((effect:{effectId:number})=>effect.effectId===effectId)){omissions.push('Invalid or unknown variant override '+sourceId);unresolvedTree=true;continue}
   variantSelections[nodeId]=effectId
  }
 }
 if(specs.length&&!activeSpec)throw Error('Missing active tree specification.')
 if(activeSpec){
  const unsupportedSpecAttributes=Array.from(activeSpec.attributes).map(attr=>attr.name).filter(name=>!['nodes','title','treeVersion','classInternalId','ascendancyInternalId'].includes(name))
  const unsupportedSpecChildren=Array.from(activeSpec.children).filter(child=>!['WeaponSet1','WeaponSet2','WeaponSet3','Overrides'].includes(child.tagName))
  if(unsupportedSpecAttributes.length)omissions.push('Additional tree attributes remain source-only.')
  if(unsupportedSpecChildren.length)omissions.push('Additional tree choices or jewel data remain source-only.')
  const treeData=data.tree as Poe2TreeData
  const check:TreeSnapshot={className:className!,ascendancy,allocatedNodeIds:allocated,nodeWeaponSets:nodeWeaponSets as Record<string,WeaponSetId[]>,attributeSelections:{},variantSelections:{},masterySelections:{},passivePointBudget:0,ascendancyPointBudget:0,weaponSetPointBudgets:{'1':0,'2':0,'3':0}}
  const problems=validateTreeSnapshot(check,indexTree(treeData,className!,undefined,ascendancy),rootsFor(treeData,className!,ascendancy),cls.treeIndex,ascendancyId(treeData,className!,ascendancy)).filter(problem=>!problem.includes('point budget'))
  if(problems.length){unresolvedTree=true;omissions.push(...problems.map(problem=>'Tree: '+problem))}
 }
 const sourceSkills=Array.from((selected[0]??skills)?.querySelectorAll(':scope > Skill')??[])
 const sourceSkillGroupIndex=(message:string)=>{
  const group=/^Skill group (\d+)/.exec(message)
  if(group)return Number(group[1])-1
  return sourceSkills.findIndex(skill=>Array.from(skill.querySelectorAll(':scope > Gem')).some(gem=>{
   const id=gem.getAttribute('gemId')??''
   return Boolean(id&&(message===id||message.startsWith(id+' ')))
  }))
 }
 const sourceSkillIsActive=(message:string,groupId?:string)=>{
  const index=groupId?Number(groupId.slice(4))-1:sourceSkillGroupIndex(message),skill=sourceSkills[index]
  if(!skill||index+1!==mainGroup||skill.getAttribute('enabled')==='false')return false
  const main=skill.querySelector(':scope > Gem')
  if(!main||main.getAttribute('enabled')==='false')return false
  const setEnabled=skill.getAttribute('set'+sourceWeaponSet)
  return setEnabled==='true'||(sourceWeaponSet===1&&!skill.hasAttribute('set1'))
 }
 const messageDomain=(message:string)=>{
  if(sourceSkillGroupIndex(message)>=0||/skill|gem|support/i.test(message))return 'skills'
  if(/configuration|encounter|target version/i.test(message))return 'encounter'
  if(/\b(?:passive|mastery|attribute|variant|tree|jewel)\b/i.test(message))return 'tree'
  if(/^Unequipped item\b|^Item \S+ is shared|^(?:Weapon [12](?: Swap)?|Ring [123]|Helmet|Body Armour|Gloves|Boots|Belt|Amulet)\b/i.test(message))return 'equipment'
  return 'source'
 }
 const issueAffectsCalculation=(message:string,domain:string,groupId?:string)=>{
  const status=mappingStatusFor(message)
  if(status==='mapped'||status==='preserved')return false
  if(domain==='skills')return sourceSkillIsActive(message,groupId)||/selected main skill group is invalid/i.test(message)
  if(domain==='equipment'){
   if(/^Unequipped item\b|^Item \S+ is shared/i.test(message))return false
   const slot=/^(Weapon [12](?: Swap)?|Ring [123]|Helmet|Body Armour|Gloves|Boots|Belt|Amulet)\b/i.exec(message)?.[1]
   if(slot?.startsWith('Weapon'))return slot.endsWith('Swap')===(sourceWeaponSet===2)
   return Boolean(slot)
  }
  if(domain==='tree')return !/point budget/i.test(message)
  return false
 }
 const mappedSkillIssues=new Map<number,string>()
 let group=0
 for(const skill of sourceSkills){
 group++
 const [main,...supports]=Array.from(skill.querySelectorAll(':scope > Gem'))
 const id=main?.getAttribute('gemId')??''
 const active=gems.get(id)
 if(supports.some(gem=>gems.get(gem.getAttribute('gemId')??'')?.kind==='active')){omissions.push('Skill group '+group+' contains multiple active gems and remains source-only');continue}
 if(main?.hasAttribute('variantId')){omissions.push(id+' active gem variant remains source-only');continue}
 const lvl=Number(main?.getAttribute('level')),quality=Number(main?.getAttribute('quality')??0)
 if(!active||active.kind!=='active'||!uint(lvl)||!lvl||lvl>(active.maxLevel??40)||!uint(quality)||quality>active.maxQuality){omissions.push(id||'Missing gem ID');continue}
 const ids:string[]=[]
 const supportMetadata:Record<string,{level?:number,quality?:number,enabled?:boolean,verified?:boolean}>={}
 for(const s of supports){
 const key=s.getAttribute('gemId')??'',gem=gems.get(key)
 if(!gem||gem.kind!=='support'||ids.includes(key))omissions.push(key||'Unknown support')
 else {
  ids.push(key)
  const meta:{level?:number,quality?:number,enabled?:boolean,verified?:boolean}={}
  if(s.hasAttribute('variantId')||!['eligible','recommended'].includes(supportAssessment(active,gem,skillTypes).state)){meta.verified=false;omissions.push(key+' compatibility or variant is unverified; retained without effects')}
  for(const field of ['level','quality'] as const){const raw=s.getAttribute(field);if(raw!==null){const value=Number(raw);if(uint(value)&&(field==='quality'||value>0))meta[field]=value;else omissions.push(key+' invalid '+field)}}
  if(s.hasAttribute('enabled'))meta.enabled=s.getAttribute('enabled')!=='false'
  supportMetadata[key]=meta
 }
 }
 const part=Number(main.getAttribute('skillPart')??skill.getAttribute('skillPart')??1)
 if(!Number.isInteger(part)||part<1||part>100){omissions.push(id+' has an invalid skill part and remains source-only');continue}
 const partIssueIndex=part!==1?omissions.length:undefined
 if(part!==1)omissions.push(id+' part '+part+' is stored only')
 if(skill.hasAttribute('mainActiveSkill')&&skill.getAttribute('mainActiveSkill')!=='1'){omissions.push(id+' granted skill selection remains source-only');continue}
 if(supports.some(gem=>gem.hasAttribute('variantId')))omissions.push(id+' support gem variant remains source-only')
 const assignments=[1,2].filter(n=>skill.getAttribute('set'+n)==='true'||(n===1&&!skill.hasAttribute('set1')))
 if(!assignments.length)omissions.push(id+' has no supported weapon set')
 if(assignments.length&&partIssueIndex!==undefined)mappedSkillIssues.set(partIssueIndex,'pob-'+group)
 for(const weaponSet of assignments)rows.push({groupId:'pob-'+group+'-'+weaponSet,skillId:id,name:active.name,level:lvl,quality,supports:ids,supportMetadata,enabled:main.getAttribute('enabled')!=='false'&&skill.getAttribute('enabled')!=='false',selected:group===Number(identity.getAttribute('mainSocketGroup')??1),weaponSet,skillPart:part})
 }
 if(group&&(!Number.isInteger(mainGroup)||mainGroup<1||mainGroup>group))omissions.push('Selected main skill group is invalid and was not selected.')
 const items=root.querySelector(':scope > Items')
 const setsOfItems=Array.from(items?.querySelectorAll(':scope > ItemSet')??[])
 checkSetIds(setsOfItems,'item set')
 const matchingItems=setsOfItems.filter(s=>s.getAttribute('id')===(items?.getAttribute('activeItemSet')??'1'))
 if(setsOfItems.length&&matchingItems.length!==1)throw Error('Missing or ambiguous active item set.')
 const chosenItems=matchingItems[0]
 const rawSet=(chosenItems??items)?.getAttribute('weaponSet')??'1'
 if(rawSet!=='1'&&rawSet!=='2')throw Error('Unsupported or invalid active weapon set.')
 const gear:Build={weaponSet:Number(rawSet)}
 const slots:Record<string,Poe2EquipmentSlot>={'Weapon 1':'main-hand','Weapon 2':'off-hand','Ring 1':'ring-one','Ring 2':'ring-two','Ring 3':'ring-three',Helmet:'helmet',Gloves:'gloves',Boots:'boots',Belt:'belt',Amulet:'amulet','Body Armour':'body-armour'}
 const inventory=new Map<string,Element>()
 for(const item of items?.querySelectorAll(':scope > Item')??[]){
   if(inventory.size>=500)throw Error('PoB inventory exceeds 500 item records.')
   const id=item.getAttribute('id')??''
   if(!id||inventory.has(id))throw Error('Invalid or duplicate item ID.')
   inventory.set(id,item)
 }
 const used=new Set<string>()
 const mappedItemIssues=new Map<number,string>()
 const unequippedItems:Array<{sourceId:string;item:Record<string,unknown>}>=[]
 const usedSlots=new Set<string>()
 let itemSlots=0,mappedSlots=0
 for(const node of (chosenItems??items)?.querySelectorAll(':scope > Slot')??[]){
   const name=node.getAttribute('name')??'',id=node.getAttribute('itemId')??'0'
   if(usedSlots.has(name))throw Error('Duplicate item slot: '+name)
   usedSlots.add(name)
   if(id==='0')continue
   itemSlots++
   const slot=slots[name.replace(/ Swap$/,'')],item=inventory.get(id)
   if(!slot||!item){omissions.push(name+' item '+id);continue}
   try{
     const raw=item.firstChild?.textContent?.trim()??''
     const parsed=parsePob2Item(raw,data.items as ItemCatalogData)
     if(!itemEligibleForSlot({allowedSlots: parsed.slots},slot))throw Error('Incompatible base')
     if(used.has(id))omissions.push('Item '+id+' is shared by source slots; separate copies were created.')
     Object.assign(gear,equipmentPatch(gear,slot,name.endsWith(' Swap')?2:1,{...parsed.instance,pobItemId:id}))
     mappedSlots++
     used.add(id)
     for(const line of parsed.unknown){
       const message=name+' / '+line
       mappedItemIssues.set(omissions.length,id)
       omissions.push(message)
     }
   }catch{omissions.push(name+' item '+id+' needs manual base and roll review')}
 }
 for(const id of inventory.keys())if(!used.has(id)){
  omissions.push('Unequipped item '+id)
  try{const parsed=parsePob2Item(inventory.get(id)!.firstChild?.textContent?.trim()??'',data.items as ItemCatalogData);unequippedItems.push({sourceId:id,item:{...parsed.instance,pobItemId:id}})}
  catch{omissions.push('Unequipped item '+id+' remains source-only because its base or item lines are unsupported.')}
 }
 const config=root.querySelector(':scope > Config')
 const configSets=Array.from(config?.querySelectorAll(':scope > ConfigSet')??[])
 checkSetIds(configSets,'configuration set')
 const chosenConfig=configSets.filter(s=>s.getAttribute('id')===(config?.getAttribute('activeConfigSet')??'1'))
 if(configSets.length&&chosenConfig.length!==1)throw Error('Ambiguous active configuration.')
 const configurations=configSets.map(set=>({id:set.getAttribute('id')!,title:set.getAttribute('title')??'',encounter:readConfigReference(set)}))
 const importedEncounter:ImportedEncounter={}
 const referenceInputs:NonNullable<ImportedEncounter['referenceInputs']>=[]
 const seenInputs=new Set<string>()
 for(const input of (chosenConfig[0]??config)?.querySelectorAll(':scope > Input')??[]){
  const name=input.getAttribute('name')??''
  if(seenInputs.has(name))throw Error('Duplicate configuration input: '+name)
  seenInputs.add(name)
  if(encounterKeys.includes(name as typeof encounterKeys[number])){
   const key=name as typeof encounterKeys[number],raw=input.getAttribute('number'),value=raw===null?NaN:Number(raw)
   if(validEncounterValue(key,value))importedEncounter[key]=value
   else omissions.push('Invalid encounter input '+name)
  }else {
   if(name&&name.length<=256&&referenceInputs.length<1000){const attributes:Record<string,string>={};for(const attr of Array.from(input.attributes))if(attr.name.length<=64&&attr.value.length<=1000)attributes[attr.name]=attr.value;referenceInputs.push({name,attributes})}
   omissions.push('Configuration '+name+' retained in source only')
  }
 }
 if(referenceInputs.length)importedEncounter.referenceInputs=referenceInputs
 if(seenInputs.size)omissions.push('Imported encounter is inactive until explicitly applied.')
 for(const el of root.querySelectorAll('Spec,SkillSet,ItemSet'))if(el!==selected[0]&&el!==activeSpec&&el!==chosenItems)omissions.push(el.tagName+' '+(el.getAttribute('id')??el.getAttribute('title')??'unmapped'))
 if(specs.length)omissions.push('Tree point budgets are unverified; displayed defaults are not evidence of legality.')
 if(unresolvedTree)omissions.push('Invalid tree allocations are retained in the original source and are not applied.')
 const tree=specs.length?{schemaVersion:1,className,ascendancy,allocationMode:0,savedStates:{},allocatedNodeIds:unresolvedTree?[]:allocated,nodeWeaponSets:unresolvedTree?{}:nodeWeaponSets,attributeSelections:unresolvedTree?{}:attributeSelections,variantSelections:unresolvedTree?{}:variantSelections,masterySelections:unresolvedTree?{}:masterySelections,pointBudgetProvenance:'unverified'}:undefined
 if(usedSlots.has('Ring 3')&&!availableEquipmentSlots({className,ascendancy,tree}).includes('ring-three'))
   omissions.push('Ring 3 is inactive until Ritualist has Unfurled Finger allocated.')
 const mappedGroups=new Set(rows.map(row=>String(row.groupId).replace(/-\d+$/,''))).size
 const counts={
  equipment:{mapped:mappedSlots,total:itemSlots},skills:{mapped:mappedGroups,total:group},passives:{mapped:unresolvedTree?0:allocated.length,total:passiveTotal},
  encounter:{mapped:Object.keys(importedEncounter).length,total:seenInputs.size},
 }
 const coverage=Object.entries(counts).filter(([,count])=>count.mapped>0).map(([domain,count])=>({domain,path:`/${domain}/coverage`,status:'mapped' as const,message:`${count.mapped} of ${count.total} records mapped.`}))
 const issues=omissions.map((message,index)=>{
  const domain=messageDomain(message),status=mappingStatusFor(message)
    const sourceId=(domain==='equipment'?mappedItemIssues.get(index):domain==='skills'?mappedSkillIssues.get(index):undefined)
     ??message.match(/^(?:Passive|Mastery|Attribute|Variant)\s+(\S+)/i)?.[1]
   ??(sourceSkillGroupIndex(message)>=0?message.match(/^([^\s/]+)/)?.[1]:undefined)
  return {domain,path:`/${domain}/issues/${index+1}`,...(sourceId?{sourceId}:{}),status,message,affectsCalculation:issueAffectsCalculation(message,domain,mappedSkillIssues.get(index))}
 })
 const report=mappingReport([...coverage,...issues],counts)
 return {name:'PoB2 · '+className,build:{...gear,pobSource:{xml:xml.match(/[\s\S]{1,400000}/g),omissions,report},className,ascendancy,level,poe2Skills:rows,...(Object.keys(importedEncounter).length?{importedEncounter}:{}),...(tree?{tree}:{})},omissions,report,unequippedItems,configurations,activeConfigId:config?.getAttribute('activeConfigSet')??'1'}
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
