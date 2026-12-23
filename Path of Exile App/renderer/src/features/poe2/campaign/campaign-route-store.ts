import {emptyRoute,parseRoute,routeStoragePrefix,type CampaignRoute} from './campaign-route.ts';
type Snapshot={route:CampaignRoute;warning:string};
type Slot={snapshot:Snapshot;raw:string|null;sessionOnly:boolean};
const slots=new Map<string,Slot>();const listeners=new Set<()=>void>();const publish=()=>listeners.forEach(listener=>listener());
const key=(id:string)=>routeStoragePrefix+encodeURIComponent(id);
function slotFor(id:string):Slot{
 const existing=slots.get(id);if(existing)return existing;
 let raw:string|null=null,sessionOnly=false,warning='';
 try{raw=localStorage.getItem(key(id));}catch{sessionOnly=true;warning='Storage unavailable. Campaign checks last for this session.';}
 let route:CampaignRoute;try{route=parseRoute(raw);}catch{route=emptyRoute();warning='Saved campaign checklist could not be read.';}
 const slot={raw,sessionOnly,snapshot:{route,warning}};slots.set(id,slot);return slot;
}
export function readCampaignRoute(id:string){return slotFor(id).snapshot;}
export function subscribeCampaignRoute(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};}
export function updateCampaignRoute(id:string,change:(route:CampaignRoute)=>CampaignRoute){
 const slot=slotFor(id),next=parseRoute(JSON.stringify(change(slot.snapshot.route)));let warning='';
 if(!slot.sessionOnly){let raw:string|null;try{raw=localStorage.getItem(key(id));}catch{slot.sessionOnly=true;raw=slot.raw;}
 if(!slot.sessionOnly&&raw!==slot.raw){slots.delete(id);slotFor(id);publish();throw new TypeError('Campaign checklist changed in another tab. Review and retry.');}
 if(!slot.sessionOnly){const encoded=JSON.stringify(next);try{localStorage.setItem(key(id),encoded);slot.raw=encoded;}catch{slot.sessionOnly=true;}}}
 if(slot.sessionOnly)warning='Storage unavailable. Campaign checks last for this session.';
 slot.snapshot={route:next,warning};publish();
}
if(typeof window!=='undefined')window.addEventListener('storage',event=>{
 if(event.key!==null&&!event.key.startsWith(routeStoragePrefix))return;
 for(const[id,slot]of slots){if(event.key===null||event.key===key(id)){if(slot.sessionOnly)slot.snapshot={...slot.snapshot,warning:'Another tab changed the campaign checklist. Session checks are retained.'};else slots.delete(id);}}
 publish();
});
