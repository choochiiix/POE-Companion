import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Archive, SearchIcon, Star } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { ItemCard } from '../ItemCard';
import { downloadText } from '../ForeignTransfer';
import { useItemVault } from './provider';
import { LoadoutStudio } from './LoadoutStudio';
import { BulkCompare } from './BulkCompare';
import { SaleStudio } from './SaleStudio';
import { duplicateGroups, filterInventory, InventoryViewsStore, inventoryField } from './inventory-model';
import { eligibleSlots, type StagedPiece } from './loadouts';
import { maxArchiveBytes, type ItemData, type VaultEntry } from './model';
import type { Outcome } from './store';
import { EQUIPMENT_SLOTS } from '../character-model';
import { useLab } from '../intelligence/lab';
import { equippedMatches, VaultFolders } from './organization';
import './inventory.css';

let sessionViews: InventoryViewsStore | undefined;
let sessionFolders: VaultFolders | undefined;

type Props = { focusRequest?: { id: string }; onCreate:()=>void; onEdit:(entry:VaultEntry)=>void;
  renderPreview:(entry:VaultEntry)=>ReactNode; data:ItemData };

function Metadata({entry,act}:{entry:VaultEntry;act:(result:Outcome)=>void}) {
  const vault=useItemVault();
  const [label,rename]=useState(entry.label);
  const [notes,write]=useState(entry.notes);
  const [tags,tag]=useState(entry.tags.join(', '));
  const [favorite,star]=useState(entry.favorite);
  return <div className="item-box">
    <label>Label<Input value={label} maxLength={120} onChange={e=>rename(e.target.value)}/></label>
    <label>Tags · comma separated<Input value={tags} onChange={e=>tag(e.target.value)}/></label>
    <label>Notes<textarea className="ui-input" value={notes} maxLength={1000} onChange={e=>write(e.target.value)}/></label>
    <label className="vault-favorite"><input type="checkbox" checked={favorite} onChange={e=>star(e.target.checked)}/> Favorite</label>
    <Button variant="outline" onClick={()=>act(vault.update(entry.id,entry.updatedAt,
      {label:label.trim(),notes,tags:tags.split(',').map(t=>t.trim()).filter(Boolean),favorite}))}>Save details</Button>
  </div>;
}

export default function ItemVault({focusRequest,onCreate,onEdit,renderPreview,data}:Props) {
  const vault=useItemVault();
  const [query,search]=useState('');
  const [sort,order]=useState('recent');
  const [filters,filter]=useState<Record<string,string>>({});
  const [id,select]=useState('');
  const [focusEntryId,focusEntry]=useState<string>();
  const [selection,selectMany]=useState<string[]>([]);
  const [compare,setCompare]=useState(false);
  const [request,setRequest]=useState<{token:number;entries:StagedPiece[]}>();
  const [views]=useState(()=>sessionViews??=new InventoryViewsStore());
  const [folders]=useState(()=>sessionFolders??=new VaultFolders());
  const [folderId,chooseFolder]=useState('');
  const [folderName,nameFolder]=useState('');
  const [,refreshFolders]=useState(0);
  const lab=useLab();
  const [,refreshViews]=useState(0);
  const [viewName,renameView]=useState('');
  const [savedView,selectView]=useState('');
  const [notice,report]=useState('');
  const [deleting,remove]=useState<VaultEntry>();
  const [preview,review]=useState<{raw:string;entries:VaultEntry[];collisions:number}>();
  const duplicates=useMemo(()=>duplicateGroups(vault.entries),[vault.entries]);
  const matches=useMemo(()=>equippedMatches(lab.build,vault.entries),[lab.build,vault.entries]);
  const slots=useMemo(()=>new Map(vault.entries.map(entry=>[entry.id,eligibleSlots(entry,data,lab.build).map(slot=>slot.key)])),[vault.entries,data,lab.build]);
  const folder=folders.folders.find(row=>row.id===folderId);
  const relevant=folder?vault.entries.filter(entry=>folder.items.includes(entry.id)):vault.entries;
  const entries=filterInventory(relevant,filters,query,sort,duplicates,matches,slots);
  const advancedFilterCount=['rarity','source','itemClass','status','tag','favorite','duplicates']
    .filter(key=>Boolean(filters[key])).length;
  const selected=selection.flatMap(id=>{const found=vault.entries.find(entry=>entry.id===id);return found?[found]:[]});
  const visibleSelected=selected.filter(entry=>entries.some(row=>row.id===entry.id)).length;
  const stageable=(items:VaultEntry[])=>vault.status!=='conflict'&&items.some(entry=>eligibleSlots(entry,data,lab.build).length>0);
  const tags=[...new Set(vault.entries.flatMap(entry=>entry.tags))].sort((a,b)=>a.localeCompare(b));
  const entry=entries.find(e=>e.id===id)??entries[0];
  useEffect(()=>{
    const requested=focusRequest?.id;
    if(!requested)return;
    focusEntry(requested); select(requested); search(''); filter({}); chooseFolder(''); selectView('');
  },[focusRequest]);
  useEffect(()=>{
    if(!focusEntryId||!vault.entries.some(row=>row.id===focusEntryId))return;
    const frame=requestAnimationFrame(()=>{
      const button=document.querySelector<HTMLButtonElement>('[data-vault-entry-id="'+CSS.escape(focusEntryId)+'"]');
      if (!button) return;
      button.focus({preventScroll:true});
      button.scrollIntoView({block:'center'});
      focusEntry(undefined);
    });
    return()=>cancelAnimationFrame(frame);
  },[focusEntryId,entries]);
  const base=data.catalog.bases.find(b=>b.id===entry?.snapshot.item.baseId);
  function act(result:Outcome) {report(result.ok?'Vault updated.':result.error);}
  function stage(items:VaultEntry[]) {
    if(!stageable(items))return;
    setRequest(old=>({token:(old?.token??0)+1,entries:items.map(entry=>({id:entry.id,updatedAt:entry.updatedAt}))}));
  }
  function setFilter(key:string,value:string) {filter(old=>({...old,[key]:value}));selectView('');}
  function organize(include:boolean) {
    if(!folder)return;
    try {folders.organize(folder.id,selected.map(entry=>entry.id),vault.entries.map(entry=>entry.id),include);report(include?'Selected items pinned to folder.':'Selected items unpinned from folder.');}
    catch(error){report(String(error));}refreshFolders(n=>n+1);
  }
  function createFolder() {
    try {chooseFolder(folders.create(folderName,selected.map(entry=>entry.id)));nameFolder('');report('Pinned folder created.');}
    catch(error){report(String(error));}refreshFolders(n=>n+1);
  }
  function loadView(id:string) {
    const view=views.rows.find(row=>row.id===id);selectView(id);
    if(view){search(view.query);filter(view.filters);order(view.sort);}
  }
  function saveView() {
    try {views.save(viewName,query,filters,sort);selectView(views.rows.at(-1)!.id);renameView('');report('Saved inventory view.');}
    catch(error){report(String(error));}
    refreshViews(n=>n+1);
  }
  async function load(file?:File) {
    if(!file)return;
    review(undefined);
    try {
      if(file.size>maxArchiveBytes)throw Error('Archive exceeds 2 MiB.');
      const raw=await file.text();
      review({raw,...vault.previewImport(raw)});
    } catch(e){report(String(e));}
  }
  return <section className="item-design vault-workspace" aria-label="Item vault">
    <div className="item-actions vault-actions">
      <Button onClick={onCreate}>Create rare item</Button>
      <Button variant="outline" onClick={()=>downloadText('poe2-item-vault.json',vault.export())}>Export vault</Button>
      <label className="vault-import"><Archive size={14} aria-hidden="true"/>Import vault
        <input type="file" accept=".json,application/json" onChange={e=>{void load(e.target.files?.[0]);e.target.value=''}}/>
      </label>
      <small>Planning copies shared across builds. Equipped copies remain independent.</small>
    </div>
    <div className="vault-studios">
      <LoadoutStudio data={data} request={request}/>
      <SaleStudio entries={vault.entries} selected={selected} folder={folder?.name} blocked={vault.status==="conflict"||vault.status==="loading"}/>
    </div>
    {notice&&<p role="status">{notice}</p>}
    <div className="item-columns"><div className="item-box vault-browser" onKeyDown={event=>{
      if (event.nativeEvent.isComposing || (event.key!=='ArrowDown' && event.key!=='ArrowUp')) return;
      const target=event.target as HTMLElement;
      if (!target.matches('[data-vault-entry-id], input[type=search]') || !entries.length) return;
      const index=entries.findIndex(row=>row.id===target.dataset.vaultEntryId);
      if (index<0 && event.key==='ArrowUp') return;
      event.preventDefault();
      const next=Math.max(0,Math.min(entries.length-1,index+(event.key==='ArrowDown'?1:-1)));
      select(entries[next].id);
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-vault-entry-id]')[next]?.focus();
    }}>
      <div className="vault-search">
        <SearchIcon size={16} aria-hidden="true"/>
        <Input type="search" aria-label="Search vault" placeholder="Name, item ID, base ID, modifier, tag or notes" maxLength={512} value={query} onChange={e=>{search(e.target.value);selectView('')}}/>
        <Button variant="outline" aria-pressed={!!filters.favorite} onClick={()=>setFilter('favorite',filters.favorite?'':'yes')}>
          <Star size={15} aria-hidden="true"/>Favorites
        </Button>
      </div>
      <div className="vault-folder-bar">
        <div className="vault-folder-tabs" aria-label="Pinned folders"><Button size="sm" variant={folderId?"ghost":"default"} onClick={()=>chooseFolder("")}>All gear · {vault.entries.length}</Button>
          {folders.folders.map(row=><Button aria-pressed={folderId===row.id} key={row.id} size="sm" variant={folderId===row.id?"default":"outline"} onClick={()=>chooseFolder(row.id)}>{row.name} · {vault.entries.filter(entry=>row.items.includes(entry.id)).length}</Button>)}</div>
        <div className="vault-view-save"><Input aria-label="Pinned folder name" maxLength={80} placeholder="New pinned folder" value={folderName} onChange={event=>nameFolder(event.target.value)}/>
          <Button size="sm" variant="outline" disabled={!folderName.trim()||folders.folders.length>=30} onClick={createFolder}>Create{selected.length?" with "+selected.length+" selected":""}</Button></div>
        {folders.warning&&<small role="alert">{folders.warning}</small>}
      </div>
      <div className="item-fields">
        <SpringSelect aria-label="Eligible equipment slot" value={filters.slot??""} onChange={e=>setFilter("slot",e.target.value)}><option value="">Any eligible slot</option>{EQUIPMENT_SLOTS.map(slot=><option key={slot.key} value={slot.key}>{slot.label}</option>)}</SpringSelect>
        <SpringSelect aria-label="Current character equipment" value={filters.equipped??""} onChange={e=>setFilter("equipped",e.target.value)}><option value="">Any character usage</option><option value="yes">Matches this character</option><option value="no">No matching equipped evidence</option></SpringSelect>
        <SpringSelect aria-label="Sort vault" value={sort} onChange={e=>{order(e.target.value);selectView('')}}>
          <option value="recent">Recently updated</option><option value="name">Name</option><option value="level">Highest item level</option><option value="created">Newest acquired</option>
        </SpringSelect>
      </div>
      <div className="vault-refinements">
      <details className="vault-inventory-views vault-filter-details">
        <summary>More filters{advancedFilterCount ? ` · ${advancedFilterCount} active` : ''}</summary>
        <div className="item-fields">
        {['rarity','source','itemClass','status'].map(k=><SpringSelect key={k} aria-label={'Filter '+k} value={filters[k]??''} onChange={e=>setFilter(k,e.target.value)}>
          <option value="">{k==='itemClass'?'All classes':'Any '+k}</option>
          {[...new Set(vault.entries.map(e=>inventoryField(e,k)))].sort().map(v=><option key={v} value={v}>{v}</option>)}
        </SpringSelect>)}
        <SpringSelect aria-label="Tagged collection" value={filters.tag??''} onChange={e=>setFilter('tag',e.target.value)}>
          <option value="">All tag collections</option>{tags.map(tag=><option key={tag} value={tag}>{tag} · {vault.entries.filter(entry=>entry.tags.includes(tag)).length}</option>)}
        </SpringSelect>
        <SpringSelect aria-label="Favorite filter" value={filters.favorite??''} onChange={e=>setFilter('favorite',e.target.value)}>
          <option value="">All favorites</option><option value="yes">Favorites only</option>
        </SpringSelect>
        <SpringSelect aria-label="Duplicate filter" value={filters.duplicates??''} onChange={e=>setFilter('duplicates',e.target.value)}>
          <option value="">All profiles</option><option value="exact">Identical evidence ({duplicates.exactIds.size})</option><option value="related">Related identity ({duplicates.relatedIds.size})</option>
        </SpringSelect>
        </div>
      </details>
      <details className="vault-inventory-views"><summary>Saved inventory views · {views.rows.length}/24</summary>
        <SpringSelect aria-label="Saved inventory view" value={savedView} onChange={e=>loadView(e.target.value)}>
          <option value="">Custom filters</option>{views.rows.map(view=><option key={view.id} value={view.id}>{view.name}</option>)}
        </SpringSelect>
        <div className="vault-view-save"><Input aria-label="Inventory view name" maxLength={80} placeholder="Name this filter view" value={viewName} onChange={e=>renameView(e.target.value)}/>
          <Button size="sm" variant="outline" disabled={!viewName.trim()||views.rows.length>=24} onClick={saveView}>Save view</Button></div>
        {views.warning&&<p role="alert">{views.warning}</p>}
      </details>
      </div>
      <div className="vault-inventory-tools"><strong>{entries.length} shown / {vault.entries.length}</strong>
        <Button size="sm" variant="ghost" disabled={!entries.length} onClick={()=>selectMany(old=>[...new Set([...old,...entries.map(entry=>entry.id)])])}>Select visible</Button>
        <Button size="sm" variant="ghost" disabled={!selection.length} onClick={()=>selectMany([])}>Deselect all</Button>
        <Button size="sm" variant="ghost" onClick={()=>{search('');filter({});selectView('');chooseFolder('')}}>Reset filters</Button>
      </div>
      {selected.length>0&&<div className="vault-bulk"><strong>{selected.length} selected{visibleSelected!==selected.length?' · '+(selected.length-visibleSelected)+' outside filters':''}</strong>
        <div className="vault-inventory-tools"><Button size="sm" variant="outline" disabled={selected.length<2||selected.length>4} onClick={()=>setCompare(true)}>Compare selected</Button>
          <Button size="sm" variant="outline" disabled={!stageable(selected)} onClick={()=>stage(selected)}>Stage eligible selection</Button>
          {folder&&<><Button size="sm" variant="outline" onClick={()=>organize(true)}>Pin selected here</Button><Button size="sm" variant="ghost" disabled={!selected.some(entry=>folder.items.includes(entry.id))} onClick={()=>organize(false)}>Unpin selected</Button></>}</div>
        {(selected.length<2||selected.length>4)&&<small>Choose two to four copies to compare.</small>}
      </div>}
      {(duplicates.exact.length>0||duplicates.related.length>0)&&<details className="vault-inventory-views"><summary>Duplicate candidates · {duplicates.exact.length} identical groups · {duplicates.related.length} related groups</summary>
        <small>Matching stored evidence groups independent copies. Reference profiles retain their source limitations.</small>
        {(['exact','related'] as const).map(kind=>duplicates[kind].map((group,index)=><div className="vault-duplicate-group" key={kind+index}>
          <span><strong>{kind==='exact'?(group[0].snapshot.raw?'Identical raw rolls':'Identical reference evidence'):'Shared item identity'}</strong><small>{group.map(entry=>entry.label).join(' · ')}</small></span>
          <Button size="sm" variant="outline" onClick={()=>{selectMany(group.map(entry=>entry.id));select(group[0].id);if(group.length<=4)setCompare(true)}}>{group.length<=4?"Compare":"Select"} {group.length}</Button>
        </div>))}
      </details>}
      {!entries.length&&<p>{vault.entries.length?'No matches. Clear filters to see all items.':'Save a design, craft or reference to get started.'}</p>}
      <div className="vault-list">{entries.map(e=>{
        const item=e.snapshot.item;
        const art=(item.rarity==='Unique'?data.uniques?.find(u=>u.id===item.itemId)?.icon:undefined)
          ??(typeof item.icon==='string' && /^\/poe2\/items\/art\/[\w-]+\.webp$/.test(item.icon)?item.icon:null)
          ??data.catalog.bases.find(row=>row.id===item.baseId)?.icon;
        const identity=[item.name,item.baseType,item.itemClass].filter((part,index,all)=>
          typeof part==='string' && ![e.label,...all.slice(0,index)].some(text=>typeof text==='string' && text.includes(part)));
        const facts=[
          item.itemLevel!=null && 'Item level '+String(item.itemLevel),
          Array.isArray(item.modifiers) && item.modifiers.length+' mods',
          typeof item.quality==='number' && item.quality>0 && String(item.quality)+'% quality',
          Array.isArray(item.sockets) && item.sockets.length>0 && item.sockets.length+' sockets',
        ].filter(Boolean);
        return <div className="vault-inventory-row" key={e.id} data-selected={selection.includes(e.id)}>
          <input type="checkbox" aria-label={'Select '+e.label} checked={selection.includes(e.id)} onChange={event=>selectMany(old=>event.target.checked?[...old,e.id]:old.filter(id=>id!==e.id))}/>
        <Button variant="ghost" aria-pressed={entry===e} data-vault-entry-id={e.id} onClick={()=>select(e.id)}>
          <Artwork kind="item" name={String(item.name??e.label)} src={art}/>
          <span className="vault-identity">
            <strong>{e.favorite&&<Star size={14} aria-label="Favorite" fill="currentColor"/>}{e.label}</strong>
            <small>{[item.rarity,...identity].join(' · ')}</small>
            {!!matches.get(e.id)?.length&&<small className="vault-equipped-mark">Equipped evidence · {matches.get(e.id)!.join(" / ")}</small>}
            {(e.tags.length>0||duplicates.exactIds.has(e.id)||duplicates.relatedIds.has(e.id))&&<small>{[...e.tags,duplicates.exactIds.has(e.id)?'Identical profile':'',duplicates.relatedIds.has(e.id)?'Related identity':''].filter(Boolean).join(' · ')}</small>}
          </span>
          <span className="vault-facts">
            <small>{facts.join(' · ')}</small>
            <small>{e.source} · {e.snapshot.status}</small>
            <span title={new Date(e.updatedAt).toLocaleString()}>Updated {new Date(e.updatedAt).toLocaleDateString()}</span>
          </span>
        </Button></div>;
      })}</div>
    </div>
    {entry&&<div><section className="item-box item-preview-box">
      <div className="vault-caption"><h3>{entry.label}</h3><small>{entry.source}</small></div>
      <ItemCard snapshot={entry.snapshot} data={data}/>
      <div className="item-actions">
        {entry.snapshot.raw?<Button onClick={()=>onEdit(entry)}>Edit a copy</Button>:
          entry.snapshot.item.rarity!=='Unique'&&!!base?.allowedSlots.length&&!!base.modPool.length&&!/heistequipment/i.test(base.itemClass)&&
          <Button onClick={()=>onEdit(entry)}>Start rare from base only</Button>}
        <Button variant="outline" onClick={()=>act(vault.duplicate(entry.id))}>Duplicate</Button>
        <Button variant="outline" disabled={!stageable([entry])} onClick={()=>stage([entry])}>Stage in loadout</Button>
        <Button variant="ghost" onClick={()=>remove(entry)}>Delete</Button>
      </div>
      {renderPreview(entry)}
    </section>
    <Metadata key={entry.id+entry.updatedAt} entry={entry} act={act}/></div>}
    </div>
    <BulkCompare entries={selected} data={data} open={compare} onClose={()=>setCompare(false)}/>
    <Dialog open={!!deleting||!!preview} onOpenChange={open=>{if(!open){remove(undefined);review(undefined)}}}>
      <DialogContent className="experiment-dialog">
        <DialogTitle>{deleting?'Delete '+deleting.label+'?':'Review vault import'}</DialogTitle>
        <DialogDescription>{deleting?'Equipped copies remain unchanged.':preview&&
          preview.entries.length+' valid items · Hotfix 9 · '+preview.collisions+' colliding IDs will be remapped. Existing entries stay intact.'}</DialogDescription>
        {preview?.entries.map(e=><p key={e.id}>{e.label} · {e.snapshot.status}</p>)}
        <Button variant="outline" onClick={()=>{remove(undefined);review(undefined)}}>Cancel</Button>
        {deleting&&<Button onClick={()=>{act(vault.remove(deleting.id));remove(undefined)}}>Confirm delete</Button>}
        {preview&&<Button onClick={()=>{act(vault.import(preview.raw));review(undefined)}}>Append copies</Button>}
      </DialogContent>
    </Dialog>
  </section>;
}
