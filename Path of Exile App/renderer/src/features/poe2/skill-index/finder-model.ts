import { resolvePoe2GemRequirements } from '../../../../../calculation-engine/poe2/gem-requirements.ts';
import { socketRestriction } from '../../../../../calculation-engine/poe2/components/restrictions.ts';
import type { SkillDefinition, SkillGem } from '../skills-types.ts';
import type { Profile } from '../advisor/types.ts';
import { checkLink } from '../advisor/links.ts';
import type { SkillRecord } from '../theory-data.ts';

const attributes=['strength','dexterity','intelligence'] as const;
type Attribute=typeof attributes[number];
export type FinderCriteria={includeTags:string[];excludeTags:string[];includeTypes:string[];excludeTypes:string[];grant:'any'|'manual'|'triggered'|'minion'|'persistent'|'primary'|'additional'|'support';weapon:string;alignment:string;socket:'any'|'normal'|'none'|'unknown';level:number;maxLevel?:number;maxAttribute?:number;viable:boolean};
export const emptyCriteria:FinderCriteria={includeTags:[],excludeTags:[],includeTypes:[],excludeTypes:[],grant:'any',weapon:'',alignment:'',socket:'any',level:1,viable:false};
export type FinderBuildContext={level?:number;attributes:Partial<Record<Attribute,number>>;weapon?:string;offWeapon?:string;weaponUncertain:boolean;profile?:Profile;supports:SkillRecord[];types:string[]};
const category=(value:string)=>value.trim()==='Quarterstaff'?'Warstaff':value.trim();
const weaponGroups=(gem:SkillGem,definition?:SkillDefinition)=>[gem.card?.weapons?.split(',')??[],gem.weaponTypes,definition?.weaponRestrictions??[]].map(values=>values.map(category).filter(Boolean)).filter(values=>values.length);
export function sourceWeapons(gem:SkillGem,definition?:SkillDefinition){return [...new Set(weaponGroups(gem,definition).flat())];}
function grantMode(definition:SkillDefinition,mode:FinderCriteria['grant']){
  const types=definition.types;
  switch(mode){case'manual':return definition.manuallyCasted===true;case'triggered':return definition.manuallyCasted===false&&types.includes('Triggered');case'minion':return types.includes('Minion')||types.includes('CreatesMinion');case'persistent':return types.some(type=>['Persistent','OngoingSkill','HasReservation'].includes(type));case'primary':return definition.primary;case'additional':return !definition.primary;case'support':return !!definition.supportRules;default:return true;}
}
function alignment(gem:SkillGem,value:string){
  if(!value)return true;
  const weights=gem.requirementWeights;
  if(!weights||attributes.some(attribute=>!Number.isFinite(weights[attribute])||weights[attribute]<0))return false;
  const positive=attributes.filter(attribute=>weights[attribute]>0);
  return value==='hybrid'?positive.length>1:value==='none'?positive.length===0:positive.includes(value as Attribute);
}
function requirements(gem:SkillGem,definition:SkillDefinition,level:number){
  if(!definition.statSets.length||gem.kind==='active'&&!(gem.craftingLevel&&gem.craftingLevel>0))return undefined;
  const observations=definition.statSets.map(set=>set.levels.find(row=>row.level===level));
  if(observations.some(row=>!row||row.requiredLevel===undefined))return undefined;
  const results=observations.map(row=>resolvePoe2GemRequirements({selectedSkillId:definition.id,source:{id:gem.id,skillId:definition.id,kind:'socketed-gem'},requiredLevel:row?.requiredLevel,weights:gem.requirementWeights,support:gem.kind==='support'}));
  if(results.some(row=>!row.requirementsKnown||row.requiredLevel===undefined||!row.requiredAttributes))return undefined;
  const first=results[0];
  // A gem-level search does not choose a part, so verify the same requirements in every row.
  if(results.some(row=>row.requiredLevel!==first.requiredLevel||attributes.some(attribute=>row.requiredAttributes![attribute]!==first.requiredAttributes![attribute])))return undefined;
  return {level:first.requiredLevel!,attributes:first.requiredAttributes!};
}
function meetsBuild(gem:SkillGem,definition:SkillDefinition,criteria:FinderCriteria,context:FinderBuildContext){
  if(!gem.selectable||context.level===undefined)return false;
  const required=requirements(gem,definition,criteria.level);
  if(!required||required.level>context.level||attributes.some(attribute=>required.attributes[attribute]>0&&(context.attributes[attribute]===undefined||context.attributes[attribute]!<required.attributes[attribute])))return false;
  if(gem.kind==='support'){
    if(criteria.level!==1||!context.profile||context.profile.group.enabled===false||context.profile.types.has('Persistent')||context.profile.types.has('HasReservation'))return false;
    const previous=context.profile.group.supports??[];
    if(previous.includes(gem.id)){
      const metadata=context.profile.group.supportMetadata?.[gem.id];
      if(metadata?.enabled===false||metadata?.verified===false||metadata?.level!==1||metadata?.quality!==0)return false;
      const rest={...context.profile.group.supportMetadata};delete rest[gem.id];
      return checkLink({...context.profile,group:{...context.profile.group,supports:previous.filter(id=>id!==gem.id),supportMetadata:rest}},{...gem},context.supports,context.types).state==='eligible';
    }
    return checkLink(context.profile,{...gem},context.supports,context.types).state==='eligible';
  }
  // Source-identified socketed gems only. Equipment/passive grants and persistent capacity need a concrete group trial.
  if(!(gem.craftingLevel&&gem.craftingLevel>0)||!definition.primary||definition.manuallyCasted!==true||definition.types.some(type=>['Persistent','HasReservation','OngoingSkill'].includes(type)))return false;
  const weapons=weaponGroups(gem,definition);
  if(weapons.length){
    if(context.weaponUncertain||!context.weapon||weapons.some(group=>!group.includes(category(context.weapon!))))return false;
    if(context.offWeapon&&weapons.some(group=>!group.includes(category(context.offWeapon!))))return false;
  }else if(definition.types.includes('Attack'))return false;
  return true;
}
export function matchesFinder(gem:SkillGem,criteria:FinderCriteria,context?:FinderBuildContext){
  if(criteria.includeTags.some(tag=>!gem.tags.includes(tag))||criteria.excludeTags.some(tag=>gem.tags.includes(tag))||!alignment(gem,criteria.alignment))return false;
  const needsGrant=criteria.includeTypes.length>0||criteria.excludeTypes.length>0||criteria.grant!=='any'||!!criteria.weapon||criteria.socket!=='any'||criteria.maxLevel!==undefined||criteria.maxAttribute!==undefined||criteria.viable;
  if(!needsGrant)return true;
  return gem.skillDefinitions.some(definition=>{
    if(criteria.includeTypes.some(type=>!definition.types.includes(type))||criteria.excludeTypes.some(type=>definition.types.includes(type))||!grantMode(definition,criteria.grant))return false;
    if(criteria.weapon){const weapons=sourceWeapons(gem,definition);if(criteria.weapon==='none'?weapons.length!==0:!weapons.includes(criteria.weapon))return false;}
    if(criteria.socket!=='any'){
      if(gem.kind!=='active')return false;
      const rule=socketRestriction(definition);
      if(criteria.socket==='normal'?rule!==undefined:criteria.socket==='none'?rule!=='ineligible':rule!=='unverified')return false;
    }
    if(criteria.maxLevel!==undefined||criteria.maxAttribute!==undefined){
      const required=requirements(gem,definition,criteria.level);
      if(!required||criteria.maxLevel!==undefined&&required.level>criteria.maxLevel||criteria.maxAttribute!==undefined&&attributes.some(attribute=>required.attributes[attribute]>criteria.maxAttribute!))return false;
    }
    return !criteria.viable||!!context&&meetsBuild(gem,definition,criteria,context);
  });
}

export function finderOptions(gems:SkillGem[]){
  const tags=new Map<string,string>();const types=new Set<string>();const weapons=new Set<string>();
  for(const gem of gems){
    gem.tags.forEach((tag,index)=>{if(!tags.has(tag))tags.set(tag,gem.tagLabels.length===gem.tags.length?gem.tagLabels[index]:tag);});
    for(const definition of gem.skillDefinitions){definition.types.forEach(type=>types.add(type));sourceWeapons(gem,definition).forEach(weapon=>weapons.add(weapon));}
  }
  return {tags:[...tags].sort((a,b)=>a[1].localeCompare(b[1])),types:[...types].sort(),weapons:[...weapons].sort()};
}
export const recipes: {name:string; criteria:Partial<FinderCriteria>}[]=[
  {name:'Manual spells',criteria:{grant:'manual',includeTypes:['Spell']}},
  {name:'Projectile attacks',criteria:{includeTypes:['Projectile','Attack']}},
  {name:'Direct hit grants',criteria:{includeTypes:['Hit'],excludeTypes:['Minion','Totem','Trap','Mine','Triggered']}},
  {name:'Persistent skills',criteria:{grant:'persistent'}},
  {name:'No listed weapon',criteria:{weapon:'none'}},
];
