import type { GuideContext } from './types.ts';
import { guideLevelRequirements } from './level-model.ts';

export type ItineraryKind='gem'|'gear'|'passive'|'milestone'|'custom';
export type ItineraryStep={id:string;kind:ItineraryKind;level:number;title:string;instruction:string;sourceKey?:string;sourceLevel?:number;sourceLabel?:string};
export type ItineraryCandidate=Omit<ItineraryStep,'id'> & {sourceKey:string;sourceLevel:number;sourceLabel:string};
export type ItinerarySave={version:1;steps:ItineraryStep[]};
export const maxItinerarySteps=60;
export const itineraryStoragePrefix='poe-companion.poe2.guide-itinerary.v1:';
export const itineraryKinds:readonly ItineraryKind[]=['gem','gear','passive','milestone','custom'];
export const itineraryLabels:Record<ItineraryKind,string>={gem:'Gem / link',gear:'Equipment swap',passive:'Passive goal',milestone:'Milestone',custom:'Manual step'};
const object=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const isLevel=(value:unknown):value is number=>typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=100;
const safeText=(value:unknown,max:number,allowEmpty=false):value is string=>typeof value==='string'&&value.length<=max&&(allowEmpty||!!value.trim())&&!/[\u0000-\u001f\u007f-\u009f]|[\ud800-\udfff]/u.test(value);
const clean=(value:string,max:number)=>value.replace(/[\u0000-\u001f\u007f-\u009f]/g,' ').replace(/[\ud800-\udfff]/gu,'').replace(/\s+/g,' ').trim().slice(0,max).replace(/[\ud800-\udbff]$/,'');
export const emptyItinerary=():ItinerarySave=>({version:1,steps:[]});

export function validateItineraryStep(value:unknown):ItineraryStep{
 if(!object(value)||typeof value.id!=='string'||!/^[\w-]{1,80}$/.test(value.id)||!itineraryKinds.includes(value.kind as ItineraryKind)||!isLevel(value.level)||!safeText(value.title,120)||!safeText(value.instruction,300,true))throw new TypeError('Enter a valid step title, level 1–100 and instruction up to 300 characters.');
 const hasSource=value.sourceKey!==undefined||value.sourceLevel!==undefined||value.sourceLabel!==undefined;
 if(hasSource&&(!safeText(value.sourceKey,1000)||!isLevel(value.sourceLevel)||!safeText(value.sourceLabel,100)))throw new TypeError('Invalid itinerary source reference.');
 return{id:value.id,kind:value.kind as ItineraryKind,level:value.level,title:value.title.trim(),instruction:value.instruction.trim(),...(hasSource?{sourceKey:value.sourceKey as string,sourceLevel:value.sourceLevel as number,sourceLabel:value.sourceLabel as string}:{})};
}
export function parseItinerary(raw:string|null):ItinerarySave{
 if(raw===null)return emptyItinerary();
 if(raw.length>125000)throw new TypeError('Saved itinerary is too large.');
 const value:unknown=JSON.parse(raw);
 if(!object(value)||value.version!==1||!Array.isArray(value.steps)||value.steps.length>maxItinerarySteps)throw new TypeError('Invalid leveling itinerary.');
 const steps=value.steps.map(validateItineraryStep);
 const sources=steps.flatMap(step=>step.sourceKey?[step.sourceKey]:[]);
 if(new Set(steps.map(step=>step.id)).size!==steps.length||new Set(sources).size!==sources.length)throw new TypeError('Duplicate itinerary steps.');
 return{version:1,steps};
}
export function orderItinerary(steps:readonly ItineraryStep[]){return [...steps].sort((a,b)=>a.level-b.level||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));}
export function itineraryGroups(steps:readonly ItineraryStep[]){const map=new Map<number,ItineraryStep[]>();for(const step of orderItinerary(steps))map.set(step.level,[...(map.get(step.level)??[]),step]);return [...map.entries()].map(([level,steps])=>({level,steps}));}
export function addItineraryStep(store:ItinerarySave,step:ItineraryStep){
 const valid=validateItineraryStep(step);if(store.steps.length>=maxItinerarySteps)throw new TypeError('Itinerary holds up to 60 steps. Remove one first.');
 if(store.steps.some(row=>row.id===valid.id||valid.sourceKey&&row.sourceKey===valid.sourceKey))throw new TypeError('This itinerary step is already included.');
 return {...store,steps:[...store.steps,valid]};
}
export function editItineraryStep(store:ItinerarySave,id:string,changes:Pick<ItineraryStep,'level'|'title'|'instruction'|'kind'>){
 if(!store.steps.some(step=>step.id===id))throw new TypeError('Itinerary step is unavailable.');
 return {...store,steps:store.steps.map(step=>step.id===id?validateItineraryStep({...step,...changes}):step)};
}
export function removeItineraryStep(store:ItinerarySave,id:string){return {...store,steps:store.steps.filter(step=>step.id!==id)};}

export function itineraryCandidates(context:GuideContext,stages:readonly {id:string;name:string;level:number;notes?:string}[]){
 const requirements=guideLevelRequirements(context);
 const gems:ItineraryCandidate[]=requirements.groups.flatMap(group=>isLevel(group.level)?group.rows.flatMap(row=>row.sourceKey&&(row.kind==='skill'||row.kind==='support')?[{
   kind:'gem' as const,level:group.level!,title:clean(`Prepare ${row.title}`,120),instruction:clean(`Use the recorded gem setup at or after its required level. ${row.detail}. Verify eligibility before equipping.`,300),sourceKey:`gem:${row.sourceKey}`,sourceLevel:group.level!,sourceLabel:'Sourced gem requirement',
 }]:[]):[]);
 const milestones:ItineraryCandidate[]=stages.filter(row=>isLevel(row.level)).map(row=>({kind:'milestone',level:row.level,title:clean(row.name,120)||'Saved milestone',instruction:clean(row.notes??'',300)||'Review the saved snapshot and verify the intended build changes.',sourceKey:`milestone:${row.id}`,sourceLevel:row.level,sourceLabel:'Saved milestone target'}));
 const unique=new Map<string,ItineraryCandidate>();for(const row of [...gems,...milestones])if(row.sourceKey.length<=1000&&!unique.has(row.sourceKey))unique.set(row.sourceKey,row);
 const unresolved=requirements.groups.find(group=>group.level===null)?.rows.filter(row=>row.kind==='skill'||row.kind==='support').length??0;
 return {candidates:[...unique.values()].sort((a,b)=>a.level-b.level||a.title.localeCompare(b.title)),unresolved};
}
