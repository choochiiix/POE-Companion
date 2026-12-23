import { usedLinks } from './indexing.ts';
import type { Note, NoteLink } from './types.ts';
import { makeItemInstance } from '../items-model.ts';
import type { ItemCatalogData, ItemRecord } from '../items-types.ts';
import type { ItemData, StoredItemSnapshot, VaultEntry } from '../item-vault/model.ts';
import { validateEquipmentItem } from '../platform.ts';

export type CollectLink = { key: string; link: NoteLink; aliases: string[] };

export function linkedGear(note: Note): CollectLink[] {
  const rows=new Map<string,CollectLink>();
  for(const link of usedLinks(note)) {
    if(link.kind!=='unique'&&link.kind!=='base')continue;
    const key=link.kind+':'+link.sourceId;
    const existing=rows.get(key);
    if(existing)existing.aliases.push(link.alias);
    else rows.set(key,{key,link,aliases:[link.alias]});
  }
  return [...rows.values()];
}

const ordered=(value:unknown)=>JSON.stringify(value,(_key,row)=>row&&typeof row==='object'&&!Array.isArray(row)?
  Object.fromEntries(Object.keys(row).sort().map(key=>[key,row[key]])):row);
const evidence=(item:Record<string,unknown>)=>ordered([item.itemId,item.baseId,item.rarity,item.variantId,item.requirements,
  item.implicit,item.explicit,item.modifiers,item.baseStats,item.level,item.quality,item.sockets,item.rawExplicitRolls,item.rawImplicitRolls]);
export type CollectCandidate=CollectLink&{
  record?:ItemRecord; variantId?:string; snapshot?:StoredItemSnapshot; issue?:string;
  label?:string; duplicates:VaultEntry[]; related:VaultEntry[];
};

export function collectCandidate(row:CollectLink,catalog:ItemCatalogData|undefined,data:ItemData|undefined,
  entries:VaultEntry[],requestedVariant?:string):CollectCandidate {
  const initial={...row,duplicates:[],related:[]};
  if(!catalog||!data)return {...initial,issue:'Waiting for validated local equipment sources.'};
  const record=(row.link.kind==='unique'?catalog.uniques:catalog.bases).find(item=>item.id===row.link.sourceId);
  if(!record)return {...initial,issue:'Exact linked item source is unavailable.'};
  const candidate={...initial,record};
  if(row.link.kind==='unique'&&record.rarity!=='Unique'||row.link.kind==='base'&&record.rarity==='Unique')
    return {...candidate,issue:'Linked item kind conflicts with the pinned source.'};
  const variant=record.variants.find(option=>option.id===(requestedVariant||record.variantId))??
    (!requestedVariant&&record.variants.length===1?record.variants[0]:undefined);
  const variantId=variant?.id??'';
  if(requestedVariant&&!variant)return {...candidate,issue:'The requested source variant is unavailable.'};
  if(record.variants.length>1&&!variant)return {...candidate,issue:'Choose one pinned source variant before collecting.'};
  try {
    const item={...makeItemInstance(record,variant),allowedSlots:[...record.allowedSlots],icon:record.icon&&
      /^\/poe2\/items\/art\/[\w.-]+$/.test(record.icon)?record.icon:null};
    validateEquipmentItem(item);
    const baseId=record.baseId??record.id;
    const base=data.catalog.bases.find(source=>source.id===baseId);
    const unique=data.uniques?.find(source=>source.id===record.id);
    if(row.link.kind==='unique' ?
      !unique||(unique.baseId??unique.id)!==baseId||unique.itemClass!==record.itemClass :
      !base||base.itemClass!==record.itemClass)
      throw Error('Catalog item identity cannot be verified in the Vault source.');
    if(base&&record.allowedSlots.some(slot=>!base.allowedSlots.includes(slot)))
      throw Error('Catalog slot association conflicts with the pinned base.');
    const warnings=['Catalog source reference. Exact raw rolls, quality and sockets are unavailable.'];
    if(variant)warnings.push('Selected pinned source variant · '+variant.label);
    if(record.detailStatus)warnings.push(record.detailStatus.slice(0,2000));
    if(!record.allowedSlots.length||!base)warnings.push('Verified equipment destination is unavailable. Retained as a source reference.');
    const snapshot:StoredItemSnapshot={status:'reference',item:structuredClone(item),warnings};
    const duplicates=entries.filter(entry=>entry.snapshot.status==='reference'&&evidence(entry.snapshot.item)===evidence(item));
    const related=entries.filter(entry=>!duplicates.includes(entry)&&entry.snapshot.item.baseId===baseId);
    const label=(record.name+(variant?' · '+variant.label:'')).slice(0,120).replace(/[\ud800-\udbff]$/,'');
    return {...candidate,variantId,snapshot,label,duplicates,related};
  }catch(error){return {...candidate,variantId,issue:error instanceof Error?error.message:String(error)};}
}
