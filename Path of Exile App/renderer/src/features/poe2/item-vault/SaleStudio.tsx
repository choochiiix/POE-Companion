import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { Copy, Download, Archive } from '@/components/ui/icons';
import { EquipmentSummary } from '../EquipmentCard';
import { downloadText } from '../ForeignTransfer';
import type { VaultEntry } from './model';
import { SaleDraftStore, saleCsv, saleReady, saleStatus, saleText, saleTotals, type SaleDraft } from './sale-model';
import './sale-style.css';

let sessionSale: SaleDraftStore|undefined;
type Fields=Pick<SaleDraft,'tab'|'amount'|'currency'>;
const blank:Fields={tab:'',amount:'',currency:''};
const currencies=['Exalted Orb','Divine Orb','Chaos Orb','Regal Orb','Orb of Alchemy'];

function PriceFields({values,onChange}:{values:Fields;onChange:(value:Fields)=>void}){
  return <div className="vault-sale-fields">
    <Input aria-label="Stash tab" placeholder="Stash tab" maxLength={80} value={values.tab} onChange={event=>onChange({...values,tab:event.target.value})}/>
    <Input aria-label="Desired price" placeholder="Amount" inputMode="decimal" maxLength={16} value={values.amount} onChange={event=>onChange({...values,amount:event.target.value})}/>
    <Input aria-label="Desired denomination" placeholder="Currency" list="vault-sale-denominations" maxLength={80} value={values.currency} onChange={event=>onChange({...values,currency:event.target.value})}/>
  </div>;
}
function SaleRow({row,entry,checked,onSelect,act,store}:{row:SaleDraft;entry?:VaultEntry;checked:boolean;onSelect:()=>void;act:(action:()=>void,text:string)=>void;store:SaleDraftStore}){
  const [draft,edit]=useState<Fields>({tab:row.tab,amount:row.amount,currency:row.currency});
  const state=saleStatus(row,entry?[entry]:[]);
  const dirty=JSON.stringify(draft)!==JSON.stringify({tab:row.tab,amount:row.amount,currency:row.currency});
  return <article className="vault-sale-row" data-state={state}>
    <input type="checkbox" aria-label={'Select sale draft '+row.label} checked={checked} onChange={onSelect}/>
    <div className="vault-sale-identity">
      {entry?<EquipmentSummary item={entry.snapshot.item} label={row.label}/>:<strong>{row.label}</strong>}
      <small>{state==='ready'?'Ready to copy':state==='changed'?'Vault item changed · review before export':state==='removed'?'Vault item removed · draft only':'Price or currency missing'}</small>
      {state==='changed'&&entry&&<Button size="sm" variant="outline" onClick={()=>act(()=>store.review(entry),'Current copy reviewed. Recheck its desired price.')}>Review current entry</Button>}
    </div>
    <PriceFields values={draft} onChange={edit}/>
    <div className="vault-sale-row-actions">
      <Button size="sm" variant="outline" disabled={!dirty} onClick={()=>act(()=>store.update(row.id,draft),'Draft price saved.')}>Save price</Button>
      <Button size="sm" variant="ghost" onClick={()=>act(()=>store.remove(row.id),'Draft removed. Vault item preserved.')}>Remove draft</Button>
    </div>
  </article>;
}

export function SaleStudio({entries,selected,folder,blocked}:{entries:VaultEntry[];selected:VaultEntry[];folder?:string;blocked:boolean}){
  const [store]=useState(()=>sessionSale??=new SaleDraftStore());
  const [open,expand]=useState(false);
  const [,refresh]=useState(0);
  const [tab,chooseTab]=useState('');
  const [checked,select]=useState<string[]>([]);
  const [bulk,setBulk]=useState<Fields>(blank);
  const [notice,report]=useState<{text:string;error?:boolean}>();
  const [copyFallback,showFallback]=useState('');
  const tabs=Array.from(new Set(store.rows.map(row=>row.tab).filter(Boolean))).sort();
  const shown=tab?store.rows.filter(row=>row.tab===tab):store.rows;
  const visibleChosen=shown.filter(row=>checked.includes(row.id));
  const totals=saleTotals(shown,entries);
  const ready=saleReady(shown,entries);
  const stageable=selected.filter(entry=>!store.rows.some(row=>row.id===entry.id));

  function act(action:()=>void,text:string){
    try {action();report({text});showFallback('');}
    catch(error){report({text:String(error),error:true});}
    refresh(n=>n+1);
  }
  function stage(){
    if(blocked)return;
    act(()=>{store.stage(stageable,folder??'');expand(true);chooseTab('');},'Selected Vault entries added to the local sale draft. Set desired prices before export.');
  }
  async function copy(){
    if(blocked||!ready.length)return;
    const text=saleText(shown,entries);
    try{await navigator.clipboard.writeText(text);report({text:'Copied '+ready.length+' WTS lines.'});showFallback('');}
    catch{showFallback(text);report({text:'Clipboard unavailable. Plain text is ready to copy manually.'});}
  }
  return <section className="item-box vault-sale" aria-label="Sale staging area">
    <header><div><Archive size={16}/><h3>Sale staging</h3><small>{store.rows.length} drafts</small></div>
      <Button variant="outline" size="sm" disabled={blocked||!stageable.length} onClick={stage}>Stage selected ({stageable.length})</Button>
      <Button variant="ghost" size="sm" aria-expanded={open} onClick={()=>expand(value=>!value)}>{open?'Hide drafts':'Open drafts'}</Button>
    </header>
    {open&&<>
      <p>Organize local listing drafts and desired prices. Export ready entries as plain text or CSV.</p>
      {store.warning&&<p role="alert">{store.warning}</p>}
      {blocked&&<p role="alert">Vault state is unavailable or changed elsewhere. Review the active Vault before exporting.</p>}
      <datalist id="vault-sale-denominations">{currencies.map(currency=><option key={currency} value={currency}/>)}</datalist>
      <div className="vault-sale-toolbar">
        <SpringSelect aria-label="Filter by stash tab" value={tab} onChange={event=>{chooseTab(event.target.value);select([]);showFallback('')}}>
          <option value="">All stash tabs</option>{tabs.map(tab=><option key={tab} value={tab}>{tab}</option>)}
        </SpringSelect>
        <Button variant="outline" size="sm" disabled={!shown.length} onClick={()=>select(shown.map(row=>row.id))}>Select visible drafts</Button>
        <Button variant="ghost" size="sm" disabled={!checked.length} onClick={()=>select([])}>Deselect</Button>
        <span>{ready.length} ready / {shown.length} shown</span>
      </div>
      {visibleChosen.length>0&&<section className="vault-sale-bulk">
        <div><strong>Assign fields to {visibleChosen.length} selected drafts</strong><small>All three fields are saved to the selection. Blank values clear a field.</small></div>
        <PriceFields values={bulk} onChange={setBulk}/>
        <Button size="sm" variant="outline" onClick={()=>act(()=>store.assign(visibleChosen.map(row=>row.id),bulk),'Assigned fields to selected local drafts.')}>Apply to drafts</Button>
      </section>}
      {shown.length===0?<p>Select Vault gear, then stage it here to start a listing draft.</p>:
        <div className="vault-sale-list">{shown.map(row=><SaleRow key={JSON.stringify(row)} row={row} entry={entries.find(entry=>entry.id===row.id)} checked={checked.includes(row.id)} onSelect={()=>select(old=>old.includes(row.id)?old.filter(id=>id!==row.id):[...old,row.id])} act={act} store={store}/>)}</div>}
      <div className="vault-sale-totals"><strong>Desired totals</strong>
        {!totals.length&&<small>No reviewed, priced entries in this view.</small>}
        {totals.map(total=><div key={total.currency}><b>{total.amount} {total.currency}</b><small>{total.count} listings</small></div>)}
      </div>
      <div className="vault-sale-toolbar">
        <Button disabled={blocked||!ready.length} size="sm" onClick={()=>void copy()}><Copy size={14}/> Copy WTS list</Button>
        <Button disabled={blocked||!ready.length} size="sm" variant="outline" onClick={()=>downloadText('poe2-sale-drafts.csv',saleCsv(shown,entries))}><Download size={14}/> Export CSV</Button>
        <small>Only unchanged, priced entries in this view are exported.</small>
      </div>
      {copyFallback&&<textarea readOnly aria-label="Plain text WTS list" className="ui-input" value={copyFallback}/>}
    </>}
    {notice&&<p role={notice.error?'alert':'status'}>{notice.text}</p>}
  </section>;
}
