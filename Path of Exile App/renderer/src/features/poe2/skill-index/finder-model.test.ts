import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { emptyCriteria, matchesFinder, sourceWeapons, type FinderBuildContext } from './finder-model.ts';
import type { SkillsSnapshot } from '../skills-types.ts';

const {gems,skillTypes}=JSON.parse(readFileSync(new URL('../../../../public/poe2/skills/data.json',import.meta.url),'utf8')) as SkillsSnapshot;
const fireball=gems.find(gem=>gem.id.endsWith('/SkillGemFireball'))!;
const arrow=gems.find(gem=>gem.id.endsWith('/SkillGemLightningArrow'))!;

test('exact tags and grant filters stay scoped, while build viability requires observed requirements',()=>{
  const primary={...fireball.skillDefinitions[0],types:['Spell','Hit']};
  const secondary={...primary,id:'secondary',primary:false,types:['Attack','Projectile']};
  const compound={...fireball,skillDefinitions:[primary,secondary]};
  assert.equal(matchesFinder(compound,{...emptyCriteria,includeTypes:['Spell','Projectile']}),false);
  assert.equal(matchesFinder(compound,{...emptyCriteria,includeTypes:['Spell'],excludeTypes:['Projectile']}),true);
  assert.equal(matchesFinder(fireball,{...emptyCriteria,includeTags:['fire'],excludeTags:['projectile']}),false);
  assert.equal(matchesFinder(fireball,{...emptyCriteria,includeTags:['Fire']}),false);
  assert.deepEqual(sourceWeapons(arrow,arrow.skillDefinitions[0]),['Bow']);
  const context:FinderBuildContext={level:1,attributes:{},weapon:'Bow',weaponUncertain:false,supports:[],types:skillTypes};
  assert.equal(matchesFinder(arrow,{...emptyCriteria,viable:true},context),true);
  assert.equal(matchesFinder(arrow,{...emptyCriteria,viable:true},{...context,weapon:'Wand'}),false);
  assert.equal(matchesFinder(arrow,{...emptyCriteria,viable:true,level:10},{...context,level:100}),false);
  const missing={...fireball,skillDefinitions:[{...primary,statSets:[{...primary.statSets[0],levels:[{...primary.statSets[0].levels[0],requiredLevel:undefined}]}]}]};
  assert.equal(matchesFinder(missing,{...emptyCriteria,maxLevel:100}),false);
});
