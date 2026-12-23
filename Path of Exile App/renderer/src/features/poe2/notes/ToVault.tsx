import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Archive, ArrowUpRight } from '@/components/ui/icons';
import { EquipmentSummary } from '../EquipmentCard';
import { Artwork } from '../Artwork';
import { ItemLoading, useItemDataDemand, useItems } from '../ItemWorkspace';
import { useItemVault } from '../item-vault/provider';
import { maxEntries } from '../item-vault/model';
import { openItem } from '../tools';
import type { Sources } from '../canvas/types';
import type { Note } from './types';
import { collectCandidate, linkedGear, type CollectCandidate } from './to-vault-model';
import './to-vault-style.css';

export function ToVault({note,data}: {note:Note;data:Sources}) {
  const [open,setOpen]=useState(false);
  useItemDataDemand(open);
  const {catalog,data:itemData,show}=useItems();
  const vault=useItemVault();
  const links=useMemo(()=>linkedGear(note),[note]);
  const [variants,chooseVariant]=useState<Record<string,string>>({});
  const [labels,rename]=useState<Record<string,string>>({});
  const [selected,select]=useState<string[]>([]);
  const [allowDuplicates,allow]=useState(false);
  const [saved,markSaved]=useState<string[]>([]);
  const [notice,report]=useState<{text:string;error?:boolean}>();
  const rows=useMemo(()=>open?links.map(row=>collectCandidate(row,catalog,itemData,vault.entries,variants[row.key])):[],
    [open,links,catalog,itemData,vault.entries,variants]);
  const identity=(row:CollectCandidate)=>row.key+':'+(row.variantId??'');
  const selectable=(row:CollectCandidate)=>!!row.snapshot&&(allowDuplicates||!row.duplicates.length)&&!saved.includes(identity(row));
  const chosen=rows.filter(row=>selectable(row)&&selected.includes(row.key));
  const capacity=maxEntries-vault.entries.length;
  const ready=!!itemData&&vault.status!=='loading'&&vault.status!=='conflict';
  const labelFor=(row:CollectCandidate)=>labels[identity(row)]??row.label??'';
  const canSave=ready&&chosen.length>0&&chosen.length<=capacity&&chosen.every(row=>labelFor(row).trim());

  function begin(){
    chooseVariant({});rename({});select([]);allow(false);markSaved([]);report(undefined);setOpen(true);
  }
  function collect(){
    if(!canSave)return;
    const result=vault.createMany(chosen.map(row=>({source:'catalog' as const,snapshot:row.snapshot!,label:labelFor(row).trim()})));
    if(result.ok){
      markSaved(old=>[...old,...chosen.map(identity)]);
      select(old=>old.filter(key=>!chosen.some(row=>row.key===key)));
      report({text:'Collected '+result.entries.length+' source reference'+(result.entries.length===1?'':'s')+' in Item Vault.'});
    }else report({text:result.error,error:true});
  }
  function viewItem(row:CollectCandidate){
    setOpen(false);
    openItem(row.link.kind==='unique'?'Unique':'Base',row.link.sourceId);
  }

  return <>
    <Button size="sm" variant="outline" disabled={!links.length} title={links.length?'Review linked equipment for the Item Vault':'No inline item references in this note'} onClick={begin}>
      <Archive size={15} aria-hidden="true"/> Collect gear
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="experiment-dialog notes-to-vault-dialog">
        <DialogTitle>Collect gear from note</DialogTitle>
        <DialogDescription>Review the exact inline item references in “{note.title||'Untitled note'}”. Choose catalog variants and save named planning references to the Item Vault.</DialogDescription>
        <div className="to-vault-summary">
          <div><strong>{rows.length}</strong><small>Linked gear references</small></div>
          <div><strong>{rows.filter(row=>row.snapshot).length}</strong><small>Validated source copies</small></div>
          <div><strong>{capacity}</strong><small>Vault capacity remaining</small></div>
        </div>
        {(!catalog||!itemData)&&<ItemLoading/>}
        {rows.length>0&&<div className="to-vault-tools">
          <Button size="sm" variant="outline" disabled={!rows.some(selectable)}
            onClick={()=>select(rows.filter(selectable).map(row=>row.key))}>Select available</Button>
          <label><input type="checkbox" checked={allowDuplicates} onChange={event=>allow(event.target.checked)}/> Allow additional duplicate references</label>
        </div>}
        <div className="to-vault-rows">
          {rows.map(row=>{
            const fallback=(row.link.kind==='unique'?data.catalog?.uniques:data.catalog?.bases)?.find(item=>item.id===row.link.sourceId);
            const record=row.record;
            return <article key={row.key} className="to-vault-row" data-unsupported={Boolean(row.issue)}>
              <header>
                <input type="checkbox" aria-label={'Collect '+row.link.title} checked={chosen.some(entry=>entry.key===row.key)}
                  disabled={!selectable(row)} onChange={event=>select(old=>event.target.checked?[...old,row.key]:old.filter(key=>key!==row.key))}/>
                {row.snapshot?<EquipmentSummary item={row.snapshot.item} label={record?.name??row.link.title}/>:
                  <div className="to-vault-source"><Artwork name={record?.name??fallback?.name??row.link.title} src={record?.icon??fallback?.icon} kind="item"/>
                    <span><strong>{record?.name??fallback?.name??row.link.title}</strong><small>{row.link.kind} · {row.link.sourceId}</small></span></div>}
                <Button size="sm" variant="ghost" disabled={!record&&!fallback} onClick={()=>viewItem(row)} aria-label={'Open '+row.link.title+' in Items'} title="Open source in Item Library"><ArrowUpRight size={15}/></Button>
              </header>
              {row.aliases.length>1&&<small>Linked as {row.aliases.join(' · ')}</small>}
              {!!record&&record.variants.length>1&&<label>Catalog variant<SpringSelect aria-label={'Catalog variant for '+record.name} value={row.variantId??''}
                onChange={event=>{chooseVariant(old=>({...old,[row.key]:event.target.value}));select(old=>old.filter(key=>key!==row.key))}}>
                <option value="">Choose a verified variant</option>{record.variants.map(variant=><option key={variant.id} value={variant.id}>{variant.label}</option>)}
              </SpringSelect></label>}
              {row.issue&&<p role="alert">{row.issue}</p>}
              {saved.includes(identity(row))&&<p className="to-vault-saved">Saved source reference.</p>}
              {row.duplicates.length>0&&<p role="status">Matching Vault reference · {row.duplicates.map(entry=>entry.label).join(' · ')}</p>}
              {row.related.length>0&&<small>{row.related.length} other Vault {row.related.length===1?'copy':'copies'} on this base.</small>}
              {row.snapshot&&<details><summary>Source evidence</summary>{row.snapshot.warnings.map((warning,index)=><p key={index}>{warning}</p>)}</details>}
              {chosen.some(entry=>entry.key===row.key)&&<label>Vault label<Input maxLength={120} value={labelFor(row)} onChange={event=>rename(old=>({...old,[identity(row)]:event.target.value}))}/></label>}
            </article>;
          })}
        </div>
        {chosen.length>capacity&&<p role="alert">Selection exceeds remaining Vault capacity.</p>}
        {vault.warning&&<p role="alert">{vault.warning}</p>}
        {notice&&<p role={notice.error?'alert':'status'}>{notice.text}</p>}
        <div className="to-vault-actions">
          <Button variant="outline" onClick={()=>setOpen(false)}>Close</Button>
          <Button variant="outline" onClick={()=>{setOpen(false);show('Item Vault');location.hash='items'}}>Open Vault</Button>
          <Button disabled={!canSave} onClick={collect}>Collect selected ({chosen.length})</Button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
