import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { precisePresetCheck, readPresets, sourcePresetCanReplace, validatePreset, writePresets } from './preset-model.ts';
import type { SkillsSnapshot } from '../skills-types.ts';

const { gems, skillTypes }=JSON.parse(readFileSync(new URL('../../../../public/poe2/skills/data.json',import.meta.url),'utf8')) as SkillsSnapshot;
const spark=gems.find(row=>row.id.endsWith('/SkillGemSpark'))!;
const fireball=gems.find(row=>row.id.endsWith('/SkillGemFireball'))!;
const support=gems.find(row=>row.name==='Efficiency I')!;
const attack=gems.find(row=>row.name==='Rapid Attacks I')!;
function target(skill:typeof spark){const definition=skill.skillDefinitions.find(row=>row.primary)!;return {groupId:'target',skillId:skill.id,level:1,quality:0,weaponSet:1,selected:true,skillDefinitionId:definition.id,statSetId:definition.statSets[0].id,skillPart:1,supports:[]};}
function links(gem:typeof support){const definition=gem.skillDefinitions.find(row=>row.supportRules)!;return {supports:[gem.id],supportMetadata:{[gem.id]:{level:1,quality:0,socket:2,statSetId:definition.statSets[0].id}}};}

test('preset storage preserves explicit metadata and unknowns without supplying defaults',()=>{
  const raw={id:'preset',name:'Clear',originSkillId:spark.id,originName:spark.name,supports:[support.id],supportMetadata:{[support.id]:{socket:4,enabled:false,verified:false}}};
  const preset=validatePreset(raw)!;
  assert.deepEqual(preset,raw);
  assert.equal(validatePreset({...raw,supports:['__proto__']}),undefined);
  assert.equal(validatePreset({...raw,supportMetadata:{[support.id]:{level:0}}}),undefined);
  writePresets([preset]);assert.deepEqual(readPresets(),[preset]);
});

test('exact compatible cross-skill preset approves, and unresolved or incompatible links fail closed',()=>{
  const group=target(fireball);const build={className:'Sorceress',level:1,weaponSet:1,poe2Skills:[group]};
  const verified=links(support);
  assert.equal(precisePresetCheck(verified,fireball,group,build,gems,skillTypes).state,'eligible');
  const unresolved={supports:[support.id],supportMetadata:{[support.id]:{socket:2}}};
  assert.equal(precisePresetCheck(unresolved,fireball,group,build,gems,skillTypes).state,'unverified');
  assert.notEqual(precisePresetCheck(links(attack),fireball,group,build,gems,skillTypes).state,'eligible');
  assert.equal(sourcePresetCanReplace(unresolved,gems),false);
  assert.equal(sourcePresetCanReplace(verified,gems),true);
});
