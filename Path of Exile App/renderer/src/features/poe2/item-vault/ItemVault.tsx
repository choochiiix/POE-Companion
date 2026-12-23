import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { EquipmentSummary } from '../EquipmentCard';
import { ItemCard } from '../ItemCard';
import { downloadText } from '../ForeignTransfer';
import { useItemVault } from './provider';
import { LoadoutStudio } from './LoadoutStudio';
import { maxArchiveBytes, type ItemData, type VaultEntry } from './model';
import type { Outcome } from './store';

type Props = { onCreate:()=>void; onEdit:(entry:VaultEntry)=>void;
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
    <label><input type="checkbox" checked={favorite} onChange={e=>star(e.target.checked)}/> Favorite</label>
    <Button variant="outline" onClick={()=>act(vault.update(entry.id,entry.updatedAt,
      {label:label.trim(),notes,tags:tags.split(',').map(t=>t.trim()).filter(Boolean),favorite}))}>Save details</Button>
  </div>;
}

export default function ItemVault({onCreate,onEdit,renderPreview,data}:Props) {
  const vault=useItemVault();
  const [query,search]=useState('');
  const [sort,order]=useState('recent');
  const [filters,filter]=useState<Record<string,string>>({});
  const [id,select]=useState('');
  const [notice,report]=useState('');
  const [deleting,remove]=useState<VaultEntry>();
  const [preview,review]=useState<{raw:string;entries:VaultEntry[];collisions:number}>();
  const field=(e:VaultEntry,k:string)=>String(k==='source'?e.source:e.snapshot.item[k]);
  const entries=vault.entries.filter(e=>Object.entries(filters).every(([k,v])=>!v||field(e,k)===v)&&
    [e.label,e.tags.join(' '),e.notes,e.snapshot.item.name,e.snapshot.item.baseType,e.snapshot.item.itemClass,
      JSON.stringify(e.snapshot.item.modifiers),String(e.snapshot.item.tags)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>sort==='name'?a.label.localeCompare(b.label):b.updatedAt-a.updatedAt);
  const entry=entries.find(e=>e.id===id)??entries[0];
  const base=data.catalog.bases.find(b=>b.id===entry?.snapshot.item.baseId);
  function act(result:Outcome) {report(result.ok?'Vault updated.':result.error);}
  async function load(file?:File) {
    if(!file)return;
    review(undefined);
    try {
      if(file.size>maxArchiveBytes)throw Error('Archive exceeds 2 MiB.');
      const raw=await file.text();
      review({raw,...vault.previewImport(raw)});
    } catch(e){report(String(e));}
  }
  return <section className="item-design" aria-label="Item vault">
    <div className="item-actions"><h2>Item Vault · {vault.entries.length}/100</h2>
      <Button onClick={onCreate}>Create rare item</Button>
      <Button variant="outline" onClick={()=>downloadText('poe2-item-vault.json',vault.export())}>Export vault</Button>
      <label>Import vault <input type="file" accept=".json,application/json" onChange={e=>{void load(e.target.files?.[0]);e.target.value=''}}/></label>
    </div>
    <p>Planning copies shared across builds. Equipped copies remain independent.</p>
    <LoadoutStudio data={data}/>
    {notice&&<p role="status">{notice}</p>}
    <div className="item-columns"><div className="item-box">
      <Input type="search" aria-label="Search vault" placeholder="Name, modifier, tag or notes" value={query} onChange={e=>search(e.target.value)}/>
      <div className="item-fields">
        {['rarity','source','itemClass'].map(k=><SpringSelect key={k} aria-label={'Filter '+k} value={filters[k]??''} onChange={e=>filter({...filters,[k]:e.target.value})}>
          <option value="">{k==='itemClass'?'All classes':'Any '+k}</option>
          {[...new Set(vault.entries.map(e=>field(e,k)))].sort().map(v=><option key={v} value={v}>{v}</option>)}
        </SpringSelect>)}
        <SpringSelect aria-label="Sort vault" value={sort} onChange={e=>order(e.target.value)}>
          <option value="recent">Recently updated</option><option value="name">Name</option>
        </SpringSelect>
      </div>
      {!entries.length&&<p>{vault.entries.length?'No matches. Clear filters to see all items.':'Save a design, craft or reference to get started.'}</p>}
      <div className="vault-list">{entries.map(e=>{
        const item=e.snapshot.item;
        return <Button variant="ghost" key={e.id} aria-pressed={entry===e} onClick={()=>select(e.id)}>
          <EquipmentSummary item={item} label={(e.favorite?'★ ':'')+e.label}>
            {item.itemLevel!=null&&<small>Item level {String(item.itemLevel)}</small>}
            <small>{Array.isArray(item.modifiers)?item.modifiers.length:0} mods · {String(item.quality??'?')}% quality · {Array.isArray(item.sockets)?item.sockets.length:'?'} sockets</small>
            <small>{e.source} · {e.snapshot.status} · {new Date(e.updatedAt).toLocaleString()}</small>
          </EquipmentSummary>
        </Button>;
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
        <Button variant="ghost" onClick={()=>remove(entry)}>Delete</Button>
      </div>
      {renderPreview(entry)}
    </section>
    <Metadata key={entry.id+entry.updatedAt} entry={entry} act={act}/></div>}
    </div>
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
