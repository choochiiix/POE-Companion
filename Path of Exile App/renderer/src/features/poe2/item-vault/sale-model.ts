import type { VaultEntry } from './model.ts';

export type SaleDraft = { id: string; updatedAt: number; label: string; itemName: string; tab: string; amount: string; currency: string };
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;
const key = 'poe-companion.poe2.vault-sale-drafts.v1';
const denomination = (text: string) => text.trim().replace(/\s+/g, ' ');
const clean = (text: string) => text.replace(/[\r\n\t]+/g,' ').trim();
const bounded = (value: unknown, limit: number): value is string => typeof value === 'string' && value.length <= limit && !/[\u0000-\u001f\u007f]/.test(value);
export function priceUnits(amount: string): bigint | undefined {
  if (!/^(?:0|[1-9]\d{0,8})(?:\.\d{1,4})?$/.test(amount)) return;
  const [whole, fraction=''] = amount.split('.');
  const units=BigInt(whole)*10000n+BigInt(fraction.padEnd(4,'0'));
  return units>0n?units:undefined;
}
function formatUnits(units: bigint) {
  const whole=String(units/10000n);
  const fraction=String(units%10000n).padStart(4,'0').replace(/0+$/,'');
  return whole+(fraction?'.'+fraction:'');
}
export { parse as parseSaleDrafts };
function parse(raw: string): SaleDraft[] {
  if (raw.length>200_000) throw Error('Sale draft archive exceeds the local size limit.');
  const value=JSON.parse(raw);
  if(value?.version!==1||!Array.isArray(value.rows)||value.rows.length>100) throw Error('Invalid sale drafts.');
  const ids=new Set<string>();
  return value.rows.map((row: SaleDraft)=>{
    if(!row||!bounded(row.id,100)||!/^[-\w.]+$/.test(row.id)||ids.has(row.id)||
      !Number.isSafeInteger(row.updatedAt)||row.updatedAt<0||!bounded(row.label,120)||!row.label.trim()||
      !bounded(row.itemName,256)||!bounded(row.tab,80)||!bounded(row.amount,16)||
      (row.amount!==''&&priceUnits(row.amount)===undefined)||!bounded(row.currency,80)) throw Error('Invalid sale draft or price.');
    ids.add(row.id);
    return { id:row.id,updatedAt:row.updatedAt,label:row.label,itemName:row.itemName,tab:row.tab,amount:row.amount,currency:row.currency };
  });
}
export function saleStatus(row: SaleDraft, entries: VaultEntry[]) {
  const entry=entries.find(entry=>entry.id===row.id);
  return !entry?'removed':entry.updatedAt!==row.updatedAt?'changed':!priceUnits(row.amount)||!row.currency.trim()?'unpriced':'ready';
}
export function saleReady(rows: SaleDraft[], entries: VaultEntry[]) {
  return rows.filter(row=>saleStatus(row,entries)==='ready');
}
export function saleTotals(rows: SaleDraft[], entries: VaultEntry[]) {
  const totals=new Map<string,{currency:string;units:bigint;count:number}>();
  for(const row of saleReady(rows,entries)){
    const currency=denomination(row.currency), id=currency.toLocaleLowerCase();
    const total=totals.get(id)??{currency,units:0n,count:0};
    total.units+=priceUnits(row.amount)!;total.count++;totals.set(id,total);
  }
  return Array.from(totals.values()).map(row=>({currency:row.currency,amount:formatUnits(row.units),count:row.count}));
}
export function saleText(rows: SaleDraft[], entries: VaultEntry[]) {
  return saleReady(rows,entries).map(row=>{
    const name=clean(row.itemName), label=clean(row.label);
    return 'WTS '+name+(label&&label!==name?' ('+label+')':'')+' - '+row.amount+' '+denomination(row.currency)+(row.tab?' | stash: '+clean(row.tab):'');
  }).join('\n');
}
function cell(value: string) {
  // Prefix arbitrary text that spreadsheet programs could interpret as a formula.
  const safe=/^[\s\uFEFF]*[=+\-@]/.test(value)||/^[\t\r\n]/.test(value)?"'"+value:value;
  return '"'+safe.replace(/"/g,'""')+'"';
}
export function saleCsv(rows: SaleDraft[], entries: VaultEntry[]) {
  const header=['Vault ID','Item','Vault label','Stash tab','Desired price','Denomination'];
  return [header,...saleReady(rows,entries).map(row=>[row.id,row.itemName,row.label,row.tab,row.amount,denomination(row.currency)])]
    .map(line=>line.map(cell).join(',')).join('\r\n');
}
function fields(entry: VaultEntry) {
  return { id:entry.id,updatedAt:entry.updatedAt,label:clean(entry.label).slice(0,120),itemName:clean(String(entry.snapshot.item.name??entry.label)).slice(0,256) };
}
export class SaleDraftStore {
  rows: SaleDraft[]=[];
  warning='';
  private storage?:StoragePort;
  private known:string|null=null;
  private conflict=false;
  constructor(storage?:StoragePort){
    try{this.storage=storage??window.localStorage;this.known=this.storage.getItem(key);}catch{this.session();return;}
    try{if(this.known!==null)this.rows=parse(this.known);}catch{this.conflict=true;this.warning='Sale drafts could not be read. Original data preserved.';}
  }
  private session(){this.storage=undefined;this.warning='Sale drafts are available in this session only.';}
  private save(rows:SaleDraft[]){
    if(this.conflict)throw Error(this.warning);
    const raw=JSON.stringify({version:1,rows});const valid=parse(raw);
    if(this.storage){
      try{if(this.storage.getItem(key)!==this.known){this.conflict=true;this.warning='Sale drafts changed elsewhere. Reload to review current drafts.';}}catch{this.session();}
      if(this.conflict)throw Error(this.warning);
      try{this.storage?.setItem(key,raw);this.known=raw;}catch{this.session();}
    }
    this.rows=valid;
  }
  stage(entries:VaultEntry[],tab:string){
    const present=new Set(this.rows.map(row=>row.id));
    const next=entries.filter(entry=>!present.has(entry.id)).map(entry=>({...fields(entry),tab:clean(tab).slice(0,80),currency:'',amount:''}));
    if(next.length)this.save([...this.rows,...next]);
    return next.length;
  }
  update(id:string,changes:Pick<SaleDraft,'tab'|'amount'|'currency'>){
    if(!this.rows.some(row=>row.id===id))throw Error('Sale draft is unavailable.');
    this.save(this.rows.map(row=>row.id===id?{...row,tab:clean(changes.tab),amount:changes.amount.trim(),currency:denomination(changes.currency)}:row));
  }
  assign(ids:string[],changes:Pick<SaleDraft,'tab'|'amount'|'currency'>){
    const chosen=new Set(ids);
    if(!chosen.size)throw Error('Select drafts to assign.');
    this.save(this.rows.map(row=>chosen.has(row.id)?{...row,tab:clean(changes.tab),amount:changes.amount.trim(),currency:denomination(changes.currency)}:row));
  }
  review(entry:VaultEntry){this.save(this.rows.map(row=>row.id===entry.id?{...row,...fields(entry)}:row));}
  remove(id:string){this.save(this.rows.filter(row=>row.id!==id));}
}
