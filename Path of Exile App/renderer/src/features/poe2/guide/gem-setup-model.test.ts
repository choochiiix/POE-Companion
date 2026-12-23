import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { guideGemGroups } from './gem-setup-model.ts';
import type { SkillsSnapshot } from '../skills-types.ts';

const { gems } = JSON.parse(readFileSync(new URL('../../../../public/poe2/skills/data.json', import.meta.url), 'utf8')) as SkillsSnapshot;
const active = gems.find(gem => gem.id.endsWith('/SkillGemFireball'))!;
const support = gems.find(gem => gem.name === 'Arcane Surge')!;

test('print guide preserves actual sparse socket placement, saved level and missing identities', () => {
  const build = { poe2Skills: [{ groupId:'fire',skillId:active.id, name:'Clear',level:1,quality:0,skillDefinitionId:active.skillDefinitions[0].id,statSetId:active.skillDefinitions[0].statSets[0].id,skillPart:1,
    selected:true,weaponSet:2,supports:[support.id,'missing'],supportMetadata:{[support.id]:{socket:3,level:1,quality:0,enabled:false},missing:{socket:5}} }] };
  const before=JSON.stringify(build);
  const [group] = guideGemGroups(build,gems);
  assert.equal(group.set,2);
  assert.equal(group.main.level,1);
  assert.equal(group.sockets[0],undefined);
  assert.equal(group.sockets[2]?.id,support.id);
  assert.equal(group.sockets[2]?.disabled,true);
  assert.equal(group.sockets[4]?.unresolved,true);
  assert.equal(group.sockets[4]?.level,undefined);
  assert.ok(group.facts.some(([key,value])=>key==='Cost'&&value==='10 Mana'));
  assert.equal(JSON.stringify(build),before);
});
