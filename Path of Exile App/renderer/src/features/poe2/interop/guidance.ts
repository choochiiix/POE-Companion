import type { Placement } from './placements.ts'
import {parsePob2Item} from './pob2-items.ts'
import {availableEquipmentSlots,equipmentPatch,itemEligibleForSlot,type Poe2EquipmentSlot} from '../character-model.ts'
import type {ItemCatalogData} from '../items-types.ts'
import type {Build} from '../platform.ts'
import type {SkillGem,SkillsSnapshot} from '../skills-types.ts'
import type {Poe2CharacterData} from '../character-model.ts'
import {resolveSkillSelection} from '../skills-selection.ts'
import {grantLinks} from './grant-links.ts'
import {supportAssessment} from '../skills-model.ts'
import type {Poe2CalculationData} from '../calculations-adapter.ts'
import {satchelEffects} from './belt-review.ts'
import {encounterKeys,encounterScenario,hasWindDancer,validEncounterValue,type ImportedEncounter} from './encounter.ts'
import {mappingReport,mappingStatusFor} from './report.ts'
import {ascendancyId,allowedForBuild,countPoints,indexTree,rootsFor,pruneDisconnected,treeSnapshotIssues} from '../tree-model.ts'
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
/** Validate a PoB selection against both the pinned interchange card and game grant. */
export function matchesPrimaryGrant(element: Pick<Element,'getAttribute'>, gem: SkillGem) {
 const variant=element.getAttribute('variantId'),grant=element.getAttribute('skillId')
 if(gem.skillDefinitions.some(definition=>definition.sourceGrantId)){
  const selection=resolveSkillSelection(gem,{variant,grant})
  return selection.state==='resolved'&&selection.grantId===gem.grantIds[0]
 }
 if(variant===null&&grant===null)return true
 const primary=gem.grantIds[0]
 if(!primary||grant!==primary)return false
 return variant===null||(variant!==''&&variant===gem.card?.variantId&&primary===gem.card.primaryGrant)
}
export function importPob(xml:string,data:Poe2CalculationData){
 if(xml.length>2_097_152||new TextEncoder().encode(xml).length>2_097_152||/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)|xmlns|xlink:|(?:href|src)\s*=|<\/?(?:script|iframe|object|embed|html|svg)(?:\s|\/?>)/i.test(xml)||xml.split('<').length>30000)throw Error('Unsafe or oversized XML.')
 const doc=new DOMParser().parseFromString(xml,'application/xml')
 const root=doc.documentElement
 if(root.nodeName!=='PathOfBuilding2'||doc.querySelector('parsererror')||root.querySelectorAll(':scope > Build').length!==1)throw Error('Expected a PoB2 build document.')
 for(const section of ['Tree','Skills','Items','Config'])if(root.querySelectorAll(`:scope > ${section}`).length>1)throw Error('Duplicate '+section+' section.')
 for(const e of doc.querySelectorAll('*')){let n=e.parentElement,d=0;while(n){if(++d>32)throw Error('XML too deep.');n=n.parentElement}}
 for(const [selector,parents] of [['Slot',['Items','ItemSet']],['Gem',['Skill']],['Skill',['Skills','SkillSet']],['Item',['Items']]] as const){
  for(const el of root.querySelectorAll(selector)){
   if(!parents.some(parent=>el.parentElement?.tagName===parent))throw Error('Missing or invalid parent for '+selector+'.')
  }
 }
 const identity=root.querySelector(':scope > Build')!
 const className=identity.getAttribute('className'),level=Number(identity.getAttribute('level'))
 const {classes,gems,skillTypes,nodes}=catalog(data)
 const cls=classes.find(c=>c.name===className)
 if(!cls||!uint(level)||level===0||level>100)throw Error('Unknown class or level.')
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
 const issues:import('./report.ts').MappingIssue[]=[]
 const occurrences=new Map<string,number>()
 function diagnostics(domain:string,record:string,active:boolean,sourceId?:string,
  disposition?:import('./report.ts').MappingStatus){
  return (...messages:string[])=>{
   for(const raw of messages){
    if(issues.length>=2000)throw Error('Import exceeds the diagnostic limit.')
    const message=raw.length>512?raw.slice(0,509)+'...':raw
    const status=disposition??mappingStatusFor(message)
    if(record.length>480||(sourceId?.length??0)>256)throw Error('Source identifier exceeds the supported length.')
    const base='/'+domain+'/'+record
    const occurrence=(occurrences.get(base)??0)+1
    occurrences.set(base,occurrence)
    issues.push({domain,path:base+'/'+occurrence,...(disposition?{disposition}:{}),...(sourceId?{sourceId}:{}),status,message,
      affectsCalculation:active&&(status==='invalid'||status==='unsupported')})
    omissions.push(message)
   }
  }
 }
 let note=diagnostics('source','Build',false)
 const referenceStats=Array.from(identity.querySelectorAll(':scope > PlayerStat')).map((stat,index)=>{
  const name=stat.getAttribute('stat'),raw=stat.getAttribute('value')
  const validName=!!name?.trim()&&name.length<=128
  if(!validName||!raw||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(raw.trim())||!Number.isFinite(Number(raw))){
   diagnostics('reference','PlayerStat/'+(index+1),false,undefined,'invalid')('Invalid reference statistic at position '+(index+1)+'.')
   return {name:validName?name:'Unnamed statistic '+(index+1),value:null}
  }
  return {name,value:Number(raw)}
 })
 const targetVersion=identity.getAttribute('targetVersion')
 if(targetVersion&&targetVersion!=='0_1')note('Source target version '+targetVersion+' differs from the pinned PoB2 interchange target.')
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
 note=diagnostics("tree", "Spec/"+activeSpecIndex, true)
 let passiveTotal=0
 let unresolvedTree=false
 const pendingNodes:string[]=[]
 const withheld = new Set<string>()
 const allocatedSource = new Map<string,string>()
 const pendingVariants:Array<{sourceId:string,effectId:number}>=[]
 const nodeNote=(id:string)=>diagnostics('tree','Spec/'+activeSpecIndex+'/nodes/'+encodeURIComponent(id),true,id)
 if(specs.length&&activeSpec){
  const version=activeSpec.getAttribute('treeVersion')
  if(version&&version!=='1_0')note('Tree version differs from the pinned snapshot. Only exact node IDs are considered.')
  const rawNodes=activeSpec.getAttribute('nodes')??''
  for(const sourceId of rawNodes.split(/[\s,;]+/).filter(Boolean)){
   passiveTotal++
   const key=sourceToNode.get(sourceId)
   if(!key){pendingNodes.push(sourceId);nodeNote(sourceId)('Passive '+sourceId);continue}
   if(nodes[key]?.type==='masteryMarker'){note('Mastery marker '+sourceId+' is carried by its mastery effect selection, not the passive allocation list.');continue}
   if(allocatedSource.has(key)){nodeNote(sourceId)('Duplicate passive '+sourceId);continue}
   allocatedSource.set(key,sourceId)
   allocated.push(key)
  }
  const assignments=activeSpec.querySelectorAll(':scope > WeaponSet1, :scope > WeaponSet2, :scope > WeaponSet3')
  for(const assignment of assignments){
   const set=Number(assignment.tagName.match(/WeaponSet(\d+)$/)?.[1])
   const values=(assignment.getAttribute('nodes')??'').split(/[\s,;]+/).filter(Boolean)
   if(![1,2,3].includes(set))continue
   for(const sourceId of values){const key=sourceToNode.get(sourceId);if(!key||!allocated.includes(key)){nodeNote(sourceId)('Unknown set '+set+' passive '+sourceId);continue}
   if(set===3&&!allocated.includes('50042')){withheld.add(key);nodeNote(sourceId)('Weapon set 3 requires Manifold Master');continue}
   if(key){nodeWeaponSets[key]??=[];if(!nodeWeaponSets[key].includes(set))nodeWeaponSets[key].push(set);else nodeNote(sourceId)('Duplicate weapon set assignment '+set)}}
  }
  const masteryRaw=activeSpec.getAttribute('masteryEffects')??''
  if(masteryRaw.trim()&&!/^\{\d+,\d+\}(?:,\{\d+,\d+\})*$/.test(masteryRaw.trim())){note('Malformed mastery selections')}
  for(const match of masteryRaw.matchAll(/\{(\d+),(\d+)\}/g)){
   const nodeId=sourceToNode.get(match[1]!),node=nodeId?nodes[nodeId]:undefined
   const masteryNode=node as {isMastery?:boolean,type?:string,links?:string[]}|undefined
   const hasAllocatedCluster=masteryNode?.links?.some(id=>allocated.includes(id))===true
   if(!nodeId||!masteryNode?.isMastery||!hasAllocatedCluster||masterySelections[nodeId]!==undefined){note('Unknown, duplicate, or disconnected mastery '+match[1]);continue}
   masterySelections[nodeId]=match[2]!
  }
  const overrides=activeSpec.querySelector(':scope > Overrides'),attributeOverride=overrides?.querySelector(':scope > AttributeOverride')
  for(const [field,choice] of [['strNodes','strength'],['dexNodes','dexterity'],['intNodes','intelligence']] as const){
   for(const sourceId of (attributeOverride?.getAttribute(field)??'').split(/[\s,;]+/).filter(Boolean)){
    const nodeId=sourceToNode.get(sourceId),node=nodeId?nodes[nodeId]:undefined
    if(!nodeId||!allocated.includes(nodeId)||!(node as {isGenericAttribute?:boolean}|undefined)?.isGenericAttribute||attributeSelections[nodeId]!==undefined){nodeNote(sourceId)('Invalid or duplicate attribute override '+sourceId);if(nodeId)withheld.add(nodeId);continue}
    attributeSelections[nodeId]=choice
   }
  }
  for (const other of attributeOverride?.querySelectorAll(':scope > other') ?? []) {
   const sourceId=other.getAttribute('id')??'',nodeId=sourceToNode.get(sourceId),node=nodeId?nodes[nodeId]:undefined
   const name=other.getAttribute('dn')?.toLowerCase()
   const choice=name==='damage'||name==='defences'?name:name==='cost efficiency'?'costEfficiency':undefined
   if(!choice||!nodeId||!allocated.includes(nodeId)||!(node as {isGenericAttribute?:boolean}|undefined)?.isGenericAttribute||attributeSelections[nodeId]!==undefined){
    nodeNote(sourceId)('Unknown or duplicate alternate attribute override '+sourceId);if(nodeId)withheld.add(nodeId);continue
   }
   attributeSelections[nodeId]=choice
  }
  for(const variant of overrides?.querySelectorAll(':scope > VariantOverride')??[]){
   const sourceId=variant.getAttribute('nodeId')??'',effectId=/^\d+$/.test(variant.getAttribute('effectId')??'')?Number(variant.getAttribute('effectId')):NaN,nodeId=sourceToNode.get(sourceId)
   const node=nodeId?nodes[nodeId]:undefined
   if(!nodeId&&pendingNodes.includes(sourceId)&&Number.isSafeInteger(effectId)){
    pendingVariants.push({sourceId,effectId})
    nodeNote(sourceId)('Unknown variant override '+sourceId)
    continue
   }
   if(!nodeId||variantSelections[nodeId]!==undefined||!allocated.includes(nodeId)||!Number.isInteger(effectId)||!(node?.variantEffects??[]).some((effect:{effectId:number})=>effect.effectId===effectId)){nodeNote(sourceId)('Invalid or unknown variant override '+sourceId);if(nodeId)withheld.add(nodeId);if(Number.isSafeInteger(effectId))pendingVariants.push({sourceId,effectId});continue}
   variantSelections[nodeId]=effectId
  }
 }
 if(specs.length&&!activeSpec)throw Error('Missing active tree specification.')
 if(activeSpec){
  const unsupportedSpecAttributes=Array.from(activeSpec.attributes).map(attr=>attr.name).filter(name=>!['nodes','title','treeVersion','classInternalId','ascendancyInternalId'].includes(name))
  const unsupportedSpecChildren=Array.from(activeSpec.children).filter(child=>!['WeaponSet1','WeaponSet2','WeaponSet3','Overrides'].includes(child.tagName))
  if(unsupportedSpecAttributes.length)note('Additional tree attributes remain source-only.')
  if(unsupportedSpecChildren.length)note('Additional tree choices or jewel data remain source-only.')
  const treeData=data.tree as Poe2TreeData
  const indexed=indexTree(treeData,className!,undefined,ascendancy)
  const expectedRoots=rootsFor(treeData,className!,ascendancy)
  const classRoot=treeData.classStartNodeIds[className!]
  const selectedAscendancy=ascendancyId(treeData,className!,ascendancy)
  const ascendancyRoot=selectedAscendancy?treeData.ascendancyStartNodeIds[selectedAscendancy==='Witch3b'?'Witch3':selectedAscendancy]:undefined
  const roots=expectedRoots.filter(id=>indexed.has(id))
  if(!classRoot||!indexed.has(classRoot)){
   note('Missing class root; passive allocations are retained for review.')
   for(const key of allocated)if(!indexed.get(key)?.ascendancyId)withheld.add(key)
  }
  if(selectedAscendancy&&(!ascendancyRoot||!indexed.has(ascendancyRoot))){
   note('Missing ascendancy root; ascendancy allocations are retained for review.')
   for(const key of allocated)if(indexed.get(key)?.ascendancyId)withheld.add(key)
  }
  for(const key of allocated){
   const node=indexed.get(key)
   if(!node||!allowedForBuild(node,cls.treeIndex,selectedAscendancy)){
    withheld.add(key)
    nodeNote(allocatedSource.get(key)??key)('Passive is outside the selected class or ascendancy.')
   }
  }
  const connected=pruneDisconnected(indexed,roots,new Set(allocated.filter(id=>!withheld.has(id))),nodeWeaponSets as Record<string,WeaponSetId[]>)
  for(const key of [...allocated]){
   if(connected.has(key))continue
   const id=allocatedSource.get(key)??key
   if(!withheld.has(key))nodeNote(id)('Disconnected passive '+id+' retained for review.')
   delete nodeWeaponSets[key]
   pendingNodes.push(id)
   allocated.splice(allocated.indexOf(key),1)
   delete attributeSelections[key]
   delete variantSelections[key]
  }
  for(const id of Object.keys(masterySelections)){
   if(![...(indexed.get(id)?.links??[])].some(key=>connected.has(key))){
    delete masterySelections[id]
    nodeNote(id)('Disconnected mastery '+id+' retained for review.')
   }
  }
  const check:TreeSnapshot={className:className!,ascendancy,allocatedNodeIds:allocated,nodeWeaponSets:nodeWeaponSets as Record<string,WeaponSetId[]>,attributeSelections:{},variantSelections:{},masterySelections:{},passivePointBudget:0,ascendancyPointBudget:0,weaponSetPointBudgets:{'1':0,'2':0,'3':0}}
  const totals=countPoints(indexed,roots,check,1)
  diagnostics('tree','Spec/'+activeSpecIndex+'/budget',false,undefined,'preserved')(`Tree point budgets are unverified; recovered spend: ${totals.passive} passive, ${totals.ascendancy} ascendancy, and ${totals.weapon1}/${totals.weapon2}/${totals.weapon3} weapon-set points.`)
  const {errors:problems}=treeSnapshotIssues(check,indexed,roots,cls.treeIndex,selectedAscendancy)
  if(problems.length){unresolvedTree=true;note(...problems.map(problem=>'Tree: '+problem))}
 }
 const gemState=(el:Element)=>{
  const flag=el.getAttribute('corrupted'),level=el.getAttribute('corruptLevel')
  return {...(flag==='true'||flag==='false'?{corrupted:flag==='true'}:{}),
    ...(level!==null&&/^-?\d{1,2}$/.test(level)?{corruptLevel:Number(level)}:{})}
 }
 const ambiguousComponent=(el:Element)=>['statSetIndex','statSetIndexCalcs'].some(key=>{
  const value=el.getAttribute(key)
  return value!==null&&value!=='nil'&&value!=='1'
 })||(el.hasAttribute('count')&&el.getAttribute('count')!=='1')
 const sourceSkills=Array.from((selected[0]??skills)?.querySelectorAll(':scope > Skill')??[])
 let group=0,supportTotal=0,retainedSupports=0,verifiedLinks=0
 for(const skill of sourceSkills){
 group++
 const enabled=skill.getAttribute('set'+sourceWeaponSet)
 note=diagnostics('skills','SkillSet/'+(selected[0]?.getAttribute('id')??'1')+'/Skill/'+group,
   group===mainGroup&&skill.getAttribute('enabled')!=='false'&&skill.querySelector(':scope > Gem')?.getAttribute('enabled')!=='false'&&
   (enabled==='true'||(sourceWeaponSet===1&&enabled===null)), 'pob-'+group)
 const [main,...supports]=Array.from(skill.querySelectorAll(':scope > Gem'))
 supportTotal+=supports.length
 const id=main?.getAttribute('gemId')??''
 const active=gems.get(id)
 if(supports.some(gem=>gems.get(gem.getAttribute('gemId')??'')?.kind==='active')){note('Skill group '+group+' contains multiple active gems and remains source-only');continue}
 if(main?.hasAttribute('count')&&main.getAttribute('count')!=='1'){note(id+' has an unsupported instance count and remains source-only');continue}
 if(active&&!matchesPrimaryGrant(main,active)){note(id+' active gem variant remains source-only');continue}
 const lvl=Number(main?.getAttribute('level')),quality=Number(main?.getAttribute('quality')??0)
 if(!active||active.kind!=='active'||!uint(lvl)||!lvl||lvl>(active.maxLevel??40)||!uint(quality)||quality>active.maxQuality){note(id||'Missing gem ID');continue}
 const selectionEvidence=resolveSkillSelection(active,{variant:main.getAttribute('variantId'),grant:main.getAttribute('skillId')})
 const indexes=[main.getAttribute('statSetIndex'),main.getAttribute('statSetIndexCalcs'),
  main.getAttribute('skillPart'),skill.getAttribute('skillPart')].filter((v):v is string=>v!==null&&v!=='nil')
 const part=Number(indexes[0]??1)
 const grant=selectionEvidence.state==='resolved'?active.skillDefinitions.find(d=>d.id===selectionEvidence.definitionId):undefined
 if(indexes.some(value=>!/^[1-9]\d*$/.test(value)||Number(value)!==part)||part>100||
    (part!==1&&!grant?.statSets?.[part-1])){
  note(id+' has an ambiguous or unsupported component and remains source-only');continue
 }
 const enabledLinks=supports.filter(s=>s.getAttribute('enabled')!=='false')
 const links=enabledLinks.flatMap(s=>{
  const instanceId=s.getAttribute('gemId')??'',gem=gems.get(instanceId)
  const level=Number(s.getAttribute('level')),quality=Number(s.getAttribute('quality')??0)
  if(!gem||gem.kind!=='support'||!matchesPrimaryGrant(s,gem)||ambiguousComponent(s)||
    !uint(level)||!level||level>(gem.maxLevel??40)||!uint(quality)||quality>gem.maxQuality)return []
  return [{instanceId,gem,level,quality}]
 })
 const resolved=selectionEvidence.state==='resolved'&&links.length===enabledLinks.length
  ?grantLinks(active,links,skillTypes):undefined
 const ids:string[]=[]
 const supportMetadata:Record<string,{level?:number,quality?:number,enabled?:boolean,verified?:boolean,eligibleGrants?:string[]}>={}
 for(const s of supports){
 const key=s.getAttribute('gemId')??'',gem=gems.get(key)
 if(!gem||gem.kind!=='support'||ids.includes(key))note(key||'Unknown support')
 else {
  ids.push(key)
  const meta:typeof supportMetadata[string]={}
  const assessment=supportAssessment(active,gem,skillTypes)
  const verifiedGrant=matchesPrimaryGrant(s,gem)&&!ambiguousComponent(s)
  const grants=resolved?.get(key)
  if(grants&&active.skillDefinitions.length>1)meta.eligibleGrants=grants
  const groupVerified=!!grant&&grants?.includes(grant.id)&&s.getAttribute('enabled')!=='false'
  if(!verifiedGrant||(!groupVerified&&!['eligible','recommended'].includes(assessment.state))){
   meta.verified=false
   if(grants?.length)diagnostics('skills','Skill/'+group+'/Support/'+ids.length,false,'pob-'+group,'mapped')(
    active.name+' / '+gem.name+' applies only to a secondary grant. No effect on the selected grant.')
   else note(active.name+' / '+gem.name+' retained without effects. '+(verifiedGrant?assessment.message:'Variant or granted skill does not match the pinned definition.'))
  }
  for(const field of ['level','quality'] as const){const raw=s.getAttribute(field);if(raw!==null){const value=Number(raw);if(raw.trim()&&uint(value)&&(field==='quality'||value>0)){
    meta[field]=value
    if(value>(field==='quality'?gem.maxQuality:gem.maxLevel??40)){meta.verified=false;note(gem.name+' '+field+' exceeds the catalog limit. Source value retained without effects.')}
   }else {meta.verified=false;note(key+' invalid '+field)}}}
  if(s.hasAttribute('enabled'))meta.enabled=s.getAttribute('enabled')!=='false'
  supportMetadata[key]={...meta,...gemState(s)}
 }
 }
 const selection=skill.getAttribute('mainActiveSkill')
 const primarySelected=main.getAttribute('skillId')===active.grantIds[0]
 if(selection!==null&&selection!=='1'&&!(selection==='nil'&&primarySelected)){note(id+' granted skill selection remains source-only');continue}
 if(skill.getAttribute('set3')==='true')diagnostics('skills','Skill/'+group+'/set3',false,'pob-'+group)('Inactive SkillSet 3 assignment preserved for group '+group+'.')
 const assignments=[1,2].filter(n=>skill.getAttribute('set'+n)==='true'||(n===1&&!skill.hasAttribute('set1')))
 if(!assignments.length)note(id+' has no supported weapon set')
 if(assignments.length){retainedSupports+=ids.length;verifiedLinks+=ids.filter(id=>supportMetadata[id].verified!==false||supportMetadata[id].eligibleGrants?.length).length}
 for(const weaponSet of assignments)rows.push({groupId:'pob-'+group+'-'+weaponSet,skillId:id,...gemState(main),...(skill.getAttribute('set3')==='true'?{sourceWeaponSets:[...assignments,3]}:{}),name:active.name,level:lvl,quality,supports:ids,supportMetadata,enabled:main.getAttribute('enabled')!=='false'&&skill.getAttribute('enabled')!=='false',selected:group===Number(identity.getAttribute('mainSocketGroup')??1),weaponSet,skillPart:part})
 }
 if(group&&(!Number.isInteger(mainGroup)||mainGroup<1||mainGroup>group))diagnostics('skills','Build/mainSocketGroup',true)('Selected main skill group is invalid and was not selected.')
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
 const placements:Placement[]=[]
 let expectedPlacements=0
 const used=new Set<string>()
 function placeItem(kind:'jewel'|'flask'|'charm',slot:string,itemId:string,enabled?:boolean){
  expectedPlacements++
  const raw=inventory.get(itemId)?.firstChild?.textContent?.trim()
  if(!raw||raw.length>16000||used.has(itemId)||placements.some(row=>row.slot===slot)){
   diagnostics('equipment','placement/'+slot,false)('Missing or duplicate '+kind+' assignment.')
   return
  }
  const name=raw.split(/\r?\n/)[1]?.trim().slice(0,128)
  if(!name)return
  placements.push({kind,slot,itemId,name,raw,...(enabled===undefined?{}:{enabled})})
  used.add(itemId)
  diagnostics('equipment','placement/'+slot,false,itemId,'preserved')(name+' in '+slot+' retained for activation review.')
 }
 for(const socket of activeSpec?.querySelectorAll(':scope > Sockets > Socket')??[]){
  const id=socket.getAttribute('itemId'),node=socket.getAttribute('nodeId')
  if(id&&id!=='0'&&node)placeItem('jewel',node,id)
 }
 for(const rune of (chosenItems??items)?.querySelectorAll(':scope > RuneSlot')??[]){
  const slot=rune.getAttribute('slotName'),name=rune.getAttribute('runeName')
  if(!name||name==='None')continue
  expectedPlacements++
  if(slot&&slot.length<=100&&name.length<=128)placements.push({kind:'rune',slot,name})
  else diagnostics('equipment','RuneSlot/'+expectedPlacements,true,undefined,'invalid')('Invalid rune assignment.')
 }
 const unequippedItems:Array<{sourceId:string;item:Record<string,unknown>}>=[]
 let occupiedThirdRing=false
 const usedSlots=new Set<string>()
 let itemSlots=0,mappedSlots=0,editableItems=0,nativeAffixes=0,identifiedAffixes=0,sourceAffixes=0
 for(const node of (chosenItems??items)?.querySelectorAll(':scope > Slot')??[]){
   const name=node.getAttribute('name')??'',id=node.getAttribute('itemId')??'0'
   if(usedSlots.has(name))throw Error('Duplicate item slot.')
   usedSlots.add(name)
   if(id==='0')continue
   if(/^(Charm [1-6]|Flask [12])$/.test(name)){
    placeItem(name.startsWith('Charm')?'charm':'flask',name,id,node.getAttribute('active')!=='false')
    continue
   }
   itemSlots++
   if(name==='Ring 3')occupiedThirdRing=true
   const path='ItemSet/'+(chosenItems?.getAttribute('id')??'1')+'/Slot/'+encodeURIComponent(name)
   const active=!name.startsWith('Weapon')||name.endsWith('Swap')===(sourceWeaponSet===2)
   note=diagnostics('equipment',path,active)
   const slot=slots[name.replace(/ Swap$/,'')],item=inventory.get(id)
   if(!slot||!item){note(name+' item '+id);continue}
   try{
     const raw=item.firstChild?.textContent?.trim()??''
     const parsed=parsePob2Item(raw,data.items as ItemCatalogData)
     if(!itemEligibleForSlot({allowedSlots: parsed.slots},slot))throw Error('Incompatible base')
     if(used.has(id))note('Item '+id+' is shared by source slots; separate copies were created.')
     Object.assign(gear,equipmentPatch(gear,slot,name.endsWith(' Swap')?2:1,{...parsed.instance,pobItemId:id}))
     const instance:Build=parsed.instance
     const ref=instance.pobReference as Build
     if(ref.editable===true)editableItems++
     const declared=parsed.instance.pobReference.properties.filter(line=>/^(Prefix|Suffix): /.test(line)).length
     if(declared){
      sourceAffixes+=declared
      const native=Array.isArray(instance.rawExplicitRolls)?instance.rawExplicitRolls.length:0
      nativeAffixes+=Math.min(declared,native)
      const inferred=Array.isArray(instance.explicit)?instance.explicit.filter(line=>line?.inferred===true).length:0
      identifiedAffixes+=Math.min(declared,native+(parsed.instance.pobReference.special?.length??0)+inferred)
     }
     mappedSlots++
     used.add(id)
     note=diagnostics('equipment',path,active,id,'unsupported')
     const satchel=slot==='belt'&&satchelEffects(instance)
     const transformed=slot==='gloves'&&instance.baseType==='Fists of Stone'?
       parsed.instance.pobReference.special?.flatMap(row=>row.effects)??[]:[]
     for(const line of parsed.unknown){
       const message=name+' / '+line
       if(satchel&&/^(?:Flasks gain [\d.]+ charges per Second \(implicit\)|\d+% (?:reduced Flask Life Recovery rate|increased Flask Charges gained)|Life Recovery from Flasks also applies to Energy Shield)$/.test(line)){
        diagnostics('equipment',path,false,id,'preserved')(message+' · Applied only in the flask preview.')
        continue
       }
       if(transformed.filter(effect=>effect.text===line&&!effect.id.includes('projectile')).length===1&&
          !unresolvedTree&&allocated.includes('39595')&&ascendancy==='Martial Artist'){
        diagnostics('equipment',path,false,id,'preserved')(message+' · Verified transformed roll. Requires Way of the Stonefist.')
        continue
       }
       note(message)
     }
   }catch{note(name+' item '+id+' needs manual base and roll review')}
 }
 for(const id of inventory.keys())if(!used.has(id)){
  note=diagnostics('equipment','Item/'+encodeURIComponent(id),false,id)
  note('Unequipped item '+id)
  try{const parsed=parsePob2Item(inventory.get(id)!.firstChild?.textContent?.trim()??'',data.items as ItemCatalogData);unequippedItems.push({sourceId:id,item:{...parsed.instance,pobItemId:id}})}
  catch{note('Unequipped item '+id+' remains source-only because its base or item lines are unsupported.')}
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
  note=diagnostics('encounter','ConfigSet/'+(chosenConfig[0]?.getAttribute('id')??'1')+'/Input/'+encodeURIComponent(name),false)
  if(seenInputs.has(name))throw Error('Duplicate configuration input.')
  seenInputs.add(name)
  if(encounterKeys.includes(name as typeof encounterKeys[number])){
   const key=name as typeof encounterKeys[number],raw=input.getAttribute('number'),value=raw===null?NaN:Number(raw)
   if(validEncounterValue(key,value))importedEncounter[key]=value
   else note('Invalid encounter input '+name)
  }else {
   if(name&&name.length<=256&&referenceInputs.length<1000){const attributes:Record<string,string>={};for(const attr of Array.from(input.attributes))if(attr.name.length<=64&&attr.value.length<=1000)attributes[attr.name]=attr.value;referenceInputs.push({name,attributes})}
   note('Configuration '+name+' retained in source only')
  }
 }
 if(referenceInputs.length)importedEncounter.referenceInputs=referenceInputs
 if(seenInputs.size)diagnostics('encounter','Config',false)('Imported encounter is inactive until explicitly applied.')
 for(const el of root.querySelectorAll('Spec,SkillSet,ItemSet'))if(el!==selected[0]&&el!==activeSpec&&el!==chosenItems)diagnostics('source',el.tagName,false)(el.tagName+' '+(el.getAttribute('id')??el.getAttribute('title')??'unmapped'))
 note=diagnostics('tree','Spec/'+activeSpecIndex,true)
 if(specs.length)note('Tree point budgets are unverified; displayed defaults are not evidence of legality.')
 if(unresolvedTree)note('Invalid tree allocations are retained in the original source and are not applied.')
 const tree=specs.length?{schemaVersion:1,className,ascendancy,allocationMode:0,savedStates:{},allocatedNodeIds:unresolvedTree?[]:allocated,nodeWeaponSets:unresolvedTree?{}:nodeWeaponSets,attributeSelections:unresolvedTree?{}:attributeSelections,variantSelections:unresolvedTree?{}:variantSelections,masterySelections:unresolvedTree?{}:masterySelections,pointBudgetProvenance:'unverified'}:undefined
 if(occupiedThirdRing&&!availableEquipmentSlots({className,ascendancy,tree}).includes('ring-three'))
   diagnostics('equipment','Slot/Ring%203',false)('Ring 3 is inactive until Ritualist has Unfurled Finger allocated.')
 const mappedGroups=new Set(rows.map(row=>String(row.groupId).replace(/-\d+$/,''))).size
 const counts={
  supports:{mapped:retainedSupports,total:supportTotal},verifiedLinks:{mapped:verifiedLinks,total:supportTotal},
  identifiedAffixes:{mapped:identifiedAffixes,total:sourceAffixes},
  editableItems:{mapped:editableItems,total:mappedSlots},nativeAffixes:{mapped:nativeAffixes,total:sourceAffixes},
  placements:{mapped:placements.length,total:expectedPlacements},
  equipment:{mapped:mappedSlots,total:itemSlots},skills:{mapped:mappedGroups,total:group},passives:{mapped:unresolvedTree?0:allocated.length,total:passiveTotal},
  encounter:{mapped:encounterKeys.filter(key=>importedEncounter[key]!==undefined).length+
    Object.keys(encounterScenario(importedEncounter,hasWindDancer(rows,gear.weaponSet))).length,total:seenInputs.size},
 }
 const coverage=Object.entries(counts).filter(([,count])=>count.mapped>0).map(([domain,count])=>({domain,path:`/${domain}/coverage`,status:'mapped' as const,message:`${count.mapped} of ${count.total} records mapped.`}))
 const report=mappingReport([...coverage,...issues],counts)
 return {name:'PoB2 · '+className,build:{...gear,pobSource:{...(referenceStats.length?{referenceStats}:{}),...(placements.length?{placements}:{}),...(pendingNodes.length?{pendingNodes}:{}),...(pendingVariants.length?{pendingVariants}:{}),xml:xml.match(/[\s\S]{1,400000}/g),omissions,report},className,ascendancy,level,poe2Skills:rows,...(Object.keys(importedEncounter).length?{importedEncounter}:{}),...(tree?{tree}:{})},omissions,report,unequippedItems,configurations,activeConfigId:config?.getAttribute('activeConfigSet')??'1'}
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
