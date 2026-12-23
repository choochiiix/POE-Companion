import { emptyXP,parseXP,xpStoragePrefix,type XPLog } from './xp-model.ts';

type Snapshot = { log:XPLog; warning:string };
type Slot = { snapshot:Snapshot; raw:string|null; sessionOnly:boolean };
const slots=new Map<string,Slot>();
const listeners=new Set<()=>void>();
const publish=()=>listeners.forEach(listener=>listener());
function key(id:string){return xpStoragePrefix+encodeURIComponent(id);}
function readSlot(id:string):Slot {
  const existing=slots.get(id); if(existing)return existing;
  let raw:string|null=null, sessionOnly=false, warning='';
  try{raw=localStorage.getItem(key(id));}catch{sessionOnly=true;warning='Storage unavailable. XP log lasts for this session.';}
  let log:XPLog;
  try{log=parseXP(raw);}catch{log=emptyXP();warning='Saved XP log could not be read. A fresh log is ready.';}
  const slot={raw,sessionOnly,snapshot:{log,warning}};slots.set(id,slot);return slot;
}
export function readXPSnapshot(id:string){return readSlot(id).snapshot;}
export function subscribeXP(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};}
export function updateXP(id:string,update:(log:XPLog)=>XPLog){
  const slot=readSlot(id),next=update(slot.snapshot.log);
  const checked=parseXP(JSON.stringify(next));let warning='';
  if(!slot.sessionOnly){
    let current:string|null;
    try{current=localStorage.getItem(key(id));}catch{slot.sessionOnly=true;current=slot.raw;}
    if(!slot.sessionOnly&&current!==slot.raw){slots.delete(id);readSlot(id);publish();throw new TypeError('XP log changed in another tab. Review and retry.');}
    if(!slot.sessionOnly){const raw=JSON.stringify(checked);try{localStorage.setItem(key(id),raw);slot.raw=raw;}catch{slot.sessionOnly=true;}}
  }
  if(slot.sessionOnly)warning='Storage unavailable. XP log lasts for this session.';
  slot.snapshot={log:checked,warning};publish();
}
if(typeof window!=='undefined')window.addEventListener('storage',event=>{
  if(event.key!==null&&!event.key.startsWith(xpStoragePrefix))return;
  for(const [id,slot] of slots){if(event.key===null||event.key===key(id)){if(slot.sessionOnly)slot.snapshot={...slot.snapshot,warning:'Another tab changed this XP log. Session entries remain available.'};else slots.delete(id);}}
  publish();
});
