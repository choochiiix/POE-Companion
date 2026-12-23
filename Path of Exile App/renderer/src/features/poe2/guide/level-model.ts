import { adaptPoe2Build } from '../calculations-adapter.ts';
import { EQUIPMENT_SLOTS, getEquippedItem, isRecord, itemStableId } from '../character-model.ts';
import type { Poe2ItemRecord } from '../character-model.ts';
import type { Build } from '../platform.ts';
import { summarizeMilestoneTransitions } from '../intelligence/milestone-transition.ts';
import { weaponSetsFor } from '../weaponSets.ts';
import type { GuideContext } from './types.ts';

export type PathRow = { title:string; detail:string; icon?:string|null; kind?:'skill'|'support'|'item'; warning?:boolean; sourceKey?:string };
export type PathStage = { number:number; name:string; level:number; captured:number|null; identity:string; gear:PathRow[]; gems:PathRow[]; passives:PathRow[]; notes:string[]; first:boolean };
export type RequirementGroup = { level:number|null; rows:PathRow[] };
const text = (value:unknown,fallback='Unknown') => typeof value==='string'&&value.trim()?value:fallback;
const capturedLevel = (build:Build)=>typeof build.level==='number'&&Number.isInteger(build.level)&&build.level>=1&&build.level<=100?build.level:null;
const activeSet=(build:Build)=>build.weaponSet===2||build.weaponSet===3?build.weaponSet:1;

function catalogs(context:GuideContext) {
  const gems=new Map(context.data.skills.gems.map(gem=>[gem.id,gem]));
  const items=new Map([...context.data.items.bases,...context.data.items.uniques].map(item=>[item.id,item]));
  const nodes=context.sources.tree?.nodes;
  const passives=Array.isArray(nodes)?new Map(nodes.map(node=>[node.id,node])):new Map(Object.entries(nodes??{}).map(([id,node])=>[id,{...node,id}]));
  const itemName=(item:Poe2ItemRecord|null)=>item?text(item.name,items.get(itemStableId(item))?.name??text(item.baseType,itemStableId(item)||'Unknown item')):'Empty';
  const itemArt=(item:Poe2ItemRecord|null)=>item?(items.get(itemStableId(item))?.icon??items.get(String(item.baseId??''))?.icon):undefined;
  const gemName=(id:unknown)=>gems.get(String(id))?.name??text(id,'Unknown gem');
  const group=(build:Build,index:number)=>{const row=Array.isArray(build.poe2Skills)?build.poe2Skills[index]:undefined;return isRecord(row)?row:undefined;};
  const groupName=(row:Record<string,unknown>|undefined)=>row?gems.get(String(row.skillId))?.name??text(row.name,text(row.skillId,'Unknown gem')):'Unknown group';
  const passive=(id:string)=>passives.get(id)?.name?`${passives.get(id)!.name} [${id}]`:`Node ${id}`;
  return {gems,items,passives,itemName,itemArt,gemName,group,groupName,passive};
}

function snapshotRows(build:Build,index:ReturnType<typeof catalogs>) {
  const gear=EQUIPMENT_SLOTS.flatMap(slot=>(slot.weapon?[1,2,3] as const:[1] as const).flatMap(set=>{
    const item=getEquippedItem(build,slot.key,set);return item?[{title:`${slot.label}${slot.weapon?` · Set ${set}`:''}`,detail:index.itemName(item),icon:index.itemArt(item),kind:'item' as const}]:[];
  }));
  const groups=Array.isArray(build.poe2Skills)?build.poe2Skills.filter(isRecord):[];
  const gems=groups.map(row=>({title:`Set ${String(row.weaponSet??1)} · ${index.groupName(row)}`,detail:`Gem Lv ${String(row.level??'unknown')} · Quality ${String(row.quality??'unknown')}${row.enabled===false?' · Disabled':''}${Array.isArray(row.supports)&&row.supports.length?`\nSupports: ${row.supports.map(index.gemName).join(', ')}`:''}`,icon:index.gems.get(String(row.skillId))?.icon,kind:'skill' as const}));
  const tree=isRecord(build.tree)?build.tree:{};
  const ids=Array.isArray(tree.allocatedNodeIds)?tree.allocatedNodeIds.filter((value):value is string=>typeof value==='string'):null;
  const passives=ids?[{title:`${ids.length} recorded allocations`,detail:ids.map(index.passive).join(' · ')||'None'}]:[{title:'Passive snapshot unavailable',detail:'No recorded allocation list.',warning:true}];
  return {gear,gems,passives};
}

export function guideLevelStages(context:GuideContext):PathStage[] {
  const index=catalogs(context);
  const transitions=summarizeMilestoneTransitions(context.stages.map((stage,i)=>({id:String(i),...stage})));
  return context.stages.map((stage,i)=>{
    const captured=capturedLevel(stage.build);
    const before=context.stages[i-1];
    const transition=transitions[i-1];
    const notes:string[]=[];
    if(captured!==stage.level)notes.push(captured===null?'Captured level unavailable.':`Captured at level ${captured}; planned target level ${stage.level}.`);
    if(before&&stage.level<before.level)notes.push('Saved target level decreases from the previous selected stage.');
    let rows: {gear:PathRow[];gems:PathRow[];passives:PathRow[]}=snapshotRows(stage.build,index);
    if(before&&transition){
      const gear=transition.equipment.changes.map(change=>{
        const old=getEquippedItem(before.build,change.slot,change.weaponSet??1),current=getEquippedItem(stage.build,change.slot,change.weaponSet??1);
        const slot=EQUIPMENT_SLOTS.find(value=>value.key===change.slot)?.label??change.slot;
        return {title:`${slot}${change.weaponSet?` · Set ${change.weaponSet}`:''} · ${change.kind}`,detail:`${index.itemName(old)} → ${index.itemName(current)}${change.changedFields.length?`\nChanged fields: ${change.changedFields.join(', ')}`:''}`,icon:index.itemArt(current??old),kind:'item' as const};
      });
      const skills=transition.skills;
      const value=(field:string,raw:unknown)=>field==='supports'&&Array.isArray(raw)?raw.map(index.gemName).join(', ')||'None':field==='skillId'?index.gemName(raw):raw===undefined?'not captured':typeof raw==='object'?JSON.stringify(raw):String(raw);
      const gems:PathRow[]=skills.comparable?[
        ...skills.changed.map(row=>({title:`Set ${row.set} · ${index.groupName(index.group(before.build,row.beforeIndex))} → ${index.groupName(index.group(stage.build,row.afterIndex))}`,detail:row.changes.map(change=>`${change.field}: ${value(change.field,change.before)} → ${value(change.field,change.after)}`).join('\n'),icon:index.gems.get(String(index.group(stage.build,row.afterIndex)?.skillId))?.icon,kind:'skill' as const})),
        ...skills.unmatchedBefore.map(row=>({title:`Set ${row.set} · ${index.groupName(index.group(before.build,row.index))}`,detail:'Unmatched previous group',icon:index.gems.get(row.skillId??'')?.icon,kind:'skill' as const})),
        ...skills.unmatchedAfter.map(row=>({title:`Set ${row.set} · ${index.groupName(index.group(stage.build,row.index))}`,detail:'Unmatched current group',icon:index.gems.get(row.skillId??'')?.icon,kind:'skill' as const})),
      ]:[{title:'Gem comparison unavailable',detail:skills.reason,warning:true}];
      const tree=transition.tree;
      const passives:PathRow[]=tree.comparable?[
        ...(tree.added.length?[{title:`+${tree.added.length} allocations`,detail:tree.added.map(index.passive).join(' · ')}]:[]),
        ...(tree.removed.length?[{title:`−${tree.removed.length} allocations`,detail:tree.removed.map(index.passive).join(' · ')}]:[]),
        ...tree.weaponSets.map(row=>({title:`${index.passive(row.id)} · weapon sets`,detail:`${row.before.join(', ')||'Shared'} → ${row.after.join(', ')||'Shared'}`})),
        ...tree.choices.map(row=>({title:`${index.passive(row.id)} · ${row.kind}`,detail:`${value('',row.before)} → ${value('',row.after)}`})),
      ]:[{title:'Passive comparison unavailable',detail:tree.reason,warning:true}];
      if(skills.comparable&&(skills.unmatchedBefore.length||skills.unmatchedAfter.length)) notes.push('Unmatched groups may be moved, added, removed or ambiguous legacy groups.');
      if(transition.equipment.limitations.some(reason=>reason.includes('missing')))notes.push('Some equipment slices were unavailable in the snapshots.');
      rows={gear,gems,passives};
    }
    return {number:i+1,name:stage.name,level:stage.level,captured,identity:[text(stage.build.className,'Unknown class'),typeof stage.build.ascendancy==='string'&&stage.build.ascendancy&&stage.build.ascendancy!=='None'?stage.build.ascendancy:null].filter(Boolean).join(' · '),...rows,notes,first:i===0};
  });
}

/** When no milestones were selected, expose the canonical recorded requirement levels rather than implying stages. */
export function guideLevelRequirements(context:GuideContext):{groups:RequirementGroup[];notes:string[]} {
  const index=catalogs(context);
  const groups=new Map<number|null,PathRow[]>();
  const notes:string[]=[];
  const seen=new Set<string>();
  const build=context.build;
  const sets=weaponSetsFor(build).filter(set=>set===activeSet(build)||isRecord(build.weaponSets)&&isRecord(build.weaponSets[String(set)])||Array.isArray(build.poe2Skills)&&build.poe2Skills.some(row=>isRecord(row)&&row.weaponSet===set));
  for(const set of sets){
    try{
      const input=adaptPoe2Build({...build,weaponSet:set},context.data);
      for(const requirement of input.equipment??[]){
        const key=JSON.stringify([requirement.sourceId,requirement.requiredLevel,requirement.requiredAttributes]);
        if(seen.has(key))continue;seen.add(key);
        const minimum=typeof requirement.requiredLevel==='number'&&Number.isInteger(requirement.requiredLevel)&&requirement.requiredLevel>=0?requirement.requiredLevel:null;
        const slot=EQUIPMENT_SLOTS.find(row=>row.key===requirement.slot);
        const item=slot?getEquippedItem(build,slot.key,requirement.weaponSet===2||requirement.weaponSet===3?requirement.weaponSet:set):null;
        const gem=requirement.kind==='active-gem'||requirement.kind==='support-gem';
        const gemRecord=gem?index.gems.get(requirement.itemId??''):undefined;
        const title=gem?index.gemName(requirement.itemId):`${slot?.label??requirement.slot} · ${index.itemName(item)}`;
        const attributes=Object.entries(requirement.requiredAttributes??{}).flatMap(([name,amount])=>typeof amount==='number'&&amount>0?[`${amount} ${name}`]:[]);
        const details=[requirement.weaponSet?`Set ${requirement.weaponSet}`:'Shared equipment',gem?requirement.kind==='support-gem'?'Support gem':'Active gem':'Equipment',...attributes,...(!requirement.requirementsKnown?['Other requirements unresolved']:[])].join(' · ');
        const row:PathRow={title,detail:details,sourceKey:key,icon:gem?gemRecord?.icon:index.itemArt(item),kind:gem?requirement.kind==='support-gem'?'support':'skill':'item',warning:minimum===null||!requirement.requirementsKnown};
        groups.set(minimum,[...(groups.get(minimum)??[]),row]);
      }
    }catch{notes.push(`Requirement calculation unavailable for weapon set ${set}.`);}
  }
  if(!groups.size)notes.push('No source-backed requirement records available for this saved build.');
  notes.push('These are recorded level requirements, not suggested leveling stages. Attributes, slots, passive budgets and other conditions require separate verification.');
  return {groups:[...groups.entries()].sort(([a],[b])=>(a??Infinity)-(b??Infinity)).map(([level,rows])=>({level,rows})),notes};
}
