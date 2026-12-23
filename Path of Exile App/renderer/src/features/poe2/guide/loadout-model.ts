import { EQUIPMENT_SLOTS, getEquippedItem, isRecord, itemStableId, type Poe2ItemRecord } from '../character-model.ts';
import { weaponSetsFor } from '../weaponSets.ts';
import type { Build } from '../platform.ts';
import type { ItemCatalogData } from '../items-types.ts';
import { itemProperties, itemRequirements } from '../item-card-model.ts';

export function equippedGuideRows(build:Build) {
  const sets=weaponSetsFor(build);
  const active=sets.find(set=>set===build.weaponSet)??1;
  const general=EQUIPMENT_SLOTS.filter(slot=>!slot.weapon).flatMap(slot=>{
    const item=getEquippedItem(build,slot.key,active);
    return item?[{...slot,item}]:[];
  });
  const weapons=[...sets].sort((a,b)=>(a===active?-1:0)-(b===active?-1:0)||a-b).map(set=>({
    set,active:set===active,rows:EQUIPMENT_SLOTS.filter(slot=>slot.weapon).flatMap(slot=>{
      const item=getEquippedItem(build,slot.key,set);
      return item?[{...slot,item}]:[];
    }),
  })).filter(group=>group.active||group.rows.length>0);
  return {general,weapons,count:general.length+weapons.reduce((sum,group)=>sum+group.rows.length,0)};
}

const records=(value:unknown)=>Array.isArray(value)?value.filter(isRecord):[];
const number=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?value:undefined;
const localItemArt=(value:unknown)=>typeof value==='string'&&/^\/poe2\/items\/art\/[\w.-]+\.webp$/.test(value)?value:undefined;
const localSocketArt=(value:unknown)=>typeof value==='string'&&/^\/poe2\/augments\/art\/[\w.-]+\.webp$/.test(value)?value:undefined;

export function itemGuideSource(item:Poe2ItemRecord,catalog:ItemCatalogData) {
  const id=itemStableId(item);
  const unique=catalog.uniques.find(row=>row.id===id);
  const base=catalog.bases.find(row=>row.id===(item.baseId??id));
  return { icon:localItemArt(item.icon)??localItemArt(unique?.icon)??localItemArt(base?.icon),
    source:unique?.name??base?.name, variant:typeof item.clipboardText!=='string'&&typeof item.variant==='string'&&item.variant!=='Current'?item.variant:undefined };
}

function storedLine(line:Record<string,unknown>,raw:Record<string,unknown>[]) {
  const text=typeof line.text==='string'?line.text.trim():'';
  if(text&&text!==line.id)return text;
  const roll=raw.find(row=>row.id===line.id);
  const values=isRecord(roll?.values)?Object.entries(roll.values).flatMap(([key,value])=>
    number(value)!==undefined?[key+' '+value]:[]):[];
  if(values.length)return 'Stored roll · '+values.join(' · ');
  const stats=records(line.stats).flatMap(row=>{
    const min=number(row.min),max=number(row.max);
    return typeof row.id==='string'&&min!==undefined&&max!==undefined?[row.id+' '+(min===max?min:min+'–'+max)]:[];
  });
  return stats.length?'Stored values · '+stats.join(' · '):'Source line unavailable'+(typeof line.id==='string'?' · '+line.id:'');
}

export function itemGuideDetails(item:Poe2ItemRecord) {
  let implicit=records(item.implicit),explicit=records(item.explicit);
  // Older saved Unique records use an explicit-list implicit count marker.
  const count=Number(/^Implicits: (\d+)$/.exec(String(explicit[0]?.text))?.[1]);
  if(item.rarity==='Unique'&&!implicit.length&&count>0&&count<explicit.length) {
    implicit=explicit.slice(1,count+1);explicit=explicit.slice(count+1);
  }
  if(!implicit.length&&!explicit.length)explicit=records(item.modifiers);
  const rawImplicit=records(item.rawImplicitRolls),rawExplicit=records(item.rawExplicitRolls);
  const groups=[{label:'Implicit',rows:implicit,raw:rawImplicit},{label:'Explicit',rows:explicit,raw:rawExplicit}]
    .filter(group=>group.rows.length>0).map(group=>({label:group.label,lines:group.rows.map(row=>({
      text:storedLine(row,group.raw),fractured:row.fractured===true,crafted:row.crafted===true,
    }))}));
  const requirements=isRecord(item.requirements)?item.requirements:{};
  const requirementsKnown=['level','strength','dexterity','intelligence'].every(key=>number(requirements[key])!==undefined);
  const requirementText=itemRequirements(requirements);
  const sockets=Array.isArray(item.sockets)?item.sockets.map(socket=>isRecord(socket)?{
    name:typeof socket.name==='string'?socket.name:String(socket.id??'Unknown socket occupant'),
    icon:localSocketArt(socket.icon),effects:Array.isArray(socket.effects)?socket.effects.filter((line):line is string=>typeof line==='string'):[],
  }:{name:socket===null?'Empty socket':'Unknown socket occupant',icon:undefined,effects:[]}):undefined;
  return {groups,requirements:requirementText|| (requirementsKnown?'None recorded':'Unrecorded'),
    requirementsKnown, sockets, properties:itemProperties(isRecord(item.baseStats)?item.baseStats:{}),
    itemLevel:number(item.itemLevel),quality:number(item.quality),qualityType:typeof item.qualityType==='string'?item.qualityType:undefined,
    unresolved:Array.isArray(item.unresolvedLines)?item.unresolvedLines.length:0};
}
