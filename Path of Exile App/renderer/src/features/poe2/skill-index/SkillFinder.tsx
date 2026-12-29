import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ChevronDown, ListFilter } from '@/components/ui/icons';
import { useCalculationData } from '../Comparison';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../evaluation';
import { useLab } from '../intelligence/lab';
import { activeProfile } from '../advisor/profile';
import { getEquippedItem, isRecord } from '../character-model';
import { singleWeaponForProfile } from '../calculations-adapter';
import { resolveSelectedSkillGroup } from '../selected-skill-group';
import { weaponSetsFor } from '../weaponSets';
import type { Build } from '../platform';
import type { SkillGem } from '../skills-types';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff';
import type { ItemCatalogData } from '../items-types';
import { emptyCriteria, finderOptions, matchesFinder, recipes, type FinderBuildContext, type FinderCriteria } from './finder-model';
import './finder.css';

export function useSkillFinder(gems:SkillGem[],build:Build,active:boolean){
  const [criteria,setCriteria]=useState<FinderCriteria>(emptyCriteria);
  const {data,error}=useCalculationData(active&&criteria.viable);
  const {encounter}=useLab();
  const options=useMemo(()=>finderOptions(gems),[gems]);
  const context=useMemo<FinderBuildContext|undefined>(()=>{
    if(!criteria.viable||!data)return undefined;
    const weaponSet=build.weaponSet===2||build.weaponSet===3&&weaponSetsFor(build).includes(3)?build.weaponSet:1;
    const level=typeof build.level==='number'&&Number.isInteger(build.level)&&build.level>=1&&build.level<=100?build.level:undefined;
    const result:FinderBuildContext={level,attributes:{},weaponUncertain:false,supports:gems.filter(gem=>gem.kind==='support').map(gem=>({...gem})),types:(data.skills as {skillTypes?:string[]}|undefined)?.skillTypes??[]};
    try{
      if(encounter.penalty>=-200&&encounter.penalty<=0&&encounter.enemy>=-100&&encounter.enemy<=100){
        const evaluation=evaluateBuild(build,data,encounter.penalty,encounter.enemy,undefined,encounter);
        for(const attribute of ['strength','dexterity','intelligence'] as const){
          const value=evaluation.result.attributes[attribute].value;
          if(evaluateBuildMetricEligibility(evaluation,'attributes.'+attribute).status==='eligible'&&typeof value==='number'&&Number.isFinite(value))result.attributes[attribute]=value;
        }
      }
    }catch{/* Unknown totals remain absent. */}
    const main=getEquippedItem(build,'main-hand',weaponSet),off=getEquippedItem(build,'off-hand',weaponSet);
    const items=(data.items as ItemCatalogData|undefined)?.bases??[];
    const itemClass=(item:typeof main)=>item?(items.find(row=>row.id===(item.baseId??item.itemId??item.id))?.itemClass??(typeof item.itemClass==='string'?item.itemClass:undefined)):undefined;
    const savedSet=isRecord(build.weaponSets)?build.weaponSets[String(weaponSet)]:undefined;
    if(isRecord(savedSet)&&!Object.hasOwn(savedSet,'main-hand')&&isRecord(build.equipment)&&isRecord(build.equipment['main-hand']))result.weaponUncertain=true;
    result.weapon=main?itemClass(main):'Unarmed';
    const hands:[string,Record<string,unknown>][]=[];if(main)hands.push(['main-hand',main]);if(off)hands.push(['off-hand',off]);
    const single=singleWeaponForProfile(hands,data);if(single===false){result.offWeapon=itemClass(off);result.weaponUncertain=true;}else if(single===undefined)result.weaponUncertain=true;
    if(main&&!result.weapon||single===false&&!result.offWeapon)result.weaponUncertain=true;
    const group=resolveSelectedSkillGroup(build.poe2Skills,weaponSet) as SkillGroupSave|undefined;
    const skill=gems.find(gem=>gem.id===group?.skillId);
    if(group&&skill)result.profile=activeProfile({...skill},group,build);
    return result;
  },[criteria.viable,data,build,gems,encounter]);
  const matches=useMemo(()=>new Set(gems.filter(gem=>matchesFinder(gem,criteria,context)).map(gem=>gem.id)),[gems,criteria,context]);
  return {criteria,setCriteria,options,matches,loading:criteria.viable&&!data&&!error,error,context};
}

function Tokens({label,items,values,onChange,excluded=false}:{label:string;items:[string,string][];values:string[];onChange:(values:string[])=>void;excluded?:boolean}){
  return <div className="skill-finder-token"><label>{label}<Select value="" aria-label={label} onChange={event=>{if(event.target.value&&!values.includes(event.target.value))onChange([...values,event.target.value]);}}><option value="">Choose {label.toLowerCase()}</option>{items.filter(([id])=>!values.includes(id)).map(([id,name])=><option key={id} value={id}>{name===id?name:`${name} · ${id}`}</option>)}</Select></label>
    {values.length>0&&<div className="skill-finder-chips">{values.map(id=><button type="button" key={id} data-excluded={excluded} onClick={()=>onChange(values.filter(value=>value!==id))} title={`Remove ${id}`}>{excluded?'−':'+'} {items.find(row=>row[0]===id)?.[1]??id} ×</button>)}</div>}
  </div>;
}

export function SkillFinder({state}:{state:ReturnType<typeof useSkillFinder>}){
  const {criteria,setCriteria,options,loading,error,context}=state;
  const update=(changes:Partial<FinderCriteria>)=>setCriteria(previous=>({...previous,...changes}));
  const count=criteria.includeTags.length+criteria.excludeTags.length+criteria.includeTypes.length+criteria.excludeTypes.length+Number(criteria.grant!=='any')+Number(!!criteria.weapon)+Number(!!criteria.alignment)+Number(criteria.socket!=='any')+Number(criteria.maxLevel!==undefined)+Number(criteria.maxAttribute!==undefined)+Number(criteria.viable);
  const types=options.types.map(value=>[value,value] as [string,string]);
  return <details className="skill-finder"><summary>
    <ListFilter size={14}/><strong>Skill filters</strong>
    {count ? <span>{count} active</span> : <span className="skill-finder-hint">Tags & requirements</span>}
    <ChevronDown className="skill-finder-toggle" size={14} aria-hidden="true"/>
  </summary>
    <div className="skill-finder-body"><div className="skill-finder-recipes" role="group" aria-label="Quick skill filters"><span>Quick filters</span>{recipes.map(recipe=><button type="button" key={recipe.name} onClick={()=>setCriteria({...emptyCriteria,...recipe.criteria})}>{recipe.name}</button>)}{count>0&&<Button variant="ghost" size="sm" onClick={()=>setCriteria(emptyCriteria)}>Clear filters</Button>}</div>
      <div className="skill-finder-grid">
        <Tokens label="Require gem tag" items={options.tags} values={criteria.includeTags} onChange={values=>update({includeTags:values,excludeTags:criteria.excludeTags.filter(id=>!values.includes(id))})}/>
        <Tokens label="Exclude gem tag" items={options.tags} values={criteria.excludeTags} excluded onChange={values=>update({excludeTags:values,includeTags:criteria.includeTags.filter(id=>!values.includes(id))})}/>
        <Tokens label="Require grant type" items={types} values={criteria.includeTypes} onChange={values=>update({includeTypes:values,excludeTypes:criteria.excludeTypes.filter(id=>!values.includes(id))})}/>
        <Tokens label="Exclude grant type" items={types} values={criteria.excludeTypes} excluded onChange={values=>update({excludeTypes:values,includeTypes:criteria.includeTypes.filter(id=>!values.includes(id))})}/>
        <label>Source grant<Select value={criteria.grant} onChange={event=>update({grant:event.target.value as FinderCriteria['grant']})}><option value="any">Any grant</option><option value="manual">Manually used</option><option value="triggered">Triggered grant</option><option value="minion">Minion grant</option><option value="persistent">Persistent grant</option><option value="primary">Primary grant</option><option value="additional">Additional grant</option></Select></label>
        <label>Source weapon<Select value={criteria.weapon} onChange={event=>update({weapon:event.target.value})}><option value="">Any weapon</option><option value="none">No listed restriction</option>{options.weapons.map(value=><option value={value} key={value}>{value}</option>)}</Select></label>
        <label>Attribute alignment<Select value={criteria.alignment} onChange={event=>update({alignment:event.target.value})}><option value="">Any weights</option><option value="strength">Strength</option><option value="dexterity">Dexterity</option><option value="intelligence">Intelligence</option><option value="hybrid">Hybrid weights</option><option value="none">No attribute weight</option></Select></label>
        <label>Socket rule<Select value={criteria.socket} onChange={event=>update({socket:event.target.value as FinderCriteria['socket']})}><option value="any">Any source rule</option><option value="normal">No explicit restriction</option><option value="none">No sockets</option><option value="unknown">Unverified sockets</option></Select></label>
        <label>Gem level to test<Input type="number" min={1} max={100} value={criteria.level} onChange={event=>{const value=event.target.valueAsNumber;if(Number.isInteger(value)&&value>=1&&value<=100)update({level:value});}}/></label>
        <label>Max required character level<Input type="number" min={0} max={100} placeholder="Any" value={criteria.maxLevel??''} onChange={event=>{const value=event.target.valueAsNumber;if(!event.target.value)update({maxLevel:undefined});else if(Number.isInteger(value)&&value>=0&&value<=100)update({maxLevel:value});}}/></label>
        <label>Max required attribute<Input type="number" min={0} max={1000} placeholder="Any" value={criteria.maxAttribute??''} onChange={event=>{const value=event.target.valueAsNumber;if(!event.target.value)update({maxAttribute:undefined});else if(Number.isInteger(value)&&value>=0&&value<=1000)update({maxAttribute:value});}}/></label>
      </div>
      <label className="skill-finder-viable"><input type="checkbox" checked={criteria.viable} onChange={event=>update({viable:event.target.checked})}/> Verified build requirements only</label>
      {criteria.viable&&<p role="status">{loading?'Loading canonical build evidence…':error||(!context?'Build evidence unavailable.':`Character level ${context.level??'unknown'} · ${Object.keys(context.attributes).length}/3 attributes verified · ${context.weapon??'weapon unknown'}. Unknown requirements, granted sources and unresolved reservation contexts are excluded.`)}</p>}
      <details className="skill-finder-rules"><summary>Matching rules</summary><p>Required and excluded grant types must match the same source grant. Requirements use the selected gem level and must agree across source parts.</p></details>
    </div>
  </details>;
}
