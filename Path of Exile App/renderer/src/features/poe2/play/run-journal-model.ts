import { clockRows, routeKey, validateLabels, type ClockRun } from './run-clock-model.ts';

export const journalStorageKey='poe-companion.play.run-journal.v1.poe2';
export const maxJournalRuns=120;
const maxElapsed=30*24*60*60*1000;
export type SavedRun={id:string;recordedAt:number;finishedAt:number|null;labels:string[];splits:number[];elapsed:number;complete:boolean};
export type RunJournalSave={version:1;runs:SavedRun[]};
const object=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const timestamp=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=8.64e15;
const duration=(value:unknown):value is number=>typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<=maxElapsed;
export const emptyJournal=():RunJournalSave=>({version:1,runs:[]});
export function validateSavedRun(value:unknown):SavedRun{
  if(!object(value)||typeof value.id!=='string'||!/^[\w-]{1,80}$/.test(value.id)||!timestamp(value.recordedAt)||!duration(value.elapsed)||typeof value.complete!=='boolean'||!Array.isArray(value.splits)||!value.splits.length)throw new TypeError('Invalid saved run.');
  const labels=validateLabels(value.labels), splits=value.splits;
  if(splits.length>labels.length||splits.some((entry,i)=>!duration(entry)||i>0&&entry<splits[i-1])||splits.at(-1)>value.elapsed)throw new TypeError('Invalid saved split times.');
  if(value.complete?(splits.length!==labels.length||!timestamp(value.finishedAt)||value.finishedAt>value.recordedAt||splits.at(-1)!==value.elapsed):(splits.length>=labels.length||value.finishedAt!==null))throw new TypeError('Invalid saved run completion.');
  return {id:value.id,recordedAt:value.recordedAt,finishedAt:value.finishedAt as number|null, labels,splits:[...splits],elapsed:value.elapsed,complete:value.complete};
}
export function journalIdentity(run:SavedRun){return JSON.stringify([run.labels,run.splits,run.complete,run.complete?run.finishedAt:null]);}
export function parseJournal(raw:string|null):RunJournalSave{
  if(raw===null)return emptyJournal();
  if(raw.length>400_000)throw new TypeError('Run journal is too large.');
  const data:unknown=JSON.parse(raw);
  if(!object(data)||data.version!==1||!Array.isArray(data.runs)||data.runs.length>maxJournalRuns)throw new TypeError('Invalid run journal.');
  const runs=data.runs.map(validateSavedRun);
  if(new Set(runs.map(row=>row.id)).size!==runs.length||new Set(runs.map(journalIdentity)).size!==runs.length)throw new TypeError('Duplicate saved runs.');
  return {version:1,runs:runs.sort((a,b)=>a.recordedAt-b.recordedAt)};
}
export function captureRun(save:RunJournalSave,run:ClockRun,elapsed:number,now:number,id:string){
  if(!run.splits.length)throw new TypeError('Record at least one split before saving to history.');
  if(save.runs.length>=maxJournalRuns)throw new TypeError('Run journal is full. Remove a saved snapshot first.');
  const complete=run.status==='finished';
  const captured=validateSavedRun({id,recordedAt:Math.max(now,run.finishedAt??0),finishedAt:complete?run.finishedAt:null,labels:run.labels,splits:run.splits,elapsed:complete?run.elapsed:Math.max(run.splits.at(-1)??0,Math.floor(elapsed)),complete});
  if(save.runs.some(row=>journalIdentity(row)===journalIdentity(captured)))throw new TypeError('These split times are already saved.');
  return {version:1 as const,runs:[...save.runs,captured].sort((a,b)=>a.recordedAt-b.recordedAt)};
}
export function removeRun(save:RunJournalSave,id:string):RunJournalSave{return{...save,runs:save.runs.filter(row=>row.id!==id)};}
export function sameRoute(a:SavedRun,b:SavedRun){return routeKey(a.labels)===routeKey(b.labels);}
export function journalClock(run:SavedRun):ClockRun{return{labels:run.labels,splits:run.splits,elapsed:run.elapsed,status:run.complete?'finished':'paused',startedAt:null,finishedAt:run.finishedAt};}
export function routeGroups(runs:readonly SavedRun[]){
 const map=new Map<string,SavedRun[]>();for(const run of runs){const key=routeKey(run.labels);map.set(key,[...(map.get(key)??[]),run]);}
 return [...map.entries()].map(([key,rows])=>({key,labels:rows[0].labels,rows:rows.sort((a,b)=>b.recordedAt-a.recordedAt)})).sort((a,b)=>b.rows[0].recordedAt-a.rows[0].recordedAt);
}
export function goldSegments(runs:readonly SavedRun[],labels:readonly string[]){
 const matching=runs.filter(run=>routeKey(run.labels)===routeKey(labels));
 const gold=Array<number|null>(labels.length).fill(null);
 for(const run of matching)clockRows(journalClock(run)).forEach((row,index)=>{if(row.segment!==undefined&&(gold[index]===null||row.segment<gold[index]!))gold[index]=row.segment;});
 return gold;
}
export function journalTrend(runs:readonly SavedRun[],labels:readonly string[]){
 const complete=runs.filter(run=>run.complete&&routeKey(run.labels)===routeKey(labels)).sort((a,b)=>(a.finishedAt??a.recordedAt)-(b.finishedAt??b.recordedAt));
 const fastest=complete.length?Math.min(...complete.map(row=>row.elapsed)):null;
 return {complete,fastest,latest:complete.at(-1)??null,change:complete.length>=2?complete.at(-1)!.elapsed-complete[0].elapsed:null};
}
export function compareJournalRuns(a:SavedRun,b:SavedRun,history:readonly SavedRun[]){
 const identical=sameRoute(a,b),left=clockRows(journalClock(a)),right=clockRows(journalClock(b));
 const leftGold=goldSegments(history,a.labels),rightGold=goldSegments(history,b.labels);
 const rows=Array.from({length:Math.max(left.length,right.length)},(_,index)=>{
   const first=left[index],second=right[index];
   const aSegment=first?.segment,bSegment=second?.segment,aTime=first?.time,bTime=second?.time;
   return {left:first,right:second,segmentDelta:identical&&aSegment!==undefined&&bSegment!==undefined?bSegment-aSegment:null,cumulativeDelta:identical&&aTime!==undefined&&bTime!==undefined?bTime-aTime:null,leftGold:aSegment!==undefined&&leftGold[index]!=null?aSegment-leftGold[index]!:null,rightGold:bSegment!==undefined&&rightGold[index]!=null?bSegment-rightGold[index]!:null};
 });
 return {identical,rows,totalDelta:identical&&a.complete&&b.complete?b.elapsed-a.elapsed:null};
}
