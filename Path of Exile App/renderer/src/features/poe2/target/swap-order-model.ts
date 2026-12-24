import type { Poe2RequirementResult, Poe2ResistanceType } from '../../../../../calculation-engine/poe2/model.ts';
import { equipmentPatch, getEquippedItem } from '../character-model.ts';
import type { Build } from '../platform.ts';
import { weaponSetsFor } from '../weaponSets.ts';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation.ts';
import { targetGearPlan, type TargetGearRow } from './gear-model.ts';

export type SwapStep=TargetGearRow;
type Evaluation=ReturnType<typeof evaluateBuild>;
export type RequirementChange={sourceId:string;itemId?:string;slot:string;before?:Poe2RequirementResult;after?:Poe2RequirementResult;change:'opened'|'resolved'|'changed'|'unverified'};
export type ResistValue={effective:number;maximum:number;uncapped:number;verified:boolean;reasons:readonly string[]};
export type ResistanceChange={type:Poe2ResistanceType;before:ResistValue;after:ResistValue;delta:number|null;cap:'opened'|'restored'|'below'|'capped'|'unverified';gapBefore:number|null;gapAfter:number|null};
export type EvaluatedSwap={step:SwapStep;set:1|2|3;state:'applied'|'disabled'|'blocked';reason?:string;requirements:RequirementChange[];resistances:ResistanceChange[];unmet?:number;unknown?:number};
const resistanceTypes=['fire','cold','lightning','chaos'] as const;
const setFor=(build:Build)=>build.weaponSet===2||build.weaponSet===3?build.weaponSet:1;
const sourceFor=(step:SwapStep)=>step.set?`weapon-set-${step.set}:${step.slot}`:`equipment:${step.slot}`;
export function orderedSwapSteps(current:Build,target:Build){return targetGearPlan(current,target,[]).rows.filter(row=>!row.matched);}
export function moveSwap(order:readonly string[],id:string,direction:-1|1){const index=order.indexOf(id),next=index+direction;if(index<0||next<0||next>=order.length)return [...order];const result=[...order];[result[index],result[next]]=[result[next],result[index]];return result;}
const failure=(row:Poe2RequirementResult|undefined)=>row?.status==='unmet'||row?.status==='invalid';
const sameDeficits=(a:Poe2RequirementResult,b:Poe2RequirementResult)=>['level','strength','dexterity','intelligence'].every(key=>a.deficits[key as keyof typeof a.deficits]===b.deficits[key as keyof typeof b.deficits]);

export function requirementChanges(before:readonly Poe2RequirementResult[],after:readonly Poe2RequirementResult[],knownEmptyBefore:ReadonlySet<string>=new Set(),knownEmptyAfter:ReadonlySet<string>=new Set()):RequirementChange[]{
 const a=new Map(before.map(row=>[row.sourceId,row])),b=new Map(after.map(row=>[row.sourceId,row]));
 return [...new Set([...a.keys(),...b.keys()])].flatMap(sourceId=>{
  const left=a.get(sourceId),right=b.get(sourceId);let change:RequirementChange['change']|undefined;
  if(failure(right)&&(left?.status==='met'||!left&&knownEmptyBefore.has(sourceId)))change='opened';
  else if(failure(left)&&(right?.status==='met'||!right&&knownEmptyAfter.has(sourceId)))change='resolved';
  else if(left&&right&&failure(left)&&failure(right)&&(left.status!==right.status||left.itemId!==right.itemId||!sameDeficits(left,right)))change='changed';
  else if((failure(left)||failure(right)||left?.status==='unknown'||right?.status==='unknown')&&(!left||!right||left.status!==right.status||left.itemId!==right.itemId))change='unverified';
  if(!change)return[];
  return[{sourceId,itemId:right?.itemId??left?.itemId,slot:right?.slot??left?.slot??'unknown',before:left,after:right,change}];
 });
}

export function resistanceChange(type:Poe2ResistanceType,before:ResistValue,after:ResistValue,comparable:boolean):ResistanceChange{
 if(!comparable||!before.verified||!after.verified||![before.effective,before.maximum,before.uncapped,after.effective,after.maximum,after.uncapped].every(Number.isFinite))return{type,before,after,delta:null,cap:'unverified',gapBefore:null,gapAfter:null};
 const gapBefore=Math.max(0,before.maximum-before.uncapped),gapAfter=Math.max(0,after.maximum-after.uncapped);
 const cap=gapBefore===0&&gapAfter>0?'opened':gapBefore>0&&gapAfter===0?'restored':gapAfter>0?'below':'capped';
 return{type,before,after,delta:after.effective-before.effective,cap,gapBefore,gapAfter};
}
function resistanceEvidence(before:Evaluation,after:Evaluation,a:Build,b:Build){
 const gate=comparisonGate(a,b,before,after);
 return resistanceTypes.map(type=>{
   const metric=`resistances.${type}`;
   const read=(evaluation:Evaluation):ResistValue=>{const value=evaluation.result.resistances[type];const eligibility=evaluateBuildMetricEligibility(evaluation,metric);return{effective:value.effective,maximum:value.maximum,uncapped:value.uncapped,verified:eligibility.status==='eligible',reasons:eligibility.reasons};};
   return resistanceChange(type,read(before),read(after),gate.canCompareMetric(metric));
 });
}

/** Preview only. Invalid or unverified slot destinations are skipped; unmet level/attribute states may persist in the staged preview so a subsequent swap can expose or resolve them. */
export function simulateSwapOrder(current:Build,steps:readonly SwapStep[],disabled:ReadonlySet<string>,evaluate:(build:Build,set:1|2|3)=>Evaluation|null){
 let draft=current;
 const cache=new Map<Build,Map<number,Evaluation|null>>();
 const calc=(build:Build,set:1|2|3)=>{let bySet=cache.get(build);if(!bySet){bySet=new Map();cache.set(build,bySet);}if(bySet.has(set))return bySet.get(set)!;const result=evaluate(build,set);bySet.set(set,result);return result;};
 const stages:EvaluatedSwap[]=[];
 for(const step of steps){
   const set=step.set??setFor(current);
   const base={step,set,requirements:[],resistances:[]} satisfies Omit<EvaluatedSwap,'state'>;
   if(disabled.has(step.key)){stages.push({...base,state:'disabled',reason:'Step excluded from the preview.'});continue;}
   if(step.lockedSet||!weaponSetsFor(draft).includes(set)){stages.push({...base,state:'blocked',reason:`Weapon set ${set} is unavailable on the current character.`});continue;}
   const old=getEquippedItem(draft,step.slot,set), sourceId=sourceFor(step);
   const before=calc(draft,set);
   const candidate={...draft,...equipmentPatch(draft,step.slot,set,step.target)};
   const after=calc(candidate,set);
   if(!after||!before){stages.push({...base,state:'blocked',reason:'Canonical requirement evidence unavailable; this step was not applied to the preview.'});continue;}
   if(step.target){
     const input=after.input.equipment?.find(requirement=>requirement.sourceId===sourceId);
     const result=after.result.requirements.find(requirement=>requirement.sourceId===sourceId);
     if(!input?.allowedSlots?.length||!result){stages.push({...base,state:'blocked',reason:'Exact slot eligibility is unverified. The step was not applied.'});continue;}
     if(!input.allowedSlots.includes(step.slot)||result.status==='invalid'){stages.push({...base,state:'blocked',reason:result.reasons.join(' ')||'Target item is not eligible for this slot.'});continue;}
   }
   const requirements=requirementChanges(before.result.requirements,after.result.requirements,old?new Set():new Set([sourceId]),step.target?new Set():new Set([sourceId]));
   const resistances=resistanceEvidence(before,after,{...draft,weaponSet:set},{...candidate,weaponSet:set});
   stages.push({...base,state:'applied',requirements,resistances,unmet:after.result.requirements.filter(failure).length,unknown:after.result.requirements.filter(row=>row.status==='unknown').length});
   draft=candidate;
 }
 return{stages,draft};
}
const md=(value:string)=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/[\\`*_[\]#~|]/g,'\\$&').replace(/\r?\n/g,' ');
const deficits=(row:Poe2RequirementResult|undefined)=>row?Object.entries(row.deficits).filter(([,value])=>typeof value==='number'&&value>0).map(([key,value])=>`${key} ${value}`).join(', ')||row.status:'unavailable';
export function swapMarkdown(stages:readonly EvaluatedSwap[]){return ['# Equipment swap order','', 'Preview only. Character level, skills, passives, campaign rewards and encounter remain fixed. Deltas require eligible independent-engine comparisons.','',...stages.flatMap((stage,index)=>[`${index+1}. **${md(stage.step.label)}${stage.step.set?` · Set ${stage.step.set}`:''}**: ${md(String(stage.step.current?.name??'Empty'))} → ${md(String(stage.step.target?.name??'Empty'))} · ${stage.state}`,`   - Evaluated set ${stage.set}${stage.reason?`: ${md(stage.reason)}`:''}`,...stage.requirements.map(row=>`   - Requirement ${row.change}: ${md(row.slot)} · ${md(deficits(row.before))} → ${md(deficits(row.after))}`),...stage.resistances.map(row=>`   - ${row.type} resistance: ${row.before.effective}% → ${row.after.effective}% · ${row.cap}${row.gapAfter===null?'':` · gap ${row.gapAfter} pp`}`),''])].join('\n');}
