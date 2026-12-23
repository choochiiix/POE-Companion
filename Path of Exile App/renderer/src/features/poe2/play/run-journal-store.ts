import { emptyJournal,journalStorageKey,parseJournal,type RunJournalSave } from './run-journal-model.ts';
type Snapshot={save:RunJournalSave;warning:string};
let snapshot:Snapshot|undefined,savedRaw:string|null=null,sessionOnly=false;
const listeners=new Set<()=>void>();const publish=()=>listeners.forEach(listener=>listener());
export function readJournal():Snapshot{
 if(snapshot)return snapshot;
 try{savedRaw=localStorage.getItem(journalStorageKey);}catch{sessionOnly=true;snapshot={save:emptyJournal(),warning:'Storage unavailable. Saved run snapshots last for this session.'};return snapshot;}
 try{snapshot={save:parseJournal(savedRaw),warning:''};}catch{snapshot={save:emptyJournal(),warning:'Saved journal data could not be read. A fresh journal is ready.'};}
 return snapshot;
}
export function subscribeJournal(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};}
export function updateJournal(update:(save:RunJournalSave)=>RunJournalSave){
 const next=parseJournal(JSON.stringify(update(readJournal().save)));let warning='';
 if(!sessionOnly){let raw:string|null;try{raw=localStorage.getItem(journalStorageKey);}catch{sessionOnly=true;raw=savedRaw;}
 if(!sessionOnly&&raw!==savedRaw){snapshot=undefined;readJournal();publish();throw new TypeError('Run journal changed in another tab. Review and retry.');}
 if(!sessionOnly){const encoded=JSON.stringify(next);try{localStorage.setItem(journalStorageKey,encoded);savedRaw=encoded;}catch{sessionOnly=true;}}}
 if(sessionOnly)warning='Storage unavailable. Saved run snapshots last for this session.';
 snapshot={save:next,warning};publish();
}
if(typeof window!=='undefined')window.addEventListener('storage',event=>{if(event.key!==journalStorageKey&&event.key!==null)return;if(sessionOnly){if(snapshot)snapshot={...snapshot,warning:'Another tab changed the journal. Session snapshots are retained.'};}else snapshot=undefined;publish();});
