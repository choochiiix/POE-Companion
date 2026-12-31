import type { Poe2RequirementResult, Poe2ResistanceType } from '../../../../../calculation-engine/poe2/model.ts';
import { availableEquipmentSlots, equipmentPatch, getEquippedItem } from '../character-model.ts';
import type { Build } from '../platform.ts';
import { resolveSelectedSkillGroup, skillGroupWeaponSet } from '../selected-skill-group.ts';
import { weaponSetsFor } from '../weaponSets.ts';
import { comparisonGate, evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation.ts';
import { targetGearPlan, type TargetGearRow } from './gear-model.ts';

export type SwapStep=TargetGearRow;
type Evaluation=ReturnType<typeof evaluateBuild>;
export type RequirementChange={sourceId:string;itemId?:string;slot:string;before?:Poe2RequirementResult;after?:Poe2RequirementResult;change:'opened'|'resolved'|'changed'|'unverified'};
export type ResistValue={effective:number;maximum:number;uncapped:number;verified:boolean;reasons:readonly string[]};
export type ResistanceChange={type:Poe2ResistanceType;before:ResistValue;after:ResistValue;delta:number|null;cap:'opened'|'restored'|'below'|'capped'|'unverified';gapBefore:number|null;gapAfter:number|null};
export type StageDependency={kind:'equipment'|'gem'|'passive'|'Spirit'|'level';state:'ready'|'needs-prerequisite'|'check-in-game';reason:string;actual?:string};
export type EvaluatedSwap={step:SwapStep;build?:Build;set:1|2|3;state:'applied'|'disabled'|'blocked';reason?:string;requirements:RequirementChange[];resistances:ResistanceChange[];dependencies?:StageDependency[];beforeEvaluation?:Evaluation;afterEvaluation?:Evaluation;beforeUnmet?:number;unmet?:number;unknown?:number;breaksSequence?:boolean};
const resistanceTypes=['fire','cold','lightning','chaos'] as const;
const setFor=(build:Build)=>build.weaponSet===2||build.weaponSet===3?build.weaponSet:1;
const sourceFor=(step:SwapStep)=>step.set?`weapon-set-${step.set}:${step.slot}`:`equipment:${step.slot}`;
export function orderedSwapSteps(current:Build,target:Build){return targetGearPlan(current,target,[]).rows.filter(row=>!row.matched);}
export function moveSwap(order:readonly string[],id:string,direction:-1|1){const index=order.indexOf(id),next=index+direction;if(index<0||next<0||next>=order.length)return [...order];const result=[...order];[result[index],result[next]]=[result[next],result[index]];return result;}
export function explainTwoStepSwapOrders(first:readonly EvaluatedSwap[],second:readonly EvaluatedSwap[]):string|undefined{
 if(first.length!==2||second.length!==2||[...first,...second].some(stage=>stage.state!=='applied'||!stage.afterEvaluation))return;
 const cold=(stage:EvaluatedSwap)=>stage.resistances.find(row=>row.type==='cold');
 const life=(stages:readonly EvaluatedSwap[])=>stages.at(-1)?.afterEvaluation?.result.resources.life.value;
 const finalCold=(stages:readonly EvaluatedSwap[])=>cold(stages.at(-1)!);
 const firstCold=cold(first[0]!),secondCold=cold(second[0]!);
 const leftLife=life(first),rightLife=life(second),leftCold=finalCold(first),rightCold=finalCold(second);
 if(!firstCold||!secondCold||!leftCold||!rightCold||leftLife==null||rightLife==null)return;
 const clean=(stage:EvaluatedSwap)=>String(stage.step.target?.name??stage.step.label).replace(/^(?:Normal|Magic|Rare|Unique)\s+/i,'');
 const a=clean(first[0]!),b=clean(second[0]!);
 const coldSentence=firstCold.after.effective===secondCold.after.effective
  ?`Equipping ${a} first and ${b} first both leave Cold resistance at ${firstCold.after.effective}%.`
  :`Equipping ${a} first leaves Cold resistance at ${firstCold.after.effective}%; equipping ${b} first leaves it at ${secondCold.after.effective}%.`;
 const finalSentence=leftLife===rightLife&&leftCold.after.uncapped===rightCold.after.uncapped
  ?`Both orders finish at ${leftLife} Life and ${leftCold.after.uncapped}% Cold before the ${leftCold.after.maximum}% cap (${leftCold.after.effective}% effective).`
  :`The final states differ: ${leftLife} Life and ${leftCold.after.uncapped}% uncapped Cold in the first order, ${rightLife} Life and ${rightCold.after.uncapped}% in the second.`;
 const temporary=firstCold.cap==='opened'&&first.at(-1)?.resistances.find(row=>row.type==='cold')?.cap==='restored'
  ?' The first order temporarily opens the Cold cap and restores it on the second step.'
  :secondCold.cap==='opened'&&second.at(-1)?.resistances.find(row=>row.type==='cold')?.cap==='restored'
    ?' The second order temporarily opens the Cold cap and restores it on the second step.':'';
 return coldSentence+' '+finalSentence+temporary;
}
const failure=(row:Poe2RequirementResult|undefined)=>row?.status==='unmet'||row?.status==='invalid';
/** Replace only the selected link on the active set. Retain other reservations and the player's progress. */
export function stageGuideSkill(draft: Build, target: Build) {
  const set = setFor(draft);
  const guide = resolveSelectedSkillGroup(target.poe2Skills, set);
  const current = resolveSelectedSkillGroup(draft.poe2Skills, set);
  if (!guide || typeof guide.skillId !== 'string' || !weaponSetsFor(draft).includes(set)) return;
  const groups = Array.isArray(draft.poe2Skills) ? draft.poe2Skills as Record<string, unknown>[] : [];
  if (!current && groups.some(group => group.selected === true && skillGroupWeaponSet(group) === set)) return;
  const link = { ...structuredClone(guide), groupId: current?.groupId ?? guide.groupId };
  if (link.groupId && groups.some(group => group !== current && group.groupId === link.groupId)) return;
  const next = current ? groups.map(group => group === current ? link : group) : [...groups, link];
  const build: Build = { ...draft, poe2Skills: next };
  return { build, link: guide, set };
}

export const sequenceBreaks=(beforeUnmet:number,afterUnmet:number,openedRequirement=false)=>afterUnmet>beforeUnmet||openedRequirement;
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

function legalityDependency(kind:StageDependency['kind'],state:Evaluation['legality'][keyof Evaluation['legality']],reason:string,actual?:string):StageDependency{
 return {kind,state:state==='verified'?'ready':state==='illegal'?'needs-prerequisite':'check-in-game',reason,actual};
}

/** Surface the exact evaluated intermediate domains without turning unknown results into passes. */
export function stageDependencyEvidence(evaluation:Evaluation,sourceId:string):StageDependency[]{
 const requirement=evaluation.result.requirements.find(row=>row.sourceId===sourceId);
 const level=requirement?.deficits.level??0;
 const levelDependency:StageDependency=requirement
  ? level>0&&requirement.status==='unmet'
    ?{kind:'level',state:'needs-prerequisite',reason:'This exact equipment requirement is short by '+level+' character levels.',actual:requirement.status}
    : requirement.status==='unknown'
      ?{kind:'level',state:'check-in-game',reason:'The exact item level requirement is unknown.',actual:requirement.status}
      :{kind:'level',state:'ready',reason:'The exact item level requirement is met or has no level deficit.',actual:requirement.status}
  :{kind:'level',state:'check-in-game',reason:'No exact item requirement record was available for this stage.'};
 const targetRequirement=requirement;
 const equipment:StageDependency=targetRequirement
  ?{kind:'equipment',state:targetRequirement.status==='met'?'ready':targetRequirement.status==='unmet'?'needs-prerequisite':'check-in-game',reason:targetRequirement.reasons.join(' ')||'Exact item requirement state.',actual:targetRequirement.status}
  :legalityDependency('equipment',evaluation.legality.equipment,'Canonical equipment legality for this intermediate stage.');
 const skillName=evaluation.result.skillIdentity?.skillId??'selected skill';
 const skill=legalityDependency('gem',evaluation.legality.skill,'Canonical selected skill and gem legality.',skillName+' · '+evaluation.legality.skill);
 const passives=legalityDependency('passive',evaluation.legality.passives,'Canonical passive allocation legality.',evaluation.legality.passives);
 const reservation=evaluation.result.reservation;
 const spirit=legalityDependency('Spirit',evaluation.legality.reservation,
  reservation.overReserved===true?'Known Spirit reservation exceeds available capacity.':'Canonical Spirit reservation state for this intermediate stage.',
  'Capacity '+String(reservation.capacity.value)+' · used '+String(reservation.used.value)+' · remaining '+String(reservation.remaining.value));
 return [equipment,levelDependency,skill,passives,spirit];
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
   if(step.target && (!step.targetSlotActive || !availableEquipmentSlots(draft).includes(step.slot))){
     stages.push({...base,state:'blocked',reason:'Ring 3 requires Unfurled Finger on both the character and the selected guide stage.'});continue;
   }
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
   const beforeUnmet=before.result.requirements.filter(failure).length;
   const unmet=after.result.requirements.filter(failure).length;
   const requirements=requirementChanges(before.result.requirements,after.result.requirements,old?new Set():new Set([sourceId]),step.target?new Set():new Set([sourceId]));
   const resistances=resistanceEvidence(before,after,{...draft,weaponSet:set},{...candidate,weaponSet:set});
   stages.push({...base,build:candidate,state:'applied',requirements,resistances,dependencies:stageDependencyEvidence(after,sourceId),beforeEvaluation:before,afterEvaluation:after,beforeUnmet,unmet,unknown:after.result.requirements.filter(row=>row.status==='unknown').length,breaksSequence:sequenceBreaks(beforeUnmet,unmet,requirements.some(row=>row.change==='opened'))});
   draft=candidate;
 }
 return{stages,draft};
}
const md=(value:string)=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/[\\`*_[\]#~|]/g,'\\$&').replace(/\r?\n/g,' ');
const deficits=(row:Poe2RequirementResult|undefined)=>row?Object.entries(row.deficits).filter(([,value])=>typeof value==='number'&&value>0).map(([key,value])=>`${key} ${value}`).join(', ')||row.status:'unavailable';
export function swapMarkdown(stages:readonly EvaluatedSwap[]){return ['# Equipment swap order','', 'Preview only. Character level, skills, passives, campaign rewards and encounter remain fixed. Deltas require eligible independent-engine comparisons.','',...stages.flatMap((stage,index)=>[`${index+1}. **${md(stage.step.label)}${stage.step.set?` · Set ${stage.step.set}`:''}**: ${md(String(stage.step.current?.name??'Empty'))} → ${md(String(stage.step.target?.name??'Empty'))} · ${stage.state}`,`   - Evaluated set ${stage.set}${stage.reason?`: ${md(stage.reason)}`:''}`,...stage.requirements.map(row=>`   - Requirement ${row.change}: ${md(row.slot)} · ${md(deficits(row.before))} → ${md(deficits(row.after))}`),...stage.resistances.map(row=>`   - ${row.type} resistance: ${row.before.effective}% → ${row.after.effective}% · ${row.cap}${row.gapAfter===null?'':` · gap ${row.gapAfter} pp`}`),''])].join('\n');}
