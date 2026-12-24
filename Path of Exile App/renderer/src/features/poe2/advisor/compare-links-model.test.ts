import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { activeProfile } from './profile.ts';
import { recommend, shortlist } from './recommend.ts';
import { compareLinkMetrics, compareLinkProposal } from './compare-links-model.ts';
import type { SkillsSnapshot } from '../skills-types.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';

function fixture<T>(path:string):T{return JSON.parse(readFileSync(new URL(`../../../../public/poe2/${path}.json`,import.meta.url),'utf8')) as T;}
const skills=fixture<SkillsSnapshot>('skills/data');
const data={skills,items:fixture('items/items'),tree:fixture('tree/tree'),characters:fixture('character/classes'),augments:fixture('augments/index')};
const skill=skills.gems.find(gem=>gem.name==='Arc'&&gem.kind==='active'&&gem.selectable)!;
const grant=skill.skillDefinitions.find(row=>row.primary)!;
const group:SkillGroupSave={groupId:'arc',skillId:skill.id,name:'Arc',weaponSet:1,selected:true,level:2,quality:0,skillDefinitionId:grant.id,statSetId:grant.statSets[0].id,skillPart:1,supports:[]};
const build={className:'Sorceress',level:80,weaponSet:1,equipment:{},tree:{allocatedNodeIds:[]},poe2Skills:[group]};
const profile=activeProfile({...skill},group,build);
const encounter={penalty:0,enemy:0};
const supports=skills.gems.filter(gem=>gem.kind==='support').map(gem=>({...gem}));
const ideas=shortlist(recommend(profile,supports,skills.skillTypes,encounter).ideas,{goal:'balanced',tier:5,includeSpecial:false}).filter(row=>row.state==='fit');

test('checked comparisons retain independent alternatives and reject a stale free socket as a swap',()=>{
  const cols=ideas.slice(0,2).map(idea=>compareLinkProposal(profile,idea,data,encounter));
  assert.ok(cols.every(row=>!!row.proposal));
  assert.deepEqual((cols[0].proposal!.poe2Skills as SkillGroupSave[])[0].supports,[ideas[0].support.id]);
  assert.deepEqual((cols[1].proposal!.poe2Skills as SkillGroupSave[])[0].supports,[ideas[1].support.id]);
  assert.deepEqual(group.supports,[]);
  const modified=cols[0].proposal!;
  const now=(modified.poe2Skills as SkillGroupSave[])[0];
  const stale=compareLinkProposal(activeProfile({...skill},now,modified),ideas[1],data,encounter);
  assert.ok(stale.blocked.length);
  assert.equal(stale.proposal,undefined);
  assert.deepEqual(compareLinkMetrics(profile,[cols[0],stale],data,encounter),[]);
});
