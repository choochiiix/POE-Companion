import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('../calculation-engine/poe2/validation/reference-driven/',import.meta.url);
const input=JSON.parse(readFileSync(new URL('phase33-hit-inputs.json',here),'utf8'));
const skills=JSON.parse(readFileSync(new URL('../renderer/public/poe2/skills/data.json',import.meta.url),'utf8'));
const fixtures=[];
for (const name of ['Ice Strike','Flicker Strike']) {
 const gem=skills.gems.find(g=>g.name===name && g.selectable);
 if (!gem) throw Error(name);
 for (const level of [1,2]) for (const quality of [0,1,20]) {
  const row=structuredClone(input.fixtures[0]);
  row.id='phase33-quality-v8-'+name.toLowerCase().replaceAll(' ','-')+'-'+level+'-'+quality;
  const group=row.companionBuild.poe2Skills[0];
  Object.assign(group,{groupId:row.id,name,skillId:gem.id,level,quality});
  Object.assign(row.context,{selectedSkillGroup:gem.id,selectedSkillLevel:level});
  row.referenceXml=row.referenceXml.replace(/gemId="[^"]+" level="\d+" quality="\d+"/,
   'gemId="'+gem.id+'" level="'+level+'" quality="'+quality+'"');
  fixtures.push(row);
 }
}
writeFileSync(new URL('phase33-quality-v8-inputs.json',here),JSON.stringify({...input,id:'poe2-phase33-quality-v8',fixtures},null,2)+'\n');
